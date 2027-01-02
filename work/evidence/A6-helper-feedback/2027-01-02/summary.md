# Helper still requests and surface tracking feedback

The starting revision was `9664b8421888f119749e5983268d4ce17041b9f5` with existing workspace changes. The workspace and browser regression changes are uncommitted and use the existing v1 `ref.request` and `status` messages.

- A helper can request a still after the approved data channel opens. The learner sees a notification and still controls resume, capture, and send. The notice clears when a still is captured or the channel closes.
- The helper receives updates for the current reference and revision when the learner's surface tracking state changes. The status is distinct from the mark delivery confirmation. Surface lock does not imply that any particular mark is visible.

## Reproduction

`npm run test:e2e` initially exited `1` when the request button was missing. The first build with the button delivered the request but failed the existing 1100 × 660 layout check because the learner notification persisted after capturing. Clearing the notification on capture allowed the test to continue. The next run with the request fix and before tracking feedback exited `1` waiting for the helper's surface-lock indicator.

The browser fixture uses an actual local call and initializes the bundled OpenCV worker under its production CSP. It supplies controlled worker frame results for the helper lock, loss, and recovery assertions. The fixture does not measure the quality of tracking on physical hardware.

## Verification

The final `npm run verify` exited `0`. It passed 78 tests in 20 files, 11 schema comparisons, the web and Worker builds, the room suite, the eight-export WASM probe, tracking V01–V05, WebRTC, the workspace browser regression, automated U01/P01, and the 15-file release scan. Chromium 159.0.8154.113 used local Wrangler and direct peer connectivity. The request test confirmed the camera remained paused and no editor appeared until the learner took action. The helper observed lock, loss, and recovery while the existing delivery confirmation remained visible.
