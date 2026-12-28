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
