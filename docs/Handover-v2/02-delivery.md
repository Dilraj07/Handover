# 02 | Migration queue for coding agents

## R0 — inspect and reproduce before editing

Run read-only discovery from the application root. Suggested shell checks follow. Use platform equivalents where needed. Never paste configuration secrets into evidence.

    git status --short
    git rev-parse HEAD
    git ls-files | grep -E '(lock|package.json|go.mod|wrangler|compose|AGENTS.md)'
    git grep -nE 'findHomography|calcOpticalFlow|requestVideoFrameCallback|RTCPeerConnection|drawImage|requestAnimationFrame' -- '*.ts' '*.tsx' '*.js' '*.cpp' '*.py'

Identify current toolchain from the lockfile and run existing checks unchanged in a clean environment. Write work/handover-v2/audit.md with actual source locations for capture, remote rendering, reference selection, transfer, tracking, overlay, disposal, CI and deployment. Draw the current data path. Name the owner of each transform and clock. Note every place a stale marker can survive. Record v1 wire messages, reconnect behavior, source resolution changes and whether vision runs on the main thread.

Instrument counters before changing behavior. Collect at least three short repetitions per 01 failure plus a static control. Record false locks, coverage, input age, processing duration, frame skips, initialization actions and dismissals. Keep raw media local with permission. Distinguish actual root causes from guesses. If a physical reproduction is blocked, keep the ticket's physical gate open and run isolated tests.

## Ordered delivery

| Ticket | Depends | Implementation | Exit |
|---|---|---|---|
| R1 | R0 audit | Add negotiated capabilities, independent runtime switches and typed geometry transforms. Keep v1 still behavior. | P01–P04, C01. Mixed clients work. |
| R2 | R1 | Instrument frame provenance, worker-owned grayscale history, exact visual fallback and cancelable catch-up. | F01–F05. Moving target never binds to a guessed time. |
| R3 | R1 | Build selection mask, reference-to-current transforms, quality reasons, loss and recovery on local frames. | V01–V06. Independent motion and background controls reported. |
| R4 | R2,R3 | Live drag, pending selection, current anchor confirmation and clear. Reconnect and resize invalidation. | Two phones or phone/laptop pass live trial; fallback remains explicit. |
| R5 | R4 | Implement semantic action editor, animations, repeat, acknowledgement and accessibility. | A01–A05, U01. No snapshot required on supported flow. |
| R6 | R4,R5 | Adaptive budgets, real-device benchmarks, privacy and resource lifetime. | B01–B04, T01–T03 and 16. |
| R7 | R6 | Deploy authorized staging, check relay, load, rollback and usefulness. | Release L per 18. |
| S1 | R5 | Local step capture, review, export, import, offline playback. | S01–S03, separate sign-off. |
| D1 | R5 | Asset validation and constrained manual 3D demonstration. | D01–D02, no physical pose claims. |
| D2 | D1,R6 | Explicit model registration and ghost placement on verified hardware. | D03–D04 and separate pose sign-off. |
| G1 | S1 | Optional private cloud library, real identities, transactional jobs and deletion. | G01–G03 and restore drill. |

R2 and R3 can progress independently against R1 contracts. S1 and D1 do not block R7. A solo agent works one ticket at a time. If work is divided, only the integrator edits shared schemas, locks and deployment definitions. Coordinate by committed fixtures and interfaces rather than copying entire feature branches.

## Switches and rollback

Default new code off in deployed environments. Enable in local and approved staging explicitly. Negotiate the intersection of client capabilities. Server policy can disable any new feature. The more restrictive decision wins.

- liveSelection requires both v2 peers and validated frame pairing. objectTracking requires liveSelection plus a ready vision worker.
- actions requires objectTracking for live use. Saved or frozen steps can play independently if clearly labeled.
- mlRecovery, localTutorials, twinViewer, physicalPose and cloudLibrary are separate opt-ins. physicalPose requires twinViewer plus compatible asset and calibration.
- When disabling live guidance, atomically hide, cancel, clear active object and route to labelled still or voice. Never reuse the current live transform as a frozen transform. A mid-call downgrade to old protocol needs a fresh approved session if clients cannot negotiate safely.

## Reusable prompts

**Audit:** Trace the actual call from camera acquisition to the learner's painted pixel. Show code paths and ownership. Reproduce each 01 scenario. Report measured baseline and one falsifiable hypothesis per failure. Do not rewrite modules during this ticket.

**Implementation:** Read the current ticket, 06 and 15. First reproduce the failing case. Add the smallest behind-flag change that passes with real dependencies. Verify the old client and a new client. Record evidence and continue to the next unblocked dependency.

**Independent review:** Challenge stale epoch handling, foreground/background confusion, local occlusion, frame age, browser resource disposal, premature media sharing and cloud costs. Reproduce each finding in an isolated harness. Block unsafe projection. Separate claims supported by tests from outstanding physical evidence.
