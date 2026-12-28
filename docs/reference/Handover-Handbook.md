**File — README.md**

# Handover | Build and release manual

**The outcome** — A learner opens a link on a phone, approves a remote helper and shows a printed control panel. The helper points out a specific control. The learner moves the phone and sees the arrow remain attached to that control. If the surface disappears the overlay disappears. Later, a saved step can guide someone looking at another copy of the same panel.

This is an implementation specification for a new repository. Its thresholds are proposed gates. No software, measured performance, platform support or deployment is claimed. No sample session should appear in the product.

## First 15 minutes

1. Extract this folder. Use it as the project root or place AGENTS.md at the root of an empty repository and keep the other files beside it. Inspect existing instructions before merging into an existing project.
2. Read 01 for scope. Paste the kickoff from 02 into your coding agent with the repository open. Give it this whole folder. The combined handbook is an alternative reading copy.
3. Identify a phone, a computer, a textured flat object and a way to serve trusted HTTPS. Use a real, unplugged device with printed controls, a printed game board or two identical printed instruction sheets. Avoid labels with private details.
4. Run the risk experiments before committing to the full build. The two biggest unknowns are browser camera performance and spatial drift. Do not build accounts, dashboards or a tutorial marketplace first.
5. Use 14 as your evidence register. Send the next agent the last verified commit, ticket and failed evidence, not just a request to continue.

## Navigation

- 01 — Product and MVP • visible behavior, screens, exclusions
- 02 — Agent work orders • tickets, dependencies, handoffs
- 03 — Toolchain and repository • tools, setup and commands
- 04 — Rooms and signaling • endpoints, membership, reconnection
- 05 — Real-time media • WebRTC, ICE, relays and recovery
- 06 — Peer protocol • binary capture, drawing and synchronization
- 07 — Spatial tracking • coordinates, algorithms and lost tracking
- 08 — Client implementation • screens, state, accessibility, cleanup
- 09 — Tutorials and Ghost Hands • recording, alignment and extension gates
- 10 — Cloud and storage • deployment profiles, Go, SQL and jobs
- 11 — Privacy and hardening • threat model and abuse controls
- 12 — Verification • automated tests, hardware lab, scoring
- 13 — Operations • observability, load, release and rollback
- 14 — Evidence and sign-off • acceptance and handoffs
- 15 — Reference desk • primary documentation and decisions

## The important separation

Video shows the helper what is happening. A numbered, immutable image tells both peers what a coordinate means. The learner's computer vision estimates where that image is now. A cloud room handles admission and connection setup. It never needs to interpret pixels. Tutorial persistence is optional and requires a separate decision to save.


---

**File — AGENTS.md**

# Handover repository instructions

Read README.md and 01–15 once before implementation. Reopen affected sections for each ticket. These files specify desired behavior, not installed tools. Respect existing changes. Start with git status, inspect the repository, identify tool availability and record the starting revision. Do not replace unrelated work. Keep changes small and reversible.

## Rules for every coding agent

- Start with a reproducible failing test or recorded physical failure. Implement one vertical behavior, run focused checks, run impacted integration suites, inspect the diff and record results. Do not check off a gate that requires a phone, network, human review or cloud account without that evidence.
- Use real camera tracks, real RTC connections, genuine storage and explicit user actions in runtime. Deterministic input vectors, generated video, fault injection, test identities and synthetic traffic are restricted to isolated testing builds. CI must check that release assets contain no test adapters, development credentials or sample data.
- Never start paid resources, publish externally, modify live data, collect other people's camera images, create cloud accounts, change DNS or invite users without authorization. Keep local implementation and isolated verification moving if external work is blocked. Never weaken HTTPS, auth or consent to pass a test.
- Store no room secrets, media, SDP, ICE candidates or personally identifying logs in Git, telemetry, screenshots or coding-agent context. Use self-owned test scenes and redact artifacts. Treat uploaded files and peer messages as untrusted data.
- Maintain a single source of truth in contracts/. Update schema, generated types, migration tests and docs in the same change. Make a short architecture decision record before changing a safety invariant or protocol version. Resolve conflict in favor of hiding a doubtful overlay and preventing unwanted capture.
- No off-the-shelf SaaS dependency that forces a paid subscription. Pin dependency versions, browser support and image digests after testing. Inventory license obligations for bundled WASM, models and libraries.
- Close a ticket in work/ledger.md with base and resulting revisions, exact commands, exit codes, test counts, evidence path, known limitations and next unblocked action. If commits are not authorized identify the diff instead. Never describe a planned result as measured.
- Done means a reproducible build, working behavior, negative tests, operational handling and evidence. Unfinished optional features must be absent from release routes and controls.

## Integration ownership

One integrator changes cross-module schemas, dependency locks and deploy manifests. Other contributors work on separate branches. Rebase one branch at a time, regenerate types and run the complete verification suite. Protect the main branch from unreviewed release changes. A solo agent follows the same dependency order in serial.


---

**File — 01-product.md**

# 01 | What to ship

## The first release, M1

Two people, two devices, one printed, approximately planar surface, one active reference, one persistent arrow. Start with current stable Android Chrome as learner and desktop Chrome as helper. Record exact versions before claiming support. Test other platforms separately. The learner controls the camera, reference capture, admission and termination. The helper controls the arrow. Both may mute and leave. Anyone may request a clear. Audio can be muted or unavailable without breaking visual guidance.

1. Learner chooses Start help, sees camera and privacy text, taps Enable camera, previews rear camera and optionally enables audio. No outbound media before approval.
2. Learner shares a single-use invitation using the operating system share sheet, QR or copy. Helper opens it without installing anything. The two people compare a short displayed pairing phrase over their existing trusted channel. Learner approves the pending request. Unknown helpers can be rejected.
3. Helper sees live video, link quality and Request clear view. Learner frames a surface, sees its boundary, selects four panel corners in clockwise order beginning at top left and confirms a sharp still. Allow editing corners on that frozen image. Reject self-crossing, tiny or feature-poor regions.
4. Helper sees a large labelled still and a smaller live preview. They drag from a clear area to the target. A local preview appears immediately. The status becomes Delivered on receipt, then Anchored only once the learner confirms tracking. Editing live video pixels directly is disabled.
5. Learner sees the arrow over live video. Cover the surface or leave the room. The arrow must hide, the helper sees Tracking lost, and the learner gets realignment help. Return to the surface, confirm ambiguous matches, or recapture. Replacing a reference clears the old drawing on both sides.
6. End help stops capture and tears down the room. Nothing is recorded in M1. Reload requires fresh permission flow as appropriate and a new reference if local state was lost.

## Screen specifications

| View | Primary region | Persistent controls | Failure state |
|---|---|---|---|
| Home | Start or accept invite | Privacy, supported browsers | Explain missing HTTPS or camera capability |
| Waiting | Private local preview on learner only | Copy link, revoke, mute, leave | Expired invite, retry on new link |
| Learner | Full camera under transparent canvas | Capture, clear, pause camera, leave | Hide marker and show Reframe panel |
| Helper | Frozen editable image plus live thumbnail | Arrow, replace, clear, recapture, leave | Disable editing when reference is outdated |
| End | Camera stopped, session ended | Start new session | Local stop succeeds even if server is unreachable |

## Follow-on releases

M2 adds labeled steps, local export and replay on an identical printed surface without a helper. M3 adds opt-in private cloud tutorial sync and versioning. M4 is experimental hand trajectories over a registered tabletop. Instructions for later releases must never delay the M1 reliability gate.

## Product boundaries

