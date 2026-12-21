#!/usr/bin/env python3
"""Bluetooth bridge for the Fire Recon dashboard (HC-05 / any Bluetooth SPP module).

Holds the RFCOMM connection as a normal user (no root, no /dev/rfcomm device) and relays it to the
dashboard over HTTP on 127.0.0.1:

  GET  /status   -> {"device": true|false, "mac": "..."}
  GET  /events   -> Server-Sent Events: each line from the robot is one message; `status` events report
                    connected / disconnected
  GET  /snapshot?host=192.168.1.20:8080
                 -> one JPEG from IP Webcam's /shot.jpg, relayed with CORS headers so the dashboard can run
                    person detection on it (IP Webcam sends no CORS headers). Private-network hosts only.
  POST /write    -> body is written to the robot: a newline-terminated line (max 512 bytes) or a single
                    printable character (letter commands: F B L R, space = stop)

Only the dashboard's own origins may call it (localhost, 127.0.0.1, the Vercel site), so other web pages
cannot drive the robot. Python standard library only.

Usage:  python3 tools/bt-bridge.py [--mac 20:26:01:00:FE:F6] [--channel 1] [--port 8765]
Without --mac it uses the first paired device named HC-05 (from `bluetoothctl devices`).
"""
import argparse, ipaddress, json, queue, re, socket, subprocess, sys, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ALLOWED_ORIGIN = re.compile(r"^(https?://(localhost|127\.0\.0\.1)(:\d+)?|https://fire-survey-robot\.vercel\.app)$")
MAX_WRITE = 512
MAX_SNAPSHOT = 5 * 1024 * 1024


def snapshot_url(query):
    """Build the IP Webcam snapshot URL from ?host=IP:PORT, allowing only private IPv4 addresses."""
    from urllib.parse import parse_qs
    host = (parse_qs(query).get("host") or [""])[0].strip()
    m = re.fullmatch(r"(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?", host)
    if not m:
        return None
    try:
        ip = ipaddress.IPv4Address(m.group(1))
    except ValueError:
        return None
    port = int(m.group(2) or 8080)
    if not (ip.is_private and not ip.is_loopback) or not 0 < port < 65536:
        return None
    return f"http://{ip}:{port}/shot.jpg"
DRIVE_CHARS = (b"F", b"B", b"L", b"R")


def find_mac():
    try:
        out = subprocess.run(["bluetoothctl", "devices"], capture_output=True, text=True, timeout=5).stdout
    except (OSError, subprocess.SubprocessError):
        return None
    for line in out.splitlines():
        parts = line.split(maxsplit=2)
        if len(parts) == 3 and parts[2].strip().upper().startswith("HC-0"):
            return parts[1]
    return None


class Device:
    def __init__(self, mac, channel, stop_char=b" ", deadman_ms=600):
        self.mac, self.channel = mac, channel
        self.stop_char, self.deadman = stop_char, deadman_ms / 1000.0
        self.log_writes = False
        self.moving = False        # last thing written was a drive letter
        self.last_write_at = 0.0
        self.sock = None
        self.lock = threading.Lock()
        self.subscribers = set()
        self.sub_lock = threading.Lock()

    @property
    def connected(self):
        return self.sock is not None

    def publish(self, kind, data):
        with self.sub_lock:
            for q in list(self.subscribers):
                try:
                    q.put_nowait((kind, data))
                except queue.Full:
                    pass

    def write(self, data):
        with self.lock:
            if not self.sock:
                raise OSError("robot not connected")
            self.sock.sendall(data)

    def send(self, data):
        """Write to the robot and remember whether it was told to move (for the dead-man timer)."""
        self.write(data)
        if self.log_writes:
            print(f"[bridge] -> robot {data!r}", flush=True)
        self.last_write_at = time.monotonic()
        self.moving = data in DRIVE_CHARS

    def deadman_loop(self):
        """Letter-command sketches have no timeout of their own and keep moving until told to stop. If the
        dashboard stops refreshing a drive letter (tab closed, laptop asleep, link dropped), stop the robot."""
        while self.deadman > 0:
            time.sleep(0.05)
            if self.moving and time.monotonic() - self.last_write_at > self.deadman:
                self.moving = False
                try:
                    self.write(self.stop_char)
                    print("[bridge] dead-man timer: no command refresh, sent stop", flush=True)
                except OSError:
                    pass

    def run(self):
        while True:
            try:
                s = socket.socket(socket.AF_BLUETOOTH, socket.SOCK_STREAM, socket.BTPROTO_RFCOMM)
                s.settimeout(10)
                s.connect((self.mac, self.channel))
                s.settimeout(2)
            except OSError as error:
                print(f"[bridge] connect failed: {error}; retrying in 3 s", flush=True)
                time.sleep(3)
                continue
            with self.lock:
                self.sock = s
            print(f"[bridge] connected to {self.mac}", flush=True)
            self.publish("status", "connected")
            buf = b""
            try:
                while True:
                    try:
                        chunk = s.recv(1024)
                    except socket.timeout:
                        continue
                    if not chunk:
                        break
                    buf += chunk
                    if len(buf) > 8192:
                        buf = buf[-2048:]
                    while b"\n" in buf:
                        line, buf = buf.split(b"\n", 1)
                        text = line.decode("utf-8", "replace").strip()
                        if text:
                            self.publish("line", text)
            except OSError as error:
                print(f"[bridge] link error: {error}", flush=True)
            finally:
                with self.lock:
                    self.sock = None
                s.close()
                print("[bridge] disconnected", flush=True)
                self.publish("status", "disconnected")
            time.sleep(2)


