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

## Simple sweep sketch format

Besides the JSON protocol below, the dashboard understands the plain text lines printed by the basic ultrasonic sweep sketch:

```text
Angle: 45 | Distance: 6.36 cm
Angle: 50 | Distance: NO ECHO
```

The servo angle is read as 0..180 with 90 straight ahead and shown as -90..90 degrees. `NO ECHO` records the angle without a distance. Lines that do not match (for example corrupted ones) are ignored. This format only provides the ultrasonic sweep; the other telemetry needs the JSON protocol, and drive commands are sent as JSON lines that the simple sketch does not act on.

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
