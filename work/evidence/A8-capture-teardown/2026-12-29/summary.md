# A8 capture teardown while permission is pending

The starting revision was `9664b8421888f119749e5983268d4ce17041b9f5` with the prior landing-page work in the working tree. The result is the uncommitted capture source, workspace, browser harness, regression tests, and documentation diff on top of that work. [ADR 0001](../../../../docs/adr/0001-cancel-pending-capture.md) records the lifecycle decision.

`npm run test:unit -- apps/web/src/media/capture.test.ts` initially exited 1 with three failures. The source accepted both late grants, and the stopped video request still attempted the relaxed-constraints retry. After the fix, the same command exited 0 with all six tests passing.

`npm run test:webrtc` exited 0 on Chromium 159.0.8154.113. A browser-owned camera track from the harness's isolated fake device was live before delivery, ended after delivery to the cancelled request, and never became the active track of that source. The regular two-context loopback also passed, including decoded 640×480 video, the guidance data channel, and local teardown.

The implementation rejects late grants independently for camera and microphone, skips the fallback camera retry after stop, and checks that the original track is still owned before the workspace creates a room. Waiting for a delayed permission response is isolated to regression tests. No physical camera or microphone was used for this verification.

Background-triggered camera pause, explicit resume, the physical-device M05 gate, and release packaging of `/cv/opencv.js` remain open. A standard app build had no loader at `apps/web/dist/cv/opencv.js`. The installed pinned upstream loader contains `new Function`, which is disallowed by the current release asset check.

The initial `npm run verify` completed `check` with lint, typecheck, 11 matching schemas, and 74 passing unit tests in 20 files before being interrupted during the web build. The resumed `npm run build`, `npm run test:rooms`, `npm run test:vision`, `npm run test:tracking`, `npm run test:webrtc`, `npm run test:e2e`, `npm run test:a11y`, and `npm run test:release` all exited 0. The room tests included R01–R05, the WASM probe found all eight exports, tracking V01–V05 passed, and the release had 13 assets. Local E2E exercised direct WebRTC with the existing unconfigured TURN response of 503. `git diff --check` exited 0.