def make_handler(device):
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *args):
            pass

        def origin_ok(self):
            origin = self.headers.get("Origin")
            return origin is None or bool(ALLOWED_ORIGIN.match(origin))

        def cors(self):
            origin = self.headers.get("Origin")
            if origin and ALLOWED_ORIGIN.match(origin):
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Vary", "Origin")
                self.send_header("Access-Control-Allow-Private-Network", "true")
                self.send_header("Access-Control-Allow-Headers", "Content-Type")
                self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")

        def reply(self, code, body=b"", ctype="text/plain"):
            self.send_response(code)
            self.cors()
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            if code >= 400:
                # A refused request may leave an unread body behind; do not reuse the connection.
                self.send_header("Connection", "close")
                self.close_connection = True
            self.end_headers()
            self.wfile.write(body)

        def do_OPTIONS(self):
            self.reply(204 if self.origin_ok() else 403)

        def do_GET(self):
            if not self.origin_ok():
                return self.reply(403, b"origin not allowed")
            if self.path == "/status":
                body = json.dumps({"device": device.connected, "mac": device.mac}).encode()
                return self.reply(200, body, "application/json")
            if self.path == "/events":
                return self.events()
            if self.path.startswith("/snapshot?"):
                return self.snapshot(self.path.split("?", 1)[1])
            self.reply(404, b"not found")

        def events(self):
            q = queue.Queue(maxsize=500)
            with device.sub_lock:
                device.subscribers.add(q)
            self.send_response(200)
            self.cors()
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Connection", "close")
            self.end_headers()
            self.close_connection = True
            try:
                self.wfile.write(f"event: status\ndata: {'connected' if device.connected else 'disconnected'}\n\n".encode())
                self.wfile.flush()
                while True:
                    try:
                        kind, data = q.get(timeout=10)
                    except queue.Empty:
                        self.wfile.write(b": keepalive\n\n")
                        self.wfile.flush()
                        continue
                    head = "event: status\n" if kind == "status" else ""
                    self.wfile.write(f"{head}data: {data}\n\n".encode())
                    self.wfile.flush()
            except (OSError, ValueError):
                pass
            finally:
                with device.sub_lock:
                    device.subscribers.discard(q)

        def snapshot(self, query):
            url = snapshot_url(query)
            if not url:
                return self.reply(400, b"host must be a private IPv4 address such as 192.168.1.20:8080")
            try:
                with urllib.request.urlopen(url, timeout=4) as r:
                    ctype = r.headers.get("Content-Type", "")
                    data = r.read(MAX_SNAPSHOT + 1)
            except (OSError, ValueError):
                return self.reply(502, b"camera unreachable")
            if len(data) > MAX_SNAPSHOT or not ctype.startswith("image/"):
                return self.reply(502, b"camera did not return an image")
            self.reply(200, data, ctype)

        def do_POST(self):
            if self.path != "/write":
                return self.reply(404, b"not found")
            if not self.headers.get("Origin") or not self.origin_ok():
                return self.reply(403, b"origin not allowed")
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0 or length > MAX_WRITE:
                return self.reply(413 if length > MAX_WRITE else 400, b"bad length")
            data = self.rfile.read(length)
            # A newline-terminated line (JSON protocol) or a single printable character (letter commands such
            # as F B L R and space = stop). Anything else is refused.
            single = len(data) == 1 and 32 <= data[0] < 127
            if not single and not data.endswith(b"\n"):
                return self.reply(400, b"expected a line ending in newline or a single printable character")
            try:
                device.send(data)
            except OSError:
                return self.reply(503, b"robot not connected")
            self.reply(204)

    return Handler


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--mac", help="Bluetooth address of the HC-05 (default: first paired HC-0x device)")
    ap.add_argument("--channel", type=int, default=1, help="RFCOMM channel (HC-05 uses 1)")
    ap.add_argument("--port", type=int, default=8765, help="local HTTP port")
    ap.add_argument("--log-writes", action="store_true", help="print every command sent to the robot")
    ap.add_argument("--stop-char", default=" ", help="character that stops the robot (default: a space)")
    ap.add_argument("--deadman-ms", type=int, default=600,
                    help="send the stop character if a drive letter (F/B/L/R) is not refreshed within this time; 0 disables")
    args = ap.parse_args()
    mac = args.mac or find_mac()
    if not mac:
        sys.exit("No HC-05 found. Pair it first, or pass --mac AA:BB:CC:DD:EE:FF")
    if len(args.stop_char) != 1:
        sys.exit("--stop-char must be a single character")
    device = Device(mac, args.channel, args.stop_char.encode(), args.deadman_ms)
    device.log_writes = args.log_writes
    threading.Thread(target=device.run, daemon=True).start()
    threading.Thread(target=device.deadman_loop, daemon=True).start()
    server = ThreadingHTTPServer(("127.0.0.1", args.port), make_handler(device))
    server.daemon_threads = True
    print(f"[bridge] {mac} ch{args.channel} -> http://127.0.0.1:{args.port}  (Ctrl+C to stop; dead-man {args.deadman_ms} ms, stop char {args.stop_char!r})", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
