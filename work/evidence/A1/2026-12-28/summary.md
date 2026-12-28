# A1 Evidence Summary — 2026-12-28

- **Ticket:** A1 (Vision Probe & Spatial Geometry Oracle)
- **Date:** 2026-12-28
- **Base revision:** `10954a7` (`main`)
- **Environment:** Windows 10 Home (`10.0.19045`), Node `v22.14.0`, npm `11.5.2`, Chromium `159.0.8154.113`

## What Was Implemented

- `packages/geometry/src/index.ts` — pure 2D projective & viewport math (`R/T/V/D` spaces, `computeContainLayout`, `clientToNormalized`, `normalizedToViewport`, `computeCanvasBackingSize`, `Matrix3` ops, `invertMatrix3`, `projectPoint`, `composeOverlayMatrix`, `isConvexClockwise`, `isPointInPolygon`).
- `packages/geometry/src/index.test.ts` — exact `07-tracking.md` unit oracle (`1280×720` in `400×400`, `(+20, -10)` translation) + **C01** 1,000 seeded random contain round trips across portrait/landscape/square & DPRs `1–3` (all `< 0.5 CSS px` error).
- `apps/web/src/cv/probe.ts` & `probe.test.ts` — exercises all 8 required OpenCV.js exports (`Mat`, `cvtColor`, `goodFeaturesToTrack`, `calcOpticalFlowPyrLK`, `findHomography`, `perspectiveTransform`, `ORB`, `BFMatcher` + mask support) with explicit Emscripten handle cleanup in `finally`.
- `assets/cv/manifest.json` & `assets/cv/README.md` — pins `@techstark/opencv-js@4.10.0-release.1` (`Apache-2.0`, `10,378,215 B`, `sha256:19b46167b59efbef9cc3836264b0b657110833e4b1df84282004b8b3141c048d`, comfortably under Cloudflare Workers' 25 MiB per-file limit).
- `scripts/test-vision.mjs` — verifies SHA-256 digest, serves self-hosted OpenCV.js + transpiled `probe.ts` over `127.0.0.1` (blocking all external network requests via Playwright route interception), and runs inside a real headless Chromium Web Worker.
- Added `test:vision` to `npm run verify` and `.github/workflows/ci.yml`.

## Measured Browser Worker Probe Results (Synthetic Textured Pair, 320×240, shift +12/−6 px)

- **Browser:** Chromium `159.0.8154.113`
- **WASM init time:** `715.0 ms` (first standalone run: `677.7 ms`)
- **Exports verified:** 8/8 (`Mat`, `cvtColor`, `goodFeaturesToTrack`, `calcOpticalFlowPyrLK`, `findHomography`, `perspectiveTransform`, `ORB`, `BFMatcher`)
- **Keypoints / Matches:** `goodFeaturesCount: 80`, `orbKeypointsRef: 351`, `orbKeypointsShifted: 339`, `matchCount: 193`
- **LK optical flow:** `80/80` points tracked
- **Homography translation error:** `0.13496 px`
- **Timings:** total `79.2 ms`, ORB+match `42.6 ms`, homography `8.1 ms`, optical flow `8.2 ms`
- **Errors:** none (`[]`)

## Key Technical Finding

- `@techstark/opencv-js@4.10.0-release.1` wraps `cv` as an Emscripten thenable whose `.then(cb)` resolves to itself while still carrying `.then`. Passing that object directly into a native `Promise`'s `resolve(instance)` causes infinite thenable unwrapping. The worker must store the instance outside and call `resolve()` with `undefined`.

## Commands Executed

| Command | Exit Code | Result |
|---|---|---|
| `npm run verify` | `0` | All checks passed (lint, 5x typecheck, 11/11 schema drift, 12/12 unit files / 43/43 tests, build, `test:rooms` R01–R05, `test:vision` real Chrome WASM worker, `test:release`) |

## Known Limitations (Open Hardware Items)

- Measured against a synthetic textured pair on desktop Chromium only — **real planar photo pair and Android Chrome mobile frame timing/memory remain open** and must be recorded before claiming mobile performance or closing the A1/A2 risk gate.
- `apps/web/src/cv/probe.ts` uses `performance.memory` only where exposed; dedicated mobile heap profiling happens in A7/V05.
