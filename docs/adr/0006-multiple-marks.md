# ADR 0006: Negotiate multiple marks on a reference

- **Status:** Accepted
- **Date:** 2026-12-29

Peers advertise `multiple-marks` in the existing v1 hello. The learner owns and revises a list of up to twelve marks on the active frozen reference. New `marks.add`, `marks.undo`, and `marks.state` messages are used only between peers advertising this feature. The existing single-arrow messages remain supported for older clients. Each live mark requires freshly validated local support at its target. A mark changes only the guidance overlay.
