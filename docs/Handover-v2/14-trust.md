# 14 | Privacy, security and misuse prevention

## Data inventory and defaults

| Item | Where | Lifetime and control |
|---|---|---|
| Camera and audio | Local tracks and approved peer via encrypted WebRTC | Stop on pause or end. No default recording. A recipient can still record externally. |
| Reference, history and action | Peer memory | Destroy on replacement or end. No service-worker cache. |
| Session metadata | Room authority | Absolute one-hour limit. Deny immediately at expiry. Delete operational state on end or alarm, verify eventual cleanup. |
| SDP and candidates | Peer and transient signaling | Never persist or log. Direct connections may reveal network addresses to peers. |
| Diagnostics | Aggregated counters | No IDs as metric labels. Set short explicit retention such as seven days for sanitized operational logs and verify provider logs. |
| Saved tutorials | Local only unless separately uploaded | Explicit review, export, delete and revoke. State storage limits and backup windows before enabling cloud save. |

## Implement and verify

- Use built-in cryptographic randomness and established session libraries. WebRTC protects media in transit; authenticated signaling and explicit approval are still essential. Do not claim that the service independently verifies a peer's identity. Provide remote-peer IP disclosure notice. If relay-only privacy is promised, require a functioning relay or fail closed.
- Exact same-origin controls, anti-CSRF, authenticated WebSocket upgrades, role checks on every message, revocation and alarm cleanup. Never trust client room or role fields. Unauthenticated requests cannot wake arbitrary resources without edge rate control. Start with five creations per minute per coarse abuse bucket, ten join attempts, and signaling burst 100 with 30/s refill. Tune with shared-network tests and ICE bursts. No long-term IP database.
- Default CSP uses self-hosted scripts and assets, object-src none, base-uri none, frame-ancestors none, restricted connect-src for required HTTPS and WSS origins and worker-src self. Add wasm-unsafe-eval only where necessary and tested. Avoid broad unsafe-eval. Use Permissions-Policy camera=(self), microphone=(self), Referrer-Policy no-referrer, nosniff, and HSTS after verifying the deployment. Do not load analytics on an invite page.
- Limit image bytes, decoded dimensions, concurrent transfers and object allocations. Validate actual image headers before decode in addition to MIME. Untrusted peer text renders as text nodes. Never execute user-provided tutorial content. No URL fetches from imported manifests.
- Redact logs at source. Disable sensitive automatic trace capture. Inspect access logs, browser error handling, release source maps and crash reports for tokens. Never collect screen recordings from a household call for debugging.
- Provide a prominent End and report path, immediate peer block for the current room and clear notices about what is visible. Do not instruct people to reveal credentials or open powered equipment. Display frozen versus live status at all times. No medical, electrical, vehicle or emergency guidance claims.
- Check dependency advisories and licenses at build time. Track exceptions with owner, expiry and actual reachable risk. Run Go race tests for G1 and isolate media processing. Do not grant CI write credentials to untrusted pull requests.

## Security review exit

An independent reviewer attempts room substitution, stale-cookie resume, cross-origin upgrade, unauthorized replay, double redemption, malformed data-channel input, revoked tutorial access and unintended recording using local fixtures. Confirm no private data in artifacts or cloud logs. Block release on media before approval, cross-room access, object access after revocation, leaked secrets or persistent tracking after lost consent.

## V2 transient pixel policy

Before enabling live selection, disclose that recent frames are buffered briefly on the learner device and that the approved helper returns a cropped copy of the displayed frame to anchor their selection. Maintain history in volatile memory only. No thumbnails in crash reports, service-worker cache, analytics, traces, logs, developer tools recordings or cloud processing. Transfer crops on the approved RTC channel only. On pause, stop, room replacement, source change or opting out, zero owned raw buffers where possible, dispose bitmaps, release references and stop workers. Avoid promises about physical erasure of managed memory. Do not reuse session history for training.

Recording, local export and uploading are distinct permissions. Denial must not interrupt ordinary help. Saving one approved step never authorizes automatic saving of later frames. A remote participant can independently capture the screen. Make this limitation clear before sharing the camera.
