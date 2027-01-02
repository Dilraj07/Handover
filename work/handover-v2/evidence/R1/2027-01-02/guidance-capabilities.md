# R1 guidance capability negotiation

The initial `npm run test:rooms` exited `1` at the first capability request. The route returned `404` where the test expected a membership check to return `401`. After implementation, the local Wrangler room suite passed the four legacy/upgraded offer combinations on real room sockets.

| Learner offer | Helper offer | Common version |
|---|---|---|
| Legacy, without an offer | Legacy, without an offer | 1 |
| v1 and v2 | Legacy, without an offer | 1 |
| Legacy, without an offer | v1 and v2 | 1 |
| v1 and v2 | v1 and v2 | 2 |

The integration assertions check both members’ results, the exact v1 socket state fields and the next v1 `pong` on each connection. They also check preapproval denial, Origin and CSRF checks, payload and schema rejection, identical retries, changed-offer rejection and fresh offers after an epoch reset. The test server explicitly enables v2 discovery, selection and object tracking. The default-off action switch takes precedence over peer offers and a client-supplied policy header. A Worker unit test checks that a disabled endpoint returns `404` without looking up a room.

The final `npm run verify` exited `0` with 82 unit tests in 21 files, 13 matching schemas, both builds, local room and capability tests, desktop vision and tracking, WebRTC, the v1 workspace flow, automated accessibility and privacy and 15 release assets. The checks used Windows 10, Chromium 159.0.8154.113, local Wrangler 4.172.1 and direct WebRTC.

This matrix exercises capability discovery with simulated legacy and upgraded offers. The desktop browser app continues on the v1 channel. The v2 data-channel handshake, action protocol, device measurements and deployment gates remain open. See [ADR 0010](../../../../../docs/adr/0010-negotiate-guidance-capabilities-out-of-band.md) for the wire and rollout decision.