This is visual communication, not an automatic verification of correct actions. No identity recognition, silent surveillance, remote control, depth perception, arbitrary 3D registration or safety-critical procedures. Start with safe tasks like selecting a printed control or matching connectors on an unpowered training model. Block untrusted alignment instead of guessing. In a call, a still with an explicit Frozen image label is an acceptable fallback when live tracking is unavailable. It does not qualify as a successful tracked session.


---

**File — 02-agents.md**

# 02 | Execution queue

## Kickoff to paste into Codex

> Read AGENTS.md, README.md and all numbered guides. Build Handover in this checkout. Start at the first unfinished ticket below. Verify the real browser CV exports and secure media path before building the rest. Implement tests and code, run the checks and update work/ledger.md. Continue through unblocked tickets in order. Never mark a hardware gate passed from synthetic video. Keep all deployments private and spending at zero. If external approval or a real device is needed, document the precise missing evidence and continue independent engineering. Deliver working files, not another project plan.

## Ordered work packages

| ID | Owner | Needs | Build and exit criterion |
|---|---|---|---|
| A0 | Integrator | Clean checkout | Scaffold 03. Verify locked install, strict builds, CI, health and contract generation from clean clone. |
| A1 | Vision | A0 | Load actual WASM offline in worker. Process a real planar photo pair, invert transforms and measure known corners. Prove features listed in 07 exist. Log frame timing and memory. |
| A2 | Media | A0 | Secure origin on two devices. Test rear camera, orientation and audio permission independently. Establish a real loop between two browser contexts using ephemeral test signaling in tests only. |
| A3 | Contracts | A0 | Implement schemas in 04 and 06, bounded decoding, golden round trips and malicious-input rejection. Freeze v1. |
| A4 | Rooms | A3 | Implement Worker and SQLite-backed room object, consent, expiry, single-use redemption, socket role checks, cleanup and reconnect. Pass R tests. |
| A5 | RTC | A2,A4 | Join and call through actual signaling, learner-only video, two-way optional audio, direct and forced relay tests, reconnect and teardown. |
| A6 | Client | A1,A3,A5 | Exact still transfer and arrow, responsive coordinate transforms, ack, clear and stale reference cases. Verify C tests before enabling tracking. |
| A7 | Vision | A1,A6 | Track, lose, recover and re-anchor. Run V tests on known transforms and real phones. No drift hidden by UI smoothing. |
| A8 | Integrator | A7 | Accessibility, privacy, cleanup, performance and end-to-end field run. Deploy approved staging artifact, execute M1 gates. |
| B1 | Tutorial | A6,A7 | Private local step recorder, consent, export, safe import and second-copy replay. Verify with helper disconnected. |
| B2 | Cloud | B1 | Optional authenticated Go API, PostgreSQL, object storage, task worker and retention. Verify concurrency, deletion and recovery. |
| B3 | Research | B1 | Tabletop trajectory experiment. Ship only if spatial and consent gates are met. |

A1, A2 and A3 are independent after A0. If camera access is unavailable, build the harness and run algorithmic tests. The missing device result remains open. No fake production client for a blocked dependency.

## Review prompt

> Review the current ticket against its guide and 12. Try to break pairing, frame identity, tracking masks, consent and teardown. Reproduce findings with tests. Report issues with severity, code location, trigger and user consequence. Prioritize incorrect guidance and leaked media. Verify fixes from a clean environment. Do not alter thresholds to turn failures green.

## Completion prompt

> Read 14 and the run logs. Produce a release decision per feature. Cite actual output and unknowns. Classify the build as local, verified staging, limited pilot or production. Include rollback instructions. If any blocking evidence is missing keep that feature disabled and list the exact test still needed.


---

**File — 03-stack.md**

# 03 | Tools, setup and wiring

## Tool ownership

| Component | Recommended tool | Why and interface |
|---|---|---|
| Phone and desktop UI | React, Vite, strict TypeScript | DOM controls, HTML video and transparent Canvas 2D. No 3D dependency for arrows. |
| Runtime contracts | Zod plus exported JSON Schema | Reject unknown properties and nonfinite numbers. Share schemas across client and Worker. |
| Connection | Browser RTCPeerConnection | Media tracks and ordered reliable data channel. No media transcode service. |
| Signaling | Cloudflare Worker and SQLite-backed Durable Object per room | One serialized authority for two members. Run locally with Wrangler. |
| Vision | OpenCV.js WASM in dedicated Web Worker | Perspective geometry and optical flow with bounded frame queue. Self-host the build. |
| Local tutorial store | IndexedDB | Transactional manifest and reference blobs. Export for portability. |
| Optional cloud library | Go, pgx, PostgreSQL, filesystem or private S3-compatible store | Versioning, authorization, background jobs and deletion. |
| Verification | Vitest, Playwright, axe-core, Go tests, k6 | Math, browser flows, accessibility, server correctness and bounded load. |
| Operations | Wrangler, Compose, OpenTofu where supported, OpenTelemetry | Reproducible local stack, cloud deployment and redacted measurements. |

## Repository to create

    apps/web/src/{routes,media,rtc,draw,cv,storage}
    apps/signal/src/{entry,room,limits}
    packages/{contracts,geometry,session}
    assets/cv/                 pinned build recipe, integrity and notices
    services/library/{cmd,internal,migrations}
    deploy/{local,cloud,observability}
    tests/{e2e,vision,fixtures,load,fault}
    docs/{adr,runbooks}
    work/ledger.md

Keep the WebRTC transport independent of React. Use typed ports for RoomTransport, PeerLink, CaptureSource, Tracker and StepStore. Each owns start, stop and cleanup. A single session controller translates callbacks to reducer events. The browser never receives database credentials or a provider API key.

## Bootstrap sequence for A0

1. Inspect Node, npm, Git and browser versions. Choose a supported Node LTS compatible with Vite and Wrangler, commit .node-version, packageManager and package-lock.json. Pin the compiler and WASM builder container. Record browser versions in work/environment.md. For B2 add go.mod, go.sum and Compose image digests.
2. Create a private npm workspace. Scaffold web from the React TypeScript template in a new empty folder, signal as an ES module Worker. Use relative /api/v1 and /socket paths. The Worker routes these paths before serving built static assets. Client-side routing must not swallow API errors.
3. Configure one origin in development. First build web, then run Wrangler locally with the static asset directory pointing to web/dist and a local Durable Object namespace. Vite hot reload may proxy both HTTP and WebSocket paths. Confirm production-like single-origin behavior in e2e.
4. Bind ROOMS to exported Room class. Declare a new_sqlite_classes migration for first deployment. Keep local, staging and production namespaces separate. Generate platform bindings using Wrangler types. Never point CI at live storage.
5. For phones use an approved HTTPS staging URL or a development certificate issued by an already trusted local CA with the correct host name. Plain HTTP on a LAN IP is insufficient. Do not bypass certificate errors. Use localhost for single-machine automation.
6. Self-host versioned WASM, JS loader and any optional models, using correct MIME types including application/wasm. Record hashes. Start with single-threaded SIMD where supported plus scalar fallback. Verify no CDN dependency after load.
7. Provide health endpoints /healthz for process status and /readyz for required configuration. No secret values. A successful probe does not imply working media. Add a pair-and-exchange synthetic check on isolated staging.

## Commands the implementation must provide

These are required interfaces for the future repository. They cannot be executed against the documentation alone.

    npm ci
    npm run check             # lint, strict types, schema drift and unit tests
    npm run build             # contracts then web and Worker dry build
    npm run dev               # local signaling + assets, report origin
    npm run test:rooms        # real local room binding and WebSockets
    npm run test:vision       # actual WASM in browser worker
    npm run test:e2e          # fresh accounts/rooms in isolated browsers
    npm run test:release      # production asset and privacy assertions
    npm run verify            # all checks above except dev
    npm run deploy:staging    # authorized environment only

