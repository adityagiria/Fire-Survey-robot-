# Technology Stack — Fire Recon Digital Twin

This file must describe the **actual installed stack**, not a proposed or imagined one.

## Record after repository inspection

| Layer | Actual technology | Version | Purpose |
|---|---|---|---|
| Frontend framework | To be filled from repository | — | Dashboard UI |
| Language | To be filled from repository | — | Application logic |
| Rendering | To be filled from repository | — | 2D simulation |
| Styling | To be filled from repository | — | Responsive command-centre UI |
| State management | To be filled from repository | — | Shared world state |
| Testing | To be filled from repository | — | Simulation and UI verification |
| Build tooling | To be filled from repository | — | Development/build |

## Selection principles

- Prefer the repository's existing viable stack.
- If the repository is empty, use a maintainable TypeScript web stack.
- Prefer a lightweight 2D rendering approach appropriate to the simulation.
- Avoid unnecessary backend services for the first local simulation milestone.
- Keep simulation logic independent of UI rendering.
- Keep hardware communication behind a replaceable adapter.
- Record exact versions from the lockfile/package metadata.
- Remove rows for tools that are not actually used.

## Runtime and commands

Document the verified runtime version, package manager, install command, development command, build command, lint command, and test command after running them successfully.
