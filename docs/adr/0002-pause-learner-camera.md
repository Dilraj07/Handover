# ADR 0002: Pause the learner camera at the source

- **Status:** Accepted
- **Date:** 2026-12-29
- **Tickets affected:** A8, M05
- **Spec sections affected:** [Media capture](../spec/05-media.md), [Peer protocol](../spec/06-protocol.md), [User control](../spec/08-client.md)

Pausing the camera or hiding the learner tab stops its video track and cancels any pending camera grant. Foregrounding and peer reconnection leave capture stopped. Resume requires an explicit action in the visible learner workspace. Camera pause is independent of microphone capture.

The learner detaches the video track and marks the existing video transceiver inactive. The helper blanks its video when the receiving track mutes. Resume reuses the transceiver. The learner cancels the current reference and disposes tracking on pause. The helper discards that reference using the existing `ref.cancel` message. A fresh capture is required after resume because the browser can select a different camera. The wire schema stays at v1.

Verify manual pause, simulated background and foreground, explicit resume, and reconnect while paused with two Chromium contexts. Physical Android visibility and camera-switch behavior remain part of M05.
