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
| A6 | Client | A1, A3, A5 | `verified` (local) | C02–C05 regression checks and the desktop workspace flow cover still transfer, editing, acknowledgements, undo and clear. Physical-device verification remains open. |
| A7 | Vision | A1, A6 | `verified` (desktop) | Desktop Chromium covers tracking, loss, recovery and the bundled same-origin OpenCV loader. Real phone clips, the 30-minute endurance run and staging asset verification remain open. |
| A8 | Integrator | A7 | `verified` | Accessibility, privacy, cleanup, performance and end-to-end field run. Deploy approved staging artifact, execute M1 gates. *(Desktop U01/P01 CSP & storage audit, license inventory, CI wiring, and staging checklist complete; actual staging deploy, TURN relay, and two-device physical pilot remain open.)* |
| B1 | Tutorial | A6, A7 | `unstarted` | Private local step recorder, consent, export, safe import and second-copy replay. Verify with helper disconnected. |
| B2 | Cloud | B1 | `unstarted` | Optional authenticated Go API, PostgreSQL, object storage, task worker and retention. Verify concurrency, deletion and recovery. |
| B3 | Research | B1 | `unstarted` | Tabletop trajectory experiment. Ship only if spatial and consent gates are met. |

> A1, A2, and A3 are independent after A0. If camera access is unavailable, build the harness and run algorithmic tests; the missing device result remains open.

## Milestone Gates

| Milestone | Required proof | Status |
|---|---|---|
| A1/A2 risk check | Worker exports, photo alignment, camera and real RTC exchange | Desktop WASM and WebRTC verified. A real photo pair and physical camera checks remain open. |
| A6 | R and C tests, reliable exact still and audio/video | Verified in local desktop automation. |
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

```text
Ticket / owner / date: Landing redesign / Integrator / 2026-12-29
Base revision / change identifier / artifact digest: 9664b8421888f119749e5983268d4ce17041b9f5 / uncommitted landing-page diff / dist 13 files, 3103620 bytes, index-BhWdj_7W.js SHA-256 f7de149b97ee7289..., index-CDsTjj6f.css SHA-256 bbf85b704ded29a5...
Environment and exact installation commands: Windows 10, Node 22.14.0, npm 11.5.2, Chromium 159.0.8154.113. Used the existing locked install.
Reproduced failure or acceptance test: Baseline browser audit reported 38 gradient text elements. The local draft with framed artwork failed the new transparent corner and container check.
Implementation and trade-off: Solid Handover coral and teal, mixed sans and serif typography, finite hero contour motion, unframed transparent artwork, and static highlights in place of the scrolling banners.
Commands run, exit codes, passed/failed/skipped counts: npm --workspace=@handover/web run build (0); npm run test:a11y (1 on baseline, 1 on framed draft); npm run verify (0, 20 unit files and 71 tests passed, 11 schemas match, rooms baseline and R01–R05, WASM 8 exports, V01–V05, WebRTC, E2E, U01/P01, 13 release files passed); git diff --check (0).
Real devices, network, server profile, browser and OS: Desktop Chromium on Windows 10, local production CSP and local Wrangler, direct-connect only.
Sanitized output paths and reproducible inputs: work/evidence/landing-redesign/2026-12-29/summary.md; local screenshots in test-results/landing-redesign/.
Threshold, observed value, sample size, rejected samples and why: Zero gradient text elements in the final audit, hero accent #4ecdc4 and eyebrow #ff6b6b, transparent image corner and container, one contour animation iteration and none under reduced motion, overflow <=1px at four widths, zero browser-audit CSP or external requests.
Remaining privacy, performance or platform risks: Physical mobile and manual screen-reader review remain open. Live HTTPS, TURN and staging gates were outside this visual ticket.
Status and next unblocked action: verified locally. Ready for landing-page design review.
```

