# M1 desktop audit and still-transfer regression

The audit started at `9664b8421888f119749e5983268d4ce17041b9f5` with existing workspace changes. The still-transfer fix, regression and ledger update are uncommitted. Verification used Windows 10, Node 22.14.0, npm 11.5.2 and the existing locked install.

## Reproduction

`npm run test:unit -- apps/web/src/draw/referenceTransfer.test.ts` initially exited `1` with five passing tests and one failing test. In the C05 regression, the buffer rose above the configured 256-byte high-water mark and drained through 192 and 65 bytes. The sender resumed at 192 bytes. After the fix, it waited for the configured 64-byte low-water mark. The same command exited `0` with six passing tests, including cancellation while waiting for the buffer to drain. Runtime thresholds remain 256 KiB and 64 KiB.

## Integration verification

The first `npm run verify` exited `1` at the new regression with 77 passing tests. The final run exited `0` with 78 tests in 20 files and 11 matching schemas. The web build, Worker dry build, R01–R05 room checks, eight-export WASM probe, V01–V05 desktop tracking checks, WebRTC loopback, workspace end-to-end checks, automated U01/P01 checks and 15-file release scan passed. The browser runs used Chromium 159.0.8154.113 with isolated fixtures and local Wrangler. The room call used direct WebRTC.

## Audit findings

- The core M1 flow is implemented and has local desktop evidence. The physical two-device HTTPS pilot, cross-network and forced TURN, held-out tracking accuracy, 30-minute device endurance and manual accessibility and privacy checks remain open.
- Tutorial recording and offline replay, private cloud tutorials, and hand trajectories are unstarted in the ledger.
- The helper workspace shows delivery and revision but has no tracking-loss indicator. The learner's tracker callback updates local state, and the helper has no corresponding rendering for tracking loss. A follow-up should cover tracking loss and recovery in both browser contexts without treating a tracking update as a mark acknowledgement. This is a source review finding.
- The wire contract defines `ref.request`, but the workspace has no helper recapture action or learner notification for it. This is a source review finding.
