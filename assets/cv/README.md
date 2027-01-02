# Computer Vision Assets (`assets/cv`)

Self-hosted OpenCV.js WASM distribution recipe, license inventory, and integrity manifest for ticket **A1** / **A7**.

## Pinned Build / Package

- **Package:** `@techstark/opencv-js@4.10.0-release.1`
- **License:** `Apache-2.0` (OpenCV)
- **Unpacked size:** `11.78 MiB` (under Cloudflare Workers 25 MiB per-file static asset limit)
- **Self-hosting rule:** never load OpenCV.js from an external CDN. Serve with `application/wasm` MIME type where standalone `.wasm` is emitted.

The web build verifies the pinned input and replaces the Emscripten glue's dynamic invokers with static closures. It emits `/cv/opencv.js` and the upstream license at `/cv/LICENSE.txt`. The build output has its own digest in `npm run test:release`. The tracking worker runs with the existing `wasm-unsafe-eval` permission for WebAssembly compilation.

## Required Exports (Verified by A1 Probe)

Per [docs/spec/07-tracking.md](../../docs/spec/07-tracking.md):

- `Mat`
- `cvtColor`
- `goodFeaturesToTrack`
- `calcOpticalFlowPyrLK`
- `findHomography`
- `perspectiveTransform`
- `ORB`
- `BFMatcher` (Hamming nearest-two descriptor matching)
- Mask support (`Mat` mask argument)

Run `npm run test:vision` to execute the real OpenCV.js WASM probe.
