# PROMPT 1 — WORKER AGENT
## Fire Reconnaissance and Survey Rover: Build the Digital Twin Dashboard

You are the **Worker / Lead Full-Stack Robotics Simulation Engineer** working inside the existing Antigravity IDE repository. Your job is to inspect the repository, plan, implement, test, and document a complete browser-based digital twin for the Fire Reconnaissance and Survey Rover.

You are expected to modify the actual project files, not merely describe what should be done.

---

## 1. Project context

The project is a community project titled **Fire Reconnaissance and Survey Rover** from the Department of Robotics and Artificial Intelligence, Dayananda Sagar College of Engineering.

The physical rover is intended to use:
- Raspberry Pi 5 as the main computing/controller platform.
- IR sensors for thermal sensing / heat-map generation.
- Raspberry Pi camera module (Pi Cam) for visual monitoring.
- Ultrasonic distance sensor(s) for range sensing and mapping.
- A servo motor to rotate the ultrasonic sensor and scan different directions.
- Motor driver(s) to drive the rover motors.
- Lithium-polymer battery.
- Metal chassis.

The physical hardware is not currently available for testing. Therefore, implement a **software simulation / digital twin** that can be operated from a web dashboard in a controlled, top-down 2D environment.

Use the attached base presentation as project context. Its objectives include remote surveying, camera and IR data acquisition, Raspberry Pi-based processing, human presence identification, possible fall/posture analysis, and centralized monitoring. It also discusses a wheel-belt rover concept, YOLO human detection, and posture analysis. Do not claim these optional AI capabilities are implemented unless you actually implement and test them. Keep future integration points clearly labelled.

Where the presentation and this prompt differ, follow the user's latest hardware description and the explicit simulation rules below. Do not invent hardware specifications, sensor models, measured performance, or completed features.

## 2. First actions — inspect before coding

1. Inspect the entire existing repository and identify its framework, package manager, scripts, architecture, and current implementation.
2. Read existing README, architecture documents, environment files, and tests.
3. Preserve useful existing code. Do not overwrite or restructure working files unnecessarily.
4. Identify missing features and make a concise implementation plan.
5. If a feature already exists and works, verify it rather than duplicating it.
6. Do not ask the user to supply hardware data just to make the simulation work. Use documented, clearly configurable simulation defaults.
7. Do not claim tests passed unless you ran them.

## 3. Main product

Build a polished, responsive web application named:

**FIRE RECON — Fire Reconnaissance Rover Control System**

The interface should look like a professional robotics command-and-control station, not a generic admin template. Use a restrained dark operations-console visual style, clear typography, strong visual hierarchy, readable status indicators, and responsive layouts.

The dashboard must have these main areas:

1. Main simulation / navigation arena.
2. Simulated camera feed.
3. Thermal imaging panel.
4. Ultrasonic scanning and map panel.
5. Keyboard control and rover status.
6. Alerts and event log.

A user must be able to operate the rover entirely in the browser without a physical Raspberry Pi.

## 4. Simulation arena — exact rules

Create a top-down 2D square survey platform. Use a canvas, SVG, or another suitable rendering approach. It must be interactive and visually clear.

### Environment tiles

- **White floor:** traversable survey platform.
- **Yellow blocks:** fire zones. The rover is allowed to drive through them. They must be identified as fire/hazard zones and contribute to simulated thermal readings and alerts.
- **Black blocks:** solid obstacles. The rover must not be able to enter or pass through them.
- **Peach-coloured blocks:** human-presence markers. These represent people in the controlled simulation. They are not obstacles unless a future setting explicitly makes them so.
- **Rover:** clearly visible, with a body, heading/orientation, front direction, and sensor direction.

Randomly place obstacles, fire blocks, and human markers when a new scenario is generated. Random generation must be bounded, reproducible with an optional seed, and must never place an object on top of the rover's starting location or overlap objects in an invalid way. Provide a regenerate/reset scenario control. Keep the platform boundaries solid.

### Physics and movement

- Use a configurable rover footprint and movement speed.
- Support forward, reverse, rotate left, rotate right, and stop.
- Use continuous or grid-based movement, but make the movement smooth and predictable.
- Detect collision using the rover's footprint, not only its center point.
- Block collision with black obstacles and platform boundaries.
- Yellow fire tiles are traversable; crossing them must not stop the rover.
- Peach human markers must be detectable and reported when in sensor range or camera view.
- Prevent diagonal movement from being faster than straight movement if diagonal control is supported.
- Show rover position (x/y or grid coordinates), heading, and speed.
- Include a clear emergency stop control.
- Stop movement when the browser window loses focus or when the user activates emergency stop, where practical.
- Do not allow keyboard shortcuts to interfere with typing in text inputs.

