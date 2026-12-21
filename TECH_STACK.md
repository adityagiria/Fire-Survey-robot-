# Technology Stack — Fire Recon Digital Twin

The versions below are declared by `package.json`; npm resolves compatible patch versions when installing. The project uses the pre-existing lightweight frontend stack.

| Layer | Technology | Declared version | Use |
|---|---|---:|---|
| UI | React / React DOM | 18.3.1 | Dashboard components and state |
| Language | TypeScript | 5.6.3 | UI and simulation model |
| 3D scene | Three.js | declared in `package.json` | WebGL arena, lighting, shadows, rover/object models, orbit camera |
| Canvas | Browser Canvas 2D API | Browser provided | Thermal grid and ultrasonic map overlays |
| Styling | CSS | Browser provided | Responsive dark operations console |
| Icons | lucide-react | 0.468.0 | Dashboard iconography |
| Phone video | PeerJS (WebRTC) | ^1.5.5 | Peer-to-peer phone camera stream; uses the public PeerJS broker for signaling |
| QR codes | qrcode | ^1.5.4 | Draws the pairing QR code in the browser |
| Dev server/build | Vite + React plugin | 6.4.6 / 4.7.0 | Local development and optimized static build |
| 3D types | @types/three | package development dependency | TypeScript declarations for Three.js |
| Tests | Node.js built-in assertions + TypeScript compiler API | Node.js 20 / TypeScript ~5.6.3 | Core simulation model checks in `scripts/test-model.mjs` |
| Lint | Not configured | — | No lint script or linter dependency |

## Runtime and commands

Verified with Node.js 20.20.2 and npm 10.8.2. `package-lock.json` records the resolved dependency tree.

```sh
npm install
npm run dev
npm run build
npm run preview
```

The project has no backend or database. Phone pairing calls the public PeerJS broker (`0.peerjs.com`) and Google's public STUN server to connect two browsers; video is peer-to-peer. The optional build-time variable `VITE_PHONE_BASE` overrides the site the QR code points to.
