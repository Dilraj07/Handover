# 06 | A coordinate must name an exact image

## Transfer

Remote video can be cropped, delayed or decoded at a different size. Never equate expert playback time with a frame number on the phone. The phone captures an upright, non-mirrored still from its own decoded preview. Scale the long edge to at most 1280 px preserving aspect, strip metadata via canvas re-encode, prefer JPEG quality 0.85. Bound to 1 MiB. If too large reduce size and recapture corners using the final image. Decode once on learner too. Track the actual transmitted pixels. Reference identity is a fresh UUID plus SHA-256 of encoded bytes for transfer integrity.

Send small JSON control records plus binary chunks on guidance.v1. Negotiate max payload as min(12288, peer advertised cap, applicable SCTP message size minus header). For unknown negotiated limit use conservative 8 KiB chunk payload. One image transfer at a time. Pause sending above 256 KiB bufferedAmount, resume on bufferedamountlow below 64 KiB. Drain a few chunks per turn to avoid starving clear/stop. Deadline 15 seconds. On transfer failure cancel and retry with a new refId. Do not implement unbounded retransmit buffers.

Binary format big-endian: bytes 0–3 ASCII HVR1, 4–19 raw reference UUID, 20–23 uint32 zero-based part index, 24 onward payload. Count and expected bytes from ref.begin. Reject unknown IDs, overflow, wrong last size and duplicate parts. Verify digest and dimensions before rendering. Limit decoded image to 1280 × 1280 and one active allocation. Reject unexpected media types. Do not attach EXIF orientation to canvas output.

## Control messages

Envelope v, kind, epoch, seq, body. seq monotonically increases from 1 per sending peer for JSON messages. Order binary by its own index. Use finite numbers and explicit enums, strict bodies, at most 8 KiB JSON. Validate in both directions. Unknown major version closes incompatible channel with actionable text.

| Kind | Sender | Body |
|---|---|---|
| hello | both | role, maxChunk, features string array |
| ref.request | helper | reason from initial, blurred, changed |
| ref.begin | learner | refId, width, height, mime, bytes, chunkSize, parts, sha256, corners in normalized TL TR BR BL order |
| ref.end | learner | refId |
| ref.ready | helper | refId, sha256 |
| ref.cancel | learner | refId, reason |
| draw.put | helper | refId, actionId UUID, baseRev, tail and tip normalized pairs |
| draw.clear | helper | refId, actionId, baseRev |
| state | learner | refId, rev, arrow or null, tracking, lastActionId or null |
| sync | helper | refId, knownRev |
| status | learner | refId, rev, tracking, reason |
| nack | either | reason code, offendingSeq, currentRev if known |

Example valid drawing control, assuming the reference has been acknowledged and epoch 3 is live:

    {"v":1,"kind":"draw.put","epoch":3,"seq":7,"body":{"refId":"d2ceac9a-468f-4d1c-a2da-729bce7ae7f6","actionId":"1013a188-8b1b-473f-9c4e-1fe126403e54","baseRev":0,"tail":[0.31,0.42],"tip":[0.58,0.67]}}

Coordinates use continuous image edges in [0,1]. Both endpoints must lie inside the selected polygon. Zero-length arrows fail. Track status enum acquiring, locked, lost, paused, unavailable. Confirming an arrow means accepting its placement, never confirming that a physical task succeeded.

## State ownership

Learner owns active reference, committed drawing, revision and tracking state. Begin at rev 0 and empty arrow for each new reference. Helper emits only completed gestures, with at most one action awaiting acknowledgement. Learner validates channel role, epoch, reference ready, action ID and baseRev before atomic replacement. Increment rev once. Publish state with action ID. A repeated ID returns current state with no second write. Store last 128 IDs per reference. Older repeats fail revision check. A local clear immediately erases, increments rev and publishes. Concurrent stale put receives nack and state. Never merge incompatible edits.

If ack missing after 2 seconds show pending and ask for sync. Do not render success by timeout. Status reports on transitions only. Never draw if ref, epoch or revision mismatches. On reconnect invalidate old channel, cancel incomplete bytes and hide overlays. If the learner explicitly reconfirms an available reference, transfer under a new ID and send a fresh snapshot. Otherwise capture anew. Do not silently restore a cancelled step.
