# Handover

**Status:** Specification & repository scaffold only — no application code, tests, builds, benchmarks, or deployments exist yet.

Handover is a real-time, spatial visual-guidance web app. A **learner** opens a link on a phone, approves a remote **helper**, and frames a printed, approximately planar control panel. The helper draws an arrow on a frozen, numbered reference image captured by the learner; the learner's browser tracks that image locally (via OpenCV.js WASM in a Web Worker) and keeps the arrow anchored over the live camera feed. If tracking is lost, ambiguous, or stale, the arrow hides immediately.

Later milestones add reusable local step-by-step tutorials (M2), an optional private cloud tutorial library (M3), and experimental tabletop hand-trajectory overlays (M4).

## Key Architectural Separation

- **Live video** shows the helper what is happening.
- **Immutable numbered reference still** defines what normalized `[0, 1]` coordinates mean for both peers.
- **On-device computer vision** (learner's browser worker) estimates where that reference image is now.
- **Cloud room signaling** (Cloudflare Worker + SQLite-backed Durable Object) handles admission, consent, expiry, and WebRTC signaling—it never interprets pixels or carries video.
- **Tutorial persistence** is optional and requires explicit user consent.

## Repository Structure

```text
.
├── AGENTS.md                  # Root instructions for coding agents
├── README.md                  # This file
├── .editorconfig              # Formatting defaults (UTF-8, LF)
├── .gitignore                 # Ignore build outputs, secrets, raw media evidence
├── apps/
│   ├── web/src/               # React + Vite + strict TypeScript client
│   │   ├── routes/
│   │   ├── media/
│   │   ├── rtc/
│   │   ├── draw/
│   │   ├── cv/
│   │   └── storage/
│   └── signal/src/            # Cloudflare Worker + SQLite Durable Object signaling
│       ├── entry/
│       ├── room/
│       └── limits/
├── packages/
│   ├── contracts/             # Shared Zod / JSON Schema contracts (single source of truth)
│   ├── geometry/              # Coordinate transforms & math helpers
│   └── session/               # Session state machines & reducers
├── assets/
│   └── cv/                    # Pinned OpenCV.js WASM recipe, integrity hashes, notices
├── services/
│   └── library/               # Optional M3 Go + PostgreSQL tutorial library
│       ├── cmd/
│       ├── internal/
│       └── migrations/
├── deploy/
│   ├── local/
│   ├── cloud/
│   └── observability/
├── tests/
│   ├── e2e/
│   ├── vision/
│   ├── fixtures/
│   ├── load/
│   └── fault/
├── docs/
│   ├── spec/                  # Extracted Handover Agent Kit (01–15 + original README/AGENTS)
│   ├── adr/                   # Architecture Decision Records & template
│   ├── runbooks/              # Operational runbooks & incident-card index
│   ├── reference/             # Combined single-file handbook reading copy
│   └── archive/               # Original Handover-Agent-Kit.zip
└── work/
    ├── ledger.md              # Execution queue (A0–A8, B1–B3) and ticket log
    ├── environment.md         # Recorded local tool & browser versions
    └── evidence/              # Per-ticket sanitized evidence (<ticket>/<date>/)
```

## Specification Index

Full specification lives in [`docs/spec/`](docs/spec/README.md):

| Doc | Topic |
|---|---|
| [01-product.md](docs/spec/01-product.md) | Product scope, M1 MVP flow, screens, boundaries |
| [02-agents.md](docs/spec/02-agents.md) | Agent work orders, ticket queue, kickoff/review/completion prompts |
| [03-stack.md](docs/spec/03-stack.md) | Toolchain, repo layout, bootstrap sequence, required npm commands |
| [04-rooms.md](docs/spec/04-rooms.md) | Room lifecycle, HTTP API, cookies/CSRF, WebSocket signaling |
| [05-media.md](docs/spec/05-media.md) | WebRTC capture, perfect negotiation, TURN, diagnostics |
| [06-protocol.md](docs/spec/06-protocol.md) | Binary reference transfer (`HVR1`), control messages, revision ownership |
| [07-tracking.md](docs/spec/07-tracking.md) | Coordinate spaces (`R/T/V/D`), OpenCV.js tracker, freshness watchdog |
| [08-client.md](docs/spec/08-client.md) | State machines, module boundaries, rendering, accessibility, cleanup |
| [09-tutorials.md](docs/spec/09-tutorials.md) | M2 local tutorial recording/replay & M4 experimental Ghost Hands |
| [10-cloud.md](docs/spec/10-cloud.md) | Deployment profiles (A local, B free pilot, C Go/Postgres library) |
| [11-trust.md](docs/spec/11-trust.md) | Data inventory, threat model, CSP, abuse controls, security exit |
| [12-tests.md](docs/spec/12-tests.md) | Verification matrix (`R/M/C/V/U/P/T/L`), vision benchmarks, M1 gates |
| [13-operations.md](docs/spec/13-operations.md) | CI pipeline, telemetry, k6 load testing, incident cards, backups |
| [14-evidence.md](docs/spec/14-evidence.md) | Evidence format, handoffs, milestone gates, 5-minute acceptance run |
| [15-references.md](docs/spec/15-references.md) | Primary documentation links and preserved design decisions |

Alternative reading copy: [docs/reference/Handover-Handbook.md](docs/reference/Handover-Handbook.md).
Original archive: [docs/archive/Handover-Agent-Kit.zip](docs/archive/Handover-Agent-Kit.zip).

## First Steps

1. Review [AGENTS.md](AGENTS.md) and [docs/spec/01-product.md](docs/spec/01-product.md).
2. Check recorded toolchain availability in [work/environment.md](work/environment.md).
3. Start at ticket **A0** in [work/ledger.md](work/ledger.md) (scaffold workspaces, lockfiles, strict builds, CI, health endpoints, and contract generation).
4. Run the **A1** (browser OpenCV.js WASM probe) and **A2** (secure camera + WebRTC loopback) risk checks before building the full client.
5. Prepare a real Android Chrome device, a desktop Chrome computer, a textured flat printed panel (no private labels), and a trusted HTTPS origin for hardware gates.

## Planned Commands (Not Yet Implemented)

Per [docs/spec/03-stack.md](docs/spec/03-stack.md), ticket A0 onward will introduce:

```text
npm ci
npm run check             # lint, strict types, schema drift and unit tests
npm run build             # contracts then web and Worker dry build
npm run dev               # local signaling + assets, report origin
npm run test:rooms        # real local room binding and WebSockets
npm run test:vision       # actual WASM in browser worker
npm run test:e2e          # fresh accounts/rooms in isolated browsers
npm run test:release      # production asset and privacy assertions
npm run verify            # all checks above except dev
npm run deploy:staging    # authorized environment only
```