B2 adds make library-up, migrate, library-test, backup, restore-check and library-down. Down preserves data. Never reset a database implicitly.

## Configuration

Nonsecrets include APP_ORIGIN, ENVIRONMENT, PROTOCOL_VERSION, INVITE_TTL_SEC=600, ROOM_TTL_SEC=3600, MAX_REF_BYTES=1048576 and ENABLE_LIBRARY=false. Validate URLs and bounds at startup. Keep TURN issuer secrets, session signing material if used, database DSN and storage credentials server-only. Use local ignored .dev.vars and provider secret bindings. Only public build flags may enter web assets. Missing TURN means explicitly limited connectivity. Missing library config disables the feature with no misleading Saved indicator.


---

**File — 04-rooms.md**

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


---

**File — 05-media.md**

# 05 | WebRTC implementation

## Capture

Use navigator.mediaDevices.getUserMedia after a user gesture. Request video with facingMode ideal environment, width ideal 1280, height ideal 720, frameRate ideal 24 max 30. Request audio independently for each participant. Never request a helper camera for M1. Use actual videoWidth and videoHeight after metadata. Wait for the first decoded frame. Set local preview muted and playsInline. Offer Tap to hear if remote audio play rejects. Do not mirror the rear-camera image.

Map NotAllowedError to permission instructions, NotFoundError to no camera, NotReadableError to camera busy and OverconstrainedError to retry with relaxed constraints. A failed audio request must not discard permitted video. Do not silently switch to the front camera. On camera switch disable guidance, detach and stop the old track, acquire the new one and replaceTrack or renegotiate. Increment reference generation.

## Peer sequence

1. Start only after approved and both sockets are ready for the same epoch. Fetch authorized ICE settings. Create a fresh RTCPeerConnection per generation. Subscribe to track, icecandidate, negotiationneeded, statechange and datachannel before attaching tracks.
2. Learner creates one sendonly video transceiver and one sendrecv audio transceiver. Put optional audio on the sender via replaceTrack. Learner creates ordered reliable channel guidance.v1. Helper receives it via ondatachannel. On first remote offer helper finds offered audio transceiver, sets direction to sendrecv if sharing or recvonly otherwise and attaches its audio before answering. Do not create duplicate transceivers on renegotiation.
3. Learner originates initial offer. Thereafter use MDN perfect negotiation with helper polite, learner impolite. Track makingOffer, ignoreOffer and isSettingRemoteAnswerPending. Serialize async signaling tasks. Handle glare by rolling back on the polite side and dropping candidates belonging to ignored offers. Buffer ICE until the matching remote description is applied. Bound pending lists to 128 entries and 10 seconds. Fail visibly on overflow.
4. On track use the supplied stream or add streamless tracks to a maintained MediaStream. Prevent duplicate audio elements. Call LIVE only after connection, data channel handshake and first learner video frame at helper. Show partial states individually.
5. Route small action data through the peer channel. Video and audio may be relayed by TURN. The signaling Worker must not relay video, images or drawing chunks.
6. On disconnected hide overlays and display reconnecting. Allow 3 seconds for recovery. On failed or persistent disconnect learner initiates one ICE restart. Fetch fresh credentials as needed. If still unavailable after 10 seconds, request a new room epoch once. Back off with jitter inside the 30-second grace. Stop automatic retries when grace expires. Never resume capture after explicit pause without a gesture.
7. On teardown first hide overlay and stop all local tracks; then close channel, PC, timers and sockets, detach srcObject and request server end. The user must be able to stop capture with the server offline. Ignore callbacks from stale controller generations.

## TURN and diagnostics

Use an approved managed endpoint or coturn on an existing reachable host. Supply temporary per-session credentials from the server. Include UDP and TCP/TLS options where supported. A signaling tunnel does not provide TURN. Limit credential lifetime and refresh before restart. No permanent TURN password in JavaScript. Validate relay with iceTransportPolicy relay in a test build and inspect nominated candidate pair via getStats. Only record candidate type, transport and coarse latency. Never log IP, SDP or URLs with credentials. Without a working relay, label the pilot direct-connect only.

Sample getStats every 5 seconds during calls. Use deltas of bytesReceived, framesDecoded, packetsLost and packetsReceived. Guard counter resets, paused streams and zero denominators. If sustained quality drops, reduce outgoing bitrate or resolution through supported sender parameters, then re-evaluate. Preserve the reference image independently of video resolution. Never treat frozen video as current.


---

**File — 06-protocol.md**

# 06 | A coordinate must name an exact image

## Transfer

Remote video can be cropped, delayed or decoded at a different size. Never equate expert playback time with a frame number on the phone. The phone captures an upright, non-mirrored still from its own decoded preview. Scale the long edge to at most 1280 px preserving aspect, strip metadata via canvas re-encode, prefer JPEG quality 0.85. Bound to 1 MiB. If too large reduce size and recapture corners using the final image. Decode once on learner too. Track the actual transmitted pixels. Reference identity is a fresh UUID plus SHA-256 of encoded bytes for transfer integrity.

Send small JSON control records plus binary chunks on guidance.v1. Negotiate max payload as min(12288, peer advertised cap, applicable SCTP message size minus header). For unknown negotiated limit use conservative 8 KiB chunk payload. One image transfer at a time. Pause sending above 256 KiB bufferedAmount, resume on bufferedamountlow below 64 KiB. Drain a few chunks per turn to avoid starving clear/stop. Deadline 15 seconds. On transfer failure cancel and retry with a new refId. Do not implement unbounded retransmit buffers.

Binary format big-endian: bytes 0–3 ASCII HVR1, 4–19 raw reference UUID, 20–23 uint32 zero-based part index, 24 onward payload. Count and expected bytes from ref.begin. Reject unknown IDs, overflow, wrong last size and duplicate parts. Verify digest and dimensions before rendering. Limit decoded image to 1280 × 1280 and one active allocation. Reject unexpected media types. Do not attach EXIF orientation to canvas output.

## Control messages

Envelope v, kind, epoch, seq, body. seq monotonically increases from 1 per sending peer for JSON messages. Order binary by its own index. Use finite numbers and explicit enums, strict bodies, at most 8 KiB JSON. Validate in both directions. Unknown major version closes incompatible channel with actionable text.

| Kind | Sender | Body |
|---|---|---|
| hello | both | role, maxChunk, features string array |
| ref.request | helper | reason from initial, blurred, changed |
| ref.begin | learner | refId, width, height, mime, bytes, chunkSize, parts, sha256, corners in normalized TL TR BR BL order |
| ref.end | learner | refId |
| ref.ready | helper | refId, sha256 |
| ref.cancel | learner | refId, reason |
| draw.put | helper | refId, actionId UUID, baseRev, tail and tip normalized pairs |
| draw.clear | helper | refId, actionId, baseRev |
| state | learner | refId, rev, arrow or null, tracking, lastActionId or null |
| sync | helper | refId, knownRev |
| status | learner | refId, rev, tracking, reason |
| nack | either | reason code, offendingSeq, currentRev if known |

Example valid drawing control, assuming the reference has been acknowledged and epoch 3 is live:

    {"v":1,"kind":"draw.put","epoch":3,"seq":7,"body":{"refId":"d2ceac9a-468f-4d1c-a2da-729bce7ae7f6","actionId":"1013a188-8b1b-473f-9c4e-1fe126403e54","baseRev":0,"tail":[0.31,0.42],"tip":[0.58,0.67]}}

Coordinates use continuous image edges in [0,1]. Both endpoints must lie inside the selected polygon. Zero-length arrows fail. Track status enum acquiring, locked, lost, paused, unavailable. Confirming an arrow means accepting its placement, never confirming that a physical task succeeded.

