# R2 worker-owned frame history

The first `npm run test:unit -- apps/web/src/cv/frameHistory.test.ts` exited `1` because the history module did not exist. After implementation it passed two tests. The first `npm run test:tracking` with the new browser test passed the existing vision cases and then exited `1` waiting for history support in the real worker. The focused browser run passed once the worker handled history requests.

The history tests cover a maximum of 30 frames, chronological sampling, rejection of stale and future timestamps and old history IDs, and zeroing of evicted and cleared buffers. The Chromium case transfers a 640 × 360 synthetic bitmap into the actual worker. The worker keeps one 480 × 270 grayscale buffer of 129,600 bytes, reports counts and IDs while pixels remain inside the worker, and reports an empty history after expiry. The resize and reset cases verify that old history IDs cannot start collecting frames again.

The normal learner call leaves history disabled. The worker uses same-browser monotonic time for age checks. Frame capture scheduling, consent, crop matching, forwarding a historical match to the present, and physical device checks remain open. See [ADR 0012](../../../../../docs/adr/0012-keep-selection-history-in-the-worker.md).

Final `npm run verify` exited `0` with 85 unit tests in 23 files, 14 matching schemas, both builds, and all local integration and release suites. Chromium 159.0.8154.113 ran the worker and browser checks with local Wrangler 4.172.1 and direct WebRTC on Windows 10.
