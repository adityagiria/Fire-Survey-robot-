# Tests the Bluetooth bridge HTTP handler and dead-man timer against a fake robot (no Bluetooth needed).
# Run: python3 tools/test_bt_bridge.py
import importlib.util, threading, http.client, sys
spec = importlib.util.spec_from_file_location("bridge", str(__import__("pathlib").Path(__file__).with_name("bt-bridge.py")))
b = importlib.util.module_from_spec(spec); spec.loader.exec_module(b)
class Fake(b.Device):
    def __init__(self): super().__init__("00:00:00:00:00:00", 1, b" ", 400); self.sent = []; self.up = True
    @property
    def connected(self): return self.up
    def write(self, data):
        if not self.up: raise OSError("down")
        self.sent.append(data)
dev = Fake()
srv = b.ThreadingHTTPServer(("127.0.0.1", 8766), b.make_handler(dev)); srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
def post(body, origin="http://localhost:5173"):
    c = http.client.HTTPConnection("127.0.0.1", 8766); h = {"Content-Type": "text/plain"}
    if origin: h["Origin"] = origin
    c.request("POST", "/write", body=body, headers=h); r = c.getresponse(); r.read(); return r.status
fails = 0
def check(name, got, want):
    global fails
    ok = got == want; fails += (not ok); print(("ok:   " if ok else "FAIL: ") + f"{name} -> {got}" + ("" if ok else f" (wanted {want})"))
for ch in (b"F", b"B", b"L", b"R", b" "): check(f"single char {ch!r} accepted", post(ch), 204)
check("device received F B L R space in order", dev.sent, [b"F", b"B", b"L", b"R", b" "])
dev.sent.clear()
check("JSON line accepted", post(b'{"type":"command","leftPct":1,"rightPct":1,"enabled":true,"seq":1}\n'), 204)
check("two characters without newline refused", post(b"FF"), 400)
check("control character refused", post(b"\x07"), 400)
check("newline-less JSON refused", post(b'{"a":1}'), 400)
check("oversize refused", post(b"x" * 600 + b"\n"), 413)
check("unknown origin refused", post(b"F", "https://evil.example"), 403)
check("missing origin refused", post(b"F", None), 403)
check("nothing from refused requests reached the device", len(dev.sent), 1)
import time
threading.Thread(target=dev.deadman_loop, daemon=True).start()
dev.sent.clear(); post(b"F"); time.sleep(0.15); post(b"F"); time.sleep(0.15); post(b"F")
check("held drive letter keeps being refreshed, no dead-man stop yet", dev.sent, [b"F", b"F", b"F"])
time.sleep(0.8); check("dead-man timer sends one stop after refreshes cease", dev.sent, [b"F", b"F", b"F", b" "])
time.sleep(0.8); check("and only once", dev.sent.count(b" "), 1)
dev.sent.clear(); post(b"L"); post(b" "); time.sleep(0.8); check("explicit stop cancels dead-man (no extra space)", dev.sent, [b"L", b" "])
dev.sent.clear(); post(b'{"type":"command","leftPct":9,"rightPct":9,"enabled":true,"seq":1}\n'); time.sleep(0.8); check("JSON commands are left to the firmware watchdog", len(dev.sent), 1)
dev.up = False; check("robot not connected -> 503", post(b"F"), 503)
for q, want in [("host=192.168.1.121:8080", "http://192.168.1.121:8080/shot.jpg"), ("host=10.0.0.5", "http://10.0.0.5:8080/shot.jpg"),
                ("host=127.0.0.1:8765", None), ("host=8.8.8.8:80", None), ("host=example.com", None), ("host=192.168.1.1/../x", None), ("", None)]:
    check(f"snapshot relay host rule {q!r}", b.snapshot_url(q), want)
srv.shutdown(); print("ALL BRIDGE TESTS PASSED" if not fails else f"{fails} FAILED"); sys.exit(1 if fails else 0)
