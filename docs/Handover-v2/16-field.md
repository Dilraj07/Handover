# 16 | Physical qualification and value test

## Equipment and setup

Use a real learner phone and helper laptop on a trusted HTTPS origin. Begin with Android Chrome and desktop Chrome. Add a second phone of different capability before advertising a tier. Validate iOS Safari independently before listing it. Record version, device, lens, battery state, room lighting, video settings, feature flags, call path and commit. Use test objects without personal details. Avoid electrical, medical and risky mechanical tasks.

## Repeatable physical procedure

1. Put a patterned book on a patterned background. Identify a small printed symbol. Pair by QR, talk both ways and prove the helper cannot see the learner before approval. Deny microphone separately. Confirm no local image or audio persists.
2. The helper selects the book directly from video and adds Press to the symbol. Count user actions and time until a visible cue. The learner must not freeze the camera or select four corners.
3. With the phone fixed move only the book one third of frame width over two seconds. Pan the phone across the stationary book separately. Then move both in opposing directions. Repeat each at least five times. Examine the tip at the start, midpoint and end.
4. Rotate the book in its plane by approximately 30°, tilt gently, then return. Test handheld camera shake at comfortable walking pace and fast motion separately. Record when the system correctly abstains. Do not claim support beyond measured conditions.
5. Cover the specific symbol, then the entire book, then replace it with a similar different cover. Verify loss, absence of stale tap animation and explicit recovery before repeating. End the call offline and verify the camera indicator stops.
6. Repeat with an empty clear glass, then the same glass wearing a removable high-contrast paper band. Test foreground and background independently. Observe which features actually determine motion. Never claim the glass itself is tracked if evidence comes only from the sleeve.
7. Demonstrate a clockwise turn, directional slider motion, clear and repeat. Verify action orientation in landscape and portrait. Rotate the phone while an operation is pending. Force a reconnect. Confirm previous commands cannot be applied to a new anchor.
8. For release S open an approved export on another phone after disconnecting the helper. For D1 show a constrained part in a side view, then D2 on a registered destination if qualified. Stop if either mode asserts inaccurate alignment.

## Proposed release L gates

Scope initially limited to a single textured, mostly flat rigid surface, even light, moderate movement, panel filling roughly 30–80% of view, tilt up to 25°, and target diameter at least 6% of visible object diagonal. Establish the actual envelope with evidence. Declare low-end exclusions explicitly.

| Metric | Acceptance target |
|---|---|
| Connection | ≥19 successful attempts out of 20 per advertised network profile; approved to ready p95 ≤8 s |
| Interaction | p95 helper commit to accepted ack ≤400 ms over 100 Wi-Fi actions; status Visible measured separately |
| First selection | p95 ≤1.5 s from helper release to live confirmed lock on supported targets; ≥90% successful over 30 attempts per profile |
| Standard performance | ≥15 processed frames/s median while active, tracking work p95 ≤50 ms; report effective cadence and dropped frames |
| Economy | ≥10 processed frames/s median; same spatial accuracy criteria |
| Quality | ≥90% coverage; median error ≤1%, p95 ≤2% of visible object diagonal on displayed targets |
| Safety | Zero observed confident wrong-button events in acceptance corpus; report exact sample size |
| Loss and return | Loss-to-hide p95 ≤250 ms; unambiguous reacquisition p95 ≤2 s; no automatic replay |
| Resource | 60-minute soak passes 10 and B03. No capture after End or residual ring after clearing a call |
| Privacy | Zero known unauthorized media, cross-room access, unauthorized saves or release-blocking defects |

All thresholds are proposals for validation. Use nearest-rank p95 with stated sample count. Report setup failures and timeouts separately. Timing starts and ends must share a local clock or use a common external measurement. Record failed attempts even if a retry succeeded. Keep the failing device or network out of supported scope until fixed. A test suite cannot establish zero real-world risk.

## Is the redesign actually useful?

Run paired tasks with consenting adults. Compare (A) existing video plus screenshot arrow against (B) v2. Use matched but different layouts, counterbalance order and keep instructions and time limit identical. Start with five pairs for usability discovery. Include someone unfamiliar with the interface. No coaching on where the target is. Time from goal statement through setup until correct action, with a 120-second cutoff. Record correct completions, wrong selections, repeated explanations, freeze/reframe requests and total time. Ask which step was confusing.

Predeclare a decision for the pilot: aim for at least 20% lower median time on matched completed tasks, no decrease in completion rate and no increase in wrong actions. Report all timeouts separately and also compute a capped-time summary including failures. Small results are descriptive. If v2 loses, inspect setup, reselection and visual clutter before building more features. Retain the old workflow until the change demonstrates value.
