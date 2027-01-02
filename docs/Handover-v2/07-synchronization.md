# 07 | Live selection without a mandatory still

## What must remain true

The helper taps pixels from the past. The learner must map those pixels onto the present object. A remote mediaTime, wall clock, locally assigned frame index or callback count is not a shared frame identifier. RTP timestamps and captureTime can help only on browser paths where both endpoints expose a verified association. Never subtract raw performance.now values from different devices.

## Default approach — match a small selection patch

This path needs no exact sender/receiver timestamp join. It works on ordinary browser video if a distinctive patch survives encoding and camera motion. The helper sees live video. Only the editor gets a brief selection preview. The learner never needs to stop the camera or mark corners.

1. On the helper, take an immutable copy of the displayed, unmirrored video at pointer-down using the same drawing surface used to present the selection. For guaranteed pixel identity, use a bounded canvas presentation stream while the selection tool is armed. Latch its last painted bitmap, not a subsequent video frame. Keep a live thumbnail during drag. On keyboard selection latch on activation. If rendering from a raw video element validate capture alignment or force the latched editor.
2. Map pointer coordinates into the video content box. Clip the drag rectangle to real pixels. Reject tiny patches with fewer than 32 pixels on the shorter side at the chosen tracking scale. Tap proposes a visible resizable box; it does not infer the object boundary. User can refine if it includes too much background. Add about 15% context on each side, clipped to frame. Send both ROI and expanded imageRect. Use interior features only to accept motion. Surrounding context can identify conflicting background motion.
3. Resize the crop preserving aspect, JPEG encode with quality initially 0.82 and strip metadata. Decode the same bytes for local annotation preview. Send select.begin, blob.begin, chunks and blob.end. Transfer only during the approved call. Never persist the crop unless both explicitly save a step later. Hide Pending when ready or failed.
4. On learner maintain a grayscale ring while live-assist selection is enabled. Start with 2 seconds at 15 Hz, long edge 480, downsized before storage. Store frame key, monotonic callback time, presentation time if available, sourceId, generation, dimensions and geometryRev. Bound by both age and bytes. Fixed capacity 30 entries at this profile, about 3.71 MiB of pixel bytes at 480×270, excluding metadata and temporary frames. Keep at most two active optical-flow buffers besides the ring. One worker owns memory; no copying the entire ring per selection.
5. Attempt a direct match on the most recent complete frame first. Start near the supplied ROI, then widen. If current frame is inconclusive, examine a bounded sample of historical frames, initially every fourth entry newest first. Reuse descriptors only when needed. Use normalized correlation as a candidate generator on small low-rotation patches, or ORB descriptors plus geometric validation for changed scale. A distinctive match must satisfy 08. A high image similarity alone cannot lock an anchor.
6. Choose the newest defensible match. Distinguish multiple times seeing the same track from two plausible objects in the same frame. When contenders imply incompatible current targets, reject. If a historical match wins, replay optical flow forward through retained intermediate frames. Validate each link and use direct reference support at the end. Never show the earlier transform. Abort on missing frame, overwritten slot, geometry change, discontinuity or weak identity.
7. Catch-up must not starve current capture. Yield to live input at least every two historical steps. Start with a 350 ms search budget plus 350 ms catch-up on the worker. Stop if the backlog grows or the selected history is evicted. Prefer retry on a fresh current match. After deadline send select.failed with weakTexture, ambiguous, staleHistory, changedSource or noMatch. Offer reselect, larger textured region or still guidance.
8. First show a neutral outline. Require helper confirmation if a visually similar target is nearby. Send anchor.ready only after a fresh validated lock. Subsequent gestures use normalized object coordinates in the small confirmed crop, not screen coordinates from newer live frames.

## Optional timing fast path

Instrument requestVideoFrameCallback on both sides. Log feature availability only. On controlled clients able to associate a transmitted encoded RTP timestamp with a local source frame, keep an epoch-scoped lookup. Check SSRC changes, timestamp wrap, restarts, orientation and temporal resampling. A hint may narrow search, never bypass appearance and geometry validation. Do not introduce insertable-stream overhead before profiling. If callback support is absent sample only on video time changes. Missing metadata must not crash the call.

## Control flow to implement

    onSelect(request, image):
        token = (epoch, source, generation, geometryRev, requestId)
        cancelOlderWork()
        for candidate in boundedRecentFrames(token):
            match = verifyAppearanceAndGeometry(image, candidate)
            if not match.valid: continue
            current = advanceWithValidatedFlow(match, ring)
            if stale(token) or not fresh(current): continue
            if ambiguous(current): return failAndHide("ambiguous")
            if supported(current): return acquireWithFreshFrames(current)
        return failAndHide("noMatch")

## Failure isolation

If a stationary target is offset by exactly the letterbox margin, inspect 09 geometry. If the tip trails by an amount proportional to motion, inspect frame age, queueing and filters. If the tip sticks to the wall when an object moves, inspect the point mask and motion separation in 08. If assistance only works on an exact still, check transform direction, descriptor thresholds and whether the implementation is rerunning full-image template matching every frame.
