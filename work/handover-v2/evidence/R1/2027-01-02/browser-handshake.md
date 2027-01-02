# R1 browser handshake and legacy fallback

Base revision `9664b8421888f119749e5983268d4ce17041b9f5` with the prior workspace changes. The first `npm run test:e2e` exited `1` at the new v2-ready assertion. The existing peers connected on v1, but they had no v2 handshake.

The browser now checks common capabilities after the v1 channel opens. When both peers opt in, the learner opens an ordered, reliable v2 channel and both peers exchange a bounded hello for the current epoch. The existing v1 channel continues to carry stills and annotations during this migration. The browser reports no v2 feature capabilities while the channel supports only hello. Both switches and the rollout decision are documented in [ADR 0011](../../../../../docs/adr/0011-probe-v2-on-a-separate-peer-channel.md).

The isolated two-browser harness checks a successful hello, a fresh hello after reconnect, and v1 HVR1 transfer. The fallback cases pair both legacy/upgraded combinations and inject a stale hello into a separate v2-enabled call. The existing workspace run exercises the default v1 build. No physical camera, relay or external deployment was used.

The first full verification run reached all 83 unit tests and the room and vision suites, then exposed a loopback harness issue. The loopback server manually served the old peer module and its previous import. It now bundles the real peer entry with Vite so the loopback test loads its actual dependencies.

After the harness fix, `npm run test:webrtc` and `npm run test:e2e` each exited `0`. The real browser pair completed hello in epochs 2 and 3 and transferred HVR1 over v1. Each mixed pair exchanged a v1 control message, and the stale hello probe closed while v1 still carried control. The default workspace continued to pass still requests, tracking feedback, audio, pause and bundled vision checks.

Final `npm run verify` exited `0` with 83 unit tests in 22 files, 14 matching schemas, the web and Worker builds, local room and capability tests, browser vision and tracking, WebRTC, browser fallback and workspace checks, automated accessibility and privacy, and a 15-file release scan. Verification used Chromium 159.0.8154.113, local Wrangler 4.172.1 and direct WebRTC on Windows 10.
