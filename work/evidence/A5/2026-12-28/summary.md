# A5 Evidence Summary — 2026-12-28

- **Ticket:** A5 (RTC over Real Signaling)
- **Date:** 2026-12-28
- **Base revision:** `0344246` (`main`)
- **Environment:** Windows 10 Home (`10.0.19045`), Node `v22.14.0`, npm `11.5.2`, Wrangler `4.172.1`, Chromium `159.0.8154.113`

## What Was Implemented

- `packages/session/src/index.ts` & `index.test.ts` — pure independent session reducer (`room`, `media`, `peer`, `reference`, `tracking`), `isSessionLive` guard, and fail-closed `shouldHideOverlay` guard (2 unit tests).
- `apps/web/src/rtc/invite.ts` & `invite.test.ts` — `/join/{roomId}#token` fragment parser with immediate history wipe (3 unit tests).
- `apps/web/src/rtc/roomClient.ts` — `HttpRoomTransport` implementing `RoomTransport` (strict contract validation, in-memory CSRF only, relative WebSocket upgrades, `503` TURN → direct-only fallback, offline-safe `DELETE`).
- `apps/web/src/rtc/sessionController.ts` — orchestrates `HttpRoomTransport`, `BrowserCaptureSource`, `WebRtcPeerLink`, and `sessionReducer` outside React, including early-signal buffering while `fetchTurn()`/`peer.start()` await, reconnect `reset` handling, 3s disconnect recovery timer, and idempotent offline-safe `endSession()`.
- `apps/signal/src/room/Room.ts` — fixed two real reconnect bugs caught by E2E testing:
  1. Close-then-reconnect race where old socket closed before new socket upgraded (`replaced` now also triggers during grace period in approved states).
  2. Ignore `webSocketClose` from superseded sockets when a newer socket for the same member already exists.
- `scripts/test-e2e.mjs` — real local Wrangler + SQLite `Room` DO + two isolated Chromium contexts running the actual bundled `SessionController` (serving directly from Wrangler's `127.0.0.1` TCP socket to satisfy Chromium 159 Local Network Access checks). Wired into `npm run verify` and `.github/workflows/ci.yml`.

## Measured Results

- `npm run test:unit`: **17/17 files, 56/56 tests passed**
- `npm run lint`: 0 errors, 0 warnings
- `npm run typecheck` (clean-clone safe, 5 workspaces): 0 errors
- `npm run contracts:check`: 11/11 JSON Schemas match Zod definitions
- `npm run build`: web (`328,608 B`, JS `99.67 kB` gzip) + Worker dry-run (`826.49 KiB` / `131.65 KiB` gzip)
- `npm run test:rooms`: **PASS** (baseline + R01–R05)
- `npm run test:vision`: **PASS** (Chromium 159 WASM worker probe, 8/8 exports, `0.135 px` error)
- `npm run test:webrtc`: **PASS** (2 contexts, `640×480` decoded, `guidance.v1` JSON+binary)
- `npm run test:e2e`: **PASS** (`orchid-pine-robin` pairing phrase matched, zero `RTCPeerConnection` before approval, helper opened 0 cameras, decoded `480×270`, `HVR1` binary chunk verified, reconnect bumped `epoch 2 → 3` and reconnected cleanly, `endSession` stopped learner track & sent `ended` to helper)
- `npm run test:release`: **PASS** (3 dist files, zero banned patterns, zero source maps)

## Known Limitations

- On a second back-to-back full `npm run verify` run on this 8 GB RAM Windows host (~1.5 GB free memory), `workerd` once hit a transient Rust OOM (`memory allocation of 524288 bytes failed`) while serving `harness.js`. GitHub Actions Linux CI run will verify clean-host stability.
- Hardware/network items still open: physical Android Chrome phone, trusted HTTPS origin, cross-network TURN relay (currently direct-connect only).
