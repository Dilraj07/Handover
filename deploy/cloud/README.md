# Handover Staging Deployment & Readiness Checklist (A8)

> **Status:** Not deployed. External Cloudflare provisioning, custom HTTPS domain, and TURN relay credentials require explicit operator authorization (`AGENTS.md`). `npm run deploy:staging` intentionally fails closed until configured.

## 1. Prerequisites (external authorization required)

- [ ] Cloudflare account authorized for **Workers + SQLite Durable Objects** (confirm free/budget quota limits before enabling public traffic).
- [ ] Dedicated staging HTTPS origin configured (e.g., `https://staging.example.com`) and set as `APP_ORIGIN` in Wrangler staging env.
- [ ] Confirm staging serves the built OpenCV.js WASM loader at `/cv/opencv.js` with the digest from the release manifest. The web build verifies the upstream package against [the source manifest](../../assets/cv/manifest.json) before generating the loader. Confirm the tracking worker initializes under the staging script policy.
- [ ] Short-lived **TURN credential issuer** configured (`TURN_ISSUER_URL`, `TURN_API_TOKEN` as Worker secrets) — otherwise `POST /api/v1/rooms/{id}/turn` fails closed (`503`) and only direct peer-to-peer connects work.
- [ ] Verify HSTS header **after** staging TLS is confirmed working (`Strict-Transport-Security: max-age=31536000; includeSubDomains`).

## 2. Pre-deploy local gates

Run on the exact commit being promoted:

```bash
npm ci
npm run verify
```

Confirm:
- `lint`, `typecheck`, `contracts:check`, and the full `vitest` suite exit `0`. Record the observed test counts with the build digest.
- `test:rooms` (R01–R05), `test:vision`, `test:tracking` (V01–V05), `test:webrtc` (M01/M02), `test:e2e`, `test:a11y` (U01/P01), and `test:release` exit `0`.
- Record build SHA-256 manifest from `npm run test:release` output.

## 3. Open hardware & pilot gates (must pass before announcing M1)

- [ ] Two real physical devices (Android Chrome rear camera + desktop Chrome) over trusted HTTPS.
- [ ] `M03`: Forced TURN relay test across separate networks (Wi-Fi ↔ cellular).
- [ ] `V01–V03` corpus: 5 dev + 5 unseen flat textured surfaces, ≥200 visible & ≥100 missing/ambiguous frames independently labeled, zero wrong-button locks.
- [ ] `V05`: Continuous 30-minute thermal/memory run with 30 recaptures and 10 loss/recovery cycles.
- [ ] `U01`: Manual TalkBack / VoiceOver screen-reader pass on Android & desktop.
- [ ] `P01`: Inspect real Worker / edge logs confirming zero tokens, SDP, ICE, images, or IP lists retained.

## 4. Rollback procedure

1. Keep the previous verified `apps/web/dist` asset manifest and Worker version ID recorded before deploy.
2. On regression (especially camera active after end or marker locked on wrong object):
   - Roll back Worker deployment immediately to the prior version ID.
   - Do **not** downgrade Durable Object SQLite schema destructively; allow active rooms (≤1 hr TTL) to drain naturally.
   - If only live tracking regresses, omit `/cv/opencv.js` to drop safely to pinned still-only guidance while fixing.
