# Hardware control panel

The dashboard has two separate operating modes:

- **Simulation** keeps the seeded browser world and simulated sensors.
- **Robot** connects to an Arduino serial link for drive commands and sensor telemetry, and can show a phone camera (QR-paired or via an MJPEG stream URL).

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

There is no ESP32-CAM. The phone is the camera.

**QR pairing (recommended).** In Robot mode press **Pair phone with QR**, scan the code with the phone's camera app, tap **Start camera** on the page that opens, and allow camera access. The phone's video appears in the dashboard. Notes:

- Video is sent peer-to-peer (WebRTC). The public PeerJS broker (`0.peerjs.com`) is used only to connect the two browsers; it never receives video. Both devices need internet access. The same Wi-Fi works best; across different networks the connection can fail because no TURN relay is configured.
- The session id is random and unguessable, and only exists while pairing is active. Anyone who scans the QR code while pairing is active can send video to the dashboard, so stop pairing when done.
- The phone page must be https to use the camera. When the dashboard runs on localhost, the QR points at the deployed site (`https://fire-survey-robot.vercel.app`); set `VITE_PHONE_BASE` to use a different deployment. The phone page therefore needs to be deployed with this code.
- The panel only displays the video. It does not run human detection.

**Stream URL (alternative).** Under "Use a stream URL instead", paste the URL of an MJPEG app such as IP Webcam on Android (`http://<phone-ip>:8080/video`) on the same Wi-Fi. This is plain `http://`, so a browser blocks it from an `https://` page (mixed content). Run the dashboard locally with `npm run dev` for this option.

Web Serial for the Arduino works on both localhost and https.

## Safe bring-up

Start with the wheels lifted or motor power disconnected. Confirm sensor telemetry and command behavior before putting the rover on the floor. The browser stop button is a software command and cannot replace a physical emergency stop or firmware watchdog. Do not publish the robot endpoints to the public internet. Hardware has not yet been connected to or tested against this dashboard.
