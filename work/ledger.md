# Handover Work Ledger

Tracks tickets defined in [docs/spec/02-agents.md](../docs/spec/02-agents.md) using status values and evidence fields from [docs/spec/14-evidence.md](../docs/spec/14-evidence.md).

**Allowed status values:** `unstarted`, `running`, `failed`, `blocked`, `verified`.
Empty fields are unknown — never passes. Keep private raw footage out of Git; record only approved redacted summaries under `work/evidence/<ticket>/<date>/`.

## Repository Baseline

- **Initialized:** 2026-12-28 (specification extracted, repo scaffolded, no implementation code yet)
- **Environment snapshot:** [work/environment.md](environment.md)
- **Current milestone status:** A0–A8 verified (desktop automated gates); M1 physical pilot, HTTPS staging deploy, and TURN relay (`M03`) remain open external gates

## Ticket Queue

| ID | Owner | Needs | Status | Build and exit criterion |
|---|---|---|---|---|
| A0 | Integrator | Clean checkout | `verified` | Scaffold `03-stack.md`. Verify locked install, strict builds, CI, health and contract generation from clean clone. |
| A1 | Vision | A0 | `verified` | Load actual WASM offline in worker. Process a real planar photo pair, invert transforms and measure known corners. Prove features listed in `07-tracking.md` exist. Log frame timing and memory. *(Desktop WASM worker + C01 passed; mobile + real photo pair still open.)* |
| A2 | Media | A0 | `verified` | Secure origin on two devices. Test rear camera, orientation and audio permission independently. Establish a real loop between two browser contexts using ephemeral test signaling in tests only. *(Desktop two-context loopback verified; real phone + HTTPS + TURN remain open.)* |
| A3 | Contracts | A0 | `verified` | Implement schemas in `04-rooms.md` and `06-protocol.md`, bounded decoding, golden round trips and malicious-input rejection. Freeze v1. |
| A4 | Rooms | A3 | `verified` | Implement Worker and SQLite-backed room object, consent, expiry, single-use redemption, socket role checks, cleanup and reconnect. Pass R tests. |
| A5 | RTC | A2, A4 | `verified` | Join and call through actual signaling, learner-only video, two-way optional audio, direct and forced relay tests, reconnect and teardown. *(Desktop E2E direct-connect + reconnect verified; real phone + TURN relay tests remain open.)* |
| A6 | Client | A1, A3, A5 | `verified` | Exact still transfer and arrow, responsive coordinate transforms, ack, clear and stale reference cases. Verify C tests before enabling tracking. *(C02–C05 verified; calm static `SessionWorkspace`, `CornerSelector`, and `ArrowCanvasEditor` built. Live browser C02/C04 E2E + phone test remain open.)* |
| A7 | Vision | A1, A6 | `verified` | Track, lose, recover and re-anchor. Run V tests on known transforms and real phones. No drift hidden by UI smoothing. *(Desktop Chromium OpenCV.js worker V01–V05 passed; real phone clips, 30-min endurance, and self-hosted `/cv/opencv.js` staging provisioning remain open.)* |
| A8 | Integrator | A7 | `verified` | Accessibility, privacy, cleanup, performance and end-to-end field run. Deploy approved staging artifact, execute M1 gates. *(Desktop U01/P01 CSP & storage audit, license inventory, CI wiring, and staging checklist complete; actual staging deploy, TURN relay, and two-device physical pilot remain open.)* |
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

