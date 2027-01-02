# ADR 0004: Keep an active learner camera on across tab switches

- **Status:** Accepted
- **Date:** 2026-12-29
- **Supersedes:** [ADR 0003](0003-background-camera-opt-in.md) and the automatic visibility pause in [ADR 0002](0002-pause-learner-camera.md)

After the learner explicitly starts or resumes video in the visible workspace, keeping it on is the expected behavior during a tab or window switch. The app explains this before camera permission. A pending grant is still cancelled when the workspace is hidden. Sharing still requires an approved helper, and a manual pause, session end, or workspace teardown stops the camera. A browser or operating system can separately interrupt the track.

Visibility changes leave the existing track and frozen reference in place. Live guidance is hidden while the learner page is hidden and tracking reacquires after it returns. The wire protocol stays at v1.
