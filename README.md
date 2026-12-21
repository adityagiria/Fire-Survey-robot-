# Fire Reconnaissance and Survey Rover

A browser based digital twin for the Fire Reconnaissance and Survey Rover community project from the Department of Robotics and Artificial Intelligence, Dayananda Sagar College of Engineering. It provides a controllable 3D rover simulation with synchronized camera, illustrative thermal, ultrasonic scan, telemetry, and mission events.

> This is a software simulation and demonstration tool, not a fire response device. Camera, thermal, range, movement, and battery values are generated estimates, not physical measurements.

## Features

- 1000 × 1000 survey platform rendered as a lit, orbitable 3D scene with warm beige traversable floor, sixteen traversable fire zones with tall animated flames, rising smoke, and scorched ground, plus ten solid obstacles rendered as charred masonry ruins with rubble and cracked surfaces.
- Reproducible seeded scenario generation through `makeScenario(seed)` with varied fire-zone sizes, randomized rectangular and circular obstacles, reference-inspired block humanoid markers in standing and explicitly simulated prone poses, and blocky cat/dog figures with varied coat colors; the UI's New scenario action generates a fresh random seed.
- Smooth keyboard and pointer drive controls, rover footprint collision, solid platform boundaries, pause, reset, zoom, and emergency stop.
- A rover-mounted virtual camera rendered from the shared 3D scene, forward thermal view aligned with the rover camera and cool person/pet signatures, and servo-swept ultrasonic observations derived from the same world and rover pose.
- Deduplicated fire and human marker events when they enter the forward sensing field, obstacle proximity warnings, and timestamped event history.
- Simulated rover position, heading, commanded speed/motor state, and battery estimate.
- Orbitable 3D arena with mouse/touch drag and wheel zoom, plus a responsive operations console.
- Separate simulation and robot-control modes. Robot mode connects to a paired Bluetooth serial port through Web Serial, shows Arduino temperature/IR/ultrasonic telemetry, sends bounded motor commands, and shows the phone camera live through the IP Webcam Android app.

## Requirements and setup

- Node.js 20 or newer (Vite 6 runtime requirement).
- npm 10 or newer.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. To make a production build, run `npm run build`; to serve that build locally, run `npm run preview`.

Robot mode requires Chrome or Edge with Web Serial on localhost or HTTPS. Pair the Bluetooth module with the computer first. On Linux run `python3 tools/bt-bridge.py` and use the dashboard's **Bluetooth bridge** link (no root needed); elsewhere choose **Serial port** and select the port. For video, install **IP Webcam** on an Android phone on the same Wi-Fi, press **Start server**, and type the address it shows (for example `192.168.1.20:8080`) into the Phone camera panel. The plain `http://` stream only works when the dashboard is opened from `http://localhost` (`npm run dev`); a browser blocks it from the https Vercel site. See [HARDWARE_CONTROL.md](HARDWARE_CONTROL.md) for the JSON line protocol, camera setup, and bring-up notes. The dashboard drives simple sketches with letter commands (`F` `B` `L` `R`, space to stop) or, with `firmware/rover/rover.ino` (edit its wiring block first), JSON commands; see HARDWARE_CONTROL.md. The dashboard link to an HC-05 has been tested, but the drive firmware has only been tested in simulation, not on a physical rover.

## Controls

Drag the arena to orbit the 3D view and use the scroll wheel or on-screen zoom controls to adjust distance. Use the arena full-screen button for a large survey view with camera and thermal panels pinned at the top corners. The view is presentation-only; movement, collision, and sensors continue to use the shared top-down simulation coordinates.


| Input | Action |
|---|---|
| `W` / `Arrow Up` | Move forward while held |
| `S` / `Arrow Down` | Reverse while held |
| `A` / `Arrow Left` | Rotate left while held |
| `D` / `Arrow Right` | Rotate right while held |
| `Space` | Emergency stop |
| On screen direction pad | Same drive commands, press and hold |

Releasing a key or pointer stops the corresponding command. Browser focus loss clears held keys. The emergency stop zeros the simulated motor command; use Release Stop to resume manual input. Pause freezes rover motion, scan, and mission time. Reset restores the initial pose and simulated battery, clears sensor scan/deduplication state, and retains event history with a system event. New scenario also replaces the environment and starts a fresh event history with a scenario-generated system event. Movement pressed while emergency stop is engaged is ignored; after Release Stop, a fresh key or pointer press is required.

## Simulation rules and interpretation

- Fire and human marker placement is randomized, bounded, and spaced apart; the spawn area is kept clear. Pass an integer seed to `makeScenario(seed)` for repeatable scenarios.
- The rover's circular footprint is checked against platform bounds and wall rectangles. It can cross fire zones and human markers.
- Ultrasonic rays report the nearest black wall or platform boundary. They do not detect fire or people. The local map accumulates observed hit points; colored fire/person markers are world context, not ultrasonic returns.
- The simulated camera is rendered from a virtual camera attached to the rover in the shared Three.js scene. It does not access a webcam and does not represent an active Pi Camera.
- Thermal intensity is illustrative and relative. No calibrated temperature value or sensor resolution is claimed.
- Battery starts at 100% and drains slowly while idle and faster during drive/turn commands. It is an estimate only.
- A first fire/person detection event is recorded once per marker for each scenario; resetting clears deduplication state.

Human markers are not an AI model. YOLO detection and posture/fall analysis discussed in the project presentation are future integration points; no person state implies injury or unconsciousness.

## Architecture

See [ARCHITECTURE.md](ARCHITECTURE.md) for the simulation loop, data flow, and hardware adapters. The application has no backend; robot mode connects directly from the browser to a local serial port and the IP Webcam stream. See [TECH_STACK.md](TECH_STACK.md) for the packages and versions recorded for this repository.

## Limitations and hardware integration

The browser simulation does not provide validated robotics physics, calibrated IR, ultrasonic noise modeling, physical battery state of charge, Pi Camera frames, AI person recognition, or real communications. Scenario markers and detections are demonstration data.

The concept hardware includes a Raspberry Pi 5 controller, IR thermal sensor, Raspberry Pi camera, ultrasonic sensor on a servo, motor driver/motors, LiPo battery, and metal chassis. Connecting those parts requires a separately implemented and tested Pi communication service, sensor and motor adapters, authentication, command validation/limits, communication-loss handling, and an independent emergency-stop strategy. Do not expose unauthenticated motor commands to the public internet or use this simulator as emergency equipment.

## Troubleshooting

- If dependencies are missing, run `npm install` from the repository root.
- If the browser shows a blank page, inspect the browser developer console and Vite terminal for TypeScript or module errors.
- If a held key continues after switching applications, return to the page; focus loss clears the active command. Space or the on screen emergency stop also stops motion.

## Verification

Run `npm test` for 500 deterministic scenario seeds, placement bounds/spacing/spawn clearance, footprint collision, boundaries, fire traversal, range rays, wall-occluded visibility, and thermal-source checks. Run `npm run build` for strict TypeScript checking and the production bundle. No lint command is configured.