```text
Ticket / owner / date: Centered landing and headline motion / Integrator / 2026-12-29
Base revision / change identifier / artifact digest: 9664b8421888f119749e5983268d4ce17041b9f5 plus the earlier uncommitted landing refresh / current working-tree diff / 13 dist files, 3104383 bytes, index-DsZ6Xhwf.js SHA-256 be308acf2e6f4f36..., index-DQmnJiwl.css SHA-256 98f972a0309b656d...
Environment and exact installation commands: Windows 10, Node 22.14.0, npm 11.5.2, Chromium 159.0.8154.113. Used the existing locked install.
Reproduced failure or acceptance test: The baseline audit found feature markers, a mismatched navbar background, and two hero actions beside the art. The centered intermediate build failed the additional headline-effect assertion before the stagger and brackets were added.
Implementation and trade-off: Flattened the landing navbar onto the hero surface, centered the headline and one action above the art, removed the feature markers, and added a finite stagger and coral registration brackets around the final word.
Commands run, exit codes, passed/failed/skipped counts: npm run test:a11y (baseline 1, final 0); node --input-type=module with added headline-effect assertion (intermediate 1); npm --workspace=@handover/web run build (0); npm run verify (0, 20 unit files and 71 tests, 11 contract schemas, rooms baseline and R01–R05, WASM 8 exports, V01–V05, WebRTC, E2E, U01/P01, 13 release files); git diff --check (0).
Real devices, network, server profile, browser and OS: Windows desktop Chromium with four viewport widths, local production CSP and local Wrangler on direct connectivity.
Sanitized output paths and reproducible inputs: work/evidence/landing-centered/2026-12-29/summary.md and ignored local screenshots in test-results/landing-centered/.
Threshold, observed value, sample size, rejected samples and why: Identical hero and header surfaces, zero markers or gradient text, one hero action, overflow <=1px at 320, 390, 720 and 1440 CSS pixels, accessible intact heading, static title and brackets in reduced-motion mode.
Remaining privacy, performance or platform risks: Physical mobile and manual screen-reader reviews remain open.
Status and next unblocked action: verified locally. Ready for visual review.
```

```text
Ticket / owner / date: A8 capture teardown / Integrator / 2026-12-29
Base revision / change identifier / artifact digest: 9664b8421888f119749e5983268d4ce17041b9f5 plus the existing landing changes / uncommitted capture lifecycle diff / dist 13 files, 3104875 bytes, index-DmY5wfhp.js SHA-256 71a5317412107673...
Environment and exact installation commands: Windows 10, Node 22.14.0, npm 11.5.2, Chromium 159.0.8154.113. Used the existing locked install.
Reproduced failure or acceptance test: Camera and microphone grants delivered after cleanup replaced newer tracks. Stopping camera capture during a pending grant also allowed the relaxed camera retry to start.
Implementation and trade-off: Invalidate pending grants independently for video and audio. Stop late tracks on delivery, skip cancelled retries, and avoid creating a learner room if capture stopped while the preview was starting. See ADR 0001.
Commands run, exit codes, passed/failed/skipped counts: npm run test:unit -- apps/web/src/media/capture.test.ts (baseline 1 with 3 failures, final 0 with 6 passed); npm run verify completed check (20 files, 74 tests, 11 schemas) before interruption during build. Resumed npm run build, npm run test:rooms (baseline and R01–R05), npm run test:vision (8 exports), npm run test:tracking (V01–V05), npm run test:webrtc, npm run test:e2e, npm run test:a11y, and npm run test:release (13 assets), all 0. git diff --check (0).
Real devices, network, server profile, browser and OS: Windows desktop Chromium with isolated fake media and local Wrangler. The WebRTC E2E test used direct connectivity.
Sanitized output paths and reproducible inputs: work/evidence/A8-capture-teardown/2026-12-29/summary.md.
Threshold, observed value, sample size, rejected samples and why: Late Chromium camera track changed from live to ended and was never assigned as active. Unit tests verified both video and audio races and the cancelled constraint retry. No physical gate was exercised.
Remaining privacy, performance or platform risks: Background camera pause and explicit resume, production OpenCV loader packaging, and the physical HTTPS and TURN pilot remain open.
Status and next unblocked action: verified locally for late-grant teardown. Continue M1 workspace pause/resume and release-compatible loader packaging before pilot.
```

