# ADR 0005: Keep fresh optical flow during a descriptor refresh miss

- **Status:** Accepted
- **Date:** 2026-12-29

Scheduled descriptor refresh can lose matches even when fresh forward/backward optical flow still supports the same target. After an insufficient refresh, fit and validate the current optical-flow points against the original reference before deciding whether to hide. Retry descriptors within 150 ms and require a successful descriptor refresh within one second of the last one. All geometry, target-support, and frame freshness gates still apply. A projected target outside the frame stays hidden.
