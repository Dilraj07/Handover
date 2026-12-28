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
