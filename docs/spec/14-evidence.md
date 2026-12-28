# 14 | Evidence, handoff and definition of done

Create work/ledger.md and work/evidence/<ticket>/<date>/ in the implementation repository. Keep private raw footage out of Git. Record only approved redacted summaries. Status values: unstarted, running, failed, blocked, verified. The release owner signs a scoped decision separately. Empty fields are unknown, never passes.

## Copy for each ticket

    Ticket / owner / date:
    Base revision / change identifier / artifact digest:
    Environment and exact installation commands:
    Reproduced failure or acceptance test:
    Implementation and trade-off:
    Commands run, exit codes, passed/failed/skipped counts:
    Real devices, network, server profile, browser and OS:
    Sanitized output paths and reproducible inputs:
    Threshold, observed value, sample size, rejected samples and why:
    Remaining privacy, performance or platform risks:
    Status and next unblocked action:

## Gates

| Milestone | Required proof | What may be claimed |
|---|---|---|
| A1/A2 risk check | Worker exports, photo alignment, camera and real RTC exchange | Technology feasibility on tested devices only |
| A6 | R and C tests, reliable exact still and audio/video | Remote frozen-frame guidance |
| M1 limited pilot | A7/A8, all R/M/C/V/U/P checks relevant to scope, two real devices, documented failures and rollback | Live anchored guidance on specified surfaces and networks |
| M1 network-ready | Forced TURN and cross-network runs plus monitored quota policy | Relay support on tested networks |
| M2 | T tests, second device and a different physical copy, helper offline | Reusable same-layout spatial instructions |
| M3 | L tests, live private storage, complete consent and recovery drills | Private tutorial synchronization on stated infrastructure |
| M4 | Per-mat measured errors, dropped-hand handling, latency and consent | Experimental tabletop trajectory overlay only |

## Five-minute acceptance run

1. On the phone use a safe real printed panel. Invite a laptop from a separate browser. Demonstrate that the laptop cannot see anything until admitted.
2. Start video, ask the helper to identify a particular small printed symbol, capture the still and mark it. Show the frozen label and acknowledgement.
3. Pan and tilt gently. Compare the rendered tip to the intended label. Cover it with a card and verify that the tip disappears. Return to the same view and verify correct reacquisition.
4. Hold up a different but similar panel. Failure to reject a wrong target is a blocking defect. Reframe, then end. Confirm no active camera or microphone.
5. For M2, load the approved exported steps on another phone. Use another copy of the same panel after the original helper leaves. Show alignment and manual step advance. Do not present stored video as a live call.

## Release record

List artifact IDs, approved scope, supported and unsupported devices, network requirements, measured setup time, coverage, target error, lost tracking latency, known issues, user study outcomes, rollback owner, quota guard, approvals and decision. Separate laboratory traffic from real use. Publish résumé metrics only after replication. If evidence is missing, say exactly what still requires people, credentials or equipment.
