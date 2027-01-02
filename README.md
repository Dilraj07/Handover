# Handover

**Real-time anchored visual guidance over live mobile video — built with zero cloud AI and privacy-first defaults.**

A **learner** opens a link on a phone, approves a remote **helper** via a single-use invite and pairing phrase, and points the rear camera at a flat, textured control panel. The learner captures an immutable, numbered still frame; the helper draws an arrow on that still; the learner's browser tracks the surface on-device (OpenCV.js WASM in a Web Worker) so the arrow stays attached over the live feed—and **immediately hides** if tracking is lost, ambiguous, or stale.

A mark can also follow small independent movements when the camera can see the same distinctive detail on the target and the reference surface still aligns. The live view hides a mark if its target becomes ambiguous or moves out of view.

---

## Status

| Milestone / Ticket | Status | Notes |
|---|---|---|
| **A0** Workspace & bootstrap | `verified` (local) | npm workspace, strict TS, ESLint, Vite, Wrangler dry-run, CI workflow, release check |
| **A3** Contracts v1 | `verified` (local) | Zod + 11 JSON Schemas, room/signaling/control decoders, `HVR1` binary codec (29 unit tests) |
| **A4** Rooms & signaling | `verified` (local) | Worker + SQLite `Room` Durable Object, cookies/CSRF, hibernating WS, R01–R05 verified |
| **A1** OpenCV.js WASM probe | `verified` (desktop) | Real Chrome 159 Web Worker probe (`715 ms` init, 8/8 exports, `0.135 px` error) + C01 geometry (1,000 round trips); real phone photo pair pending |
| **A2** Camera & WebRTC loopback | `verified` (desktop) | CaptureSource + PeerLink + 2-context Chrome 159 loopback (`640×480`, `guidance.v1` JSON+binary); real phone + HTTPS + TURN pending |
| **A5** RTC over real signaling | `verified` (desktop) | `SessionController` + `HttpRoomTransport` + pure session reducer; full Wrangler + SQLite DO + 2-context E2E (`HVR1`, reconnect `epoch 2→3`, teardown) |
| **A6** Still transfer & drawing | `verified` (core + UI) | `HVR1` transfer (C02/C03/C05), `guideReducer` (C04), Canvas 2D renderer, calm `SessionWorkspace` + `CornerSelector` + `ArrowCanvasEditor` |
| **A7** Live tracking worker | `verified` (desktop) | OpenCV.js planar tracker worker (`ORB` + mutual ratio + RANSAC + reverse-LK), `180 ms` watchdog, projected overlay, `V01–V05` (`0.064 px` shift / `0.363 px` rot error); real phone clips & 30-min run pending |
| **A8** A11y, privacy & readiness | `verified` (desktop) | Skip link, strict CSP (`0` violations), `U01` / `P01` browser audit, [docs/licenses.md](docs/licenses.md), [deploy/cloud/README.md](deploy/cloud/README.md); staging deploy, TURN relay & physical phones pending |
| **B1–B3** Tutorials (M2), Cloud library (M3), Ghost Hands (M4) | `unstarted` | Post-M1 |

> Live progress and exact verification logs live in [work/ledger.md](work/ledger.md).

The active learner camera stays on when switching tabs or windows. Pause camera and End help stop capture. After a pause, resuming requires an explicit action and a fresh still for guidance. On a shared still, the helper can add up to twelve colored arrows, circles, and numbered pins, undo the last mark, or clear the image. Either participant can enable and mute their own microphone after approval. The web build generates `/cv/opencv.js` with static JavaScript wrappers for the pinned vision engine. If the worker cannot load, still-image guidance remains available. M1 still needs an authorized HTTPS pilot on two physical devices, forced TURN, the held-out tracking corpus, the 30-minute device run, and manual accessibility and privacy checks. [Staging readiness checklist](deploy/cloud/README.md) · [M1 verification gates](docs/spec/12-tests.md)

---

## Architecture

