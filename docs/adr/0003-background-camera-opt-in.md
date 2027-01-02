# ADR 0003: Let the learner opt in to background camera use

- **Status:** Superseded by [ADR 0004](0004-keep-active-camera-on.md)
- **Date:** 2026-12-29
- **Tickets affected:** A8, M05

Keep the default from [ADR 0002](0002-pause-learner-camera.md). A learner with an active camera can explicitly allow it to stay on while switching tabs or windows for this workspace only. The setting starts off, is never persisted, and resets on manual pause or end. A hidden workspace cannot start or resume capture. Peer approval remains required before sending video.

With the setting enabled, switching away keeps the existing track and frozen reference. Live guidance remains hidden while the learner's document is hidden and tracking must reacquire on return. Manual pause and end still stop capture. The wire protocol is unchanged.