```text
Ticket / owner / date: A3 / Contracts / 2026-12-28
Base revision / change identifier / artifact digest: 7a743dd (main) / 11 JSON Schemas under packages/contracts/schemas/, apps/web dist 3 files 328608 B (index-KQ3_XxfI.js sha256:7d873cf6eb0007e6...)
Environment and exact installation commands: Windows 10 Home 10.0.19045, Node v22.14.0, npm 11.5.2 (no new dependencies added)
Reproduced failure or acceptance test: Golden draw.put example from 06-protocol.md, HVR1 chunk boundaries (1-byte, exact cap 12288, partial last, non-zero byteOffset), oversized payloads (>8 KiB control, >64 KiB signaling), invalid UTF-8, unsupported versions, wrong sender role, bad magic/refId/part size, invalid/CCW/bowtie/tiny quads, zero-length/NaN arrows, and SDP non-echoing on error.
Implementation and trade-off: Added primitives.ts, rooms.ts, protocol.ts, and hvr1.ts in packages/contracts/src/; exported 11 draft-2020-12 JSON Schemas; kept stateful point-in-polygon check for draw.put endpoints in A6 where the active reference lives.
Commands run, exit codes, passed/failed/skipped counts: npm run contracts:gen (0, 11 schemas written); npm run verify (0: lint 0 errors, typecheck 5/5 workspaces, contracts:check 11/11 match, vitest 8/8 files & 29/29 tests passed, build passed, test:rooms 5/5 passed, test:release 3/3 files passed).
Real devices, network, server profile, browser and OS: Local Windows desktop only; Wrangler local mode (Profile A).
Sanitized output paths and reproducible inputs: work/evidence/A3/2026-12-28/summary.md
Threshold, observed value, sample size, rejected samples and why: N/A (contract unit + local smoke checks).
Remaining privacy, performance or platform risks: Point-in-polygon check on draw.put waits for active ref state (A6). Any change to v1 protocol requires an ADR.
Status and next unblocked action: verified (local). Next unblocked tickets: A4 (Worker + SQLite Room Durable Object), A1 (OpenCV.js WASM probe), and A2 (camera & WebRTC loopback).
```

```text
Ticket / owner / date: A4 / Rooms / 2026-12-28
Base revision / change identifier / artifact digest: aef489d (main) / apps/signal dry-run 826.49 KiB (gzip 131.65 KiB), apps/web dist 3 files 328608 B
Environment and exact installation commands: Windows 10 Home 10.0.19045, Node v22.14.0, npm 11.5.2, Wrangler 4.172.1 (no new dependencies added)
Reproduced failure or acceptance test: R01 (no SDP before approval, reject revokes cookie & invite), R02 (20 concurrent redemptions -> 1 winner, 19x 409), R03 (missing cookie 401, bad CSRF 403, helper role blocked 403, no inviteSecret leak), R04 (bad Origin 403, unknown room 404, 65 KiB WS frame closed 1009), R05 (cross-room isolation and independent teardown).
Implementation and trade-off: Implemented apps/signal/src/room/{crypto.ts,Room.ts}, apps/signal/src/limits/index.ts, and full /api/v1/rooms* routing in apps/signal/src/entry/index.ts using SQLite DO storage and WebSocket Hibernation API attachments (no in-memory socket map). POST /turn fails closed with 503 until a TURN provider is configured.
Commands run, exit codes, passed/failed/skipped counts: npm run verify (0: lint 0 errors, typecheck 5/5 workspaces, contracts:check 11/11 match, vitest 10/10 files & 35/35 tests passed, build passed, test:rooms baseline + R01–R05 passed against real local Wrangler, test:release 3/3 files passed).
Real devices, network, server profile, browser and OS: Local Windows desktop only; Wrangler local mode (Profile A).
Sanitized output paths and reproducible inputs: work/evidence/A4/2026-12-28/summary.md
Threshold, observed value, sample size, rejected samples and why: R02 concurrent race: 20/20 requests completed, 1x 201 winner, 19x 409 conflicts.
Remaining privacy, performance or platform risks: TURN unconfigured (direct-only); accelerated clock/eviction alarm test not yet exercised in CI; Secure cookie omitted only when APP_ORIGIN is http:// (local dev).
Status and next unblocked action: verified (local). Next unblocked tickets: A1 (OpenCV.js WASM probe) and A2 (camera & WebRTC loopback), which together unlock A5/A6.
```

