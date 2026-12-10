# Fire Recon — Fire Reconnaissance and Survey Rover

A browser-based digital twin and control dashboard for a remotely operated fire-survey rover. The software simulation allows the team to demonstrate rover navigation, thermal sensing, ultrasonic scanning/mapping, camera surveillance, and operator controls before the physical Raspberry Pi 5 rover is assembled.

> **Important:** This repository's simulation is not a real fire-response device. Simulated camera, IR, ultrasonic, battery, and motor values are not physical measurements. Do not use the software as a substitute for tested emergency-response equipment.

## Project context

The physical rover concept includes:

- Raspberry Pi 5 as the central computing platform.
- IR sensors for thermal sensing and heat-map visualization.
- Raspberry Pi Camera Module for remote visual monitoring.
- Ultrasonic sensor(s) for range sensing and mapping.
- Servo motor to rotate the ultrasonic sensor.
- Motor drivers and motors for movement.
- Lithium-polymer battery.
- Metal chassis.

The base project presentation also discusses human detection, possible fall/posture analysis, YOLO-based vision, and a wheel-belt rover concept. These should be treated as planned or future capabilities unless they are separately implemented and verified. A coloured human marker in the simulation is not a trained AI detection model and does not establish that a person is unconscious.

## Digital twin environment

The first software milestone uses a top-down 2D square platform.

| Visual element | Meaning | Rover interaction |
|---|---|---|
| White floor | Navigable survey platform | Traversable |
| Yellow block | Fire zone | Traversable; may trigger thermal/fire alerts |
| Black block | Solid obstacle | Collision must prevent entry |
| Peach block | Simulated human marker | Detectable presence marker |
| Rover | Simulated mobile platform | Controlled by keyboard and on-screen controls |

Scenario generation should place objects randomly while avoiding invalid overlaps and the rover's starting position. A reset/regenerate feature should create a new controlled test scenario.

## Dashboard requirements

- Main 2D rover simulation.
- Keyboard and on-screen movement controls.
- Emergency stop.
- Simulated thermal imaging panel.
- Simulated camera viewport that follows rover position and heading.
- Simulated ultrasonic sensor with rotating servo scan.
- Local radar or occupancy-map visualization.
- Position, heading, speed, motor state, and simulated battery telemetry.
- Fire and human-presence alerts.
- Timestamped event history.
- Pause, reset, and scenario regeneration.
- Responsive command-centre layout.

## Controls

| Key | Action |
|---|---|
| `W` / `Arrow Up` | Forward |
| `S` / `Arrow Down` | Reverse |
| `A` / `Arrow Left` | Rotate left |
| `D` / `Arrow Right` | Rotate right |
| `Space` | Emergency stop |

The application should also provide on-screen controls. Releasing a movement key should stop the corresponding movement. Emergency stop must override active movement commands.

## Simulation and sensor interpretation

### Thermal panel

The simulated IR view derives its heat pattern from the same world used by the arena. Fire zones should appear as high-heat regions, human markers as distinguishable warm regions, and ordinary floor as cooler background. Any displayed temperature is illustrative unless a real sensor calibration model is implemented.

### Ultrasonic mapping

The simulated ultrasonic sensor should rotate through a configurable angular range using a virtual servo. Range rays should originate from the rover's sensor position and stop at the first obstacle or boundary. The local map should be built from scan observations, not falsely presented as a physical measurement.

### Camera panel

The simulated camera view should be generated from the environment and follow rover position and heading. It must not access the user's webcam or imply a physical Pi Camera is connected.

### Human and fire events

Peach blocks are simulated human-presence markers. Yellow blocks are known fire zones. Events should be generated according to defined sensor/camera visibility or range conditions and should be deduplicated. Fall/posture analysis and YOLO integration are future modules unless a real model is integrated and tested.

## Technology stack

The exact framework, libraries, and versions must be documented from the actual repository after implementation. Do not assume this README's project description proves that a particular framework or package is installed.

See `TECH_STACK.md` for the verified stack and `ARCHITECTURE.md` for the implemented design, if those files are present.

## Getting started

The exact commands depend on the framework and package manager used by this repository. After inspecting the project, replace this section with verified commands.

Typical workflow:

1. Install the documented runtime (for example, a supported Node.js version if the project uses a JavaScript/TypeScript frontend).
2. Install dependencies using the repository's package manager and lockfile.
3. Start the development server using the script defined in `package.json` or the equivalent project configuration.
4. Open the local URL printed by the development server.
5. Start or reset the simulation and test the keyboard controls.

Do not copy generic commands blindly. Use the commands actually defined by the repository.

## Suggested verification checklist

- [ ] Application starts using documented commands.
- [ ] Arena and all tile types render.
- [ ] Random generation avoids invalid overlaps.
- [ ] Rover moves with WASD and arrow keys.
- [ ] Key release stops movement.
- [ ] Space activates emergency stop.
- [ ] Black obstacles block the full rover footprint.
- [ ] Platform boundaries block movement.
- [ ] Yellow fire tiles remain traversable.
- [ ] Peach markers can trigger human-presence events.
- [ ] Camera follows the rover and displays the same world.
- [ ] Thermal visualization corresponds to world objects.
- [ ] Servo angle sweeps and ultrasonic rays respect obstacles.
- [ ] Local map updates from scan observations.
- [ ] Alerts and event history update without duplicate spam.
- [ ] Reset restores a valid initial state.
- [ ] Responsive layout remains usable.
- [ ] Build, lint, and tests pass.

## Safety and limitations

- This is a controlled simulation and demonstration tool, not a certified fire-response system.
- Do not test a prototype in a real fire or hazardous environment.
- Simulated temperature, range, battery, speed, and camera data are not real sensor measurements.
- Human-marker detection is not equivalent to validated human recognition or fall detection.
- A physical rover requires electrical, mechanical, thermal, battery, and communications safety validation.
- A real Raspberry Pi 5 integration requires sensor drivers, motor-control interfaces, a communication protocol, authentication, command validation, loss-of-connection handling, and an independently tested emergency-stop mechanism.
- Never expose unauthenticated motor-control endpoints to the public internet.

## Future hardware integration

The software should separate simulation data sources from hardware adapters. Future adapters may connect:

- Raspberry Pi Camera stream.
- IR sensor readings.
- Ultrasonic distance samples.
- Servo angle feedback/commands.
- Motor driver commands and telemetry.
- Battery monitoring circuitry.

Hardware mode must remain clearly marked unavailable until the Raspberry Pi service and physical components are connected and tested.

## Project presentation alignment

The base presentation describes:
- The problem of surveying hazardous, smoke-filled environments.
- A remotely operated rover to survey areas and relay information.
- Camera and IR data acquisition.
- Raspberry Pi-based processing.
- Human detection and possible fall/posture analysis.
- A centralized monitoring dashboard.
- Future assembly, camera integration, wireless communication, and system testing.

The digital twin is intended to support controlled software development and demonstration of these project goals while physical assembly is pending.
