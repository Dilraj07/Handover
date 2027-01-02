# 18 | Release register and agent handoff

The initial status of every gate is UNRUN. This document makes no claims that code, tests, users or deployments exist. Require a human release owner to approve an external rollout. Store sanitized evidence under work/handover-v2/evidence/<ticket>/<run>/ outside public assets.

## Per-ticket record

    Ticket and owner:
    Revision or diff hash:
    Baseline reproduction and root cause evidence:
    Files and contract ownership:
    Commands and exact exit codes:
    Environment, lock and model digests:
    Test IDs passed, failed, blocked, skipped:
    Physical evidence and access restrictions:
    Metrics, sample counts, distribution, rejection reasons:
    Regression against previous revision:
    Feature flags and rollback action:
    Outstanding risk, blocker and next independent ticket:

## Deliverables

| Milestone | Evidence | Honest claim when passed |
|---|---|---|
| R0 | audit.md, baseline cases, actual paths and profiles | Observed v1 behavior |
| R1–R3 | Protocol compatibility matrix, geometry oracle, moving-object benchmark and abstention results | Local live tracking under tested conditions |
| R4–R6 | Real call, actual actions, resource and privacy reports, no mandatory snapshot | Verified two-device live assistance on specified hardware |
| R7 | Approved deployment record, release digest, operational dashboards, quota guard, relay evidence and rollback rehearsal | Limited or production scope as explicitly approved |
| S1 | Reviewed export and independent second-device offline replay | Reusable same-layout local instructions |
| D1 | Validated GLB, constrained action tests and device performance | Interactive known-model viewer |
| D2 | Calibration, independent hold-out errors and lost pose test | Projected guidance for named model and device profiles |
| G1 | Private storage isolation, retention, restore and cost evidence | Cross-device cloud sync on named infrastructure |

## Release decision

Fill release date, artifact digest, owners, current and previous versions, support matrix, known failures, privacy review, relay mode, monthly usage guard, incident contact, stage and rollback command. Decide independently for L, S, D1, D2 and G1. Classify as local, staging, limited direct-only pilot, monitored pilot or production. Do not call a direct-only test universal remote assistance. Never conflate concurrent socket benchmarks with real video calls. No percentage improvements or adoption figures on a résumé without reproducible logs.

## End-of-run response template

- What changed and the user-visible result
- Commands executed, failures and exact remaining evidence
- Scenarios, hardware and networks actually supported
- What is intentionally disabled and why
- How to reproduce locally and revert safely
- Next unblocked ticket and pending operator decisions
