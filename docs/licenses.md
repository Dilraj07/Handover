# Dependency & Asset License Inventory

Maintained per `AGENTS.md` and `docs/spec/11-trust.md`. Zero paid SaaS dependencies and zero external CDN assets are permitted in runtime builds.

## Runtime dependencies

| Package | Version | License | Scope | Notes |
|---|---|---|---|---|
| `react` | `19.2.3` | MIT | `@handover/web` | UI rendering |
| `react-dom` | `19.2.3` | MIT | `@handover/web` | DOM binding |
| `zod` | `4.6.7` | MIT | `@handover/contracts` | Schema single source of truth |
| `pixelarticons` | `2.4.2` | MIT | `@handover/web` | Tree-shaken 24×24 pixel icons (zero CDN) |

## Vision / WASM runtime (self-hosted, not bundled in main JS chunk)

| Package | Version | License | Artifact digest | Notes |
|---|---|---|---|---|
| `@techstark/opencv-js` | `4.10.0-release.1` | Apache-2.0 | Upstream `sha256:19b46167b59efbef9cc3836264b0b657110833e4b1df84282004b8b3141c048d` | `10,378,215 B` upstream. The build replaces dynamic Embind wrappers, emits `/cv/opencv.js` with a modification notice, and ships the upstream license at `/cv/LICENSE.txt`. |

## Build & test tooling (`devDependencies`, excluded from runtime bundle)

| Package | Version | License | Notes |
|---|---|---|---|
| `typescript` | `5.9.3` | Apache-2.0 | Pinned for `typescript-eslint@8.77` compatibility |
| `vite` | `7.3.8` | MIT | Web bundler |
| `@vitejs/plugin-react` | `5.2.0` | MIT | React Vite plugin |
| `vitest` | `3.2.7` | MIT | Unit test runner |
| `eslint` / `@eslint/js` | `10.17.0` / `10.0.1` | MIT | Static linting |
| `typescript-eslint` | `8.77.0` | MIT | Type-aware ESLint rules |
| `eslint-plugin-react-hooks` | `7.1.1` | MIT | React hooks rules |
| `wrangler` | `4.172.1` | Apache-2.0 / MIT | Cloudflare Worker local emulator & deploy CLI |
| `playwright-core` | `1.66.1` | Apache-2.0 | Automated Chromium test harness (`test:vision`, `test:tracking`, `test:webrtc`, `test:e2e`, `test:a11y`) |
| `@types/node` | `22.15.30` | MIT | Node type definitions |

## Local visual assets (`apps/web/public/images/`)

| File | Origin | License / Rights |
|---|---|---|
| `hero-marble-lens.jpg` | Generated + locally stipple-processed for Handover | Project-owned local asset |
| `ribbon-anchor.jpg` | Generated for Handover | Project-owned local asset |
| `sculpture-hand.jpg` | Generated for Handover | Project-owned local asset |
| `spiral-sculpture.png` | Generated + transparent cutout for Handover | Project-owned local asset |
| `art/art-{handoff,frame,point,loop}.png` | Sliced transparent cutouts from user-supplied risograph sheet | Project-supplied asset |

## Verification command

Run `npm run test:release` to verify that `apps/web/dist` contains zero source maps, zero external CDN URLs, zero test media flags, zero `eval` / `new Function`, and zero secret markers, and prints the SHA-256 asset manifest.
