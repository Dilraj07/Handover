# ADR 0008: Track marked targets that move relative to the panel

- **Status:** Accepted
- **Date:** 2026-12-29

A marked target can move independently while the panel still provides a trustworthy frame of reference. After confirming a textured target, search a small area around its latest location for the same local appearance. Require a distinct high-scoring match. Keep every search tied to the original still and a recent confirmed location. Hide the mark on ambiguity, occlusion, or loss of the panel. The worker returns a separate displacement per mark and the wire protocol stays at v1. No face or object identity is inferred.