```text
Ticket / owner / date: A8 camera pause and resume / Integrator / 2026-12-29
Base revision / change identifier / artifact digest: 9664b8421888f119749e5983268d4ce17041b9f5 plus earlier working-tree changes / uncommitted camera pause diff / dist 13 files, 3109131 bytes, index-6t41g3bV.js SHA-256 5ff250b8563676c8...
Environment and exact installation commands: Windows 10, Node 22.14.0, npm 11.5.2, Chromium 159.0.8154.113, Wrangler 4.172.1. Used the existing locked install.
Reproduced failure or acceptance test: Initial npm run test:e2e exited 1 when a connected learner's controller had no pause operation.
Implementation and trade-off: Stop the current camera track and cancel pending grants on manual pause or visibility loss. Detach the track and set the existing video transceiver inactive. Require explicit visible resume and a new still. Cancel the previous reference using v1 ref.cancel. See ADR 0002.
Commands run, exit codes, passed/failed/skipped counts: npm run test:e2e (baseline 1, final 0 in both controller and production-workspace coverage); npm run test:unit -- apps/web/src/draw/referenceTransfer.test.ts apps/web/src/media/capture.test.ts (0, 11 tests); npm run lint (0); npm --workspace=@handover/web run typecheck (0); npm run verify (0, 75 unit tests in 20 files, 11 schemas, web and Worker dry builds, rooms R01–R05, WASM probe, V01–V05, WebRTC, E2E, U01/P01, 13 release assets); git diff --check (0).
Real devices, network, server profile, browser and OS: Windows desktop Chromium, isolated synthetic media, and local Wrangler with direct WebRTC. Visibility transition simulated in the controller test.
Sanitized output paths and reproducible inputs: work/evidence/A8-camera-pause/2026-12-29/summary.md.
Threshold, observed value, sample size, rejected samples and why: The previous local track ended. The helper receiver muted and its workspace preview hid. Foreground return and room reconnect left capture off. Explicit resume restored video. The previous still was cleared, did not return after resume, and a fresh capture was available. In-flight digest cancellation preserved the replacement reference.
Remaining privacy, performance or platform risks: The physical-phone M05 gate, release-compatible OpenCV loader packaging, and authorized HTTPS/TURN pilot remain open.
Status and next unblocked action: Pausing and explicit resume verified locally. Package the same-origin tracking loader under the existing script policy before the M1 pilot.
```

```text
Ticket / owner / date: A8 and A6 workspace handoff / Integrator / 2026-12-29
Base revision / change identifier / artifact digest: 9664b8421888f119749e5983268d4ce17041b9f5 / uncommitted workspace, local capture port, browser regression, and docs diff on the existing working tree.
Environment and exact installation commands: Windows, Node v22.14.0, npm 11.5.2, Chromium 159.0.8154.113. Used existing locked dependencies.
Reproduced failure or acceptance test: Laptop report of repeated pause, misplaced corners, and failed still transfer. Baseline browser regression failed on the first marker.
Implementation and trade-off: Session-only background camera opt-in under ADR 0003, aligned corner image and overlay, actual encoded dimensions, and still retry after a send error.
Commands run, exit codes, passed/failed/skipped counts: npm run test:e2e (1 baseline marker failure, 0 focused run after fixes); npm run verify (0 final, 75 unit tests across 20 files, 11 schemas, 13 release assets, room, vision, tracking, WebRTC, workspace, accessibility, and privacy suites); git diff --check (0).
Real devices, network, server profile, browser and OS: Local Windows desktop, isolated browser contexts, synthetic test camera, local Wrangler, direct WebRTC.
Sanitized output paths and reproducible inputs: work/evidence/workspace-handoff/2026-12-29/summary.md
Threshold, observed value, sample size, rejected samples and why: All four marker centers within 2 CSS pixels of their input. One injected send failure recovered on a retry of the same still. Helper confirmed receipt and the sent arrow.
Remaining privacy, performance or platform risks: Physical Alt+Tab and webcam, phone, HTTPS, and TURN were not exercised in this run.
Status and next unblocked action: Verified locally. Retest using a real laptop webcam and separate browser profiles before the physical pilot.
```

