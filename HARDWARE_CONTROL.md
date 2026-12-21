# Hardware control panel

The dashboard has two separate operating modes:

- **Simulation** keeps the seeded browser world and simulated sensors.
- **Robot** connects to an Arduino serial link for drive commands and sensor telemetry, and can show the IP Webcam phone camera stream over the local network.

The browser does not connect directly to motor pins. Pair a Bluetooth serial module with the computer first, then select the Bluetooth serial port in a Web Serial browser such as Chrome or Edge. The Arduino and browser must use the same baud rate. The default panel setting is 9600 baud; change it if the sketch uses another rate. BLE-only modules need a Web Bluetooth adapter and are not supported by the serial panel yet.

## Connecting the HC-05 (Bluetooth bridge, recommended on Linux)

A paired HC-05 only offers the Serial Port profile, so the desktop's own "Connect" button fails with "Could not connect"; that is normal. Linux also needs root to create `/dev/rfcomm0`, which Web Serial requires. The bridge avoids both:

1. Pair the HC-05 once in the system Bluetooth settings (PIN `1234` or `0000`). It stays paired.
2. In the project folder run `python3 tools/bt-bridge.py` (Python 3 standard library only; it picks the paired `HC-05` automatically, or pass `--mac AA:BB:CC:DD:EE:FF`). Leave it running.
3. Open the dashboard from `http://localhost:5173`, go to Robot control, leave **Link** on *Bluetooth bridge* and press **Connect robot**.

The bridge listens only on `127.0.0.1:8765` and answers only the dashboard's own origins (localhost, 127.0.0.1 and the Vercel site), so other websites cannot drive the robot. The HC-05 accepts one connection at a time: close other programs using it, and run only one bridge. The HC-05's LED should blink fast while waiting and double-blink every two seconds once connected; a slow blink every two seconds means AT command mode, which does not pass data.

Choose **Serial port** instead to use Web Serial with `/dev/rfcomm0`, a USB cable (`/dev/ttyACM0`) or Windows/macOS COM ports.

## Human detection (blue indicator)

In Robot mode, connect the IP Webcam stream and tick **Detect humans**. The dashboard runs a pre-trained **YOLOv8n** model (Ultralytics, COCO classes; ONNX export from `EdgeFirst/yolov8-det`, AGPL-3.0) with ONNX Runtime Web in the browser on a snapshot from the phone about twice a second. When it finds a person the camera feed gets a blue border, a blue **HUMAN DETECTED** badge, a blue box around each person with its confidence, and a blue alert in the top bar. They clear when no one is in view.

- The Bluetooth bridge must be running: IP Webcam sends no CORS headers, so the browser cannot read pixels from the stream itself. The bridge fetches `/shot.jpg` from the phone and relays it (`/snapshot?host=IP:PORT`, private network addresses only).
- The model (`public/models/yolov8n.onnx`, 13 MB) is served by the dashboard itself; only the ONNX Runtime WebAssembly files are fetched from the jsDelivr CDN, so the computer needs internet access the first time. Nothing from the camera leaves the computer.
- Detection is approximate: small, distant, partly hidden or oddly posed people can be missed, and the score threshold is 40%. Do not rely on it for safety.

## Drive commands: Letters or JSON

The dashboard's **Commands** selector chooses what it writes to the Arduino when you use the drive pad, `W` `A` `S` `D` or the arrow keys:

- **Letters F B L R** (default): one character per command, as used by simple Bluetooth-car sketches. `F` forward, `B` backward, `L` left, `R` right, and a **space** to stop. No newline is sent and there is no speed value (the sketch decides the speed, so the power slider is hidden). While a control is held the letter is repeated every 180 ms; releasing the control, the window losing focus, `Space`/Emergency stop and Disconnect all send the space.
- **JSON (rover.ino)**: the JSON line protocol below, for `firmware/rover/rover.ino`.

Letter sketches usually keep moving until they receive the stop character and have no timeout of their own. So the bridge has a **dead-man timer**: if it sent a drive letter and nothing refreshes it within 600 ms (browser tab closed or crashed, computer asleep, link dropped), it sends the stop character itself. Tune it with `--deadman-ms` (0 disables it) and change the stop character with `--stop-char` if your sketch stops on something other than a space. This does not replace a physical emergency stop. Letters are only valid on the **Bluetooth bridge** link and on **Serial port**; the bridge accepts only single printable characters or newline-terminated lines, and only from the dashboard's own origins.

**Try the letters with the wheels lifted first.**

## Rover firmware (optional, JSON commands)

If your sketch already moves on the letters above you do not need this. Use it when you want speed control, a firmware watchdog and the obstacle stop. A sketch that only prints readings ignores drive commands entirely. `firmware/rover/rover.ino` is a sketch that understands the commands, drives an L298N-style motor driver and keeps sending the ultrasonic sweep.

**Uploading it replaces whatever sketch is on the Arduino. Save your existing sketch first** (it cannot be read back from the board).

1. Open `firmware/rover/rover.ino` in the Arduino IDE (Uno or Nano; it uses the built-in `Servo` and `SoftwareSerial` libraries).
2. **Edit the wiring block at the top to match your robot.** The defaults assume:

   | Part | Arduino pins |
   |---|---|
   | HC-05 TXD → Arduino RX / Arduino TX → HC-05 RXD (through a 5 V→3.3 V divider) | 2 / 3 (SoftwareSerial, 9600 baud) |
   | Left motor: ENA (PWM) / IN1 / IN2 | 5 / 7 / 8 |
   | Right motor: ENB (PWM) / IN3 / IN4 | 6 / 9 / 4 |
   | Servo signal | 11 |
   | HC-SR04 TRIG / ECHO | 12 / 13 |

   If a side drives the wrong way, set `INVERT_LEFT` or `INVERT_RIGHT` to `true`. If your HC-05 is on the hardware UART (pins 0/1), uncomment `USE_HARDWARE_SERIAL` and unplug the HC-05 TX wire while uploading. Lower `MAX_PWM` to cap the top speed; raise `MIN_PWM` if the motors stall at low power.
