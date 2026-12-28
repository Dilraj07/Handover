# 02 | Execution queue

## Kickoff to paste into Codex

> Read AGENTS.md, README.md and all numbered guides. Build Handover in this checkout. Start at the first unfinished ticket below. Verify the real browser CV exports and secure media path before building the rest. Implement tests and code, run the checks and update work/ledger.md. Continue through unblocked tickets in order. Never mark a hardware gate passed from synthetic video. Keep all deployments private and spending at zero. If external approval or a real device is needed, document the precise missing evidence and continue independent engineering. Deliver working files, not another project plan.

## Ordered work packages

| ID | Owner | Needs | Build and exit criterion |
|---|---|---|---|
| A0 | Integrator | Clean checkout | Scaffold 03. Verify locked install, strict builds, CI, health and contract generation from clean clone. |
| A1 | Vision | A0 | Load actual WASM offline in worker. Process a real planar photo pair, invert transforms and measure known corners. Prove features listed in 07 exist. Log frame timing and memory. |
| A2 | Media | A0 | Secure origin on two devices. Test rear camera, orientation and audio permission independently. Establish a real loop between two browser contexts using ephemeral test signaling in tests only. |
| A3 | Contracts | A0 | Implement schemas in 04 and 06, bounded decoding, golden round trips and malicious-input rejection. Freeze v1. |
| A4 | Rooms | A3 | Implement Worker and SQLite-backed room object, consent, expiry, single-use redemption, socket role checks, cleanup and reconnect. Pass R tests. |
| A5 | RTC | A2,A4 | Join and call through actual signaling, learner-only video, two-way optional audio, direct and forced relay tests, reconnect and teardown. |
| A6 | Client | A1,A3,A5 | Exact still transfer and arrow, responsive coordinate transforms, ack, clear and stale reference cases. Verify C tests before enabling tracking. |
| A7 | Vision | A1,A6 | Track, lose, recover and re-anchor. Run V tests on known transforms and real phones. No drift hidden by UI smoothing. |
| A8 | Integrator | A7 | Accessibility, privacy, cleanup, performance and end-to-end field run. Deploy approved staging artifact, execute M1 gates. |
| B1 | Tutorial | A6,A7 | Private local step recorder, consent, export, safe import and second-copy replay. Verify with helper disconnected. |
| B2 | Cloud | B1 | Optional authenticated Go API, PostgreSQL, object storage, task worker and retention. Verify concurrency, deletion and recovery. |
| B3 | Research | B1 | Tabletop trajectory experiment. Ship only if spatial and consent gates are met. |

A1, A2 and A3 are independent after A0. If camera access is unavailable, build the harness and run algorithmic tests. The missing device result remains open. No fake production client for a blocked dependency.

## Review prompt

> Review the current ticket against its guide and 12. Try to break pairing, frame identity, tracking masks, consent and teardown. Reproduce findings with tests. Report issues with severity, code location, trigger and user consequence. Prioritize incorrect guidance and leaked media. Verify fixes from a clean environment. Do not alter thresholds to turn failures green.

## Completion prompt

> Read 14 and the run logs. Produce a release decision per feature. Cite actual output and unknowns. Classify the build as local, verified staging, limited pilot or production. Include rollback instructions. If any blocking evidence is missing keep that feature disabled and list the exact test still needed.
