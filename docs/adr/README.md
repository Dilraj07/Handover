# Architecture Decision Records (ADRs)

Per [AGENTS.md](../../AGENTS.md), write a short ADR here before changing a safety invariant or protocol version.

Copy [0000-template.md](0000-template.md) and number sequentially (`0001-short-title.md`).

## Baseline Design Decisions (From Spec)

The initial specification establishes five core decisions in [docs/spec/15-references.md](../spec/15-references.md#design-decisions-to-preserve):

1. **Immutable still as coordinate frame** — A captured still gives a stable coordinate system despite remote video delay. Drawing on arbitrary live video requires a separate exact frame-mapping design.
2. **Single-plane homography only in M1** — Homography supports one planar surface. A different physical copy requires variant confirmation and new geometric validation. Full 3D is a separate research problem.
3. **Cloud signaling + on-device CV** — Keeps baseline independent of paid AI. Tutorial storage is opt-in. TURN relay can still be necessary even with working signaling.
4. **Simplest reliable state owner** — Durable Object owns room membership, learner owns anchors, helper proposes edits, optional library owns saved versions. No synchronized DB writes per video frame.
5. **No unnecessary backend complexity** — Keep Kafka, Kubernetes, and Go out of the live media path. Go and PostgreSQL belong only to optional persistent shared tutorials (M3).

## Recorded ADRs

- [0001 — Discard late media grants](0001-cancel-pending-capture.md)
- [0002 — Pause the learner camera at the source](0002-pause-learner-camera.md)
- [0003 — Let the learner opt in to background camera use](0003-background-camera-opt-in.md)
- [0004 — Keep an active learner camera on across tab switches](0004-keep-active-camera-on.md)
- [0005 — Keep fresh optical flow during a descriptor refresh miss](0005-tracking-refresh-fallback.md)
- [0006 — Negotiate multiple marks on a reference](0006-multiple-marks.md)
- [0007 — Confirm the appearance of each marked target](0007-confirm-target-appearance.md)
- [0008 — Track marked targets that move relative to the panel](0008-track-moving-target-patches.md)
- [0009 — Allow a local target lock without a panel match](0009-local-target-lock-without-panel.md)
- [0010 — Negotiate guidance capabilities outside v1 signaling](0010-negotiate-guidance-capabilities-out-of-band.md)
- [0011 — Verify the v2 hello alongside the still workflow](0011-probe-v2-on-a-separate-peer-channel.md)
- [0012 — Keep selection history in the vision worker](0012-keep-selection-history-in-the-worker.md)
