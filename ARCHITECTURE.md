# Architecture — Fire Recon Digital Twin

## Purpose

Describe the intended architecture for a browser-based digital twin of the Fire Reconnaissance and Survey Rover. Update this document to match the actual implementation after the code is built.

## High-level data flow

```text
                +-----------------------------+
                |      Dashboard UI           |
                | Arena / Camera / Thermal     |
                | Ultrasonic / Controls       |
                | Alerts / Telemetry          |
                +--------------+--------------+
                               |
                               v
                +-----------------------------+
                |     Simulation Controller   |
                | Shared world state + tick   |
                +--------------+--------------+
                               |
             +-----------------+-----------------+
             |                 |                 |
             v                 v                 v
      Rover Dynamics      Sensor Simulator   Event Manager
      Movement            IR / thermal       Fire events
      Heading             Ultrasonic          Human events
      Collision           Servo scan          Event history
             |                 |                 |
             +-----------------+-----------------+
                               |
                               v
                     Shared World Model
                               |
                               v
                 Rendered dashboard projections

Future:
Simulation Data Source <---- adapter boundary ----> Raspberry Pi 5 service
```

## Core modules

1. **World model** — platform bounds, floor, fire zones, obstacles, human markers, rover pose, and scenario seed.
2. **Rover dynamics** — movement commands, heading, speed, and time-step updates.
3. **Collision system** — rover footprint against obstacles and platform boundaries.
4. **Thermal simulator** — derives illustrative heat values from world objects.
5. **Ultrasonic simulator** — servo sweep, ray casting, range samples, and local map observations.
6. **Camera simulator** — renders a forward-facing view from rover pose.
7. **Event manager** — deduplicated fire/human/range events and event history.
8. **Dashboard UI** — visualizes the shared world and provides operator controls.
9. **Data-source adapter** — separates simulated data from future physical hardware data.

## Consistency requirement

All views must derive from one coherent world state. Do not independently randomize arena objects, camera objects, thermal hotspots, or ultrasonic obstacles. The camera, thermal view, sensor rays, alerts, and telemetry must agree about object positions and rover pose.

## Hardware boundary

Define typed interfaces for rover telemetry, motor commands, camera status/frames, thermal samples, ultrasonic samples, servo angle, and events. The simulation adapter is the only active data source in the initial milestone. A future Raspberry Pi adapter may implement the same interfaces.

Hardware mode is not operational merely because an interface exists. It requires a Raspberry Pi service, sensor and motor drivers, communication protocol, authentication, command limits, communication-loss handling, and independent emergency-stop validation.
