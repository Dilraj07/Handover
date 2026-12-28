# 01 | What to ship

## The first release, M1

Two people, two devices, one printed, approximately planar surface, one active reference, one persistent arrow. Start with current stable Android Chrome as learner and desktop Chrome as helper. Record exact versions before claiming support. Test other platforms separately. The learner controls the camera, reference capture, admission and termination. The helper controls the arrow. Both may mute and leave. Anyone may request a clear. Audio can be muted or unavailable without breaking visual guidance.

1. Learner chooses Start help, sees camera and privacy text, taps Enable camera, previews rear camera and optionally enables audio. No outbound media before approval.
2. Learner shares a single-use invitation using the operating system share sheet, QR or copy. Helper opens it without installing anything. The two people compare a short displayed pairing phrase over their existing trusted channel. Learner approves the pending request. Unknown helpers can be rejected.
3. Helper sees live video, link quality and Request clear view. Learner frames a surface, sees its boundary, selects four panel corners in clockwise order beginning at top left and confirms a sharp still. Allow editing corners on that frozen image. Reject self-crossing, tiny or feature-poor regions.
4. Helper sees a large labelled still and a smaller live preview. They drag from a clear area to the target. A local preview appears immediately. The status becomes Delivered on receipt, then Anchored only once the learner confirms tracking. Editing live video pixels directly is disabled.
5. Learner sees the arrow over live video. Cover the surface or leave the room. The arrow must hide, the helper sees Tracking lost, and the learner gets realignment help. Return to the surface, confirm ambiguous matches, or recapture. Replacing a reference clears the old drawing on both sides.
6. End help stops capture and tears down the room. Nothing is recorded in M1. Reload requires fresh permission flow as appropriate and a new reference if local state was lost.

## Screen specifications

| View | Primary region | Persistent controls | Failure state |
|---|---|---|---|
| Home | Start or accept invite | Privacy, supported browsers | Explain missing HTTPS or camera capability |
| Waiting | Private local preview on learner only | Copy link, revoke, mute, leave | Expired invite, retry on new link |
| Learner | Full camera under transparent canvas | Capture, clear, pause camera, leave | Hide marker and show Reframe panel |
| Helper | Frozen editable image plus live thumbnail | Arrow, replace, clear, recapture, leave | Disable editing when reference is outdated |
| End | Camera stopped, session ended | Start new session | Local stop succeeds even if server is unreachable |

## Follow-on releases

M2 adds labeled steps, local export and replay on an identical printed surface without a helper. M3 adds opt-in private cloud tutorial sync and versioning. M4 is experimental hand trajectories over a registered tabletop. Instructions for later releases must never delay the M1 reliability gate.

## Product boundaries

This is visual communication, not an automatic verification of correct actions. No identity recognition, silent surveillance, remote control, depth perception, arbitrary 3D registration or safety-critical procedures. Start with safe tasks like selecting a printed control or matching connectors on an unpowered training model. Block untrusted alignment instead of guessing. In a call, a still with an explicit Frozen image label is an acceptable fallback when live tracking is unavailable. It does not qualify as a successful tracked session.
