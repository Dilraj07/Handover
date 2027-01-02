# R2 camera sampling and cleanup

The starting checkpoint was `ab0d5bf` on `handover-v2`. The first `npm run test:tracking` exited `1` because the browser harness could not bundle the missing sampler. After implementation it exited `0` with the existing vision tests, worker history checks and the new sampler test.

The isolated Chromium harness feeds decoded frames from a generated canvas video into the real vision worker. It checks explicit start, a fresh history ID after decoder resize, zero retained bytes after pause and page hide, and no automatic rearm when playback resumes. A simulated missing frame acknowledgement verifies that just one frame is in flight and that a stall clears history. A separate restart stops the local track and verifies a clear acknowledgement.

The sampler owns its worker and can be stopped by its caller for a room reset or consent withdrawal. The current application has no control that starts it. Live selection, consent UI, cross-peer frame matching and physical qualification remain open. See [ADR 0012](../../../../../docs/adr/0012-keep-selection-history-in-the-worker.md).

`npm run verify` exited `0` with 85 unit tests in 23 files, 14 matching schemas, web and Worker builds, and the complete local integration and release suites. The tests used Windows 10, Chromium 159.0.8154.113, local Wrangler 4.172.1 and direct WebRTC. `git -c core.safecrlf=false diff --check` exited `0`.