3. Upload over USB. Disconnect the USB cable afterwards if the robot is powered from its battery.
4. **First test with the wheels lifted or the motor battery disconnected.** Start `python3 tools/bt-bridge.py`, open the dashboard, connect, press **Release Stop**, and use the drive pad or `W` `A` `S` `D` (hold to move, release to stop; `Space` is the software stop).

Safety behaviour in the firmware: motors are off at power-up; they stop if no valid command arrives for 500 ms (the dashboard resends every 180 ms while a control is held, so closing the browser or losing Bluetooth stops the robot); malformed or out-of-range commands are ignored; forward motion is blocked when the sensor sees an obstacle closer than 15 cm straight ahead (turning and reversing stay allowed). This does not replace a physical emergency stop in the motor power path. Dashboard power is limited to 15-70 %.

The sketch sends telemetry only right after a command has been received or while idle, because `SoftwareSerial` cannot receive while transmitting. Servo pulses can still disturb `SoftwareSerial` at 9600 baud; if commands are lost or the readings contain garbled lines, move the HC-05 to a hardware UART (an Arduino Mega's `Serial1`, `#define BT Serial1`) or use a lower sweep rate. The command and watchdog logic is covered by `firmware/test/run.sh` (needs only `g++`); it was compiled for Uno and Nano with `arduino-cli`, but it has not yet been run on real hardware.

## Simple sweep sketch format

Besides the JSON protocol below, the dashboard understands the plain text lines printed by the basic ultrasonic sweep sketch:

```text
Angle: 45 | Distance: 6.36 cm
Angle: 50 | Distance: NO ECHO
```

The servo angle is read as 0..180 with 90 straight ahead and shown as -90..90 degrees. `NO ECHO` records the angle without a distance. Lines that do not match (for example corrupted ones) are ignored. This format only provides the ultrasonic sweep; the other telemetry needs the JSON protocol, and drive commands are sent as JSON lines that this simple sketch does not act on; upload `firmware/rover/rover.ino` for that.

## Arduino serial protocol

Messages are UTF-8 JSON objects, one per line, terminated by `\n`. Both directions use the same serial link.

The panel sends a fresh command while a drive control is held and sends a zero command when it is released:

```json
{"type":"command","leftPct":35,"rightPct":35,"enabled":true,"seq":12}
```

`leftPct` and `rightPct` are bounded to `-100..100`. Negative values reverse a motor. `enabled:false` with both outputs at zero requests a software stop. `seq` increases for each command. The Arduino should independently enforce its own PWM limits, reject malformed or stale messages, stop both motors after a short command timeout, and keep a physical emergency stop in the motor power/control path.

The Arduino sends telemetry lines such as:

```json
{"type":"telemetry","temperatureC":31.4,"irObstacle":false,"obstacleCm":72,"distanceCm":146,"servoDeg":-24,"batteryV":7.6,"batteryPct":81,"speedCmS":18,"headingDeg":92}
```

All fields except `type` are optional. `temperatureC` is the temperature sensor reading; `irObstacle` is the digital IR obstacle state; `obstacleCm` is an optional calibrated IR distance; `distanceCm` and `servoDeg` are the ultrasonic reading and servo angle. Battery, speed, and heading can be omitted if the build has no corresponding sensors/odometry. Send telemetry at a steady interval, ideally 2–5 times per second. The panel shows only fields received and marks the link stale if telemetry stops.

The ultrasonic plot is a local polar sweep built from recent `(servoDeg, distanceCm)` samples. It is not a world map or SLAM: stable robot pose/odometry and a mapping algorithm would be needed to place scans in a persistent map.

## Phone camera (IP Webcam)

The camera is an Android phone running the **IP Webcam** app.

1. Connect the phone and the computer to the same Wi-Fi network.
2. Open IP Webcam on the phone and press **Start server**. The app shows an address such as `http://192.168.1.20:8080`.
3. Start the dashboard locally (`npm run dev`) and open `http://localhost:5173`, then go to Robot mode.
4. Type the address (`192.168.1.20:8080` is enough) into **Phone address** and press **Connect camera**. The dashboard uses IP Webcam's MJPEG endpoint, `/video`, and remembers the address for next time.

Notes:

- Leave IP Webcam's login/password off. Browsers refuse stream URLs that embed credentials.
- If `/video` does not work in your app version, enter the full URL of the stream, for example `http://192.168.1.20:8080/videofeed`.
- The stream is plain `http://`. A browser blocks it from an `https://` page (mixed content), so the Vercel deployment cannot show it. Open the dashboard from `http://localhost`.
- Anyone on the same Wi-Fi can open the IP Webcam stream. Use a trusted network.
- The panel only displays the stream. It does not run human detection.
- Web Serial for the Arduino works on both localhost and https.

## Safe bring-up

Start with the wheels lifted or motor power disconnected. Confirm sensor telemetry and command behavior before putting the rover on the floor. The browser stop button is a software command and cannot replace a physical emergency stop or firmware watchdog. Do not publish the robot endpoints to the public internet. Hardware has not yet been connected to or tested against this dashboard.
