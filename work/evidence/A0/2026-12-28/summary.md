# A0 Evidence Summary — 2026-12-28

- **Ticket:** A0 (Integrator)
- **Date:** 2026-12-28
- **Base revision:** Uncommitted initial repository scaffold (`git init -b main`, no commits yet)
- **Environment:** Windows 10 Home (`10.0.19045`), Node `v22.14.0`, npm `11.5.2`

## Commands Executed

| Command | Exit Code | Result |
|---|---|---|
| `npm run contracts:gen` | `0` | Wrote 4 JSON Schemas under `packages/contracts/schemas/` |
| `npm --workspace=@handover/signal run types` | `0` | Generated `apps/signal/worker-configuration.d.ts` via Wrangler `4.172.1` |
| `npm install --no-audit --no-fund` | `0` | Clean lockfile with 369 packages (2 `EBADENGINE` warnings for transitive deps wanting `node >=22.18`) |
| `npm run verify` | `0` | Ran `check`, `build`, `test:rooms`, and `test:release` |

## Detailed Verification Counts

- `eslint .`: 0 errors, 0 warnings
- `tsc --noEmit` (5 workspaces: `contracts`, `geometry`, `session`, `web`, `signal`): 0 errors
- `contracts:check`: 4/4 JSON Schemas matched Zod definitions
- `vitest run`: 4/4 test files passed, 15/15 tests passed
  - `apps/web/src/capabilities.test.ts` (2 passed)
  - `packages/contracts/src/config.test.ts` (5 passed)
  - `packages/contracts/src/health.test.ts` (3 passed)
  - `apps/signal/src/entry/index.test.ts` (5 passed)
- `vite build` (`apps/web`): built 3 files (`318,084 B` total)
  - `assets/index-CwG9-yJI.css` — `1,490 B` (`sha256:a3ef3b1cef2e4f53...`)
  - `assets/index-DXBbmHz5.js` — `316,150 B` (`sha256:909dfa10d8463efd...`)
  - `index.html` — `444 B` (`sha256:3cb16998f933d2f6...`)
- `wrangler deploy --dry-run --outdir dist` (`apps/signal`): 775.89 KiB / gzip 121.92 KiB; bindings verified (`ROOMS` Durable Object, `ASSETS`, config vars)
- `npm run test:rooms`: 5/5 passed against real local Wrangler (`http://127.0.0.1:55423`) — `/healthz`, `/readyz` (SQLite `Room` DO `SELECT 1`), `/api/v1/does-not-exist` JSON 404 (not swallowed by SPA), `/`, and `/join/sample-route` SPA fallback
- `npm run test:release`: passed (zero banned secret/test/CDN/eval patterns, zero source maps)

## Known Limitations & Follow-Ups

- No Git commit created yet (commits not explicitly authorized).
- Clean-clone CI run on GitHub Actions has not been executed remotely yet (workflow defined in `.github/workflows/ci.yml`).
- `npm run test:vision` (A1) and `npm run test:e2e` (A2/A5/A6) intentionally exit non-zero as unimplemented.
- Two transitive npm packages warn on `node >=22.18` (local runtime is `22.14.0`).
- `apps/signal` `build:dry` emits a Wrangler warning about multiple environments unless `--env=""` is passed.
- Pinned Vite `7.3.8` / Vitest `3.2.7` / `@vitejs/plugin-react` `5.2.0` instead of Vite 8 / Vitest 4 to avoid npm 11.5.2's Windows optional-binding (`@rolldown/binding-win32-x64-msvc`) and arborist `edgesOut` bugs.
- `zod` emits two Rollup `@__PURE__` comment-position warnings during `vite build` (harmless, upstream Zod v4).
- Hardware prerequisites (Android Chrome device, trusted HTTPS origin, test panel, TURN) remain unverified.