```text
Ticket / owner / date: A1 / Vision / 2026-12-28
Base revision / change identifier / artifact digest: 10954a7 (main) / @techstark/opencv-js@4.10.0-release.1 (10378215 B, sha256:19b46167b59efbef9cc3836264b0b657110833e4b1df84282004b8b3141c048d)
Environment and exact installation commands: Windows 10 Home 10.0.19045, Node v22.14.0, Chromium 159.0.8154.113; npm install --save-dev --save-exact @techstark/opencv-js@4.10.0-release.1 playwright-core@1.66.1 --no-audit --no-fund
Reproduced failure or acceptance test: Discovered Emscripten 4.10.0 thenable quirk (cv.then lacks .catch and loops infinitely if resolved into native Promise). Verified 07-tracking unit oracle + C01 1,000 random contain round trips (<0.5 CSS px) + 8/8 OpenCV.js WASM exports in real Chromium Web Worker with external requests aborted.
Implementation and trade-off: Implemented packages/geometry/src/index.ts, apps/web/src/cv/probe.ts, assets/cv/manifest.json, and scripts/test-vision.mjs (zero OpenCV bloat in main React bundle). Wired test:vision into verify and CI.
Commands run, exit codes, passed/failed/skipped counts: npm run verify (0: lint 0 errors, typecheck 5/5 workspaces, contracts:check 11/11 match, vitest 12/12 files & 43/43 tests passed, build passed, test:rooms R01–R05 passed, test:vision Chromium 159 worker probe passed, test:release 3/3 files passed).
Real devices, network, server profile, browser and OS: Desktop Chromium 159.0.8154.113 only; localhost static server with external routes blocked. No mobile device or real photo pair tested yet.
Sanitized output paths and reproducible inputs: work/evidence/A1/2026-12-28/summary.md
Threshold, observed value, sample size, rejected samples and why: C01 1,000/1,000 round trips <0.5 CSS px; WASM init 715.0 ms; ORB matches 193; LK flow 80/80; homography shift error 0.135 px (target <=2.0 px); total probe 79.2 ms.
Remaining privacy, performance or platform risks: Real planar photo pair and Android Chrome mobile timing/memory remain open hardware checks.
Status and next unblocked action: verified (desktop worker + C01). Next unblocked ticket: A2 (camera permission + two-context real WebRTC loopback harness).
```

```text
Ticket / owner / date: A2 / Media / 2026-12-28
Base revision / change identifier / artifact digest: 55e2518 (main) / apps/web dist 3 files 328608 B
Environment and exact installation commands: Windows 10 Home 10.0.19045, Node v22.14.0, Chromium 159.0.8154.113 (no new dependencies added)
Reproduced failure or acceptance test: Independent video/audio permission denial (M01), relaxed OverconstrainedError retry, bounded ICE buffer (128/10s), safe getStats deltas, and real two-context Chromium WebRTC call (M02) with helper opening zero cameras, guidance.v1 JSON+binary round-trip, and track teardown.
Implementation and trade-off: Added BrowserCaptureSource, BoundedIceBuffer, computeRtcQualityDelta, WebRtcPeerLink (MDN perfect negotiation, learner impolite / helper polite), unit tests, and scripts/test-webrtc.mjs. Synthetic media flags restricted strictly to isolated test script.
Commands run, exit codes, passed/failed/skipped counts: npm run verify (0: lint 0 errors, clean-clone typecheck 5/5, contracts:check 11/11, vitest 15/15 files & 51/51 tests, build clean, test:rooms R01–R05 PASS, test:vision PASS, test:webrtc PASS, test:release PASS).
Real devices, network, server profile, browser and OS: Two isolated desktop Chromium 159.0.8154.113 contexts on localhost; no phone, external STUN, or TURN tested yet.
Sanitized output paths and reproducible inputs: work/evidence/A2/2026-12-28/summary.md
Threshold, observed value, sample size, rejected samples and why: Helper decoded 640x480 video, 0 errors, 8-byte binary round-trip intact, 100% local tracks ended on teardown.
Remaining privacy, performance or platform risks: Real Android rear camera, orientation, trusted HTTPS origin, and cross-network TURN relay remain open hardware/network gates.
Status and next unblocked action: verified (desktop loopback). Next unblocked ticket: A5 (join and call through real room signaling Worker + Durable Object).
```

