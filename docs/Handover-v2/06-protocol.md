# 06 | Peer contract and upgrade path

## Negotiate before using a new channel

Keep the actual v1 API and messages discovered during R0. Guide 04 describes a reference room service for any gaps. Add optional supportedGuidanceVersions and feature lists to the existing room handshake only if its decoder tolerates additional fields. Otherwise add a separate versioned signaling endpoint or route. Never feed v2 fields into a strict v1 parser. Server advertises the intersection to both approved members. Missing capabilities mean legacy. Only learner opens the negotiated ordered reliable RTCDataChannel. v1 uses its original name and editor. v2 opens guidance.v2. Wait for hello from both roles. A feature failure never prevents End. A room without mutually supported guidance can keep voice/video.

One reliable channel carries semantic operations, never frame-by-frame transforms. Images travel only between authorized peers. No video or feature history persisted by signaling. Cap control JSON at 8 KiB UTF-8. Reject NaN, nonfinite arrays, unknown enum values, unexpected properties and invalid dimensions. No HTML in any user string.

## Shared fields

Use JSON envelope {v:2,epoch,seq,kind,body}. Role and room derive from the authenticated connection. epoch is a nonnegative server-issued integer. seq is a positive integer starting at 1 separately per direction per epoch for JSON records. Binary chunks use transfer offsets. Reject old epochs. If a sequence gap occurs request sync and suspend projection. Control operations carry stable UUID opId across retries, even though seq advances. Session rev starts at 0. Learner is authoritative for selection, action and clear. Status does not increment rev. Each accepted mutation increments rev exactly once. Serialise state reduction on a single event queue.

| kind | Sender | Required body fields |
|---|---|---|
| hello | both | role, capabilities, maxChunk, buildMajor |
| source | learner | sourceId, generation, uprightWidth, uprightHeight, orientation, geometryRev |
| select.begin | helper | opId, baseRev, requestId, sourceId, generation, geometryRev, ROI, imageRect, transferId, optional timingHint |
| blob.begin | either | transferId, requestId, purpose, byteCount, width, height, chunkSize, count, sha256 |
| blob.end | either | transferId, sha256 |
| select.cancel | helper | requestId |
| anchor.ready | learner | requestId, anchorId, rev, sourceId, generation, mappingQuality, allowedActions |
| select.failed | learner | requestId, reason, rev, retryOptions |
| action.put | helper | opId, baseRev, anchorId, action as in 09 |
| action.repeat | helper or learner locally | opId, baseRev, anchorId, actionId |
| clear | either | opId, baseRev, scope action or anchor |
| status | learner | anchorId, rev, state, reason, runId when playing |
| confirm | learner | anchorId, actionId, runId, result done or repeatRequested |
| sync | either | lastSeenRev |
| state | learner | rev, generation, pendingRequestId or null, anchorId or null, action or null, runId or null, tracking |
| reject | either | offendingSeq, code, currentRev |
| still.request | helper | requestId, reason |
| still.offer | learner | requestId, transferId, refId |
| still.mark | helper | opId, baseRev, refId, normalized tail and tip |

ROI and imageRect are normalized [x,y,width,height] in the exact upright helper frame. ROI lies inside imageRect. All bounds must be in [0,1]. geometryRev changes on crop, scale contract or negotiated aspect change. Reject a selection made before both peers agree on the new geometry. sourceId is a new random ID on camera replacement. generation is local capture restart count shared in source. Mapping quality is a reasoned category such as matched or manuallyConfirmed, never an invented probability. Binary purpose is selectCrop or still. Avoid per-frame messages. Optional timingHint is only a search hint under 07.

## State transitions

1. Helper starts a new selection only when its displayed rev equals the last state. Learner validates select.begin and immediately hides the old overlay, clears old action, increments rev and sends state with pendingRequestId. New pending selection cancels older work only when its baseRev is current. Atomically discard obsolete request results. Receive the crop only against an active transfer.
2. On valid acquisition commit a fresh anchorId and increment rev. Return anchor.ready then state. The helper's original selected crop is now the local action editor coordinate system. The live feed stays visible. On failure clear pendingRequestId, increment rev, send select.failed and state. Never silently map to the current center.
3. A helper edit is a proposal. Validate active ID, capability, current rev and action bounds. On acceptance update action and runId, increment rev, send state. A received state is not proof the overlay is visible. A separate status switches to playing when visible. Freeze action advancement when tracking is invalid. Resume only on explicit repeat after loss.
4. Apply opId deduplication before baseRev conflict detection. Remember the last 128 IDs with payload hashes in the epoch. Same ID and same body returns current state, no second animation. Different body is rejected. Evicted retry carrying old baseRev must fail. Local learner Clear acts immediately, increments rev and broadcasts. Helper Clear hides its own preview immediately, waits for confirmed state and retries at the newest revision only if the intended anchor is unchanged. A delayed put cannot restore a cleared action.
5. On missing ack after 2 seconds show Pending and request state. If stale, resubmit only after explicit user intent. Do not replay a move or rotation because of reconnect. A replacement epoch disposes everything including crop, reference, anchor, op history, pending bytes and playing state. Renegotiate and reselect.
6. Entering still mode clears active selection and increments rev. Learner explicitly approves still capture. Render still.mark only over the identified frozen reference, use normal revision validation, and show the Frozen badge on both devices. Leave by clearing refId and returning to live selection.

## Binary transfer

Use a reliable ordered channel. Max selection crop 96 KiB, long edge ≤480, JPEG stripped of metadata. Max still 1 MiB and 1280 px per side. Verify header dimensions and MIME before decode. Limit active transfers to one per direction. Begin JSON declares the exact payload and expected digest. Encode bytes 0–3 as ASCII HVR2, bytes 4–19 raw transfer UUID, 20–23 unsigned big-endian chunk index, followed by payload. Start with min(12 KiB, negotiated cap minus header, peer cap), use 8 KiB if transport cap unknown and handle unlimited sentinel per browser. Reject nonpositive sizes, duplicate indices, excess length, unexpected UUID or inconsistent count. Compare SHA-256 after blob.end before use. Never accept a file URL from a peer.

Pause above 128 KiB bufferedAmount, resume on bufferedamountlow at 32 KiB. Enqueue at most two chunks per event-loop turn. Cancel unsent data on clear. Already queued bytes may delay the peer until drained; local end, loss and pause must never depend on delivery. Expire select at the history deadline in 07 or earlier on generation change. Still timeout 15 s. Free partial data immediately on cancellation.

## Example operation

    {"v":2,"epoch":3,"seq":14,"kind":"action.put","body":{"opId":"0128e62c-68ea-463e-8a85-b0ce629dc642","baseRev":2,"anchorId":"85ff9ac7-a547-41de-a2f0-8e4caca1281d","action":{"id":"913f95dd-d086-4ce0-9fac-f38d15325767","type":"turn","center":[0.52,0.47],"radius":0.18,"degrees":90,"durationMs":1400}}}

Use schema validation first, then session and spatial validation. The turn is a visual instruction. It never commands hardware.