- **Live video** shows the helper what is happening (peer-to-peer WebRTC; never relayed through signaling).
- **Immutable numbered still** (`HVR1` binary chunks over the `guidance.v1` data channel) defines what normalized `[0, 1]` coordinates mean for both peers.
- **On-device CV worker** (OpenCV.js WASM on the learner's phone) estimates where that reference plane is now.
- **Cloudflare Worker + SQLite Durable Object** (`apps/signal`) handles room admission, single-use invite redemption, pairing phrase confirmation, consent, expiry alarms, and transient WebRTC signaling.
- **Zero sample sessions & explicit consent:** no outbound media before approval, no default recording, no secrets or SDP/ICE logged or persisted.

---

## Repository Structure

```text
.
├── .github/workflows/ci.yml   # Locked install, checks, build, room & release verification
├── AGENTS.md                  # Engineering rules for coding agents
├── README.md                  # Project overview (this file)
├── apps/
│   ├── web/                   # React + Vite + strict TypeScript client
│   │   └── src/               # Home shell, passive capability check (+ routes/media/rtc/draw/cv/storage)
│   └── signal/                # Cloudflare Worker + SQLite-backed Room Durable Object
│       └── src/               # entry/ (HTTP/WS router), room/ (DO + crypto), limits/ (rate limits)
├── packages/
│   ├── contracts/             # Single source of truth: Zod schemas, HVR1 codec, 11 JSON Schemas
│   ├── geometry/              # Coordinate transform foundation (A1/A6)
│   └── session/               # Session lifecycle & status types (A4/A6)
├── scripts/
│   ├── test-rooms.mjs         # Real local Wrangler + DO integration tests (R01–R05)
│   ├── test-vision.mjs        # Chromium OpenCV.js WASM worker probe (A1)
│   ├── test-tracking.mjs      # Chromium planar tracking V01–V05 suite (A7)
│   ├── test-webrtc.mjs        # Two-context WebRTC loopback test (A2)
│   ├── test-e2e.mjs           # Full room-backed WebRTC E2E test (A5)
│   ├── test-a11y-privacy.mjs  # U01 accessibility, CSP & P01 storage audit (A8)
│   └── release-check.mjs      # Release dist manifest, SHA-256 checksums, secret/CDN/eval scan
├── assets/cv/                 # Pinned OpenCV.js WASM recipe & integrity hashes (A1)
├── services/library/          # Optional M3 Go + PostgreSQL tutorial library (B2)
├── deploy/                    # local/, cloud/, observability/ manifests
├── tests/                     # e2e/, vision/, fixtures/, load/, fault/
├── docs/
│   ├── spec/                  # Complete Handover specification (01–15)
│   ├── adr/                   # Architecture Decision Records & template
│   ├── runbooks/              # Incident cards & recovery drills
│   ├── reference/             # Combined single-file handbook
│   └── archive/               # Original Handover-Agent-Kit.zip
└── work/
    ├── ledger.md              # Ticket queue, status, and verification logs
    ├── environment.md         # Recorded local tool & browser versions
    └── evidence/              # Sanitized per-ticket verification summaries
```

---

## Quickstart

**Prerequisites:** Node `22.14.x` (see `.node-version`), npm `11+`.

```bash
npm ci                 # Locked install
npm run check          # ESLint, strict TS (5 workspaces), schema drift, unit tests
npm run build          # Contracts, geometry, session, web dist, Worker dry-run
npm run test:rooms     # Real local Wrangler + SQLite Durable Object tests (R01–R05)
npm run test:vision    # Chromium OpenCV.js WASM worker probe (A1)
npm run test:tracking  # Chromium planar tracking suite V01–V05 (A7)
npm run test:webrtc    # Two-context WebRTC loopback (A2)
npm run test:e2e       # Full room-backed WebRTC E2E (A5)
npm run test:a11y      # U01 accessibility, CSP & P01 storage hygiene audit (A8)
npm run test:release   # Production asset & privacy assertions
npm run verify         # Runs all checks above in sequence
npm run dev            # Build web + start local Worker & assets on http://127.0.0.1:8787
```

---

## Specification Index

Full engineering specs live in [`docs/spec/`](docs/spec/README.md):

| Doc | Topic |
|---|---|
| [01-product.md](docs/spec/01-product.md) | Product scope, M1 MVP flow, screens, boundaries |
| [02-agents.md](docs/spec/02-agents.md) | Execution queue (`A0`–`A8`, `B1`–`B3`), dependencies |
| [03-stack.md](docs/spec/03-stack.md) | Toolchain, repo structure, bootstrap & commands |
| [04-rooms.md](docs/spec/04-rooms.md) | Room lifecycle, HTTP API, cookies/CSRF, signaling |
| [05-media.md](docs/spec/05-media.md) | WebRTC capture, perfect negotiation, TURN, recovery |
| [06-protocol.md](docs/spec/06-protocol.md) | Binary `HVR1` transfer, control messages, ownership |
| [07-tracking.md](docs/spec/07-tracking.md) | `R/T/V/D` transforms, OpenCV.js tracker, watchdog |
| [08-client.md](docs/spec/08-client.md) | Client state machines, rendering, accessibility |
| [09-tutorials.md](docs/spec/09-tutorials.md) | M2 local tutorial replay & M4 Ghost Hands |
| [10-cloud.md](docs/spec/10-cloud.md) | Deployment profiles & optional Go/Postgres library |
| [11-trust.md](docs/spec/11-trust.md) | Privacy, threat model, CSP, abuse controls |
| [12-tests.md](docs/spec/12-tests.md) | Verification matrix (`R/M/C/V/U/P/T/L`) & M1 gates |
| [13-operations.md](docs/spec/13-operations.md) | CI, observability, load tests, incident cards |
| [14-evidence.md](docs/spec/14-evidence.md) | Evidence templates, milestone gates, acceptance run |
| [15-references.md](docs/spec/15-references.md) | Primary references & baseline design decisions |
