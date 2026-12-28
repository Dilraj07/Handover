# 04 | Room authority, HTTP and signaling

## Lifecycle

NEW → WAITING → PENDING → APPROVED → CONNECTING → LIVE → ENDED. Reject returns to WAITING with a fresh invitation. A 10-minute unused invitation expires. A room has an absolute 60-minute limit from creation. Warn both peers at five minutes remaining. On disconnect reserve a member slot for 30 seconds. Allow resume with the same valid membership credential and newer connection epoch. Close the room when grace expires. These are starting defaults and must be configurable within tested limits.

Use one SQLite-backed Durable Object per opaque 128-bit random room ID, addressable via the Worker. The ID identifies a room, never authorizes access. Persist state transitions and deadlines transactionally. Recheck time on every operation even when alarms are late. Schedule the next earliest deadline. Preserve socket metadata through hibernation using attachments. Never depend on a global map of sockets surviving an eviction.

## HTTP contract

All paths below are under /api/v1. HTTPS only. JSON UTF-8. No caching. Validate exact configured Origin on browser mutations and upgrades. Reject cross-site credentialed requests. Use host-only Secure HttpOnly SameSite=Strict cookies with a room-specific name scoped to the room API path. Put membership secrets only in cookies. Store their hashes, role and expiry. Bind a CSRF nonce to the session, return it to the app in response data, send in X-CSRF on mutations. Reissue via authenticated GET state after reload. For initial create and redeem require same-origin JSON, strict Origin and rate controls.

| Method and route | Caller and input | Output and rule |
|---|---|---|
| POST /rooms | Learner, empty object | 201 roomId, inviteSecret, expiresAt, csrf. Set learner cookie. |
| POST /rooms/{id}/redeem | Helper, inviteSecret | 201 pendingId, pairing phrase, csrf, pending cookie. Atomically consume invite. |
| GET /rooms/{id} | Member | Role, state, expiry, epoch, csrf and pending phrase when appropriate. Never return invite secret again. |
| POST /rooms/{id}/decision | Learner, pendingId and approve boolean | Approve pending cookie's membership or revoke it. Notify both. |
| POST /rooms/{id}/invite | Learner while waiting | Rotate and return one new secret. Invalidate older invitations. |
| POST /rooms/{id}/turn | Approved member | Short-lived iceServers and expiresAt. Rate limit. No provider secrets. |
| GET /rooms/{id}/socket | Member, WebSocket upgrade | 101, role from cookie. Pending sockets receive admission messages only. |
| DELETE /rooms/{id} | Active member or learner | End session, revoke secrets, close sockets. Idempotent user-visible result. |

Use a 32-byte random invite secret in URL fragment /join/{id}#token. Read once into memory, immediately replace browser history, redeem only after explicit Join. No token in server paths, analytics or referrers. Display a comparison phrase generated for this pending pair on both screens. It supports human confirmation and does not authenticate alone. Only one active participant per role. Reject a third party. Concurrent redemption test must yield one winner.

Return {error:{code,retryable,requestId}} with 400 schema, 401 missing credential, 403 role, 404 unknown room, 409 state conflict, 410 expired, 413 oversized, 429 limited with Retry-After, 503 dependency. Prevent unauthenticated probing from revealing whether a particular invitation was valid.

## Signaling frames

Envelope fields v=1, kind, epoch, seq and body. Server infers sender and room. Sequence starts at 1 per socket direction. Incoming frames cap at 64 KiB. Validate kind-specific fields and lengths. Never echo SDP or ICE in errors. Control events state, pending, approved, rejected, peer-away, reset, ended, ping, pong. Media events description {type:offer|answer,sdp,negotiationId} and candidate {negotiationId,candidate,sdpMid,sdpMLineIndex,usernameFragment}. Null candidate ends a generation. Only approved peers exchange these. Treat negotiationId as a UUID for one offer/answer pair. Attach each candidate to its actual ICE generation and discard stale ones.

For each replacement socket close its previous instance, increment shared epoch, notify both peers and recreate peer connections once both roles are present. Never forward old frames into a new epoch. Server stores membership, counters and deadlines only. No SDP replay buffer. If a peer is missing return peer-away. Use idempotent shutdown and an alarm to remove expired rows. Check server-originated ping cost before deploying. Prefer close/error callbacks and deadline alarms over tight polling.
