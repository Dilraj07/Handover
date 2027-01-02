# 15 | Automated test specification and measurement rules

## Harness

Run unit tests with the current runner, WASM in an actual browser worker, two isolated browser contexts for WebRTC and a real local room namespace. Use Playwright with deterministic camera media only in CI. Generate transforms with an implementation independent of the production estimator. Test on withheld real recordings separately. Keep credentials, footage and raw ICE out of public output. No CI flag that bypasses a production authorization or tracking gate.

Implement a machine-readable report per suite. Include case ID, input hash, build and dependency IDs, browser, settings, seed, duration, attempts, actual result, expected result and evidence path. Failing tests must set nonzero status. Skipped hardware or relay cases must be explicit. Test IDs here are stable across revisions.

## Acceptance matrix

| ID | Execute | Expected |
|---|---|---|
| P01 | Pair v1/v1, v1/v2 both directions, v2/v2 | No unknown messages hit strict v1; only common capabilities enabled. |
| P02 | Race 20 invite redemptions; reuse the consumed link and try third participant | Exactly one pending member. No preapproval media. |
| P03 | Commit, duplicate same op, delay stale op after local clear; retry same ID with changed body | Exactly one state transition; no resurrected animation. |
| P04 | Resume with old epoch, reorder seq, exceed max image bytes and omit last chunk | Resync or reject. Bounded cleanup and no stale state. |
| C01 | Run 09 fixed oracles, then 1,000 seeded contain round trips over aspect ratios, DPR and rotation | <0.5 CSS px error, letterbox rejected, no doubled scaling. |
| F01 | Select moving patterned target with injected 0, 100, 250, 500 and 1000 ms transport delay | Compare displayed point with current truth. Never use historical position without propagation. |
| F02 | Disable timing hints, resample frame rate, alter sender resolution | Visual path works where supported. Geometry change cancels in-flight selection. |
| F03 | Evict history slot, cancel request, send worker result from old object | Token check rejects. A fresh direct match needs its own verification. |
| F04 | Two instances of same pattern and delayed matching crop | Ambiguous result needs confirmation, no arbitrary choice. |
| F05 | Hide page, stall worker 500 ms, resume, change source | History reset. No stale marker after watchdog or resume. |
| V01 | Known translations, scale, rotation, planar warp, noncollinear reference | Absolute current mapping correct against independent projected landmarks. |
| V02 | Fixed camera, move only target; moving camera, fixed target; both moving in different directions | Target motion wins over background. Record each condition separately. |
| V03 | Transparent glass with and without textured band; print behind glass moves | Unsupported clear case abstains when ambiguous. No credit for a background lock. |
| V04 | Cover only target button, leave corners visible; uncover then remove object completely | Local support rejected, tip disappears; manual repeat after recovery. |
| V05 | Glare, blank object, repeated keypad, near-identical substitute | Unsupported or confirmation required. No confident wrong control. |
| V06 | Reverse flow failure, singular fit, narrow point cluster, missed optical flow, mirrored image | Reject bad fit, no NaN in Canvas. Reacquire with fresh data only. |
| A01 | Place Turn ±90°, Press, Move and Highlight on normalized control at multiple scales | Correct direction, position, contrast and clipping. |
| A02 | Double click Repeat and resend same run | Exactly one new run per unique accepted operation. |
| A03 | Lose marker during animation, reappear and confirm old step | Stop animation immediately. No stale completion. |
| A04 | Concurrent Clear, Follow-up and Done events | Learner latest authoritative rev prevails. No action automatically reinstated. |
| A05 | Place move endpoint beyond valid support | Reject or edit as expressly labeled still. Never claim metric displacement. |
| U01 | Keyboard placement, pointercancel, zoom, landscape, reduced motion and screen reader | End always reachable; text conveys state without relying on animation or color. |
| B01 | Profile video-only, history, tracking and tracking plus actions | Separate measured costs and resource budgets in 10. |
| B02 | Artificial processing delay then restore load | Bounded queue, controlled downgrade, delayed promotion, no oscillation. |
| B03 | 60-minute soak, 30 recaptures, 10 loss/recovery cycles | All resources disposed, steady memory after warm-up. |
| B04 | Block optional model and 3D downloads; disable WebGL and WebGPU | Ordinary 2D call and supported CV flow remain available. |
| T01 | Deny mic, deny camera, revoke membership, disconnect signaling and rejoin | Video with no mic allowed; no camera without consent; revoked member denied. |
| T02 | End offline, close page, pause and replace camera | Capture ends before cleanup. No private history, stale socket or resurrected local track. |
| T03 | Direct call, forced relay, ICE restart under network switch and server wake | Record each network path independently. Missing TURN is a blocked relay test. |
| S01 | Export reviewed steps and replay offline on another physical copy | Correct order and model check, no dependency on helper. |
| S02 | Invalid digest, traversal, malicious markup and excessive expansion | Quarantine rejects fully. No saved partial state or code execution. |
| S03 | Quota failure, delete saved tutorial and inspect browser cache | Honest error, no silent data loss or saved media residue outside explicit scope. |
| D01 | Verify rest pose and limits at 0, 50, 100%; replace with wrong model digest | Correct part moves; mismatch disables action. |
| D02 | Repeated model close, context loss and interrupted download | No leaked render loop, geometry, texture or stuck call. |
| D03 | Measure pose on independent landmarks and withheld views | Meets D2 error budget, no mirrored or wrong-component placements. |
| D04 | Move base, move part alone, cover markers, switch lens and zoom | Ghost stays in destination frame; disappears without validated calibration. |
| G01 | Simultaneous revision updates with same ETag and idempotent retry | Exactly one revision, stale edit 412. |
| G02 | Revoke access with cached page, access asset through different user, inspect logs | Denied after revocation; no private URLs, images or credentials in logs. |
| G03 | Kill job after blob write; restore backup offline and reconcile deletion log | No duplicate visible content, no restored revoked access. |

## Independent spatial scoring

Use at least five development and five previously unseen objects. Split by physical object before tuning. Freeze settings and record hashes. Use an independent reviewer to label visible centers on the actual displayed frame and mark when a target becomes unsafe to indicate. For lab testing only, a separate timestamped recording of the display may be captured with permission. Never compare the tip with its own source frame if display lag changed the current position. Use two reviewers for ambiguous frames. Record disagreements and exclusions.

    error = distance(renderedTarget, labelledTarget) / visibleObjectDiagonal
    coverage = visibleSupportedFramesWithValidTip / visibleSupportedFrames
    wrongLockRate = confidentWrongFrames / allScoredFrames
    timeToHide = firstHiddenDisplayTime - firstUnsafeDisplayTime

Calculate normalized error only for visible projected targets. Hidden supported frames reduce coverage. Missing trials never vanish from denominators. Record wrong-button episodes in addition to rates. Report identity loss and refusal separately. Score at least 200 supported and 100 unsafe or missing frames per supported device tier plus continuous loss sequences. Report by object, device and condition. Never pool away a difficult case or count unsupported glass as a successful track.
