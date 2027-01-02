# ADR 0009: Allow a local target lock without a panel match

- **Status:** Accepted
- **Date:** 2026-12-29

An independently marked detail may stay visible when the surrounding scene no longer supports a flat-plane match. Use a bounded, distinct match to the original pixels to confirm that target in its own right. Require three consecutive fresh confirmations before drawing a locally acquired mark. Clear the mark immediately on a failed match and expire it with the existing frame watchdog. A recent confirmed position bounds the search, and a new reference or geometry generation starts a fresh search. No object or person identity is inferred.
