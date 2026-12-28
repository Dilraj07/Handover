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

_No post-spec ADRs recorded yet._