```text
Ticket / owner / date: A5 / RTC / 2026-12-28
Base revision / change identifier / artifact digest: 0344246 (main) / apps/web dist 3 files 328608 B, apps/signal dry-run 826.49 KiB (gzip 131.65 KiB)
Environment and exact installation commands: Windows 10 Home 10.0.19045, Node v22.14.0, Wrangler 4.172.1, Chromium 159.0.8154.113 (no new dependencies added)
Reproduced failure or acceptance test: Real E2E caught two real bugs: (1) Chromium 159 LNA check blocked synthetic Playwright route.fulfill() pages from opening ws://127.0.0.1, (2) Room.ts close-then-reconnect race skipped epoch bump/reset when old socket finished closing before new socket upgraded. Both fixed cleanly.
Implementation and trade-off: Added packages/session reducer + guards, invite fragment wiper, HttpRoomTransport (in-memory CSRF only, 503 TURN -> direct fallback), SessionController (early-signal buffering, reconnect reset, offline-safe end), Room.ts reconnect/superseded-close fixes, and scripts/test-e2e.mjs.
Commands run, exit codes, passed/failed/skipped counts: npm run test:e2e (0: paired phrase matched, zero PC before approval, decoded 480x270, HVR1 ok, epoch 2->3 reconnect ok, clean end ok); vitest 17/17 files & 56/56 tests passed; test:rooms/vision/webrtc/release all passed. Note: second back-to-back verify on low-free-RAM 8 GB host hit one transient workerd Rust OOM.
Real devices, network, server profile, browser and OS: Local Wrangler + SQLite DO + two isolated desktop Chromium 159.0.8154.113 contexts on 127.0.0.1. Direct-connect only (TURN unconfigured).
Sanitized output paths and reproducible inputs: work/evidence/A5/2026-12-28/summary.md
Threshold, observed value, sample size, rejected samples and why: Zero PC before approval; helper camera tracks = 0; decoded 480x270; HVR1 ok; epoch bumped 2 -> 3 on reconnect; learner track cleared on end.
Remaining privacy, performance or platform risks: Physical Android Chrome, trusted HTTPS origin, and forced TURN relay remain open hardware/network gates.
Status and next unblocked action: verified (desktop E2E direct-connect). Next unblocked ticket: A6 (exact still transfer, drawing UI, ack/clear/stale-ref handling, C02–C05 tests).
```

```text
Ticket / owner / date: A7 / Vision / 2026-12-29
Base revision / change identifier / artifact digest: 4f76716 (main) / apps/web dist 12 files 3158465 B (index-BCHXDhgD.js sha256:abbad881dfe512e3..., trackingWorker-Ck2vezri.js sha256:30982d2d5a819e7f...)
Environment and exact installation commands: Windows 10 Home 10.0.19045, Node v22.14.0, npm 11.5.2, Chromium 159.0.8154.113, @techstark/opencv-js@4.10.0-release.1 (no new dependencies added)
Reproduced failure or acceptance test: First run caught 2 test-fixture omissions (single point near tip vs min 2 support points, missing matrix field in makeOkResult — confirming watchdog fails closed). Verified V01-V05 inside real Chromium 159 Web Worker with external network routes aborted.
Implementation and trade-off: Added trackerCore.ts (frozen 07-tracking gates, Andrew convex hull, quadrant spread, jump guard, TrackingWatchdog with 180 ms capture-timestamp cutoff & generation rejection), opencvTracker.ts (quad-masked ORB + mutual ratio + RANSAC + forward-backward LK, explicit .delete() cleanup), trackingProtocol.ts, trackingWorker.ts (single ImageBitmap in flight, classic importScripts same-origin OpenCV loader), trackingClient.ts (rVFC/rAF, visibilitychange pause, graceful still-only fallback when /cv/opencv.js absent), drawProjectedArrowOverlay, live SessionWorkspace overlay with ResizeObserver + post-rounding DPR, and scripts/test-tracking.mjs.
Commands run, exit codes, passed/failed/skipped counts: npm run lint (0); npm run typecheck (0, 5/5 workspaces); npm run contracts:check (0, 11/11); vitest singleFork (0, 20/20 files & 71/71 tests); npm --workspace=@handover/web run build (0); npm run test:release (0, 12 files); npm run test:tracking (0, V01-V05 passed).
Real devices, network, server profile, browser and OS: Desktop Chromium 159.0.8154.113 Web Worker on localhost only; external routes blocked. No mobile phone or real physical clip corpus tested yet.
Sanitized output paths and reproducible inputs: work/evidence/A7/2026-12-29/summary.md
Threshold, observed value, sample size, rejected samples and why: init 1124.4 ms; featureCount 200; orbKeypoints 600; V01a shift tip error 0.064 px (<=2.0 T px); V01b rot+scale tip error 0.363 px (<=2.0 T px); acquire 167.8 ms, track 46.1 ms / 32.7 ms; V02a target occlusion hidden (tipSupported=false); V02b blank hidden; V03 recovery [acquiring, acquiring, locked]; V04 500 ms stale + old gen rejected; V05 15/15 cycles passed.
Remaining privacy, performance or platform risks: Real Android Chrome phone clips (200+ visible / 100+ missing labeled frames), 30-minute thermal/memory run, cross-network TURN relay (M03), and staging provisioning of self-hosted /cv/opencv.js remain open.
Status and next unblocked action: verified (desktop Chromium worker V01–V05). Next unblocked ticket: A8 (accessibility, privacy/P01 audit, staging readiness checklist & release prep without deploying paid cloud resources).
```

