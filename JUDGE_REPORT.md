# Independent Technical Review — Fire Recon Rover

## 1. Executive verdict

- **Overall status: NEEDS MINOR WORK.** The app builds and its model checks pass. Code and documentation cover the requested digital-twin scope, including traversable fire/person markers, wall collision, simulated sensors, and explicit statements that hardware is not connected. No P0 defect was confirmed by the model checks or static review.
- The most material confirmed mismatch is that camera, thermal, and marker alerts do not account for intervening walls, so they can represent hidden objects as sensed. The prescribed browser interaction run could not be completed: the CUA browser host was unavailable. Runtime input and visual behavior therefore remain unverified.
- This is a software demo only. Nothing in this review establishes hardware readiness.

## 2. Requirement scorecard

| Requirement | Status | Evidence | Required correction |
|---|---|---|---|
| Main square environment; white floor | PASS | `src/sim/model.ts:10`; arena canvas paints a 1000-unit square at `src/ui/App.tsx:23`. | None. |
| Yellow traversable fire zones | PARTIAL | Fire is traversable (`collides`, model test), but arena uses orange `#f2a23d` at `src/ui/App.tsx:23`, not the specified yellow. | Use a clearly yellow fire fill, preserving contrast and legend consistency. |
| Black non-traversable obstacles | PASS | Walls are dark; `collides` checks rover circle against wall rectangles in `src/sim/model.ts:29-35`. Unit check passes. | Add movement-level collision regression checks, including corner and high-speed cases. |
| Peach human markers | PASS | Person marker fill `#e7aa98`, `src/ui/App.tsx:23`; model type and scenario include people. | Keep labels limited to simulated presence. |
| Random valid scenarios | PARTIAL | Seeded bounded generator, non-overlap and spawn checks in `src/sim/model.ts:13-27`; test exercises one seed only. | Test a broad deterministic seed set for count, bounds, spacing, and clear spawn; define behavior if placement attempts exhaust. |
| Rover heading and pose | PASS | Pose and heading rendered in arena and telemetry (`src/ui/App.tsx:23,32`). | None. |
| WASD/arrows and key down/up | PARTIAL | Window handlers at `src/ui/App.tsx:21`; no browser interaction test was possible. | Verify simultaneous/conflicting inputs and release behavior in browser. |
| Emergency stop | PARTIAL | `emergency` clears keys and sets stop (`src/ui/App.tsx:19`); no runtime test. Keydowns are still accepted while stopped. | Ignore/clear drive input while stopped and verify no motion on release-stop until a fresh input. |
| On-screen directional controls | PARTIAL | Pointer handlers at `src/ui/App.tsx:32`; not runtime tested. | Test pointer cancellation, leaving the button, touch, and simultaneous pointers. |
| Thermal view, relative heat, simulated label | PARTIAL | Relative heat grid and label in `src/ui/App.tsx:24`; `thermalAt` in `src/sim/model.ts:59-67`. Current projection ignores walls, so hidden heat sources can appear. | Share occlusion-aware visibility with camera and alerts; test hot/warm/cool and occlusion. |
| Simulated camera follows rover | PARTIAL | Forward projection uses pose/heading in `src/ui/App.tsx:25-26`; not runtime tested. It draws through walls and has no occlusion. | Stop drawing objects hidden behind walls; confirm heading/position response in browser. |
| Ultrasonic scan and servo sweep | PARTIAL | ±58-degree animated servo and analytic ray at `src/ui/App.tsx:22`, `src/sim/model.ts:37-53`; model ray checks pass. Not runtime tested. | Exercise scan direction, timing, pose alignment, wall hits, and boundary hits in browser. |
| Local observed map | PARTIAL | Scan hit points accumulate in `points`; map also deliberately plots all fire/person world markers (`src/ui/App.tsx:27`). | Retain clear distinction between observed returns and world-context markers; avoid implying complete occupancy knowledge. |
| Position, heading, speed, motor status, battery | PASS | Simulated telemetry panel at `src/ui/App.tsx:32`; labels/README identify estimates. | None for demo; hardware telemetry remains future work. |
| Fire/human alerts and event history | PARTIAL | Range/FOV checks and dedup at `src/ui/App.tsx:22`; labels are appropriately “fire-zone” and “human presence marker.” Occlusion is missing. | Apply line-of-sight to alerts and test one event per marker per scenario. |
| Reset, pause, regenerate | PARTIAL | Handlers and controls at `src/ui/App.tsx:20,30`; reset clears scan points/dedup but leaves prior event history. Not runtime tested. | Make reset/event-history semantics explicit and ensure old scenario alerts cannot be mistaken for current scenario. |
| Responsive dashboard and usability | PARTIAL | Breakpoints in `src/ui/styles.css:3-5`; no browser/viewport test. Canvases are not redrawn on resize. | Test target desktop/mobile widths and redraw canvases after size changes. |
| Clear simulation labels and truthfulness | PASS | Simulated camera/thermal/map/telemetry labels; README and footer disclaim hardware and sensor values. | Keep these labels in all future modes. |
| Documentation and run instructions | PASS | `README.md`, `ARCHITECTURE.md`, `TECH_STACK.md`; build and model-test commands verified below. | Add a documented browser/manual smoke checklist and clarify reset event-history behavior. |
| Hardware adapter boundary | PARTIAL | Types exist in `src/sim/model.ts:4-9`; no interface/adapter implementation. `ARCHITECTURE.md:33-37` calls them initial contracts and correctly describes hardware as future work. | Before hardware mode, define and test an actual data-source/command interface plus safety controls; do not label current types as an operational adapter. |