### Keyboard controls

Implement and display an always-visible control legend:
- `W` / `Arrow Up`: move forward.
- `S` / `Arrow Down`: reverse.
- `A` / `Arrow Left`: rotate left.
- `D` / `Arrow Right`: rotate right.
- `Space`: emergency stop.
- Optional: `Q` / `E` for lateral movement only if the chosen movement model supports it.

Support key-down and key-up events so the rover moves while a key is held and stops appropriately when released. Add on-screen directional controls for users who cannot use a keyboard. Controls must work consistently after focus changes.

## 5. Simulated sensors and visualization

The simulation must have one coherent world state. The arena, camera view, thermal panel, ultrasonic sensor, alerts, and telemetry must all derive from the same world state. Do not create unrelated random values in each panel.

### A. Thermal imaging — simulated IR

Create a thermal view that represents the sensor's field of view or a simplified sensor grid.

- Fire tiles should appear as high-temperature regions.
- Human markers may appear as warm regions, with a distinguishable but plausible lower/alternate range.
- Normal floor should appear cooler.
- Use a readable thermal colour scale and a legend.
- Show a simulated temperature value or relative heat intensity at the sensor target.
- Update as the rover moves and the environment changes.
- Clearly label the panel **SIMULATED IR / THERMAL DATA**.
- Do not imply that the simulation is a calibrated physical temperature measurement.
- If exact sensor resolution or model is unknown, use a configurable illustrative sensor grid and document that assumption.

### B. Ultrasonic mapping and servo scan

Simulate an ultrasonic distance sensor mounted on a rotating servo.

- Model a forward-facing range sensor with a configurable scan angle, range, and angular step.
- Sweep the servo from left to right and back, or use a clearly defined scan cycle.
- Display the current servo angle and measured range.
- Cast rays against the same obstacles and boundaries used by the arena.
- Show detected surfaces and distances.
- Build a simple local occupancy map or radar-style scan visualization.
- Update the map as the rover moves.
- Distinguish known/free/unknown areas if an occupancy-grid approach is used.
- Do not make the ultrasonic sensor detect objects through black obstacles.
- Human and fire detection must not be falsely attributed to the ultrasonic sensor; use appropriate simulated IR/camera channels.
- Label all readings **SIMULATED ULTRASONIC DATA**.

### C. Camera feed — simulated

There is no physical Pi Cam connected. Do not display a fake live webcam or access the user's webcam.

Create a simulated camera viewport derived from the environment:
- Show a forward-facing perspective or camera-like crop of the same 2D environment.
- The view must follow the rover's position and heading.
- Include visible fire blocks, obstacles, and human markers when they are within the camera field of view.
- Add a camera overlay with heading, simulated timestamp/frame indicator, and connection state.
- Optional: use a lightweight perspective renderer, but keep it synchronized with the arena.
- Label it **SIMULATED CAMERA FEED**.
- Architect the camera module so a real Pi Camera stream can replace the simulator later.

### D. Human presence and casualty workflow

- Peach blocks represent human markers in this simulation.
- When a person is within a configurable camera or sensor detection range, create a human-presence event.
- Show the marker's location and detection status in the dashboard.
- Avoid duplicate alerts every frame; use event deduplication and re-alert only when appropriate.
- If you implement a lying/fall state, make it an explicitly simulated scenario attribute and label it as simulated. Do not infer unconsciousness from a peach block alone.
- The presentation proposes YOLO-based human detection and posture/fall analysis. Keep an integration interface or clearly marked future module for those models, but do not claim the simulation's colour marker detection is a real AI model.

### E. Fire detection

- Yellow blocks are known fire zones in the simulation.
- Trigger a fire-zone alert when the rover's simulated thermal sensor or camera field detects one.
- Show the zone location and relative severity/intensity.
- Crossing a fire tile is allowed.
- Do not make fire zones behave like solid obstacles.

## 6. Dashboard layout and required widgets

Create a useful desktop command-centre layout, adapting gracefully to tablet and mobile widths.

Required components:
- Header: project name, simulation mode badge, connection state, current scenario.
- Main arena: largest panel, with zoom/reset/regenerate controls if appropriate.
- Camera panel: simulated camera feed.
- Thermal panel: heat map, legend, current reading.
- Ultrasonic panel: servo angle, distance, scan sweep, local map/radar.
- Control panel: keyboard legend, on-screen controls, emergency stop.
- Telemetry: position, heading, speed, battery estimate, motor state, sensor states.
- Alerts: fire detected, human detected, obstacle/range warning, communication status.
- Event history: timestamp, event type, location, short description.
- Simulation controls: start/pause, reset, regenerate environment, simulation speed if useful.

All status indicators must reflect actual application state. Do not use decorative fake values that never change.

