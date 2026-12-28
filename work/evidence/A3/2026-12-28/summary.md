# A3 Evidence Summary — 2026-12-28

- **Ticket:** A3 (Contracts v1)
- **Date:** 2026-12-28
- **Base revision:** `7a743dd` (`main`)
- **Environment:** Windows 10 Home (`10.0.19045`), Node `v22.14.0`, npm `11.5.2`

## What Was Implemented

- `packages/contracts/src/primitives.ts` — protocol version (`1`), strict ID/UUID/SHA-256/invite-secret/CSRF/pairing-phrase schemas, role/room/tracking enums, finite normalized coordinates, clockwise convex quadrilateral validator (`CornersSchema`), non-zero-length `ArrowSchema`, and `parseBoundedJson` UTF-8 + byte-cap parser.
- `packages/contracts/src/rooms.ts` — HTTP request/response contracts from `04-rooms.md` (ensuring `inviteSecret` is never returned in `GET /rooms/{id}`), strict `SignalingFrameSchema` discriminated union (9 control + 2 media events including null end-of-candidates), and bounded `decodeSignalingFrame` (≤ 64 KiB, distinct `UNSUPPORTED_VERSION`, never echoes raw SDP/ICE).
- `packages/contracts/src/protocol.ts` — all 12 peer control messages from `06-protocol.md` (including `ref.begin` `parts === ceil(bytes / chunkSize)` check), `CONTROL_MESSAGE_SENDERS` direction map, and bounded `decodeControlMessage` (≤ 8 KiB JSON).
- `packages/contracts/src/hvr1.ts` — big-endian `HVR1` binary chunk codec (4-byte magic + 16-byte raw UUID + uint32 part index + payload) with strict magic, refId, part-range, empty/oversized, and expected part-size validation.
- Exported 11 JSON Schemas under `packages/contracts/schemas/`.

## Commands Executed

| Command | Exit Code | Result |
|---|---|---|
| `npm run contracts:gen` | `0` | Wrote 11 JSON Schemas under `packages/contracts/schemas/` |
| `npm run verify` | `0` | All implemented checks passed |

## Detailed Verification Counts

- `eslint .`: 0 errors, 0 warnings
- `tsc --noEmit` (5 workspaces): 0 errors
- `contracts:check`: 11/11 JSON Schemas matched Zod definitions
- `vitest run`: 8/8 test files passed, 29/29 tests passed
  - `packages/contracts/src/config.test.ts` (5 passed)
  - `packages/contracts/src/health.test.ts` (3 passed)
  - `packages/contracts/src/primitives.test.ts` (3 passed)
  - `packages/contracts/src/rooms.test.ts` (4 passed)
  - `packages/contracts/src/protocol.test.ts` (4 passed)
  - `packages/contracts/src/hvr1.test.ts` (3 passed)
  - `apps/signal/src/entry/index.test.ts` (5 passed)
  - `apps/web/src/capabilities.test.ts` (2 passed)
- `vite build` (`apps/web`): 3 files (`328,608 B`, JS `99.67 kB` gzip)
- `wrangler deploy --dry-run --outdir dist` (`apps/signal`): `788.76 KiB` / `124.36 KiB` gzip
- `npm run test:rooms`: 5/5 passed against real local Wrangler (`http://127.0.0.1:56986`)
- `npm run test:release`: passed (zero banned patterns, zero source maps)

## Known Limitations

- Point-in-polygon check for `draw.put` endpoints against the active reference `corners` is a stateful runtime check (needs active reference context) and lands in A6.
- Protocol v1 schemas are now frozen for A4/A5/A6; any future breaking change requires an ADR in `docs/adr/`.
- Remote GitHub Actions CI run pending push.
