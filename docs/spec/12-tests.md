# 12 | Verification plan

## Test layers

Run schema, geometry and reducer tests before integration. Use real local room bindings, browser WASM and two separate browser contexts for integration. Chromium fixture video is valid for CI regression only. Keep generated frames, media flags and test login code out of production bundles. Never use public strangers or live accounts for faults. End each case by closing both contexts and verifying room cleanup.

Record commit, build hash, OS, browser, device, capture resolution, network, RTC candidate type, CV build, settings, trial count and exclusion reasons. Use monotonic timers. Do not subtract timestamps from unsynchronized devices. For end-to-end measurements time helper send to learner acknowledgement back at helper, or record both screens together with permission. Report p50/p95 and raw denominators.

## Required test cases

| ID | Procedure | Pass condition |
|---|---|---|
| R01 | Create, redeem, inspect network before approval, reject and retry old link | No outbound tracks or forwarded media descriptions before approval. Rejected credential fails. |
| R02 | Run 20 concurrent redemptions for one fresh invitation | Exactly one pending peer, no third participant, atomic durable state. |
| R03 | Expire clock, restart room object, replay cookie and old socket events | Deadlines survive wake, unauthorized data rejected, no cross-room effects. |
| R04 | Remove cookie, alter Origin, send wrong role or oversized frames | Explicit rejection and bounded resources. No sensitive diagnostics. |
| R05 | Open two rooms in separate profiles and exchange distinct markings | No reference, approval or state crosses rooms. |
| M01 | Deny mic, allow camera. Then deny camera separately | Visual-only call possible in first case, no hidden capture in second. |
| M02 | Two contexts, genuine peer connection, glare, ICE before description and out-of-order old generation | One active video sender, correct audio directions, no stale candidate crash. |
| M03 | Separate networks, then relay-only with authorized TURN | Selected pair recorded, media and channel both work. Relay gate remains open if unavailable. |
| M04 | Disconnect Wi-Fi, restore within grace, repeat beyond grace | No stale arrow. One new epoch on reconnect, new consent required after expiry. |
| M05 | End while offline, background, rotate, change camera and return | Physical track ends on pause/end, new generation on source change, no resurrected overlay. |
| C01 | Unit oracle in 07 plus 1,000 seeded random contain round trips | Under 0.5 CSS px round-trip error, bars rejected, no DPR double scaling. |
| C02 | Transfer real still with chunk boundaries 1, exact cap and final partial payload | Peers agree on digest, same corners and normalized endpoint. |
| C03 | Inject missing, duplicate, stale, bad digest and oversized chunks in isolated harness | Incomplete bytes discarded, no editor unlocked, bounded memory and retry. |
| C04 | Send stale put during clear, replay same action and delayed ack after reference swap | Revision monotonic, no duplicate commit, no stale rendering. |
| C05 | Saturate buffer and request clear while transfer active | Backpressure observed, memory bounded, clear takes priority and no phantom success. |
| V01 | Known pixel transform corpus and measured reference landmarks | Meets accuracy gates below. |
| V02 | Cover target only, cover panel, switch to similar panel, then leave scene | Tip hidden on invalid support. No confident wrong target. |
| V03 | Restore known panel after five seconds. Repeat with similar controls | Recovery only after lock conditions. Ambiguity prompts realignment. |
| V04 | Delay worker 500 ms and send previous generation result after resize | Watchdog hides overlay and rejects late result. |
| V05 | Thirty-minute call, 30 recaptures, 10 loss/recovery cycles | No orphan tracks, timers or unbounded WASM allocations. |
| U01 | Complete task with keyboard, 200% zoom, narrow portrait and screen reader | Controls reachable, focus logical, no disruptive frame announcements. Record limitations for visual task. |
| U02 | Compare voice-only vs anchored guidance on matched physical tasks | Report success, time and wrong selections honestly. No inferred benefit from automated tests. |
| P01 | Inspect network, storage, logs and caches after a call | No persisted room image/audio or bearer secret. Operational retention conforms to 11. |
| T01 | Export/import on a second phone with helper gone | Same order, annotation and source; equivalent copy aligns. Wrong revision rejected or requires review. |
| T02 | Corrupt archive, quota failure and deletion | No partial saved success; private assets removed when unreferenced. |
| L01 | Two edits against same ETag, retry first idempotency key | One revision, stale write 412, same-key retry returns original. |
| L02 | Kill processing worker mid-job, revoke grant, delete and restore backup in isolation | No duplicate output or renewed revoked access. Content retention verified. |

