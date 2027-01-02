# 19 | Primary references and decisions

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

## Graphics and spatial calibration

- [Three.js WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer)
- [GLTFLoader](https://threejs.org/docs/pages/GLTFLoader)
- [Compressed textures with KTX2Loader](https://threejs.org/docs/pages/KTX2Loader)
- [Camera calibration, robust transforms and solvePnP](https://docs.opencv.org/4.x/d9/d0c/group__calib3d.html)
- [WebRTC relay connectivity](https://webrtc.org/getting-started/turn-server)

Check actual WASM symbol availability, device support and measured decoder behavior in R1. Never infer that every C++ routine is exported in JavaScript. The proposed architecture is a design decision subject to the verification protocol.
