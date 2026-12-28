# A7 Evidence Summary — Live OpenCV.js Planar Tracking Worker & Watchdog

- **Date:** 2026-12-29
- **Ticket:** A7 (`Vision`)
- **Base revision:** `4f76716` (`main`)
- **Environment:** Windows 10 Home (`10.0.19045`), Node `v22.14.0`, npm `11.5.2`, Chromium `159.0.8154.113`, `@techstark/opencv-js@4.10.0-release.1` (pinned `Apache-2.0`, zero CDN)

## What changed

- `apps/web/src/cv/trackerCore.ts` (+ `trackerCore.test.ts`): Frozen `07-tracking.md` starting parameters (`TRACKER_CONFIG`), aspect-preserving downscale (`computeTrackSize`), Lowe ratio + mutual consistency + duplicate suppression (`selectRatioMutualMatches`), Andrew's monotone-chain convex hull area, quadrant spread check, singularity/reflection guard, jump rejection (`>20%` diag), local tip-support masking, full `evaluateTrackingGates`, and `TrackingWatchdog` (`3`-frame lock, `180 ms` monotonic capture-timestamp staleness cutoff, strict epoch/refId/generation/order rejection).
- `apps/web/src/cv/opencvTracker.ts`: Self-contained `OpenCvPlanarTracker` running inside a Web Worker with quad-masked initialization (`≥15%` area, `≥40` corners), immutable **R → T** correspondences, ORB + Hamming mutual knnMatch acquire/refresh (`500 ms` or `<24` active tracks), forward-backward pyramidal LK (`21×21`, `maxLevel 3`, `≤1.5 T px`), reused grayscale buffers, and explicit `.delete()` cleanup in `finally` blocks + `dispose()`.
- `apps/web/src/cv/trackingProtocol.ts`, `trackingWorker.ts`, `trackingClient.ts`: Same-origin OpenCV.js worker loader (handling the 4.10.0 Emscripten thenable quirk), single `ImageBitmap` in flight (zero backlog), `requestVideoFrameCallback` / `rAF` fallback, `visibilitychange` pause, `180 ms` watchdog interval, and graceful fallback to still-only guidance when `/cv/opencv.js` is absent.
- `apps/web/src/draw/renderer.ts` & `apps/web/src/routes/SessionView.tsx`: Added `drawProjectedArrowOverlay` (`D = contain(V→D) × scale(T→V) × H(R→T) × [uW, vH, 1]`), `ResizeObserver` generation invalidation with post-rounding DPR scaling, and fail-closed learner overlay messaging (`Alignment uncertain — arrow hidden`, never fake confidence percentages).
- `scripts/test-tracking.mjs` + `package.json`: Added `npm run test:tracking` isolated Chromium Web Worker verification harness covering `V01–V05` with external network requests aborted.

## Measured results (`npm run test:tracking`)

| Check | Result | Metric / Observation |
|---|---|---|
| WASM init | PASS | `1124.4 ms` (self-hosted local file, external routes aborted) |
| Reference init | PASS | `areaRatio: 0.5776`, `featureCount: 200`, `orbKeypoints: 600` |
| V01a Translation `(+18, -10)` | PASS | Tip error `0.064 px` (`≤ 2.0 T px`); `acquire 167.8 ms` → `track 46.1 ms` → `track 32.7 ms` (`locked`) |
| V01b Rotation `6°` + Scale `1.05×` | PASS | Tip error `0.363 px` (`≤ 2.0 T px`) |
| V02a Target-only occlusion | PASS | Outer panel matched; tip hidden cleanly via `tipSupported=false` |
| V02b Full blank occlusion | PASS | Rejected immediately; watchdog hid overlay |
| V03 Recovery | PASS | `['acquiring', 'acquiring', 'locked']` (exact 3-frame lock rule) |
| V04 Watchdog & stale generation | PASS | Expired after `>180 ms`; `500 ms` delayed result & old-generation result rejected (`used: false`) |
| V05 Lifecycle stress | PASS | `15/15` repeated init / frame / clear cycles + `dispose()` with zero errors |

## Explicitly open gates (not claimed verified)

- Physical Android Chrome / phone camera rear-lens clips and human-labeled 200+ visible / 100+ missing frame held-out corpus (`07-tracking.md`, `12-tests.md`).
- Full 30-minute continuous thermal/memory endurance run and cross-network TURN relay verification (`M03`).
- Self-hosted `/cv/opencv.js` asset provisioning for staging/production deployment (intentionally kept out of `apps/web/dist` until staging deployment `A8`).
