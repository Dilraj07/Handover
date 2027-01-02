# 01 | Product and acceptance boundary

## The job

Two people are already talking. One needs to show the other exactly where to press or how to rotate something while the object and the phone may both move. Optimize time to a correct action. An accurate still is valuable when the system cannot safely follow the target. It must look unmistakably different from live guidance.

## Reported issues to reproduce

| Observation | Hypotheses, pending audit | Decisive experiment |
|---|---|---|
| A wall photo follows a small camera pan | Existing planar registration may work on textured scenes | Keep object fixed, pan camera, inspect reference-to-current transform and overlay |
| A hand-held glass moves away from the arrow | Background dominates, transparent pixels, object texture insufficient, or stale transform | Fixed phone, move solid patterned object first, then clear glass, then same glass with a removable paper sleeve |
| Handshake breaks alignment | Freshness timeout, motion blur, frame mismatch, insufficient features or area gates | Record stage-level durations, feature distribution and explicit reject reason under controlled movement |
| A snapshot and arrow feel like messaging | User must mentally translate an arrow into an action | Compare press, turn and replay tasks against video plus still annotation |

## Release L — live assistance

Support an approved two-person call, one selected object and one active action. Primary flow requires no frozen screen for the learner. The helper drags a short box over the visible textured surface. Allow a tap with a preview of the proposed region. A tap alone is not semantic segmentation. If support is weak, ask the helper to refine the box or choose a textured label. Support Highlight, Press, Turn, Move, Clear and Repeat. Preserve voice and video while tracking fails. Both peers see selection, acquisition, locked, uncertain and lost states. Before recording, neither party has a saved tutorial.

| Screen | Expected visible state | Escape path |
|---|---|---|
| Learner preview | Local rear camera, consent, invite and microphone | Reject, change camera or end |
| Helper joining | No video until approval, pairing phrase | Leave or retry |
| Helper live | Large feed, selection, compact action toolbar, last confirmed state | Reselect, switch to still or clear |
| Learner live | Camera fills available area without cropping, action over target, repeat and done | Stop, pause, hide guidance |
| Lost | No actionable overlay, reason and recovery tip | Reselect, reference still or voice |
| Ended | Local tracks stopped, room status and deletion statement | New session |

## Release S — reusable instructions

Opt-in steps capture the action, reference surface and instructions. Open an exported tutorial on another device and replay on a verified same-layout object while the helper is disconnected. Offer a still guide if registration fails. No assumption of universal transfer.

## Release D — interactive objects

A supported product gets a manipulable model, part selection, exploded view and constrained movement. Side-by-side 3D works without tracking. Project a ghost placement over physical video only after independent pose and alignment gates. Unsupported products retain live assistance.

## Explicit limits

No automatic dimensional reconstruction from one image. No guarantee for clear glass, mirrors, uniform surfaces, repeated lookalikes, occluded targets, arbitrary 3D rotation or operation outside the measured envelope. No compliance, medical or emergency guidance. No automatic assertion that a physical action was performed. Learner confirmation is a user report. Test with harmless controls and unpowered assemblies.