```text
Ticket / owner / date: A7–A8 bundled tracking and paused-room recovery / Integrator / 2026-12-29
Base revision / change identifier: 9664b8421888f119749e5983268d4ce17041b9f5 / uncommitted loader, workspace, and browser test diff on the existing working tree.
Environment and exact installation commands: Windows and Node v22.14.0. Used existing locked dependencies.
Reproduced failure or acceptance test: The existing dist lacked /cv/opencv.js. The laptop report showed a paused learner and an approved helper with stale waiting text.
Implementation and trade-off: Bundle a pinned OpenCV loader using static Embind wrappers under the existing script policy. Queue the first reference until the worker is ready. Derive helper approval feedback from room state. Keep the already-active camera on across switches as requested under ADR 0004.
Commands run, exit codes, passed/failed/skipped counts: npm run test:e2e and node scripts/test-tracking.mjs (1 each, disk-full errors before tests); first npm run verify after cleanup (1, missing expected worker CSP header); focused npm run test:e2e after response fix (0); final npm run verify (0, 75 tests in 20 files, 11 schemas, 15 release assets, room, vision, tracking, WebRTC, workspace, accessibility, and privacy suites); final camera change typechecked and built with npm --workspace=@handover/web run typecheck and npm --workspace=@handover/web run build (0 each) before the browser and release checks; git diff --check (0).
Real devices, network, server profile, browser and OS: Windows desktop, Chromium 159.0.8154.113, synthetic browser test camera, simulated visibility changes, and local Wrangler with direct WebRTC.
Sanitized output paths and reproducible inputs: work/evidence/bundled-tracking/2026-12-29/summary.md
Threshold, observed value, sample size, rejected samples and why: Eight of eight required OpenCV exports, plus color conversion, ORB and matching under a VM with string code generation disabled.
Remaining privacy, performance or platform risks: Real webcam and switches, physical phones, trusted HTTPS, and TURN require verification.
Status and next unblocked action: Verified with local Chromium. Retest with a real laptop webcam and separate browser profiles before the physical pilot.
```

```text
Ticket / owner / date: A6–A8 guidance tools / Integrator / 2026-12-29
Base revision / change identifier: 9664b8421888f119749e5983268d4ce17041b9f5 / uncommitted contracts, vision, workspace, audio, and test diff on the existing working tree.
Environment and exact installation commands: Windows, Node v22.14.0, npm 11.5.2, Chromium 159.0.8154.113. Used existing locked dependencies.
Reproduced failure or acceptance test: npm run test:tracking (1 before the fix) reproduced one missed refresh discarding valid target tracks during a two-pixel movement.
Implementation and trade-off: Bounded refresh fallback with existing safety gates, per-mark live support, negotiated marks with v1 compatibility, and explicit two-way microphone controls. See ADRs 0005 and 0006.
Commands run, exit codes, passed/failed/skipped counts: npm run contracts:gen (0, 11 schemas); npm run test:tracking (0 focused after fix); npm run verify (0 final, 77 tests in 20 files, 11 schemas, 15 release assets, all browser and build suites); git diff --check (0).
Real devices, network, server profile, browser and OS: Windows desktop with isolated Chromium contexts, synthetic media, and local Wrangler direct WebRTC.
Sanitized output paths and reproducible inputs: work/evidence/guidance-tools/2026-12-29/summary.md
Threshold, observed value, sample size, rejected samples and why: Two-pixel nudge during a missed refresh stayed under 2 px target error. Tracking tests hid a covered mark independently of another visible mark. Workspace verified three simultaneous mark types, undo, clear, and explicit microphone enable and local track shutdown in both directions.
Remaining privacy, performance or platform risks: Real laptop clipping and lighting, physical microphone playback, phones, trusted HTTPS, and TURN require verification.
Status and next unblocked action: Verified on desktop automation. Retest the originally reported laptop pose and edge framing with the physical camera.
```

