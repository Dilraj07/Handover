# Centered landing hero and headline motion

The work started at `9664b8421888f119749e5983268d4ce17041b9f5` with the earlier uncommitted landing refresh in place. The resulting change is the same working-tree patch with a centered hero, a single main action, a shared navbar and hero surface, marker-free feature highlights, and a staggered headline with static coral registration corners after the entrance finishes.

The starting `npm run test:a11y` exited 1 with the expected failures for the navbar color seam, markers, and the side-by-side hero with two actions. A test of the centered intermediate build with the additional headline-effect assertion also exited 1 before the headline animation and brackets were implemented. The final `npm --workspace=@handover/web run build` and `npm run test:a11y` both exited 0.

The final focused audit confirmed a continuous navbar and hero background, no feature markers or gradient text, one hero action, and a centered headline above the transparent artwork. The heading reads “Point once. Stay locked.” as a single accessible name. Its two lines start in sequence, the coral brackets move into place once, and reduced motion leaves the headline, brackets and artwork static. The mobile navigation link reached `#how`, and both session actions opened the workspace. The audit passed its 1 CSS pixel horizontal overflow threshold at 320, 390, 720 and 1440 CSS pixels and recorded zero CSP violations, console errors, page errors, and external requests.

Final `npm run verify` and `git diff --check` exited 0. The full suite verified 11 contract schemas, 71 unit tests in 20 files, the local web and Worker builds, rooms R01–R05, the 8-export WASM probe, tracking V01–V05, WebRTC loopback, local signaling E2E, the U01/P01 browser audit, and 13 release assets.

Rendered captures at 320, 390, 900 and 1440 CSS pixels were reviewed in Chromium 159.0.8154.113 on Windows 10 and are available locally under ignored `test-results/landing-centered/`. Physical phone and manual screen-reader reviews remain open.
