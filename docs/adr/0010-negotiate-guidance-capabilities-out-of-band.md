# ADR 0010 · Negotiate guidance capabilities outside v1 signaling

**Status** Accepted · 2027-01-02

The v1 room and signaling decoders reject unknown fields. Room cookies are scoped to the existing room API path. Add `GET` and `PUT` on `/api/v1/rooms/{id}/guidance-capabilities` as a separate contract under that path. Preserve the existing room responses, signaling frames and `guidance.v1` channel.

The room authority accepts offers only from approved members with their current signaling socket. Store bounded version and feature offers on hibernating socket attachments, scoped to the shared epoch. Each peer can read the common capabilities. A missing offer or a changed epoch yields v1. The new route is off by default. Independent server switches gate live selection, object tracking and actions in dependency order.

A common version and feature set indicate mutual support. Channel activation still requires the v2 protocol implementation, both peers’ handshakes and the feature-specific consent and readiness checks. This change keeps the app on v1 and adds no camera buffering or projection.

## HTTP contract and switches

- Both methods use the room’s existing membership cookie and require an approved role with an open signaling socket. `PUT` also requires the configured Origin and existing `X-CSRF` nonce. Its JSON body is capped at 512 bytes and contains `epoch`, `supportedGuidanceVersions` and `features`. An offer includes `1` for fallback and may include `2`. Offers can be retried with the same values and are fixed for the epoch.
- Both methods return `epoch`, `commonGuidanceVersion` and `commonFeatures`, with `Cache-Control: no-store`. Clients can read the result again after the other peer has made an offer. On reset they must submit new offers for the new epoch. They can fall back to the v1 channel when the endpoint is unsupported, disabled or the agreed capability is unavailable.
- `ENABLE_GUIDANCE_V2` enables the negotiation endpoint. `ENABLE_LIVE_SELECTION`, `ENABLE_OBJECT_TRACKING` and `ENABLE_GUIDANCE_ACTIONS` independently permit those capabilities in the intersection. All four default to `false`. Frame pairing, the vision worker and feature disclosure must be verified separately before using negotiated features.
