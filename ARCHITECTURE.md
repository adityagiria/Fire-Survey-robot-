# Architecture — Fire Recon Digital Twin

## Implemented layout

```text
React operations dashboard
  ├─ Simulation mode (src/ui/App.tsx)
  │    ├─ Three.js 3D arena and simulated camera/sensors
  │    └─ scenario, collision, visibility, and ray casting (src/sim/model.ts)
  └─ Robot mode (src/ui/HardwareConsole.tsx)
       ├─ Arduino Bluetooth serial through Web Serial
       ├─ JSON line validation and commands (src/hardware/)
       ├─ Phone camera over WebRTC, paired by QR code (src/hardware/phoneLink.ts, src/ui/PhoneCamera.tsx)
       └─ Optional phone MJPEG stream URL over local HTTP
```

Vite serves the client application. There is no backend or database. Simulation mode uses `Thing[]` as its environment source. Rover pose is maintained in a ref for frame updates and published to React for rendering; simulated sensors and overlays use this same pose and environment. Robot mode bypasses the simulated world and connects directly to browser-accessible devices. It is opt-in and is not connected until the operator chooses a serial port and camera address.

## Simulation loop and world

The world is a 1000 × 1000 coordinate square (100 units represent one illustrative metre in the UI). `makeScenario(seed)` uses a deterministic linear congruential generator to place bounded fire, wall, and person rectangles while leaving the center spawn clear and enforcing non-overlap spacing. The user interface passes an implicit time based seed when generating a replacement scenario; callers can supply an integer seed for reproducibility.

The animation loop uses a capped elapsed time step, reads held commands, rotates at a fixed illustrative rate, and translates at an illustrative 130 units per second. `collides` tests the rover's circular 22-unit radius against bounds and wall rectangles. Position is rejected on collision while heading may continue to rotate. Fire and person markers are traversable. The browser clears active commands on window blur; Space and the emergency stop button disable movement commands. Pause stops movement, scan, and the displayed mission clock.

## Sensor projections

- **Camera:** a second Three.js renderer draws the shared 3D scene from a virtual camera mounted at the rover front. It follows the same pose and scenario objects as the 3D arena. No webcam or Pi Camera is used; the frame counter is simulated.
- **Thermal:** a forward perspective aligned with the rover camera projects the same visible world objects. The ambient scene stays hot, fire points have bright red cores that fade rapidly outward, and people/pets appear as cooler blue signatures. Colors are illustrative and not calibrated temperatures.
- **Ultrasonic/servo:** the 3D sensor ray ends at the nearest wall or platform boundary, and the 2D map shows the ±58 degree sweep sector, range rings, and accumulated echoes. Servo angle oscillates over approximately ±58 degrees. Every 0.18 seconds, a ray originates at the rover and finds the closest wall rectangle or square platform boundary analytically. It does not detect people/fire. Observed hit coordinates accumulate in the local map; the map separately includes colored world-context markers.
- **Battery:** a resettable 100% estimate drains at an illustrative idle rate and faster while driving or turning. Motor activity reflects held commands. No voltage, current, RPM, or physical battery state is measured.

Fire and person detections use the same forward visibility predicate and range. Event IDs are deduplicated by marker ID within a scenario/reset cycle. A proximity warning is raised below 0.85 m and rearms after the range exceeds 1.1 m. Event history is bounded to 40 entries.

## Hardware boundary

`src/hardware/protocol.ts` validates optional Arduino telemetry values and bounds motor output commands. `src/hardware/robotSerial.ts` uses Web Serial to read newline-delimited JSON and write left/right motor percentages. A Bluetooth SPP module should first be paired by the computer operating system and exposed as a serial port. The protocol and wiring assumptions are documented in [HARDWARE_CONTROL.md](HARDWARE_CONTROL.md).

The phone camera panel has two sources. **QR pairing** (default): the dashboard creates a random, unguessable session id (`fsr-` plus 12 characters), registers it with the public PeerJS broker, and shows a QR code for `<site>/?cam=<id>`. `src/main.tsx` renders `PhoneCamera` instead of the dashboard when `?cam=` holds a valid id. The phone calls the dashboard with its camera `MediaStream` and the dashboard answers receive-only; video then flows peer-to-peer over WebRTC and the broker sees only the ids and connection setup data. From a localhost or LAN dashboard the QR points at the deployed site (override with `VITE_PHONE_BASE`) because a phone cannot open `localhost`. **Stream URL**: the panel displays an MJPEG URL entered by the operator. There is no human detection in Robot mode. The ultrasonic sweep is a local polar display, not a persistent map; a mapping system needs odometry and SLAM. The browser stop control sends a zero-output command, while a physical emergency stop and Arduino command watchdog must independently handle a lost browser or radio link. Never expose robot control endpoints to the public internet.
