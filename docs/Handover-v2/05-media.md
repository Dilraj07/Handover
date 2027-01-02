# 05 | WebRTC implementation

## Capture

Use navigator.mediaDevices.getUserMedia after a user gesture. Request video with facingMode ideal environment, width ideal 1280, height ideal 720, frameRate ideal 24 max 30. Request audio independently for each participant. Never request a helper camera for release L. Use actual videoWidth and videoHeight after metadata. Wait for the first decoded frame. Set local preview muted and playsInline. Offer Tap to hear if remote audio play rejects. Do not mirror the rear-camera image.

Map NotAllowedError to permission instructions, NotFoundError to no camera, NotReadableError to camera busy and OverconstrainedError to retry with relaxed constraints. A failed audio request must not discard permitted video. Do not silently switch to the front camera. On camera switch disable guidance, detach and stop the old track, acquire the new one and replaceTrack or renegotiate. Increment reference generation.

## Peer sequence

1. Start only after approved and both sockets are ready for the same epoch. Fetch authorized ICE settings. Create a fresh RTCPeerConnection per generation. Subscribe to track, icecandidate, negotiationneeded, statechange and datachannel before attaching tracks.
2. Learner creates one sendonly video transceiver and one sendrecv audio transceiver. Put optional audio on the sender via replaceTrack. Learner creates ordered reliable channel guidance.v2 when negotiated, otherwise the unchanged legacy channel (06). Helper receives it via ondatachannel. On first remote offer helper finds offered audio transceiver, sets direction to sendrecv if sharing or recvonly otherwise and attaches its audio before answering. Do not create duplicate transceivers on renegotiation.
3. Learner originates initial offer. Thereafter use MDN perfect negotiation with helper polite, learner impolite. Track makingOffer, ignoreOffer and isSettingRemoteAnswerPending. Serialize async signaling tasks. Handle glare by rolling back on the polite side and dropping candidates belonging to ignored offers. Buffer ICE until the matching remote description is applied. Bound pending lists to 128 entries and 10 seconds. Fail visibly on overflow.
4. On track use the supplied stream or add streamless tracks to a maintained MediaStream. Prevent duplicate audio elements. Call LIVE only after connection, data channel handshake and first learner video frame at helper. Show partial states individually.
5. Route small action data through the peer channel. Video and audio may be relayed by TURN. The signaling Worker must not relay video, images or drawing chunks.
6. On disconnected hide overlays and display reconnecting. Allow 3 seconds for recovery. On failed or persistent disconnect learner initiates one ICE restart. Fetch fresh credentials as needed. If still unavailable after 10 seconds, request a new room epoch once. Back off with jitter inside the 30-second grace. Stop automatic retries when grace expires. Never resume capture after explicit pause without a gesture.
7. On teardown first hide overlay and stop all local tracks; then close channel, PC, timers and sockets, detach srcObject and request server end. The user must be able to stop capture with the server offline. Ignore callbacks from stale controller generations.

## TURN and diagnostics

Use an approved managed endpoint or coturn on an existing reachable host. Supply temporary per-session credentials from the server. Include UDP and TCP/TLS options where supported. A signaling tunnel does not provide TURN. Limit credential lifetime and refresh before restart. No permanent TURN password in JavaScript. Validate relay with iceTransportPolicy relay in a test build and inspect nominated candidate pair via getStats. Only record candidate type, transport and coarse latency. Never log IP, SDP or URLs with credentials. Without a working relay, label the pilot direct-connect only.

Sample getStats every 5 seconds during calls. Use deltas of bytesReceived, framesDecoded, packetsLost and packetsReceived. Guard counter resets, paused streams and zero denominators. If sustained quality drops, reduce outgoing bitrate or resolution through supported sender parameters, then re-evaluate. Invalidate mapping on crop or orientation change. Reconfirm geometry after resolution changes. Never treat frozen video as current.
