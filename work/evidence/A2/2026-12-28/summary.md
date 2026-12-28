# A2 Evidence Summary — 2026-12-28

- **Ticket:** A2 (Media Capture & Two-Context WebRTC Loopback)
- **Date:** 2026-12-28
- **Base revision:** `55e2518` (`main`)
- **Environment:** Windows 10 Home (`10.0.19045`), Node `v22.14.0`, npm `11.5.2`, Chromium `159.0.8154.113`

## What Was Implemented

- `apps/web/src/media/capture.ts` — `BrowserCaptureSource` implementing `CaptureSource` port (`facingMode: ideal environment`, `1280×720`, `24–30 fps`, relaxed retry on `OverconstrainedError`, independent audio request so denied mic never discards video, typed `mapMediaError`, progressive JPEG still downscaling bounded to `1280 px` / `1 MiB`, idempotent stop/cleanup).
- `apps/web/src/rtc/iceBuffer.ts` — `BoundedIceBuffer` (128-entry cap, 10 s age TTL, per-`negotiationId` drain).
- `apps/web/src/rtc/stats.ts` — `computeRtcQualityDelta` (safe bitrate/fps/packet-loss deltas guarding counter resets and zero denominators; zero IP/SDP/credential logging).
- `apps/web/src/rtc/peerLink.ts` — framework-independent `WebRtcPeerLink` implementing `PeerLink` port (learner impolite `sendonly` video + `sendrecv` audio + `guidance.v1` ordered reliable channel; helper polite reusing offered audio transceiver; MDN perfect negotiation with serialized async queue; clean teardown).
- Unit tests: `capture.test.ts` (3), `iceBuffer.test.ts` (3), `stats.test.ts` (2).
- `scripts/test-webrtc.mjs` — real two-context Chromium WebRTC loopback test using ephemeral in-memory signaling only (isolated test-only Chromium synthetic-media flags; never in release bundles, enforced by `test:release`).
- Wired `npm run test:webrtc` into `npm run verify` and `.github/workflows/ci.yml`.

## Commands Executed

| Command | Exit Code | Result |
|---|---|---|
| `npm run verify` | `0` | All checks passed |

## Detailed Verification Counts

- `eslint .`: 0 errors, 0 warnings
- `typecheck` (clean-clone safe, 5 workspaces): 0 errors
- `contracts:check`: 11/11 JSON Schemas matched Zod definitions
- `vitest run`: **15/15 test files passed, 51/51 tests passed**
- `build`: web (`328,608 B`, JS `99.67 kB` gzip) + Worker dry-run (`826.49 KiB` / `131.65 KiB` gzip, zero warnings)
- `test:rooms`: **PASS** (baseline + R01–R05)
- `test:vision`: **PASS** (Chromium 159 WASM worker probe, 8/8 exports, `0.135 px` homography error)
- `test:webrtc`: **PASS** (Chromium 159, 2 isolated contexts connected, helper opened zero cameras, helper decoded `640×480`, `guidance.v1` JSON + 8-byte binary round-trip verified, teardown ended all tracks)
- `test:release`: **PASS** (zero banned patterns, zero fake-media flags, zero source maps)

## Known Limitations (Open Hardware Items)

- Verified with two isolated desktop Chromium contexts using test-only synthetic media flags — **real Android rear camera, orientation, two-device HTTPS origin, audio permission prompt, and TURN relay remain open hardware/network gates**.