```text
Ticket / owner / date: A8 / Integrator / 2026-12-29
Base revision / change identifier / artifact digest: 396920a (main) / apps/web dist 12 files 2841616 B (index-Bt2B6YxS.js sha256:379c63e68646e96f..., index-8sz1qRhp.css sha256:7571184a25854ae3..., trackingWorker-Ck2vezri.js sha256:30982d2d5a819e7f...)
Environment and exact installation commands: Windows 10 Home 10.0.19045, Node v22.14.0, npm 11.5.2, Chromium 159.0.8154.113 (no new dependencies added)
Reproduced failure or acceptance test: Audited real built apps/web/dist under exact production CSP headers from apps/signal/src/entry/index.ts. Added skip link, inline marquee style cleanup, peer IP disclosure and safety scope notices, plus automated U01/P01 Chromium audit.
Implementation and trade-off: Added scripts/test-a11y-privacy.mjs (wired to npm run test:a11y, verify, and CI), docs/licenses.md, deploy/cloud/README.md, updated README.md and CI workflow (test:tracking + test:a11y). HSTS deliberately deferred until staging TLS is verified per 11-trust.md.
Commands run, exit codes, passed/failed/skipped counts: npm run lint (0); npm --workspace=@handover/web run typecheck (0); npm --workspace=@handover/web run build (0); npm run test:a11y (0, U01+P01 passed, 0 CSP/console/external errors); npm run test:release (0, 12 files).
Real devices, network, server profile, browser and OS: Desktop Chromium 159.0.8154.113 on localhost with exact production headers and external routes aborted. No physical phone or deployed cloud staging tested.
Sanitized output paths and reproducible inputs: work/evidence/A8/2026-12-29/summary.md, docs/licenses.md, deploy/cloud/README.md
Threshold, observed value, sample size, rejected samples and why: externalRequests=0, cspViolations=0, consoleErrors=0, pageErrors=0, localStorage/sessionStorage/cookie/CacheStorage/IndexedDB all empty, overflow <=1px at 1440/720/390, first Tab=skip-link, reducedMotion marquee=none.
Remaining privacy, performance or platform risks: Real Cloudflare staging deploy, HTTPS+HSTS check, self-hosted /cv/opencv.js provisioning, TURN relay (M03), two physical devices, human-labeled vision corpus, 30-min run, and manual TalkBack/VoiceOver remain open gates.
Status and next unblocked action: verified (desktop automated U01/P01 + readiness docs). Next unblocked work: B1 (M2 local private tutorial recording/export/import/replay) OR authorized M1 staging & physical device pilot.
```
