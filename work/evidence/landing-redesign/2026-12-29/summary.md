# Landing page visual refresh

Base revision `9664b8421888f119749e5983268d4ce17041b9f5`. The result is the uncommitted landing-page diff and transparent WebP asset.

## Reproduction and verification

| Command | Exit | Result |
| --- | --- | --- |
| `npm --workspace=@handover/web run build` | 0 | Baseline production build |
| `npm run test:a11y` | 1 | Baseline showed 38 text elements with gradient fills and no contour animation |
| `npm run test:a11y` | 1 | Previous local design failed the new transparency check. The source pixel was opaque and its frame background was `rgb(9, 9, 11)` |
| `npm run verify` | 0 | Final lint, typecheck, 11 schemas, 71 unit tests in 20 files, web and Worker dry builds, rooms baseline and R01–R05, WASM probe with 8 exports, tracking V01–V05, WebRTC loopback, end-to-end signaling, U01/P01 browser audit and 13 release files passed |
| `git diff --check` | 0 | No whitespace errors |

The final browser audit found zero gradient text elements and verified the original teal headline and coral eyebrow. The top-left image pixel and its container were transparent. The contour animation ran for one iteration with default motion and was disabled with reduced motion. The hero session button opened the workspace via Enter, the flow link navigated to `#how`, and the navigation session button also opened the workspace. The overflow threshold of 1 CSS pixel passed at 320, 390, 720 and 1440 CSS pixels. External requests, CSP violations, console errors and page errors were all zero in this audit.

Reviewed landing screenshots at 320, 390, 900 and 1440 CSS pixels in desktop Chromium 159.0.8154.113 on Windows 10 with local production CSP. Local screenshots are in ignored `test-results/landing-redesign/`. No physical mobile, manual screen-reader, trusted HTTPS, TURN or deployment gate was exercised. Local signaling still returned 503 for the unconfigured TURN endpoint during the passing direct-connect E2E run.

## Hero asset

The built-in ImageGen editor isolated the existing textured marble hand and lens on an alpha background, using the original pose, silhouette, lens details and coral contours as constraints. The result was encoded to WebP with the alpha channel verified byte for byte against the generated PNG. The local web asset path is `/images/hero-marble-lens-cutout.webp`. It is 265,370 bytes and its SHA-256 is `4a5ff3a1103d0a3180574f5d182276171a0756d3ada5ec2c297ea2627906c4a5`.