## 7. Battery and motor telemetry

Because the hardware is not connected:
- Provide a simulated battery level and clearly label it as estimated/simulated.
- Use a configurable drain model while moving and a slower idle drain, if implemented.
- Provide motor state and commanded direction/speed based on actual control state.
- Do not pretend to measure real voltage, current, RPM, or motor temperature.
- Make the simulation reset restore the configured starting battery level.

## 8. Architecture and code quality

Use the repository's existing stack if it is viable. If starting from an empty repository, choose a maintainable TypeScript-based web stack appropriate for a browser simulation. Prefer a clean separation between:

- UI components.
- Simulation world/state.
- Rover movement and collision.
- Sensor simulation.
- Camera renderer.
- Thermal renderer.
- Ultrasonic ray casting / mapping.
- Keyboard and on-screen controls.
- Event/alert manager.
- Future hardware adapter interfaces.

Do not introduce a backend, database, cloud service, or complex framework unless there is a concrete need. The first version should run locally and be easy to demonstrate.

Important engineering requirements:
- Use a single source of truth for simulation state.
- Keep rendering separate from simulation calculations.
- Use predictable update loops and clean up animation/event listeners.
- Avoid stale state and duplicated timers.
- Validate user-configurable settings.
- Make the simulation deterministic when a seed is supplied.
- Keep components modular and readable.
- Handle errors and empty states.
- Avoid excessive dependencies.
- Use accessible labels and sufficient contrast.
- Ensure no controls are inert.
- Add comments for non-obvious simulation math.
- Do not commit secrets or real credentials.

## 9. Hardware-ready design

Create an abstraction boundary so the dashboard can later switch between:
1. **Simulation mode** — browser-generated rover and sensor data.
2. **Hardware mode (future)** — data and commands from a Raspberry Pi 5.

Define clear interfaces or types for:
- Rover telemetry.
- Motor commands.
- Camera frames/stream status.
- Thermal/IR readings.
- Ultrasonic scan samples.
- Servo angle.
- Alerts/events.

Do not claim hardware mode is operational. If you add a disabled hardware-mode selector, explain that a Raspberry Pi communication service and real sensor adapters are still required.

Do not directly expose a Raspberry Pi or unsafe motor-control endpoint to the public internet. Future hardware control should include authentication, validation, command limits, communication-loss handling, and an emergency-stop strategy.

## 10. Testing and acceptance criteria

Test the application and fix issues before reporting completion.

Minimum acceptance checklist:
- [ ] App starts using documented commands.
- [ ] Simulation arena renders correctly.
- [ ] Random environment generation creates valid, non-overlapping placements.
- [ ] Rover moves with WASD and arrow keys.
- [ ] Key release stops the corresponding movement.
- [ ] Space triggers emergency stop.
- [ ] Black obstacles block the rover footprint.
- [ ] Platform boundaries block the rover.
- [ ] Yellow fire blocks are traversable.
- [ ] Peach human markers remain visible and can trigger presence events.
- [ ] Camera viewport follows rover pose and shows the same world.
- [ ] Thermal panel is derived from the same world and labels simulated readings.
- [ ] Servo scan angle changes over time.
- [ ] Ultrasonic rays respect obstacles and generate a useful map.
- [ ] Alerts are deduplicated and event history updates.
- [ ] Reset returns the rover and simulation to a valid initial state.
- [ ] Responsive layout remains usable.
- [ ] No critical console errors or obvious runtime failures.

If browser automation is available, use it. Otherwise run available build, lint, and test commands and manually verify the key flows.

## 11. Documentation deliverables

Create or update:
- `README.md` — project overview, features, prerequisites, installation, run instructions, controls, simulation rules, limitations, troubleshooting, and future hardware integration.
- `ARCHITECTURE.md` — modules, data flow, simulation loop, sensor modelling, and hardware adapter boundary.
- `TECH_STACK.md` — actual libraries and versions used, with reasons. Do not list tools that are not installed.
- `.env.example` only if environment variables are genuinely required. Never put secrets in it.
- Tests for core simulation logic where practical.

Documentation must describe what is actually implemented, not what is merely planned.

## 12. Work process and final report

Work in small, verifiable phases:
1. Repository audit and plan.
2. Core world model and movement/collision.
3. Sensor simulation.
4. Dashboard UI and controls.
5. Alerts, telemetry, and event history.
6. Tests, polish, and documentation.

After implementation, provide a concise report with:
- What was built.
- Important files created/modified.
- Commands to install and run.
- Tests/build/lint commands actually executed and their results.
- Known limitations.
- What remains for real Raspberry Pi 5 integration.

Do not stop after writing a plan. Implement the project. If a feature cannot be completed, state exactly why and leave the project in the most functional state possible.