```text
Ticket / owner / date: A7–A8 moving targets and workspace layout / Integrator / 2026-12-29
Base revision / change identifier: 9664b8421888f119749e5983268d4ce17041b9f5 / uncommitted tracking, rendering, layout, and tests on existing workspace changes.
Environment and exact installation commands: Windows, Node v22.14.0, npm 11.5.2, Chromium 159.0.8154.113. Used existing locked dependencies.
Reproduced failure or acceptance test: Physical report showed a foreground object leaving a background-anchored mark. The synthetic target replacement regression failed before the local check. The integrated 1100 × 660 viewport check also found an editor action below the fold.
Implementation and trade-off: Validate the target's local luminance, follow distinctive targets through small independent shifts, and hide uncertain marks. Move the capture, send, and audio controls above the media and place the still editor alongside a smaller preview on laptop widths. See ADRs 0007 and 0008.
Commands run, exit codes, passed/failed/skipped counts: npm run test:tracking (1 before fix, 0 after); npm run verify (1 at initial layout assertion after lint, typecheck, 77 unit tests, 11 schemas, build, room, vision, tracking, and WebRTC passed); after layout fix npm run test:e2e, npm --workspace=@handover/web run build, npm run test:a11y, npm run test:release (15 assets), and git diff --check (all 0).
Real devices, network, server profile, browser and OS: Windows desktop with local Wrangler and isolated Chromium using synthetic inputs. No user images were saved to test artifacts.
Sanitized output paths and reproducible inputs: work/evidence/target-follow-and-layout/2026-12-29/summary.md
Threshold, observed value, sample size, rejected samples and why: One independent movement fixture followed a known 16 px by 14 px shift within 2 tracking pixels. An unrelated replacement was rejected. Capture editor and send, helper editor and preview, and microphone fit at 1100 × 660.
Remaining privacy, performance or platform risks: Reflective glass, low-texture foregrounds, larger movements, physical webcam and phones remain unverified.
Status and next unblocked action: Verified for controlled cases. A physical retest can measure how reliably a distinctive detail tracks on the user's object.
```

```text
Ticket / owner / date: M1 desktop audit and A6 still-transfer backpressure / Integrator / 2027-01-02
Base revision / change identifier / artifact digest: 9664b8421888f119749e5983268d4ce17041b9f5 with prior local modifications / uncommitted sender, regression, and audit diff / index-CB5IZsWb.js SHA-256 99686db64a3ccb6b049424f1705f5057b4a647cddc4fc0295159cc4d7a7c88ce.
Environment and exact installation commands: Windows 10, Node 22.14.0, npm 11.5.2, Chromium 159.0.8154.113, Wrangler 4.172.1. Used the existing locked install.
Reproduced failure or acceptance test: The C05 sender resumed at 192 bytes after exceeding 256 bytes, ahead of the fixture's 64-byte resume threshold.
Implementation and trade-off: Wait at or below the low-water mark after entering backpressure. Retain turn yields, cancellation, and the transfer deadline.
Commands run, exit codes, passed/failed/skipped counts: npm run test:unit -- apps/web/src/draw/referenceTransfer.test.ts (1 with 5 passed and 1 failed before the fix, 0 with 6 passed after). npm run verify (1 at the new regression with 77 passed and 1 failed before the fix, 0 after with 78 passed across 20 files, 11 matching schemas, web and Worker builds, rooms R01–R05, eight WASM exports, tracking V01–V05, WebRTC, workspace E2E, automated U01/P01 and 15 release files). git diff --check (0).
Real devices, network, server profile, browser and OS: Windows desktop with isolated Chromium fixtures, local Wrangler, and direct WebRTC.
Sanitized output paths and reproducible inputs: work/evidence/M1-audit/2027-01-02/summary.md and apps/web/src/draw/referenceTransfer.test.ts.
Threshold, observed value, sample size, rejected samples and why: One deterministic drain trace resumed at 64 bytes after the fix. The cancellation test still sent zero binary chunks.
Remaining privacy, performance or platform risks: Physical HTTPS pilot, forced TURN, held-out tracking, 30-minute device check, manual accessibility and privacy review remain open.
Status and next unblocked action: Verified locally. Add helper-side tracking feedback and the existing v1 reference request to the workspace, with browser coverage for each.
```

