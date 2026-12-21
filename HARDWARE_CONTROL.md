# Hardware control panel

The dashboard has two separate operating modes:

- **Simulation** keeps the seeded browser world and simulated sensors.
- **Robot** connects to an Arduino serial link for drive commands and sensor telemetry, and can show a phone camera MJPEG stream over the local network.

The browser does not connect directly to motor pins. Pair a Bluetooth serial module with the computer first, then select the Bluetooth serial port in a Web Serial browser such as Chrome or Edge. The Arduino and browser must use the same baud rate. The default panel setting is 9600 baud; change it if the sketch uses another rate. BLE-only modules need a Web Bluetooth adapter and are not supported by the serial panel yet.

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

## Phone camera

There is no ESP32-CAM. Use a phone as the camera: install an app that serves an MJPEG stream (for example IP Webcam on Android), put the phone and computer on the same Wi-Fi, start the stream, and paste the full video URL (such as `http://192.168.1.20:8080/video`) into the Stream URL field in Robot mode.

- The panel only displays the stream. It does not run human detection.
- The stream is plain `http://`. A browser blocks that from an `https://` page (mixed content), so the hosted Vercel site cannot show it. Run the dashboard locally with `npm run dev`, or serve the phone stream over https.
- Web Serial for the Arduino works on both localhost and https.

## Safe bring-up

Start with the wheels lifted or motor power disconnected. Confirm sensor telemetry and command behavior before putting the rover on the floor. The browser stop button is a software command and cannot replace a physical emergency stop or firmware watchdog. Do not publish the robot endpoints to the public internet. Hardware has not yet been connected to or tested against this dashboard.
