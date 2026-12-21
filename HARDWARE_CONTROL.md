# Hardware control panel

The dashboard has two separate operating modes:

- **Simulation** keeps the seeded browser world and simulated sensors.
- **Robot** connects to an Arduino serial link for drive commands and sensor telemetry, and can show the IP Webcam phone camera stream over the local network.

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