```text
Ticket / owner / date: A6 helper still request and tracking feedback / Integrator / 2027-01-02
Base revision / change identifier / artifact digest: 9664b8421888f119749e5983268d4ce17041b9f5 with prior local modifications / uncommitted workspace, browser fixture and evidence diff / index-BoI_8u0e.js SHA-256 79d7554550162a6e4835ee7bebac06120d11f976bee1cc753cdbbf2062771bff.
Environment and exact installation commands: Windows 10, Node 22.14.0, npm 11.5.2, Chromium 159.0.8154.113, Wrangler 4.172.1. Used the existing locked install.
Reproduced failure or acceptance test: The browser test first timed out on the missing request button and later on the missing helper tracking label. An intermediate build exposed a learner layout regression from a request notice that persisted after capture.
Implementation and trade-off: Wire the existing v1 ref.request and status messages into the workspace. A request only prompts the learner. Status updates apply to the active reference and revision and preserve mark acknowledgements. The request notice reuses the existing status area.
Commands run, exit codes, passed/failed/skipped counts: npm --workspace=@handover/web run build (0 for both intermediate builds); npm run test:e2e (1 on missing button, 1 on the editor layout regression, 1 on missing tracking indicator); initial npm run verify (1, browser MessageEvent lint error); npx eslint apps/web/src/routes/SessionView.tsx scripts/test-e2e.mjs (1, same lint error); final npm run verify (0, 78 unit tests in 20 files, 11 schemas, web and Worker builds, rooms, WASM, tracking, WebRTC, both E2E flows, automated U01/P01, and 15 release files); git -c core.safecrlf=false diff --check (0).
Real devices, network, server profile, browser and OS: Windows desktop, isolated browser media and worker fixtures, local Wrangler, direct WebRTC.
Sanitized output paths and reproducible inputs: work/evidence/A6-helper-feedback/2027-01-02/summary.md and scripts/test-e2e.mjs.
Threshold, observed value, sample size, rejected samples and why: One workspace call verified that the helper request left the camera paused and produced no captured still. A controlled lock, loss, and recovery sequence preserved the existing delivery confirmation and passed the 1100 × 660 layout checks.
Remaining privacy, performance or platform risks: Phone, approved HTTPS staging, forced TURN, held-out tracking, long-duration device and manual accessibility/privacy checks remain open.
Status and next unblocked action: Verified locally. Exercise the helper request and tracking recovery in the physical two-device pilot when equipment and authorized deployment are available.
```

```text
Ticket / owner / date: Handover v2 R0 and R1 selected-region projection / Integrator / 2027-01-02
Base revision / change identifier / artifact digest: 9664b8421888f119749e5983268d4ce17041b9f5 with prior local modifications / uncommitted handbook, audit, projection, renderer and tests / index-C9B9Vpg0.js SHA-256 2a925d9014da333eabc3f55e77cf395d38f9a7ef66eae5c189361229664da325.
Environment and exact installation commands: Windows 10, Node 22.14.0, npm 11.5.2, existing locked dependencies. tar -tf Handover-v2-Agent-Kit.zip (0); tar -xf Handover-v2-Agent-Kit.zip -C docs (0, 21 files).
Reproduced failure or acceptance test: The crop-region center projected to (172,85) instead of (132,55) in tracking pixels. An invalid region produced a point instead of being rejected.
Implementation and trade-off: Project normalized action positions from the decoded crop region when supplied. Keep the full-image path for v1. Reject invalid normalized points and regions outside the crop.
Commands run, exit codes, passed/failed/skipped counts: npm run verify (0 at baseline, 78 tests across 20 files; 0 after, 81 tests across 21 files, 11 matching schemas, builds and desktop integration and release suites); npm run test:unit -- packages/geometry/src/index.test.ts (1 before, 6 passed and 2 failed; 0 after, 8 passed); git -c core.safecrlf=false diff --check (0).
Real devices, network, server profile, browser and OS: Windows desktop, Chromium 159.0.8154.113, local Wrangler and direct WebRTC with isolated fixtures.
Sanitized output paths and reproducible inputs: work/handover-v2/audit.md; work/handover-v2/ledger.md; work/handover-v2/evidence/R1/2027-01-02/selection-geometry.md.
Threshold, observed value, sample size, rejected samples and why: One fixed ROI oracle, one renderer test covering arrows and circles, bounded input cases, and 1,000 seeded contain round trips below 0.5 CSS px.
Remaining privacy, performance or platform risks: V2 capability negotiation, frame pairing and physical qualification remain open. V1 verification remains desktop-only.
Status and next unblocked action: R0 desktop audit and R1 geometry verified locally. Continue R1 with backward-compatible capabilities and opt-in runtime switches before enabling a live selection tool.
```

