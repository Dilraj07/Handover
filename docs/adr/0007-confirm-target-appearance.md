# ADR 0007: Confirm the appearance of each marked target

- **Status:** Accepted
- **Date:** 2026-12-29

A flat panel can still match when an independent foreground object moves. Require the projected pixels immediately around each tip to resemble the original target as well as having geometrically consistent nearby features. Compare a small luminance patch using normalized correlation, with minimum texture and enough samples in view. Hide only the mark whose local check fails. Preserve the existing freshness and geometry gates. The tracker still follows the selected flat surface and makes no claim of object or face tracking.
