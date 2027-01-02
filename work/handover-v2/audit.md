# R0 audit of the current Handover app

The audit began at `9664b8421888f119749e5983268d4ce17041b9f5` with existing uncommitted v1 work. The [v2 guide](../../docs/Handover-v2/README.md) is installed alongside the original specification. The current project uses Node 22.14.0, npm 11.5.2, React/Vite, local Wrangler 4.172.1 and Chromium 159.0.8154.113 on Windows 10. The existing lockfile SHA-256 is `b1d86b4375d8afa7e2f1dc7260f0767f10a2009602e3fb96d35e242deb44d0ec`. No dependency changes were needed for this audit.

## Current data path

Learner camera → local decoded video → approved `RTCPeerConnection` → helper’s remote video. In parallel, an explicit learner capture creates a JPEG → learner selects four corners → ordered `guidance.v1` transfers the still → helper marks that exact still → learner validates the edit and tracks it on the current video. The signaling Worker brokers admission and signaling while stills and marks travel over the approved peer channel.

| Responsibility | Current owner and behavior |
|---|---|
| Capture and lifecycle | [BrowserCaptureSource](../../apps/web/src/media/capture.ts) acquires a local track, uses decoded dimensions for capture and increments the local reference generation on track changes. [SessionController](../../apps/web/src/rtc/sessionController.ts) owns room, capture, peer and end cleanup. |
| Admission and media | [Room](../../apps/signal/src/room/Room.ts) owns membership and epochs. [WebRtcPeerLink](../../apps/web/src/rtc/peerLink.ts) handles media and the ordered, learner-opened `guidance.v1` channel. [Wrangler config](../../apps/signal/wrangler.toml) maps local, staging and production bindings. |
| Reference and edit | [SessionWorkspace](../../apps/web/src/routes/SessionView.tsx), [CornerEditor](../../apps/web/src/draw/CornerEditor.tsx) and [reference transfer](../../apps/web/src/draw/referenceTransfer.ts) own the four-corner still workflow. [Guide reducer](../../apps/web/src/draw/guideReducer.ts) owns reference revision and mark mutations. |
| Tracking | [TrackingClient](../../apps/web/src/cv/trackingClient.ts) uses decoded frame callbacks with an animation-frame fallback and caps work at one bitmap in flight. The [worker](../../apps/web/src/cv/trackingWorker.ts) downsamples frames. [OpenCV tracking](../../apps/web/src/cv/opencvTracker.ts) matches still pixels to tracking-frame pixels with ORB, homography, optical flow and local target appearance checks. |
| Overlay and clocks | The tracking client timestamps input with learner-local `performance.now()`. The [watchdog](../../apps/web/src/cv/trackerCore.ts) checks epoch, reference, generation and freshness. [Geometry](../../packages/geometry/src/index.ts) and the [renderer](../../apps/web/src/draw/renderer.ts) compose reference → tracking → decoded video → centered CSS display, with backing DPR applied at Canvas setup. There is no shared helper/learner frame clock or historical frame buffer. |
| Verification | [CI](../../.github/workflows/ci.yml) uses the pinned install and checks lint, types, schemas, unit tests, local rooms, desktop browser WASM and tracking, WebRTC, accessibility, privacy and release assets. |

## Compatibility and invalidation

The [strict v1 contract](../../packages/contracts/src/protocol.ts) implements `hello`, reference request/begin/end/ready/cancel, draw put/clear, marks add/undo/state, state, sync, status and nack. Binary transfer uses HVR1. Multiple marks negotiate through the existing `hello` feature list. There is no approved-room protocol intersection or v2 channel today. A mixed-client compatibility matrix must precede enabling a new channel.

Pause stops the track and discards the staged and shared still. A changed room epoch disposes the tracker and cancels transfers for the old reference. The Canvas clears on loss, hidden tab, unavailable video, or a disconnected peer. The worker watchdog rejects obsolete results and expires locked geometry after 180 ms. The capture generation, worker geometry generation and room epoch are separate values. Source-dimension changes need explicit review before v2 because the current overlay reads current decoded dimensions while the transform originates in an earlier frame. The workspace also bumps tracking generation for CSS resize, whereas v2 specifies remapping CSS-only resize. The worker exposes local-only guidance results, while the current renderer requires the panel lock and a panel homography. Browser lifecycle coverage still needs an explicit `pagehide` case. The workspace currently disposes on React unmount, with no explicit `pagehide` handler in `apps/web/src`. These are source observations, with no new physical failure attributed to them.

## Reported scenarios and evidence

| Scenario | Local evidence and remaining check |
|---|---|
| Small camera pan on a fixed textured target | Existing `test:tracking` isolates known translation and rotation/scale transforms. Three or more physical repetitions with a static control remain unrun. |
| Independent object movement and transparent glass | The same suite has a moving textured patch and unrelated replacement, including a case where the background match fails. The physical patterned book, clear glass and patterned sleeve comparison remains unrun. Keep a transparent surface outside the measured support envelope. |
| Handheld shake and lost alignment | Existing tests cover synthetic loss, late results and reacquisition. Handheld shake, physical blur, dropped-frame distributions and an external comparison against displayed truth remain unrun. |
| A still feels like messaging | The current UI requires the learner’s capture and four corners and supports arrows, circles and pins. It lacks direct live selection and motion actions. The comparative usefulness trial remains unrun. |

Repeat the [v2 physical procedure](../../docs/Handover-v2/16-field.md) on an approved trusted HTTPS origin. Use the same camera position and lighting for static, patterned moving target, clear glass and glass with a paper band. Separate camera motion from target motion. Run at least three repetitions per reported behavior, log rejection, transform age and duration without sending or saving private media here, and score the displayed overlay independently. No phone, trusted HTTPS staging or TURN was available in this local audit.

## Desktop baseline

`npm run verify` exited `0` before implementation, with 78 passing unit tests in 20 files and 11 matching schemas. Both builds, local room tests, the browser WASM and tracking suites, WebRTC, the workspace flow, automated accessibility and privacy, and the 15-file release scan passed. The run used the existing locked installation and isolated browser and room fixtures. A fresh installation and the v2 physical measurements were unrun.
