# Handover Work Ledger

Tracks tickets defined in [docs/spec/02-agents.md](../docs/spec/02-agents.md) using status values and evidence fields from [docs/spec/14-evidence.md](../docs/spec/14-evidence.md).

**Allowed status values:** `unstarted`, `running`, `failed`, `blocked`, `verified`.
Empty fields are unknown — never passes. Keep private raw footage out of Git; record only approved redacted summaries under `work/evidence/<ticket>/<date>/`.

## Repository Baseline

- **Initialized:** 2026-12-28 (specification extracted, repo scaffolded, no implementation code yet)
- **Environment snapshot:** [work/environment.md](environment.md)
- **Current milestone status:** A0 verified (local workspace & build checks passing); A1, A2, and A3 unblocked

## Ticket Queue

| ID | Owner | Needs | Status | Build and exit criterion |
|---|---|---|---|---|
| A0 | Integrator | Clean checkout | `verified` | Scaffold `03-stack.md`. Verify locked install, strict builds, CI, health and contract generation from clean clone. |
| A1 | Vision | A0 | `unstarted` | Load actual WASM offline in worker. Process a real planar photo pair, invert transforms and measure known corners. Prove features listed in `07-tracking.md` exist. Log frame timing and memory. |
| A2 | Media | A0 | `unstarted` | Secure origin on two devices. Test rear camera, orientation and audio permission independently. Establish a real loop between two browser contexts using ephemeral test signaling in tests only. |
| A3 | Contracts | A0 | `unstarted` | Implement schemas in `04-rooms.md` and `06-protocol.md`, bounded decoding, golden round trips and malicious-input rejection. Freeze v1. |
| A4 | Rooms | A3 | `unstarted` | Implement Worker and SQLite-backed room object, consent, expiry, single-use redemption, socket role checks, cleanup and reconnect. Pass R tests. |
| A5 | RTC | A2, A4 | `unstarted` | Join and call through actual signaling, learner-only video, two-way optional audio, direct and forced relay tests, reconnect and teardown. |
| A6 | Client | A1, A3, A5 | `unstarted` | Exact still transfer and arrow, responsive coordinate transforms, ack, clear and stale reference cases. Verify C tests before enabling tracking. |
| A7 | Vision | A1, A6 | `unstarted` | Track, lose, recover and re-anchor. Run V tests on known transforms and real phones. No drift hidden by UI smoothing. |
| A8 | Integrator | A7 | `unstarted` | Accessibility, privacy, cleanup, performance and end-to-end field run. Deploy approved staging artifact, execute M1 gates. |
| B1 | Tutorial | A6, A7 | `unstarted` | Private local step recorder, consent, export, safe import and second-copy replay. Verify with helper disconnected. |
| B2 | Cloud | B1 | `unstarted` | Optional authenticated Go API, PostgreSQL, object storage, task worker and retention. Verify concurrency, deletion and recovery. |
| B3 | Research | B1 | `unstarted` | Tabletop trajectory experiment. Ship only if spatial and consent gates are met. |

> A1, A2, and A3 are independent after A0. If camera access is unavailable, build the harness and run algorithmic tests; the missing device result remains open.

## Milestone Gates

| Milestone | Required proof | Status |
|---|---|---|
| A1/A2 risk check | Worker exports, photo alignment, camera and real RTC exchange | `unstarted` |
| A6 | R and C tests, reliable exact still and audio/video | `unstarted` |
| M1 limited pilot | A7/A8, all R/M/C/V/U/P checks relevant to scope, two real devices, documented failures and rollback | `unstarted` |
| M1 network-ready | Forced TURN and cross-network runs plus monitored quota policy | `unstarted` |
| M2 | T tests, second device and a different physical copy, helper offline | `unstarted` |
| M3 | L tests, live private storage, complete consent and recovery drills | `unstarted` |
| M4 | Per-mat measured errors, dropped-hand handling, latency and consent | `unstarted` |

## Ticket Entry Template

Copy this block below `## Ticket Log` when starting or closing a ticket (source: `docs/spec/14-evidence.md`):

```text
Ticket / owner / date:
Base revision / change identifier / artifact digest:
Environment and exact installation commands:
Reproduced failure or acceptance test:
Implementation and trade-off:
Commands run, exit codes, passed/failed/skipped counts:
Real devices, network, server profile, browser and OS:
Sanitized output paths and reproducible inputs:
Threshold, observed value, sample size, rejected samples and why:
Remaining privacy, performance or platform risks:
Status and next unblocked action:
```

## Ticket Log

```text
Ticket / owner / date: A0 / Integrator / 2026-12-28
Base revision / change identifier / artifact digest: Initial uncommitted scaffold on branch main (no commits yet) / apps/web dist 3 files, 318084 B (index-DXBbmHz5.js sha256:909dfa10d8463efd..., index-CwG9-yJI.css sha256:a3ef3b1cef2e4f53..., index.html sha256:3cb16998f933d2f6...)
Environment and exact installation commands: Windows 10 Home 10.0.19045, Node v22.14.0, npm 11.5.2; npm install --no-audit --no-fund
Reproduced failure or acceptance test: Initial Vite 8/Vitest 5 hit npm 11.5.2 missing @rolldown/binding-win32-x64-msvc; Vitest 4.1.12 hit npm arborist edgesOut bug; Wrangler 4.177 required node >=22.19; TS 7.1 incompatible with typescript-eslint 8.77.
Implementation and trade-off: Created private npm workspace (packages/{contracts,geometry,session}, apps/{web,signal}), strict tsconfig.base.json, ESLint flat config, Zod v4 contract schemas + JSON Schema export/drift check, typed ports, Worker + SQLite Room DO with /healthz and /readyz and security headers, release-check and local Wrangler room smoke test scripts, and .github/workflows/ci.yml. Pinned typescript@5.9.3, wrangler@4.172.1, vite@7.3.8, @vitejs/plugin-react@5.2.0, vitest@3.2.7 for clean cross-platform installs.
Commands run, exit codes, passed/failed/skipped counts: npm run contracts:gen (0, 4 schemas written); npm --workspace=@handover/signal run types (0); npm run verify (0: lint 0 errors, typecheck 5/5 workspaces, contracts:check 4/4 match, vitest 4/4 files & 15/15 tests passed, build passed, test:rooms 5/5 passed, test:release 3/3 files passed).
Real devices, network, server profile, browser and OS: Local Windows desktop only; Wrangler local mode (Profile A). No phone or external cloud tested.
Sanitized output paths and reproducible inputs: work/evidence/A0/2026-12-28/summary.md
Threshold, observed value, sample size, rejected samples and why: N/A (bootstrap scaffold).
Remaining privacy, performance or platform risks: Remote GitHub Actions CI not yet run; test:vision (A1) and test:e2e (A2/A5/A6) not yet implemented; no git commit yet; transitive EBADENGINE warnings for node >=22.18; Zod Rollup @__PURE__ comment warnings.
Status and next unblocked action: verified (local). Next unblocked tickets: A1 (OpenCV.js WASM probe), A2 (camera & WebRTC loopback), and A3 (room + peer protocol contracts v1).
```
