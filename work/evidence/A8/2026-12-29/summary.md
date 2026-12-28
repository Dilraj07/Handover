# A8 Evidence Summary — Accessibility (U01), Privacy/CSP Audit (P01), License Inventory & Staging Readiness

- **Date:** 2026-12-29
- **Ticket:** A8 (`Integrator`)
- **Base revision:** `396920a` (`main`)
- **Artifact:** `apps/web/dist` (`12` files, `2,841,616 B`, `index-Bt2B6YxS.js` `sha256:379c63e68646e96f...`, `index-8sz1qRhp.css` `sha256:7571184a25854ae3...`, `trackingWorker-Ck2vezri.js` `sha256:30982d2d5a819e7f...`)
- **Environment:** Windows 10 Home (`10.0.19045`), Node `v22.14.0`, npm `11.5.2`, Chromium `159.0.8154.113`

## What changed

- `apps/web/index.html`, `apps/web/src/App.tsx`, `apps/web/src/styles.css`: Added `<meta name="description">`, descriptive title, keyboard `.skip-link`, and moved marquee inline styles into CSS classes for strict CSP hygiene.
- `apps/web/src/routes/SessionView.tsx`: Added peer-to-peer IP disclosure notice, supported flat-panel safety disclaimer (no medical/electrical/vehicle/emergency guidance), and fixed pairing-card kicker class (`pairing-kicker`).
- `scripts/test-a11y-privacy.mjs`: Automated Chromium `U01` + `P01` audit served with the exact production security headers and CSP from `apps/signal/src/entry/index.ts`.
- `docs/licenses.md`: Complete runtime, WASM (`Apache-2.0` + SHA-256), dev tooling, and local visual asset inventory.
- `deploy/cloud/README.md`: Staging readiness checklist (Cloudflare Workers + DO, `/cv/opencv.js` digest, TURN issuer, HSTS post-TLS, rollback procedure).
- `.github/workflows/ci.yml`, `package.json`, `README.md`: Wired `test:tracking` (A7) and `test:a11y` (A8) into CI and `verify`, and updated the README status table and commands.

## Measured results (`npm run test:a11y`)

- `lang`: `"en"`, `h1Count`: `1`, `unlabeled`: `[]`, `imgsMissingAlt`: `[]`
- First `Tab` focus: `.skip-link` (`"Skip to main content"`)
- Responsive overflow (`scrollWidth - innerWidth`): `≤ 1 px` at `1440×900`, `720×450` (200% zoom), and `390×844` (mobile portrait)
- `SessionWorkspace` opened cleanly with peer IP disclosure + safety-scope notices
- `P01` storage hygiene: `localStorage: []`, `sessionStorage: []`, `cookie: ""`, `CacheStorage: []`, `IndexedDB: []`
- `prefers-reduced-motion: reduce`: marquee `animationName: "none"`, hero eyebrow static `"REAL-TIME SPATIAL GUIDANCE"`
- `externalRequests`: `0`, `cspViolations`: `0`, `consoleErrors`: `0`, `pageErrors`: `0`

## Explicitly open gates (require hardware / accounts / human review)

- Authorized Cloudflare staging deployment, custom HTTPS domain, HSTS verification, and self-hosted `/cv/opencv.js` provisioning.
- Authorized TURN relay issuer + cross-network `M03` relay-only test.
- Two physical devices (Android Chrome rear camera + desktop Chrome), human-labeled tracking corpus (`V01–V03`), 30-minute thermal/memory run (`V05`), and manual TalkBack/VoiceOver check (`U01`).
