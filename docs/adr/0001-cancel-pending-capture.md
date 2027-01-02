# ADR 0001: Discard late media grants

- **Status:** Accepted
- **Date:** 2026-12-29
- **Tickets affected:** A8, M05
- **Spec sections affected:** [Media teardown](../spec/05-media.md), [User control](../spec/08-client.md)

Ending or stopping capture can happen while a browser permission prompt is pending. The browser can still return a live stream after the stop. Calling `stop()` on tracks already assigned to the capture source cannot affect a stream it has yet to receive.

The capture source invalidates pending video and audio requests independently when that capture stops. A later request also supersedes the older request of the same kind. Stop every track from a superseded stream as soon as it arrives and skip permission retries after cancellation. A cancelled or stopped camera request cannot proceed to room creation from the workspace.

Capture can start again through a fresh user action. This preserves the existing room protocol and microphone independence. Verify with deterministic delayed grants and a Chromium test using a real `MediaStreamTrack` from its isolated fake device.