## State ownership

Learner owns active reference, committed drawing, revision and tracking state. Begin at rev 0 and empty arrow for each new reference. Helper emits only completed gestures, with at most one action awaiting acknowledgement. Learner validates channel role, epoch, reference ready, action ID and baseRev before atomic replacement. Increment rev once. Publish state with action ID. A repeated ID returns current state with no second write. Store last 128 IDs per reference. Older repeats fail revision check. A local clear immediately erases, increments rev and publishes. Concurrent stale put receives nack and state. Never merge incompatible edits.

If ack missing after 2 seconds show pending and ask for sync. Do not render success by timeout. Status reports on transitions only. Never draw if ref, epoch or revision mismatches. On reconnect invalidate old channel, cancel incomplete bytes and hide overlays. If the learner explicitly reconfirms an available reference, transfer under a new ID and send a fresh snapshot. Otherwise capture anew. Do not silently restore a cancelled step.


---

**File — 07-tracking.md**

# 07 | Spatial implementation and numerical tests

## Transform convention

Use four spaces: R reference pixels, T tracking-frame pixels, V decoded live video pixels, D displayed CSS pixels. World coordinates and depth do not exist in M1. One matrix maps column vectors in R directly to T. Never compose an unbounded chain of frame-to-frame estimates. Normalize homogeneous points by the third component and reject a near-zero denominator.

For reference size W,H and contain viewport w,h:

    s = min(w/W, h/H)
    dx = (w - W*s)/2
    dy = (h - H*s)/2
    u = (pointer.clientX - rect.left - dx)/(W*s)
    v = (pointer.clientY - rect.top  - dy)/(H*s)

Use the content box without borders or padding. Reject letterbox taps outside [0,1]. Use object-fit contain centered throughout M1. Store normalized continuous coordinates; render at (u*W,v*H). Do not mix canvas backing pixels and CSS pixels. Set canvas.width to rounded CSS width times devicePixelRatio and scale the drawing context once after resizing. Use the actual ratio after rounding. ResizeObserver invalidates layout matrices. CSS mirroring is disabled.

For the live overlay compute D = contain(V→D) × scale(T→V) × H(R→T) × [uW,vH,1]. Divide by homogeneous z. Reference feature extraction on a downscaled image must return points rescaled to R before fitting. Tracking downsampling preserves the full field of view. Set T long edge 640 for initial testing. If frame orientation or source changes hide the arrow, increment geometry generation and invalidate pending results. Force recapture for camera change.

**Unit oracle**: A 1280×720 image in 400×400 has scaled height 225 and top margin 87.5. Pointer (300,200) maps to (0.75,0.5). Pointer (50,50) is invalid. If R and T coincide and H translates by (+20,−10), the center (640,360) becomes (660,350). Assert round-trip error below 0.5 CSS px for accepted inputs across portrait, landscape and DPR changes.

## A1 dependency probe

Build or verify the actual OpenCV.js distribution. Exercise Mat, cvtColor, goodFeaturesToTrack, calcOpticalFlowPyrLK, findHomography, perspectiveTransform, ORB, descriptor matching and masks in the target worker. Bindings differ by build. If exports are missing build a pinned Emscripten wrapper exposing tested C++ calls for core, imgproc, features2d, calib3d and video. Do not rely on global cv becoming ready before WASM resolves. Provide worker ready or typed error. Self-host loader and WASM. If unsupported, offer pinned still guidance only.

## Tracker implementation

1. Decode the final reference. Convert RGBA to grayscale. Mask the chosen quadrilateral, removing external corners. Reject a region smaller than 15% of the frame or with fewer than 40 distributed features at initialization. Offer move closer or use a more textured surface. Reject repetitive-only patterns. Store ORB descriptors and original R positions. Use separate grayscale buffers for current and previous T.
2. Acquire on a fresh frame using ORB, Hamming nearest two, distance ratio initially 0.75 and mutual consistency. Reject duplicates and ambiguous competing regions. Require at least 16 candidate correspondences. Fit R→T with RANSAC reprojection tolerance 3 T pixels. Reject singular or reflected projections. Seed LK with accepted inliers and their immutable R coordinates.
3. While locked, track last T points into current T with pyramidal Lucas–Kanade, initial 21×21 window, maxLevel 3. Run reverse optical flow. Keep successful finite points in bounds with forward-backward error ≤1.5 T pixels. Refit R→current T from original reference correspondences. Refresh descriptor matches at least every 500 ms and when fewer than 24 tracks remain. New points need verified reference correspondences.
4. Initial acceptance thresholds: at least 12 inliers, ratio ≥0.65, median inlier error ≤2 T px, reference inlier hull covers ≥20% of selected area, points in at least 3 of 4 panel quadrants. Projected polygon must be convex with consistent orientation, visible target, finite corners and credible area. Reject jumps over 20% frame diagonal between adjacent valid frames until reacquired. Verify the tip has nearby support and local texture consistent with the reference. Mask the arrow for local occlusion or insufficient support even when the outer frame still matches.
5. Require 3 consecutive acceptable matches to lock. Hide immediately on any failed gate. A main-thread freshness watchdog clears guidance when the last processed capture is older than 180 ms, the tab hides, video stalls or a generation changes. A stale worker result may never revive an arrow. Use capture timestamps in a common monotonic clock, not completion time. Reacquire against the original image. If more than one plausible match exists require manual realignment, never choose by proximity alone.
6. Smooth projected corners only after valid geometry if jitter warrants it. Measure lag and tip error before adopting smoothing. Do not extrapolate through tracking loss. UI says alignment uncertain rather than reporting a guessed confidence percentage.

## Resource ownership

Use requestVideoFrameCallback where available. Fallback to animation frames only when decoded video time changes. One transferred ImageBitmap in flight; skip busy frames, never queue a backlog. Worker returns frameId, epoch, refId, generation, capturedAt, status, matrix and diagnostic counts. Close transferred bitmaps in finally. Free cv.Mat, vectors, keypoints, masks, detector and matcher handles explicitly. Reuse scratch buffers. Stop callback loops on pause. Test 30 minutes with forced loss and repeated recapture. If slow, downsample and recalibrate thresholds before broadening support. Never extend the freshness timeout just to make the UI look stable.

All cutoffs above are starting parameters. Tune on a development corpus, freeze versioned settings, then evaluate unseen devices and scenes as specified in 12.


---

**File — 08-client.md**

# 08 | Web implementation

## State and module boundaries

Use independent machines for room, local media, peer connection, reference and tracking. Derive UI from their combination. Avoid a single isConnected flag. Model a reducer with a pure transition function and an effect runner. Associate asynchronous effects with session instance, connection epoch, reference ID and layout generation. Drop callbacks for obsolete scopes. Never use React rerenders for individual video frames.

| Module | Responsibilities |
|---|---|
| SessionController | Own room cookie requests, CSRF, WebSocket, peer, timers, teardown and retry state |
| CaptureSource | Request camera, expose decoded dimensions, acquire still, pause and stop tracks |
| ReferenceTransfer | Encode, chunk, verify, cancel, timeout and announce readiness |
| AnchorEngine | Worker lifetime, timestamp checks, validity and projection |
| OverlayRenderer | Pure normalized coordinate transforms and Canvas rendering |
| GuideReducer | Revisioned actions and derived status text |
| TutorialStore | Disabled in M1. Explicit save and deletion in M2 |

## Rendering order

Place video and overlay on the same positioned rectangle. Keep the arrow tip at target; draw the shaft and label away from the button. Use a contrasting outline and a fixed CSS arrowhead size. Clip to content. Label frozen views with a persistent badge and captured time relative to the session. Keep live audio during annotation. The helper's main editor always shows the transferred still; selecting the live thumbnail cannot create a mark.

