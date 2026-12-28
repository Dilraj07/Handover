# A4 Evidence Summary — 2026-12-28

- **Ticket:** A4 (Rooms & Signaling)
- **Date:** 2026-12-28
- **Base revision:** `aef489d` (`main`)
- **Environment:** Windows 10 Home (`10.0.19045`), Node `v22.14.0`, npm `11.5.2`, Wrangler `4.172.1` (Profile A local)

## What Was Implemented

- `apps/signal/src/room/crypto.ts` — Web Crypto randomness, SHA-256 hashing, constant-time comparison, 3-word pairing phrase generator, host-only room-scoped `HttpOnly; SameSite=Strict` cookie helpers (`Secure` enforced whenever `APP_ORIGIN` is `https://`).
- `apps/signal/src/limits/index.ts` — rate-limit defaults (`11-trust.md`) and bounded in-memory `TokenBucketLimiter`.
- `apps/signal/src/room/Room.ts` — SQLite-backed Durable Object implementing `room_state` and `members` tables (hashes only, zero plaintext tokens), transactional single-use invite redemption, approve/reject consent flow, invite rotation, delete/teardown, deadline & 30s grace alarms, 5-minute warning flag, and WebSocket Hibernation API attachments (zero in-memory socket map).
- `apps/signal/src/entry/index.ts` — full `/api/v1/rooms*` router (`POST /rooms`, `POST /rooms/{id}/redeem`, `GET /rooms/{id}`, `POST /rooms/{id}/decision`, `POST /rooms/{id}/invite`, `POST /rooms/{id}/turn`, `GET /rooms/{id}/socket`, `DELETE /rooms/{id}`) with strict `Origin` check, coarse rate limiting, constant-time CSRF check, and `/api/*` isolation before SPA assets.
- `scripts/test-rooms.mjs` — expanded to verify baseline health/routing plus R01–R05 against a real local Wrangler instance and SQLite Durable Object.
- Unit tests: `apps/signal/src/room/crypto.test.ts` (3 tests), `apps/signal/src/limits/index.test.ts` (2 tests), and `apps/signal/src/entry/index.test.ts` (+1 test for `503` when `ROOMS` binding absent).

## Commands Executed

| Command | Exit Code | Result |
|---|---|---|
| `npm run verify` | `0` | All checks passed |

## Detailed Verification Counts

- `eslint .`: 0 errors, 0 warnings
- `tsc --noEmit` (5 workspaces): 0 errors
- `contracts:check`: 11/11 JSON Schemas matched Zod definitions
- `vitest run`: 10/10 test files passed, 35/35 tests passed
- `vite build` (`apps/web`): 3 files (`328,608 B`, JS `99.67 kB` gzip)
- `wrangler deploy --dry-run --outdir dist` (`apps/signal`): `826.49 KiB` / `131.65 KiB` gzip
- `npm run test:rooms`: **PASS** against real local Wrangler (`http://127.0.0.1:57131`):
  - Baseline `/healthz`, `/readyz` (SQLite DO ping), `/api/v1/does-not-exist` JSON `404`, `/` HTML
  - **R01:** redeem creates `PENDING` + pairing phrase; pending socket sending SDP closed `1008`; reject revokes credential (`401`) and kills old invite (`410`)
  - **R02:** 20 concurrent `POST /redeem` requests → **1× `201`, 19× `409`** (atomic single-use)
  - **R03:** missing cookie `401`, wrong `X-CSRF` `403`, helper calling `/decision` `403`, `GET /rooms/{id}` omits `inviteSecret`
  - **R04:** bad `Origin` `403`, unknown room `404`, oversized WS frame (`65 KiB`) closed `1009`
  - **R05:** two isolated rooms; offer delivered within room 2; `DELETE` ends room 2 without affecting room 5; cross-room cookie rejected `401`
- `npm run test:release`: passed (zero banned patterns, zero source maps)

## Known Limitations

- `POST /api/v1/rooms/{id}/turn` returns `503 DEPENDENCY_UNAVAILABLE` until an authorized TURN relay provider is configured (direct-connect only for now).
- Clock-expiry and Durable Object eviction alarm tests use real deadlines; adding an accelerated clock-injection test hook in isolated test builds is left as a follow-up before staging pilot (A8).
- Remote GitHub Actions CI run pending push.