## Vision benchmark

Use five development and five previously unseen textured flat surfaces minimum. Split by physical object before tuning. Collect owned, consented clips under diffuse and low light, lateral translation, moderate tilt, scale variation and return from occlusion. Add difficult negatives: blank panel, glare, repeated keypad, near-identical different layout, another copy visible simultaneously, motion blur and hands covering just the target. Include actual camera motion, not only transformed stills.

For repeatable math tests warp a known checkerboard or owned image with independent known transforms. Test transforms in both directions. On real clips, two reviewers independently label known target centers and surface visibility on sampled frames. Resolve disagreements exceeding 1% of panel diagonal before scoring. Label at least 200 visible frames and 100 missing or ambiguous frames across held-out clips. Record continuous video around loss separately to measure hide latency. Do not use the tracker's own estimates as ground truth.

    normalized_error = euclidean_distance(rendered_tip, labeled_tip) / visible_panel_diagonal
    coverage = visible_supported_frames_with_tip / all_visible_supported_frames
    wrong_lock_rate = incorrect_or_unsafe_rendered_frames / all_evaluated_frames

Evaluate the actual displayed overlay on the rendered live frame including lag, not merely the predicted center on the earlier tracking input. A hidden tip is a coverage miss on supported frames. It never becomes a zero-error sample. Separately count every wrong-button event regardless of numeric error. Report per-device results and worst cases.

## Proposed M1 acceptance, adjust only prospectively with rationale

- Supported envelope is a single known, textured, rigid panel under even light filling 30–80% of frame, controlled slow camera motion, tilt up to about 25 degrees and target diameter at least 6% of panel diagonal. Document actual tested distances and excluded conditions.
- Visible-frame coverage ≥90% after acquisition. Median normalized error ≤1% and p95 ≤2% on displayed tips. Zero wrong-button locks in the held-out suite. A single confident wrong match blocks release pending a regression test. These are scope-specific observations, not universal guarantees.
- Hide on rejected frame immediately; measured loss-to-hide p95 ≤250 ms and stalled-worker watchdog 180 ms plus render scheduling. Reacquisition p95 ≤2 seconds on unambiguous return. At least 10 processed frames/s median on the named supported phone. Record visible stutter and battery/thermal degradation.
- Over 20 connection attempts per advertised network profile, ≥19 succeed without a manual restart. Admission to first video and channel readiness p95 ≤10 s under stated conditions. Across 100 arrows after reference transfer, acknowledgement round trip p95 ≤500 ms on tested Wi-Fi. Separate cellular measurements. Expose failures, never discard retries.
- Zero consent, cross-room, stale-marker or post-end camera failures. No unresolved release-blocking defects. If the device fails the scope, narrow published support or provide explicit still-only fallback and keep the tracking gate open.

## Human usefulness study

Recruit consenting adult pairs using non-sensitive tasks. Alternate condition order and use matched different targets to reduce memory effects. Give both helpers identical goal cards, prohibit physical intervention and use the same two-minute cutoff. Record successful first choices, time including capture setup, wrong attempts, tracking interruptions and a short ease rating. Report count, median and distribution by condition. A small pilot is exploratory. If capture effort outweighs benefit, simplify the interaction before expanding scope.