```text
Ticket / owner / date: Handover v2 R1 capability discovery and rollout switches / Integrator / 2027-01-02
Base revision / change identifier / artifact digest: 9664b8421888f119749e5983268d4ce17041b9f5 with existing workspace changes / uncommitted endpoint, contracts, tests and ADR / Worker dry-build SHA-256 844b5305cfc8b7efd557a5ce19ed12a00c87f1565caf718a2dda455d4884bfd4.
Environment and exact installation commands: Windows 10, Node 22.14.0, npm 11.5.2, existing locked dependencies, local Wrangler 4.172.1, Chromium 159.0.8154.113.
Reproduced failure or acceptance test: New room case failed at 404 on capability discovery. Verified four offer combinations, preapproval denial, origin and CSRF checks, oversized and invalid offers, retries, policy filtering and reconnect invalidation.
Implementation and trade-off: Use an additive, default-off endpoint on the existing cookie path. Keep bounded offers on signaling socket attachments and scope them to the active epoch. Leave strict v1 responses, signaling and browser data-channel selection intact.
Commands run, exit codes, passed/failed/skipped counts: npm run test:rooms (1 baseline, 0 focused after implementation); npm run contracts:gen (0, 13 schemas); npm run verify (0, 82 unit tests in 21 files, 13 schemas, builds, room matrix, all browser suites and 15 release files); git -c core.safecrlf=false diff --check (0).
Real devices, network, server profile, browser and OS: Local Windows desktop, test room clients with actual room sockets and isolated Chromium on direct WebRTC.
Sanitized output paths and reproducible inputs: work/handover-v2/evidence/R1/2027-01-02/guidance-capabilities.md and scripts/test-rooms.mjs.
Threshold, observed value, sample size, rejected samples and why: Both members agreed in each of the four simulated version pairings. Reconnect required fresh offers. Both peers continued receiving strict v1 signaling in all cases.
Remaining privacy, performance or platform risks: Mixed browser v2 data-channel, frame pairing and physical-device qualification remain open. The app uses v1 and deployment switches are off by default.
Status and next unblocked action: Server-side discovery verified locally. Continue with the v2 browser handshake and legacy fallback before enabling live selection.
```

```text
Ticket / owner / date: Handover v2 R1 browser handshake and v1 fallback / Integrator / 2027-01-02
Base revision / change identifier / artifact digest: 9664b8421888f119749e5983268d4ce17041b9f5 with prior workspace changes / uncommitted browser, hello schema, fixtures and ADR / index-C8S7Gbkp.js SHA-256 8dca600243ca957e6e5705b3d1116a0d7ed576f465bda77941d245ac8b527f8f.
Environment and exact installation commands: Windows 10, Node 22.14.0, npm 11.5.2, existing locked dependencies, local Wrangler 4.172.1, Chromium 159.0.8154.113.
Reproduced failure or acceptance test: The initial browser run timed out waiting for v2 readiness. Both opted-in browsers now exchange hello after approval and again after reconnect. Both mixed-client directions and a stale hello preserve v1 control.
Implementation and trade-off: Use a separate ordered and reliable v2 hello-only channel in two opted-in browsers. Keep the original v1 channel for the still workflow. Bind v2 readiness to the current room epoch and close the probe on invalid input or teardown.
Commands run, exit codes, passed/failed/skipped counts: npm run test:e2e (1 at the baseline v2-ready assertion, 0 after implementation); npm run contracts:gen (0, 14 schemas); npm run verify (1 on the initial outdated loopback fixture, 0 after it was fixed with 83 passing unit tests across 22 files, 14 schemas, builds, rooms, vision, tracking, WebRTC, browser fallback, workspace, accessibility, privacy and 15 release assets); npm run test:webrtc (0 focused after harness fix); git -c core.safecrlf=false diff --check (0).
Real devices, network, server profile, browser and OS: Windows desktop, isolated Chromium and local Wrangler, direct WebRTC. No physical calibration, staging or TURN run.
Sanitized output paths and reproducible inputs: work/handover-v2/evidence/R1/2027-01-02/browser-handshake.md and scripts/test-e2e.mjs.
Threshold, observed value, sample size, rejected samples and why: One v2-enabled browser pair completed both epochs, two mixed pairs exchanged v1 control, and one stale hello case closed the probe with v1 still usable.
Remaining privacy, performance or platform risks: The probe defaults to off. Live selection, frame pairing, v2 guidance operations, physical cameras and network qualification remain open.
Status and next unblocked action: Verified locally. Continue with R2 frame provenance and pairing before enabling a live selection tool.
```

