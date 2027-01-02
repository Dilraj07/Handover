# Handover v2 | Production upgrade field guide

**Start here.** Upgrade the working snapshot-based application in place. Give a remote helper a way to demonstrate an action on a moving physical object. Keep the call useful even when tracking cannot find the object.

This is a set of engineering instructions and proposed release criteria. It contains no application binaries or measured results. The reported behavior is the starting hypothesis. The existing source tree was not available when this guide was written. Audit it before choosing what to replace.

## Install without breaking the repository

1. Extract Handover-v2 under docs/ in your current project. Do not overwrite existing root instructions. The included AGENTS.md governs the kit directory only unless the agent is instructed to read it. Use the kickoff below from the repository root.
2. Preserve v1 on a known revision. No reset, generated scaffold over existing folders or dependency upgrades during the baseline. Keep the v1 still editor available behind an explicit user choice.
3. Run R0 through R7 in order as dependencies permit. Live selection, safe tracking and demonstrable actions come before 3D or paid infrastructure. D1, D2, S1 and G1 have separate release decisions.
4. A single reader can use the combined handbook. For coding, prefer the split files. No old handbook is required. Where a previous plan mandates four corners, a frozen editor or a global homography, this revision supersedes it.

## Paste into the coding agent

> Read docs/Handover-v2/README.md, AGENTS.md and the numbered guides in that directory. Follow the repository's existing instructions. Upgrade the existing application in place. Start with R0 in 02-delivery.md. Reproduce the reported failures before diagnosing them, then implement the first unblocked vertical slice with automated tests and feature flags. Preserve the current working call and still editor. Continue through the dependency graph, running checks and recording real evidence after each ticket. Keep optional services and ML off until justified. Do not spend money, publish, or use private call media. If a hardware or deployment check cannot run here, leave it explicitly blocked, supply the reproducible test and continue independent work. No simulated production fallbacks or fabricated benchmarks.

## File map

| Read | What it settles |
|---|---|
| [01-product.md](01-product.md) | Product behavior, MVP, supported and refused operations |
| [02-delivery.md](02-delivery.md) | Baseline investigation, implementation tickets, flags and agent prompts |
| [03-stack.md](03-stack.md) | Dependencies, boundaries, commands and setup |
| [04-rooms.md](04-rooms.md) | Membership, signaling, expiration and roles |
| [05-media.md](05-media.md) | Video, audio, ICE, TURN and reconnect |
| [06-protocol.md](06-protocol.md) | v1 compatibility, v2 messages and revision rules |
| [07-synchronization.md](07-synchronization.md) | Attaching clicks to the right frame, ring buffer and recovery |
| [08-tracking.md](08-tracking.md) | Region-local tracking, drift rejection and transparent targets |
| [09-actions.md](09-actions.md) | Live interfaces, animation semantics and accessibility |
| [10-performance.md](10-performance.md) | Mobile budgets, adaptation, profiling and ML gates |
| [11-replay.md](11-replay.md) | Local recording, exports and replay |
| [12-digital-twins.md](12-digital-twins.md) | Verified 3D model workflow and optional physical registration |
| [13-cloud.md](13-cloud.md) | Free-first hosting, persistence and jobs |
| [14-trust.md](14-trust.md) | Consent, privacy, access and data lifecycle |
| [15-verification.md](15-verification.md) | CI cases, regression suite and visual quality scoring |
| [16-field.md](16-field.md) | Real two-device acceptance and usefulness study |
| [17-operations.md](17-operations.md) | Load, cost, telemetry, CI/CD and rollback |
| [18-evidence.md](18-evidence.md) | Forms, release decisions and final outputs |
| [19-references.md](19-references.md) | Primary references and validation notes |

## Fastest meaningful outcome

On an ordinary phone, point at a textured book on a patterned table. From a laptop drag over the book and demonstrate a clockwise turn. Keep the laptop stationary and move only the book. Then move the camera independently. Cover the target, replace it with another book and watch the instruction disappear. Recover the original and repeat the step. Never make the learner select corners during this run. Compare against the old flow using the same equipment.