## 3. Critical defects (P0/P1)

**No confirmed P0 or P1 defects.** The app built successfully and the existing tests confirm baseline collision and ray behavior. Browser-level safety/input claims remain unverified because the browser host was unavailable; that is a test limitation, not evidence of a defect.

## 4. Medium and low priority improvements (P2/P3)

### Simulation and event logic

- **P2 — E-stop can queue drive input while engaged.** `src/ui/App.tsx:21` adds movement keys without checking `estop`; the simulation loop suppresses movement only while stopped. A movement key pressed during E-stop can remain in `keys`, and clicking “Release Stop” at `src/ui/App.tsx:32` clears the stop without clearing that newly queued key. Expected behavior: input made while stopped should not cause motion on release; require a fresh post-release press. Correction: gate movement keydown on stop state and clear held keys when releasing stop. Reproduction: engage stop, press and hold W, click Release Stop while W remains down; observe whether rover moves immediately. Acceptance: no movement until a new movement keydown after release. **Not browser-verified.**
- **P2 — Reset preserves prior scenario events.** `reset` clears marker deduplication and scan points but does not clear or mark `events` (`src/ui/App.tsx:20`). After “New scenario”, event history may contain detections and warnings from the previous world alongside new ones. Correction: clear scenario-specific events on regeneration (retain/add a system event), or tag/display event scenario IDs. Decide and document whether “Reset rover” also clears history. Reproduction: trigger an event, click New scenario, inspect event history. **Not browser-verified.**
- **P2 — Scenario placement tests cover only one seed.** `scripts/test-model.mjs:9-16` checks one deterministic world. The generator is bounded (`src/sim/model.ts:18-24`) and silently returns fewer objects if attempts exhaust. Correction: loop over a large fixed seed set, assert expected counts, valid bounds, no overlap, and clear spawn; make exhausted placement explicit or retry/fail clearly.

### Sensors and world consistency

- **P2 — Camera and thermal projections see through walls.** Camera projection at `src/ui/App.tsx:25-26` selects objects by distance and angle only. `thermalAt` at `src/sim/model.ts:59-67` also uses range and angle only; the heat-grid loop at `src/ui/App.tsx:24` checks proximity without any occlusion. A wall between rover and fire/person does not hide the object from these views. Marker alerts share the same non-occluding `visible` predicate (`src/ui/App.tsx:22`, `src/sim/model.ts:55-57`). This weakens visual/sensor plausibility and can generate a fire/human event for a hidden target. Correction: add a shared segment/visibility test against wall rectangles and use it consistently for camera objects, thermal sources/cells, and marker alerts; add tests for blocked and unblocked rays. Reproduction: construct/place a wall between rover and a fire/person within range and forward angle; compare arena, camera, thermal, and event list. **Static code defect confirmed; runtime reproduction unavailable.**
- **P2 — Arena fire color does not meet the exact yellow rule.** `src/ui/App.tsx:23` uses orange `#f2a23d`. Correction: use a visibly yellow color (with a distinct symbol/label for accessibility) and align the legend. **Confirmed by source inspection.**
- **P3 — Canvas backing sizes are not refreshed when the viewport changes.** Arena, camera, thermal, and map canvas dimensions are assigned only in effects tied to simulation state (`src/ui/App.tsx:23-27`); there is no resize observer/listener. CSS resizes the elements, but the bitmap can be stretched and blurry after a viewport change. Correction: observe each canvas container with `ResizeObserver`, resize its backing store, and redraw at device-pixel ratio. **Static code finding; visual effect not browser-tested.**
- **P3 — Map is a hit-point plot, not an occupancy map.** This is accurately described as “LOCAL MAP · RAYS HIT WALLS / BOUNDARY” and README explains that colored markers are world context. Keep the distinction explicit; do not describe the current map as a learned occupancy map. No code change required unless wording elsewhere changes.

### Dashboard, architecture, and documentation