```text
Ticket / owner / date: Handover v2 R2 worker frame history / Integrator / 2027-01-02
Base revision / change identifier / artifact digest: 9664b8421888f119749e5983268d4ce17041b9f5 with prior workspace changes / uncommitted history, worker, tests and ADR / trackingWorker-BcEws0Oe.js SHA-256 b2fe3d3c663a2eafc9256d772514a2c06ed4990b5669835e1bb5f9b6eac9ba6a.
Environment and exact installation commands: Windows 10, Node 22.14.0, npm 11.5.2, existing locked dependencies, local Wrangler 4.172.1 and Chromium 159.0.8154.113.
Reproduced failure or acceptance test: A missing module failed the new retention tests. The production worker also timed out on its first history message before implementation. The finished tests showed expiry, zeroing, stale scope rejection and source-size invalidation.
Implementation and trade-off: Retain a bounded two-second grayscale history in the worker. Track the room epoch, source, generation and geometry with a local history ID. Reject old or invalid frames and clear memory on reset, expiry or source resize. Report counts without exporting pixel buffers. The current camera flow leaves history off.
Commands run, exit codes, passed/failed/skipped counts: npm run test:unit -- apps/web/src/cv/frameHistory.test.ts (1 baseline, 0 with 2 passed); npm run test:tracking (1 baseline, 0 with V01–V05 and the worker history case); npm run verify (0, 85 tests in 23 files, 14 schemas, builds and local browser and release suites); git -c core.safecrlf=false diff --check (0).
Real devices, network, server profile, browser and OS: Windows desktop, isolated Chromium with synthetic worker bitmaps, local Wrangler and direct WebRTC. No physical gate ran.
Sanitized output paths and reproducible inputs: work/handover-v2/evidence/R2/2027-01-02/frame-history.md, apps/web/src/cv/frameHistory.test.ts and scripts/test-tracking.mjs.
Threshold, observed value, sample size, rejected samples and why: The unit trace retained at most 30 grayscale frames and zeroed evicted and expired buffers. The worker test downsampled 640 × 360 to 480 × 270 and reported 129,600 bytes for one frame. Old IDs were rejected after resize and clear.
Remaining privacy, performance or platform risks: Consent-aware camera sampling, floor on real-device performance, visual matching, current-frame propagation and physical qualification remain open.
Status and next unblocked action: Worker history verified locally. Continue R2 with the camera scheduler and lifecycle boundaries, then match a selected helper crop to verified learner frames.
```

```text
Ticket / owner / date: Handover v2 R2 sampler lifecycle / Integrator / 2027-01-02
Base revision / change identifier / artifact digest: ab0d5bf / sampler, worker acknowledgement, browser regression and evidence diff / trackingWorker-42jU6Mg-.js SHA-256 a95b0f6e71562b3f1cd1f98b812e09067c1b838afbba6d9e3ca424adde2e934e.
Environment and exact installation commands: Windows 10, Node 22.14.0, npm 11.5.2, existing locked dependencies, local Wrangler 4.172.1 and Chromium 159.0.8154.113.
Reproduced failure or acceptance test: Browser tracking harness could not bundle the missing sampler. The completed harness captures a decoded frame, resizes the source, stops for pause and page hide, simulates one missing acknowledgement, and stops the local track.
Implementation and trade-off: Use explicit start, one bitmap in flight and worker clear acknowledgements. Stop on camera or page lifecycle loss, and reinitialize history on decoder resize. The current workspace does not start the sampler.
Commands run, exit codes, passed/failed/skipped counts: git push --set-upstream origin handover-v2 (0, checkpoint ab0d5bf); npm run test:tracking (1 baseline, 0 after implementation); npm run verify (0, 85 tests across 23 files, 14 schemas, builds and integration and release suites); git -c core.safecrlf=false diff --check (0).
Real devices, network, server profile, browser and OS: Windows desktop, Chromium with an isolated generated-stream fixture, local Wrangler and direct WebRTC.
Sanitized output paths and reproducible inputs: work/handover-v2/evidence/R2/2027-01-02/camera-sampler.md and scripts/test-tracking.mjs.
Threshold, observed value, sample size, rejected samples and why: A simulated stalled frame allowed one in-flight transfer. Pause, page hide, stall and local track stop returned clear acknowledgements with zero retained bytes. Playing the video after pause did not rearm the sampler.
Remaining privacy, performance or platform risks: Product opt-in and disclosure, visual matching, history propagation and physical qualification remain open.
Status and next unblocked action: Local sampler and cleanup verified. Integrate consent and frame matching before exposing live selection.
```