Use pointer capture for drawing, handle pointercancel, reject release outside the region. Normalize only after computing the current bounds. Provide an accessible two-click tail and target alternative plus keyboard placement with arrow keys, Enter commit and Escape cancel. Restrict touch-action none to the drawing area. Provide corner handles and a keyboard fallback for region selection.

## User control

- Request permissions just in time. Explain that the approved peer can see the live scene and may take screenshots. Never promise that a peer cannot record.
- Pause camera must blank remote video, stop the physical track and halt local tracking. Tell the other side capture has paused. Audio has a separate visible control. On visibility loss hide guidance and pause capture by default. Foreground resume requires a gesture. Returning from a share sheet may require explicit resume.
- Show connection, microphone, camera and tracking state with text and icons. Use accessible names, visible focus, sufficiently large targets, high contrast, reduced motion and screen-reader live regions for transitions only. Keep the End control reachable in portrait, landscape, zoom and on-screen keyboard layouts.
- Explain when a step is frozen, sent, received, anchored or lost. Never let a spinner cover a stale arrow. On lost alignment show an outline of the intended region with no actionable tip.
- Handle browser Back, component unmount, pagehide, media track ended and explicit hang-up. Stop capture first. Use an idempotent disposer. React development double mounts must not create two rooms or cameras. Keep server expiry as a final fallback if unload events never arrive.
- Avoid caching invite responses or camera images in a service worker. Version-cache only static build assets if offline tutorial mode is implemented.


---

**File — 09-tutorials.md**

# 09 | Saved guidance and skill transfer

## M2 recording pipeline

Record approved stills and step actions only. No continuous call recording. Start with learner-owned files. Require both people to accept a clear explanation of what will be saved and shared. Show recording state to both, allow stop at any time. Denial keeps live support working. Allow cropping and redaction before saving; recalculate reference features after redaction and transform coordinates to the saved crop. If the target or required landmarks are removed, require recapture. Show the exact saved version for approval.

1. Create local draft on explicit Start tutorial. Choose product model, surface name and revision. Never capture serial labels, passwords or faces intentionally.
2. Save the accepted reference once by digest. Helper adds a short plain-text instruction and arrow. Learner reviews the exact step and chooses Save step or Discard. Store only the final accepted action. A new physical configuration requires a new verified capture.
3. Save assets and manifest transactionally in IndexedDB. Handle quota errors with an unsaved warning, export option and retry. Never show Saved before commit. Reopening the browser must load the same step order.
4. Publish an immutable local revision. Editing forks a draft from that revision. Support review, reorder, delete and preview. Before export show every included asset and require consent for distribution. A downloaded copy cannot be remotely revoked.
5. Package a manifest and JPEG files as a portable archive. Schema fields below are mandatory. Bound compressed and expanded input, number of files and decoded pixels. Reject traversal, duplicate names, links, HTML, unsupported versions, external URLs, executable payloads, unknown MIME and digest mismatch. No scriptable SVG or arbitrary markup. Parse into isolated temporary storage and commit only after full validation.

| Entity | Fields and constraints |
|---|---|
| Manifest | format=handover, version=1, tutorialId UUID, revision positive integer, title ≤100 chars, model and variant ≤100, ordered steps 1–50, assets by SHA-256 |
| Asset | path assets/{digest}.jpg, width, height, byteCount, digest; ≤1 MiB each; total uncompressed ≤25 MiB including manifest |
| Step | stepId UUID, refDigest, normalized corners TL TR BR BL, optional arrow tail/tip, instruction 1–400 plain characters, completion=manual |
| Consent | scope local or export, accepted time and version of disclosure; keep session credentials and identities out of exports |

## Replay on another copy

Show model and label comparison, require the user to confirm the same variant and surface. Request camera permission locally. Compute ORB features anew from saved pixels and acquire with 07. Show a reference thumbnail beside the live panel before accepting. If alignment is ambiguous use the four-corner confirmation tool and recheck local landmarks. Never project when a near-identical variant has a different target layout. Require manual confirmation before advancing. Changing surface makes the old transform invalid. Support back, repeat, skip with explicit warning and end. Without live lock offer the saved still as clearly labeled reference only.

Test two independently printed copies at different scales, one wrong revision with two labels swapped, one mirrored page, cropped panel, glare and partial occlusion. The second phone must replay the exported file with the original helper offline. Score withheld scenes separately. Correct alignment is not proof that a step has been physically completed.

## M4 experimental Ghost Hands

Use two reference mats with four clearly distinguishable ordered corners. Obtain explicit helper camera permission. Run the pinned MediaPipe hand model locally in a separate worker. Register each tabletop independently. Project the helper's 2D wrist and fingertip coordinates into normalized table coordinates using the inverse expert transform and then into the learner image with its forward transform. Only points near the plane are meaningful. A raised hand produces parallax. Label the result approximate, use a fading fingertip path before attempting a full skeleton, and avoid claims of depth or force.

Use a separate unordered channel with maxRetransmits 0. Transmit normalized x/y, handedness, gesture state, sequence and anchor ID at most 15 Hz. Drop stale sequence numbers and packets with unknown anchors. Clear after 200 ms without updates. Distinguish left and right hands and unmirror before transformation. Test contact traces against known printed paths. Reject crossed or lost hands and hide on either mat losing registration. Do not ship in M1–M3, and never instruct dangerous maneuvers.


---

**File — 10-cloud.md**

# 10 | Cloud and persistence

## Profile A — local private development

Use Wrangler local mode for the actual Worker and Durable Object code. Serve assets and WebSocket route from one trusted origin. Browser-to-browser media uses available ICE paths. Test TURN separately. Temporary tunnels, laptop hosting and localhost are not durable production infrastructure. Private tests may use existing hardware. Record network requirements and verify that no deployed resources are needed for CI.

## Profile B — public M1 pilot on a free plan

Use one Cloudflare Worker with static assets, router and SQLite-backed Durable Objects. Each room gets a distinct object. Deploy to a provider-generated HTTPS origin with an isolated staging environment first. Do not buy a custom domain. Keep the asset path for WASM immutable and compare its actual size to current limits. Hibernating sockets should persist membership via attachments and recreate any state on wake. Avoid frequent socket heartbeats that keep the object billable. No frame data in the cloud. TURN, when used, relays encrypted packets and consumes network resources.