- **P3 — UI browser checks remain outstanding.** Test pointer release/cancel, keyboard controls, pause/resume, reset/regeneration, zoom, scan pause, and responsive layout in an actual browser before demo acceptance. These cannot be inferred from successful compilation.
- **P3 — Hardware contracts are types only.** `Pose`, `MotorCommand`, `RoverTelemetry`, `CameraStatus`, `ThermalSample`, and `UltrasonicSample` are useful vocabulary, but there is no adapter boundary or validation layer. This is acceptable for this simulation milestone and is correctly disclosed in `ARCHITECTURE.md`; do not claim hardware readiness.

## 5. Worker execution plan

- [ ] `TASK-01` — Prevent queued movement on E-stop release
  - Files/components: `src/ui/App.tsx` keyboard handler, stop/release control.
  - Change required: Ignore drive keydowns while stopped; clear held input when stopping and when releasing stop. Preserve the requirement for a fresh key press after release.
  - Acceptance criteria: Pressing/holding movement keys while stopped never moves the rover after release; a new keydown moves it; repeated Space does not create duplicate stop actions.
  - Tests to run: Add an input-state unit test if the logic is extracted; manually test keyboard and on-screen controls in browser.
- [ ] `TASK-02` — Make visibility respect wall occlusion
  - Files/components: `src/sim/model.ts`, `src/ui/App.tsx` camera/thermal/alert projections, `scripts/test-model.mjs`.
  - Change required: Add a shared occlusion predicate for target line-of-sight through wall rectangles; apply it to camera objects, thermal sources/grid, and fire/person alerts.
  - Acceptance criteria: A target in range/FOV behind a wall is absent from the camera/thermal detection and emits no event; an otherwise identical unobstructed target is visible and can emit one event.
  - Tests to run: `npm test`; browser scenario checks for blocked/unblocked targets.
- [ ] `TASK-03` — Match the fire marker color requirement
  - Files/components: `src/ui/App.tsx` arena rendering and `src/ui/styles.css` legend if needed.
  - Change required: Replace orange fire fill with a clearly yellow fill and ensure text/symbol contrast remains legible.
  - Acceptance criteria: Fire blocks are clearly yellow and still distinguishable from floor, people, and walls.
  - Tests to run: `npm run build`; visual browser check.
- [ ] `TASK-04` — Define scenario event history semantics
  - Files/components: `src/ui/App.tsx` `reset`, `README.md` reset documentation.
  - Change required: Prevent events from an old scenario appearing current after regeneration; explicitly decide/document whether rover-only reset clears events.
  - Acceptance criteria: After generating a new scenario, event history contains no unmarked detections from the old scenario.
  - Tests to run: Browser test after triggering an event and regenerating.
- [ ] `TASK-05` — Expand scenario generator regression coverage
  - Files/components: `scripts/test-model.mjs`, optionally `src/sim/model.ts` placement failure behavior.
  - Change required: Test a fixed seed set for counts, bounds, spacing, and spawn clearance; make placement exhaustion visible instead of silently returning an incomplete scenario.
  - Acceptance criteria: All supported seeds return a valid documented object count, or fail with a clear, tested error.
  - Tests to run: `npm test`.
- [ ] `TASK-06` — Redraw canvases at responsive sizes
  - Files/components: `src/ui/App.tsx` canvas lifecycle; optionally `src/ui/styles.css`.
  - Change required: Resize backing stores and redraw on element-size/DPR changes.
  - Acceptance criteria: Resizing desktop/mobile viewport preserves clear, correctly proportioned arena and sensor canvases.
  - Tests to run: `npm run build`; browser checks at narrow and desktop widths.
- [ ] `TASK-07` — Complete interactive demo smoke test
  - Files/components: Runtime application and `README.md` verification section.
  - Change required: Verify drive/release, conflicting keys, boundary/wall collision, fire traversal, E-stop, pause/resume, reset/regeneration, scan pause, zoom, and narrow viewport; document the smoke checklist and actual results.
  - Acceptance criteria: Each behavior has an observed result, with no stuck movement, impossible wall crossing, stale cross-scenario alerts, or unusable narrow layout.
  - Tests to run: `npm test`, `npm run build`, manual browser smoke test.

## 6. Test results

| Command/test | Result |
|---|---|
| `npm test` | **PASS** — output: `Simulation model checks passed.` Checks one fixed seed, object spacing and spawn clearance, circle-vs-wall collision, fire traversal, platform edge, ray hit/range cap, forward visibility, and a thermal fire source. |
| `npm run build` | **PASS** — TypeScript project build and Vite production bundle completed; Vite reported 1,578 modules transformed. |
| `npm run dev -- --host 0.0.0.0` | **FAIL to start in sandbox** — `listen EPERM`; this is an environment permission limitation. |
| `npm run dev -- --host 127.0.0.1` (sandbox) | **FAIL to start in sandbox** — same `listen EPERM`. |
| `npm run dev -- --host 127.0.0.1` (escalated) | **PASS to launch** — Vite started at `http://127.0.0.1:5175/` after ports 5173 and 5174 were occupied. |
| Browser open / manual interactions | **NOT TESTED** — CUA returned “The browser access host is unavailable.” No keyboard, pointer, visual, or responsive behavior is claimed as tested. |
| `npm install`, lint | **NOT RUN** — dependencies were already present; no lint script is configured. |