1. Verify the account's current free quotas, per-file limit, required billing setup, rollback and relay policy against 15. If activation requires paid billing or overage exposure without a hard stop, leave that dependency off. A direct-only pilot must disclose that some networks will fail.
2. Commit wrangler configuration with separate binding names and migrations per environment. Route /api/v1/* before the app fallback. Dry-run with the pinned CLI, inspect bundle and validate worker compatibility_date. Use wrangler types and wrangler deploy --dry-run against the intended environment configuration.
3. Authenticate interactively for authorized setup, then use a least-privilege scoped deployment token in protected CI. Keep staging and production secrets separate. Verify the generated hostname, allowlisted Origin and HTTPS permissions. Do not log authorization headers.
4. Deploy the exact CI artifact to staging. Run invite race, real phone call, reconnect, freeze transfer, stale arrow and cold-start validation. Simulate quota exhaustion through isolated fault injection. Return a visible unavailable response; do not retry stampedes.
5. Obtain release approval, ship an immutable version and retain the last compatible revision. Roll forward schema first. An old Worker must tolerate new persisted rows. Never remove the room namespace on rollback.
6. Start admission caps conservatively. Track resource use per successful session, rejected sessions and idle sockets. Disable new room creation before exhaustion where counters allow. App admission caps cannot guarantee provider billing caps. Keep the account on genuinely free products if zero spend is mandatory.

## Profile C — optional private tutorial library

Only add this after real users need cross-device storage. Go with net/http, pgx and PostgreSQL. Run with Compose on existing hardware behind a trusted HTTPS reverse proxy. Use a private local volume first and a storage interface for optional S3-compatible object storage. A publicly reachable hosting target and off-host backup are additional dependencies. Keep M1 and local replay usable when this service is absent. Never call a local database cloud-hosted.

### Storage model

Use UUIDs, timestamptz, foreign keys, unique constraints and migration tests. Keep separate DB roles for app, migrator and backups. Tables:

- users(id, provider, subject, created_at), unique(provider,subject). Use established OIDC login with Authorization Code and PKCE, server-managed session, exact redirects and protected state. No ad hoc password manager.
- tutorials(id, owner_id, title, current_rev, deleted_at). Owner index includes active records.
- revisions(tutorial_id, rev, manifest_json, manifest_digest, created_at), primary key(tutorial_id,rev). Immutable.
- assets(id, owner_id, sha256, object_key, size_bytes, state, created_at), unique(owner_id,sha256). Deduplicate within owner only. Random private object keys.
- revision_assets(tutorial_id,rev,asset_id) with composite revision FK. Enforce ownership in transaction.
- grants(id,tutorial_id,recipient_id,access,expires_at,revoked_at). Read-only in v1. Validate authorization on every manifest and blob fetch.
- operations(owner_id,idempotency_key,body_hash,result,expires_at), unique owner/key. Same key with changed body returns 409.
- jobs(id,kind,dedupe_key,status,available_at,attempts,lease_until,lease_token,last_error_code). Partial indexes for ready and expired jobs. No plaintext private data in logs.

### API and transactions

POST /library/v1/uploads reserves an owner-scoped upload. PUT bytes through authenticated bounded streaming. Decode, check pixel size, re-encode and verify the final digest. If re-encoding changes bytes, return canonical digest and require a new reviewed manifest. POST /tutorials creates an empty draft. POST /tutorials/{id}/revisions uses Idempotency-Key and If-Match. In one transaction lock the tutorial row, verify ownership, current revision and every available asset, append revision, update pointer, record response and enqueue derivative tasks. Return 201 with ETag. Stale version gets 412 and a reload option. Concurrent retries must create one revision. Cancel orphaned uploads after 24 hours.

GET /tutorials/{id}/revisions/{rev} and GET /assets/{id} require active owner or grant. Never rely on the object ID alone. POST /tutorials/{id}/grants allows an owner to share with a named authenticated recipient after preview. DELETE grant revokes reads immediately. DELETE tutorial sets a tombstone and removes live access synchronously, then deletes unreferenced assets within the stated retention window. Access checks precede cache reads. Private responses use no-store. Existing downloaded copies are outside the system's control.

Claim jobs using FOR UPDATE SKIP LOCKED in short transactions. Renew 60-second leases every 20 seconds. Commit results only with the current lease token. Retry with jitter at 1, 5, 30 and 120 minutes then quarantine. Alert on oldest queued job and deletion deadline. Kill a worker after blob write and before DB commit. Verify retry cannot duplicate visible assets. Use SQL jobs until measured throughput or independent replay consumers justify a broker. Kafka is unnecessary for two-peer drawing.

### Infrastructure as code

Choose one owner for each resource. Wrangler owns Worker and room migrations. Use OpenTofu only for additional supported resources when required. Pin provider versions, inspect plan, store sensitive state privately and never run auto-approve on live infrastructure. Verify drift in CI without credentials in forked builds.


---

**File — 11-trust.md**

# 11 | Privacy, security and misuse prevention

## Data inventory and defaults

| Item | Where | Lifetime and control |
|---|---|---|
| Camera and audio | Local tracks and approved peer via encrypted WebRTC | Stop on pause or end. No default recording. A recipient can still record externally. |
| Reference and arrow | Peer memory | Destroy on replacement or end. No service-worker cache. |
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
- Check dependency advisories and licenses at build time. Track exceptions with owner, expiry and actual reachable risk. Run Go race tests for B2 and isolate media processing. Do not grant CI write credentials to untrusted pull requests.

## Security review exit

An independent reviewer attempts room substitution, stale-cookie resume, cross-origin upgrade, unauthorized replay, double redemption, malformed data-channel input, revoked tutorial access and unintended recording using local fixtures. Confirm no private data in artifacts or cloud logs. Block release on media before approval, cross-room access, object access after revocation, leaked secrets or persistent tracking after lost consent.


---

**File — 12-tests.md**

# 12 | Verification plan

## Test layers

Run schema, geometry and reducer tests before integration. Use real local room bindings, browser WASM and two separate browser contexts for integration. Chromium fixture video is valid for CI regression only. Keep generated frames, media flags and test login code out of production bundles. Never use public strangers or live accounts for faults. End each case by closing both contexts and verifying room cleanup.

Record commit, build hash, OS, browser, device, capture resolution, network, RTC candidate type, CV build, settings, trial count and exclusion reasons. Use monotonic timers. Do not subtract timestamps from unsynchronized devices. For end-to-end measurements time helper send to learner acknowledgement back at helper, or record both screens together with permission. Report p50/p95 and raw denominators.

## Required test cases

| ID | Procedure | Pass condition |
|---|---|---|
| R01 | Create, redeem, inspect network before approval, reject and retry old link | No outbound tracks or forwarded media descriptions before approval. Rejected credential fails. |
| R02 | Run 20 concurrent redemptions for one fresh invitation | Exactly one pending peer, no third participant, atomic durable state. |
| R03 | Expire clock, restart room object, replay cookie and old socket events | Deadlines survive wake, unauthorized data rejected, no cross-room effects. |
| R04 | Remove cookie, alter Origin, send wrong role or oversized frames | Explicit rejection and bounded resources. No sensitive diagnostics. |
| R05 | Open two rooms in separate profiles and exchange distinct markings | No reference, approval or state crosses rooms. |
| M01 | Deny mic, allow camera. Then deny camera separately | Visual-only call possible in first case, no hidden capture in second. |
| M02 | Two contexts, genuine peer connection, glare, ICE before description and out-of-order old generation | One active video sender, correct audio directions, no stale candidate crash. |
| M03 | Separate networks, then relay-only with authorized TURN | Selected pair recorded, media and channel both work. Relay gate remains open if unavailable. |
| M04 | Disconnect Wi-Fi, restore within grace, repeat beyond grace | No stale arrow. One new epoch on reconnect, new consent required after expiry. |
| M05 | End while offline, background, rotate, change camera and return | Physical track ends on pause/end, new generation on source change, no resurrected overlay. |
| C01 | Unit oracle in 07 plus 1,000 seeded random contain round trips | Under 0.5 CSS px round-trip error, bars rejected, no DPR double scaling. |
| C02 | Transfer real still with chunk boundaries 1, exact cap and final partial payload | Peers agree on digest, same corners and normalized endpoint. |
| C03 | Inject missing, duplicate, stale, bad digest and oversized chunks in isolated harness | Incomplete bytes discarded, no editor unlocked, bounded memory and retry. |
| C04 | Send stale put during clear, replay same action and delayed ack after reference swap | Revision monotonic, no duplicate commit, no stale rendering. |
| C05 | Saturate buffer and request clear while transfer active | Backpressure observed, memory bounded, clear takes priority and no phantom success. |
| V01 | Known pixel transform corpus and measured reference landmarks | Meets accuracy gates below. |
| V02 | Cover target only, cover panel, switch to similar panel, then leave scene | Tip hidden on invalid support. No confident wrong target. |
| V03 | Restore known panel after five seconds. Repeat with similar controls | Recovery only after lock conditions. Ambiguity prompts realignment. |
| V04 | Delay worker 500 ms and send previous generation result after resize | Watchdog hides overlay and rejects late result. |
| V05 | Thirty-minute call, 30 recaptures, 10 loss/recovery cycles | No orphan tracks, timers or unbounded WASM allocations. |
| U01 | Complete task with keyboard, 200% zoom, narrow portrait and screen reader | Controls reachable, focus logical, no disruptive frame announcements. Record limitations for visual task. |
| U02 | Compare voice-only vs anchored guidance on matched physical tasks | Report success, time and wrong selections honestly. No inferred benefit from automated tests. |
| P01 | Inspect network, storage, logs and caches after a call | No persisted room image/audio or bearer secret. Operational retention conforms to 11. |
| T01 | Export/import on a second phone with helper gone | Same order, annotation and source; equivalent copy aligns. Wrong revision rejected or requires review. |
| T02 | Corrupt archive, quota failure and deletion | No partial saved success; private assets removed when unreferenced. |
| L01 | Two edits against same ETag, retry first idempotency key | One revision, stale write 412, same-key retry returns original. |
| L02 | Kill processing worker mid-job, revoke grant, delete and restore backup in isolation | No duplicate output or renewed revoked access. Content retention verified. |

## Vision benchmark

Use five development and five previously unseen textured flat surfaces minimum. Split by physical object before tuning. Collect owned, consented clips under diffuse and low light, lateral translation, moderate tilt, scale variation and return from occlusion. Add difficult negatives: blank panel, glare, repeated keypad, near-identical different layout, another copy visible simultaneously, motion blur and hands covering just the target. Include actual camera motion, not only transformed stills.

For repeatable math tests warp a known checkerboard or owned image with independent known transforms. Test transforms in both directions. On real clips, two reviewers independently label known target centers and surface visibility on sampled frames. Resolve disagreements exceeding 1% of panel diagonal before scoring. Label at least 200 visible frames and 100 missing or ambiguous frames across held-out clips. Record continuous video around loss separately to measure hide latency. Do not use the tracker's own estimates as ground truth.

    normalized_error = euclidean_distance(rendered_tip, labeled_tip) / visible_panel_diagonal
    coverage = visible_supported_frames_with_tip / all_visible_supported_frames
    wrong_lock_rate = incorrect_or_unsafe_rendered_frames / all_evaluated_frames

Evaluate the actual displayed overlay on the rendered live frame including lag, not merely the predicted center on the earlier tracking input. A hidden tip is a coverage miss on supported frames. It never becomes a zero-error sample. Separately count every wrong-button event regardless of numeric error. Report per-device results and worst cases.

## Proposed M1 acceptance, adjust only prospectively with rationale

- Supported envelope is a single known, textured, rigid panel under even light filling 30–80% of frame, controlled slow camera motion, tilt up to about 25 degrees and target diameter at least 6% of panel diagonal. Document actual tested distances and excluded conditions.
- Visible-frame coverage ≥90% after acquisition. Median normalized error ≤1% and p95 ≤2% on displayed tips. Zero wrong-button locks in the held-out suite. A single confident wrong match blocks release pending a regression test. These are scope-specific observations, not universal guarantees.
- Hide on rejected frame immediately; measured loss-to-hide p95 ≤250 ms and stalled-worker watchdog 180 ms plus render scheduling. Reacquisition p95 ≤2 seconds on unambiguous return. At least 10 processed frames/s median on the named supported phone. Record visible stutter and battery/thermal degradation.
- Over 20 connection attempts per advertised network profile, ≥19 succeed without a manual restart. Admission to first video and channel readiness p95 ≤10 s under stated conditions. Across 100 arrows after reference transfer, acknowledgement round trip p95 ≤500 ms on tested Wi-Fi. Separate cellular measurements. Expose failures, never discard retries.
- Zero consent, cross-room, stale-marker or post-end camera failures. No unresolved release-blocking defects. If the device fails the scope, narrow published support or provide explicit still-only fallback and keep the tracking gate open.

## Human usefulness study

Recruit consenting adult pairs using non-sensitive tasks. Alternate condition order and use matched different targets to reduce memory effects. Give both helpers identical goal cards, prohibit physical intervention and use the same two-minute cutoff. Record successful first choices, time including capture setup, wrong attempts, tracking interruptions and a short ease rating. Report count, median and distribution by condition. A small pilot is exploratory. If capture effort outweighs benefit, simplify the interaction before expanding scope.


---

**File — 13-operations.md**

# 13 | Production hardening and operations

## CI pipeline

1. Pull requests run dependency lock validation, formatting, lint, strict type checks, secret scan, schema generation drift checks, unit and integration tests. Use isolated ephemeral storage. No deployment secrets for forks.
2. Build the pinned WASM and web bundle or verify pinned artifacts by digest. Run production-like e2e including real WebRTC in test browsers. Store sanitized reports, SBOM, licenses, bundle sizes and SHA-256 checksums. Make test asset leakage a hard failure.
3. Promote the same artifact to authorized staging. Run browser and physical smoke gates from 12. A browser engine update reopens critical compatibility checks. Record exact versions. Protect release approvals and never rebuild a different artifact silently.
4. Apply additive changes first. Keep v1 and previous client compatibility through active room expiry. Use immutable asset URLs and short-lived HTML caching. Maintain a tested previous build. Roll out to a small allowed group, then broader users only after reviewing logs, privacy and quota consumption.
5. For a schema change ship a reader aware of both formats, migrate in bounded batches, verify counts and allow older sessions to drain before removal. Never downgrade durable state destructively to roll back code.

## What to measure

| Signal | Source and dimensions | Response |
|---|---|---|
| Admission failures and room creation | Worker by coarse status | Investigate abuse, clock, cookies or provider limits. |
| Approved to ready latency | Browser monotonic duration by release and support tier | Split capture, signaling and ICE time. |
| ICE failures and relay share | Peer stats with only connection category | Check credentials, transport reachability and relay budget. |
| Reference duration, rejected chunks and ack RTT | Peer protocol counters | Check backpressure, digest, cap and stale epochs. |
| Tracking fps, input age, loss transitions and worker restarts | Client aggregates with opt-in | Disable unreliable tracking tier if needed. |
| Quota use and request failures | Provider counters | Stop new admissions before limits where feasible. |
| Job age, retries, DB pool waits and deletion backlog | Optional Go service | Scale only the measured bottleneck. |

Use OpenTelemetry in Go for HTTP, SQL and job spans. Export locally via collector to Prometheus/Grafana and a trace backend if needed. Cloud Worker telemetry can stay in provider tooling. Do not fake end-to-end tracing across encrypted peer traffic. Browser aggregate telemetry must be optional, bounded and visibly documented. No raw points, IDs, URLs, bodies, images or room labels. During a small pilot review every failure. At larger volume alert on sustained join failure >5% over at least 20 attempts in 15 minutes, p95 setup >10 seconds or any privacy incident. Add a quota alert before 70% of actual limits. Record who receives it.

## Load and scaling

Run k6 against isolated local or approved private staging only. Require ALLOW_LOAD_TEST=true plus an explicit allowlisted nonproduction URL. No load against public TURN infrastructure. Exercise real create, redeem, approve, upgrade, message exchange, heartbeat and close paths with valid state. Keep test sessions isolated. Warm up with 5 pairs for 2 minutes, then 10, 25 and 50 simultaneous rooms for 5 minutes each if within agreed resource budgets. Run 30 minutes at the last stable level. Abort on 5xx above 2%, runaway allocation, quota guard or impact outside staging. Report sample count, error breakdown, p95 and p99, CPU, memory and cost per room. Rate-limit exceptions must remain staging-only and be documented.

WebSocket load is not a media benchmark. Separately run a bounded browser cohort of real RTC calls. Profile browser CPU and relay bandwidth. Estimate one-way relayed egress as outbound bits/s × seconds ÷ 8; sum media directions and add measured overhead. Verify provider accounting. Room objects already shard by room ID. Keep the signaling service off the video path. Scale the library independently using bounded worker pools and DB connection budgets. Measure queue age and disk. Never push frame-by-frame tracking to the cloud by default.

## Incident cards

- **Camera still active after end**: stop release, show immediate browser/site permission revocation guidance, reproduce across page lifecycle events, inspect surviving tracks and close duplicate controllers. Ship only after M05 passes.
- **Marker on wrong object**: disable live projection on affected build. Permit clearly labeled still mode. Capture a reproduction with consent using a non-sensitive surface. Add a negative test, fix ambiguity and repeat held-out evaluation.
- **Calls fail outside Wi-Fi**: check candidate type, short-lived credential expiry, TLS and relay transport. Test forced relay. Mark direct-connect limitation. Do not log candidate strings or relax origin checks.
- **Stale clients after deploy**: pin protocol negotiation, reject incompatible majors with a refresh prompt outside active calls. Roll back Worker and matching asset manifest. Verify joining and cleanup with fresh and previous clients.
- **Quota exhaustion**: stop new admissions, preserve local End, expose retry timing, do not auto-upgrade billing. Review rate counters before restoring.
- **Data exposure**: disable affected access, revoke secrets and grants, restrict evidence, identify scope and involve the operator for applicable reporting. Do not redistribute sensitive incident material.

## Optional library recovery

Set an initial target of ≤24 hours data loss and ≤4 hours restore time for saved content only. Do not promise until measured. Nightly encrypted backup of PostgreSQL plus matching immutable asset manifest to a separate approved device. Keep seven daily backups with a documented deletion policy. Record checksums and protect keys separately. Monthly restore to isolated empty storage. Apply migrations, reapply the deletion/revocation ledger, check assets and authorization, replay a consented test tutorial and measure duration. Do not expose restored data if deletion state cannot be verified. Live rooms intentionally expire rather than restore into open calls.


---

**File — 14-evidence.md**

# 14 | Evidence, handoff and definition of done

Create work/ledger.md and work/evidence/<ticket>/<date>/ in the implementation repository. Keep private raw footage out of Git. Record only approved redacted summaries. Status values: unstarted, running, failed, blocked, verified. The release owner signs a scoped decision separately. Empty fields are unknown, never passes.

## Copy for each ticket

    Ticket / owner / date:
    Base revision / change identifier / artifact digest:
    Environment and exact installation commands:
    Reproduced failure or acceptance test:
    Implementation and trade-off:
    Commands run, exit codes, passed/failed/skipped counts:
    Real devices, network, server profile, browser and OS:
    Sanitized output paths and reproducible inputs:
    Threshold, observed value, sample size, rejected samples and why:
    Remaining privacy, performance or platform risks:
    Status and next unblocked action:

## Gates

| Milestone | Required proof | What may be claimed |
|---|---|---|
| A1/A2 risk check | Worker exports, photo alignment, camera and real RTC exchange | Technology feasibility on tested devices only |
| A6 | R and C tests, reliable exact still and audio/video | Remote frozen-frame guidance |
| M1 limited pilot | A7/A8, all R/M/C/V/U/P checks relevant to scope, two real devices, documented failures and rollback | Live anchored guidance on specified surfaces and networks |
| M1 network-ready | Forced TURN and cross-network runs plus monitored quota policy | Relay support on tested networks |
| M2 | T tests, second device and a different physical copy, helper offline | Reusable same-layout spatial instructions |
| M3 | L tests, live private storage, complete consent and recovery drills | Private tutorial synchronization on stated infrastructure |
| M4 | Per-mat measured errors, dropped-hand handling, latency and consent | Experimental tabletop trajectory overlay only |

## Five-minute acceptance run

1. On the phone use a safe real printed panel. Invite a laptop from a separate browser. Demonstrate that the laptop cannot see anything until admitted.
2. Start video, ask the helper to identify a particular small printed symbol, capture the still and mark it. Show the frozen label and acknowledgement.
3. Pan and tilt gently. Compare the rendered tip to the intended label. Cover it with a card and verify that the tip disappears. Return to the same view and verify correct reacquisition.
4. Hold up a different but similar panel. Failure to reject a wrong target is a blocking defect. Reframe, then end. Confirm no active camera or microphone.
5. For M2, load the approved exported steps on another phone. Use another copy of the same panel after the original helper leaves. Show alignment and manual step advance. Do not present stored video as a live call.

## Release record

List artifact IDs, approved scope, supported and unsupported devices, network requirements, measured setup time, coverage, target error, lost tracking latency, known issues, user study outcomes, rollback owner, quota guard, approvals and decision. Separate laboratory traffic from real use. Publish résumé metrics only after replication. If evidence is missing, say exactly what still requires people, credentials or equipment.


---

**File — 15-references.md**

# 15 | Primary references and decisions

Consult these when implementing. Record the exact versions, compatibility dates and retrieval dates actually used. Verify free-tier terms at deployment because platform rules can change. A link is a design input, never evidence that the software passed its gates.

## Browser and network

- [Secure-context capture and permission behavior](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
- [Perfect negotiation and offer collision handling](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Perfect_negotiation)
- [RTC data-channel buffering](https://developer.mozilla.org/en-US/docs/Web/API/RTCDataChannel/bufferedAmount)
- [Video frame callbacks](https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback)
- [WebRTC standards](https://www.w3.org/TR/webrtc/)
- [TURN deployment software](https://github.com/coturn/coturn)
- [OWASP WebSocket review](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html)

## Geometry and UI

- [OpenCV.js optical flow example](https://docs.opencv.org/4.8.0/js_optical_flow_lucas_kanade.html)
- [Feature matching and homography](https://docs.opencv.org/4.13.0/d1/de0/tutorial_py_feature_homography.html) — the Python example does not guarantee JavaScript exports.
- [OpenCV.js build](https://docs.opencv.org/4.x/d4/da1/tutorial_js_setup.html)
- [Hand landmarks for the web](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker/web_js)
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

## Hosting and verification

- [Durable Objects pricing and SQLite free-plan conditions](https://developers.cloudflare.com/durable-objects/platform/pricing/)
- [Hibernation API](https://developers.cloudflare.com/durable-objects/best-practices/websockets/)
- [Static assets limits](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
- [Realtime relay pricing](https://developers.cloudflare.com/realtime/sfu/platform/pricing/) — included volume does not imply a hard billing cap or eligibility without billing setup.
- [PostgreSQL SELECT locking rules](https://www.postgresql.org/docs/current/sql-select.html)
- [Playwright browser testing](https://playwright.dev/docs/intro)
- [k6 performance testing](https://grafana.com/docs/k6/latest/)

## Design decisions to preserve

1. A captured still gives a stable coordinate system despite remote video delay. Placing an arrow on arbitrary live video needs a separate exact frame mapping design.
2. Homography supports one plane. A different physical copy requires variant confirmation and new geometric validation. A 3D system is a separate research problem.
3. A cloud signaling service and local peer processing keep the baseline independent of paid AI. Storage of tutorials is opt-in. A relay can be necessary even with perfect signaling.
4. Use the simplest reliable owner for each state. Durable Object owns membership, learner owns anchors, helper proposes edits, library owns saved versions. No synchronized database writes per video frame.
5. Do not force Kafka, Kubernetes or Go into the live media path. Go and PostgreSQL have a meaningful role when persistent shared content exists.