## 7. Architecture review

The core world model is reasonably coherent for a small demo: `Thing[]` is shared, rover pose drives rendering and sensing, collision and ray casting live in `src/sim/model.ts`, and browser-only hardware simulation is clearly identified. Seeded scenarios and a bounded scan hit list are sensible foundations. Separation is limited: the large `App` component owns input, simulation timing, event logic, and all canvas rendering, which makes interaction behavior harder to isolate and test. The current model `visible` predicate means range/FOV visibility, not optical line-of-sight; the camera, thermal grid, and alerts therefore disagree with a physically occluded world.

There is no real hardware-adapter boundary yet. Types in `src/sim/model.ts` are data shapes, not validated interfaces or implementations. `ARCHITECTURE.md` accurately describes this as future work and calls out authentication, command limits, loss handling, and an independent E-stop. Keep simulation mode independently runnable and do not call this hardware-ready until a Pi service, protocol, adapters, safety behavior, and physical testing exist.

## 8. Final mentor guidance

1. Define visibility once, including wall occlusion, and have every sensor/event consumer use the same rule. A shared world is only consistent when its derived views agree about what is blocked.
2. Treat stop and input state as one safety-relevant state machine. Clear stale commands at stop boundaries and test the exact transition from stopped to enabled, not just the stopped frame.
3. Test the model across many deterministic worlds and test the UI in a browser. A passing pure-model test and TypeScript build do not verify key release, pointer cancellation, responsive canvas redraw, or interaction timing.

## 9. Re-review gate

- `npm test` passes with wall-occlusion, E-stop-state, and multi-seed scenario coverage.
- `npm run build` passes after fixes.
- Browser evidence confirms key and pointer release, simultaneous/conflicting inputs, E-stop and release, pause/resume, reset, new scenario, wall collision, boundaries, fire traversal, zoom, scan pause, and narrow viewport behavior.
- Camera, thermal and marker alerts consistently hide/ignore targets occluded by walls; arena fire blocks are visibly yellow.
- New-scenario event history cannot mix old detections into the active scenario without a clear scenario/time marker.
- Documentation matches observed behavior and continues to describe all readings as simulated. No hardware-readiness claim is made without real integration evidence.

## 10. Worker correction summary (2026-12-10)

The original independent findings and execution plan above are preserved. The review found no confirmed P0/P1 defects, so the corrections below address the reported P2/P3 items in priority order.

- **E-stop input gating:** Keyboard drive keydown is ignored while E-stop is engaged. Releasing stop clears held inputs, including on-screen controls; a fresh input is needed to move. Focus loss still clears keyboard input.
- **Shared wall occlusion:** Added `hasLineOfSight` using the world wall ray intersection. Fire/person alert visibility, thermal sampling and thermal grid cells, and camera objects now respect intervening walls. Camera object checks exclude the object itself from blockers. Ultrasonic ray casting is unchanged.
- **Scenario history:** Generating a new scenario clears prior scenario events and writes a new system event. Rover-only reset retains history and adds an explicit reset event. Marker deduplication and scan observations reset in both cases.
- **Scenario coverage and placement exhaustion:** The fixed-seed model test now checks 500 seeds for full object counts, bounds, spawn clearance, and non-overlap. `makeScenario` throws a descriptive error if its bounded placement attempts cannot fill the scenario.
- **Fire marker color:** Arena block and legend colors changed to visibly yellow (`#f2d43d`); the existing fire symbol remains.
- **Canvas resize:** A `ResizeObserver` and window resize handler trigger redraws for all four canvases at their current CSS dimensions and device pixel ratio.
- **Documentation:** README now states reset/history behavior, fresh-input stop behavior, and expanded test coverage. No occupancy-map or hardware-readiness claims were added.

### Verification performed

- `npm test` — **PASS**. Includes 500 seeded-world checks, wall visibility and thermal occlusion assertions, collision, boundary, traversal, and ray checks.
- `npm run build` — **PASS**. TypeScript project build and Vite production bundle completed.
- Browser keyboard, pointer, visual-color, and responsive-resize smoke checks — **NOT RUN**. The earlier report records that the CUA browser host was unavailable; these interaction and visual behaviors therefore remain unverified in a browser.
