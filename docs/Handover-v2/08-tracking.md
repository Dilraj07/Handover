# 08 | Efficient object-local vision

## Inputs and output

An anchor belongs to one visible surface patch. R is the pixel system of the decoded selection crop; its interior ROI excludes context margins. T is the downscaled upright tracking frame. Fit H from R directly into T. Save reference points in R and their current T positions. Do not replace the immutable reference with a moving box. Keep a session-scoped object ID. Losing a track does not make the next detected glass the same object.

Use a dedicated module worker with actual OpenCV.js WASM. Probe cvtColor, goodFeaturesToTrack, calcOpticalFlowPyrLK, estimateAffinePartial2D, findHomography, ORB, Hamming matcher and perspectiveTransform in the shipped artifact. If a binding is missing, add a minimal pinned Emscripten wrapper or select a tested equivalent. Report unavailable capabilities and route to explicit still guidance. No no-op CV adapter in release assets.

## Initialization

1. Convert crop ROI bounds to reference pixels. Mask outside the selected object and erode a narrow interior margin. Avoid detector points on the outline where background can dominate. Optional segmentation can supply a tighter mask later. Collect at most 60–100 spatially distributed Shi–Tomasi corners on mid-tier devices. Add ORB descriptors for candidate recovery. Keep context features in a separate list used only for checking background motion.
2. Start with a minimum of 16 plausible correspondences, at least 12 geometric inliers, inlier ratio 0.65, inlier hull covering 20% of the selected patch and support in 3 of 4 quadrants. For ORB use Hamming KNN, initial ratio 0.75, mutual matches and uniqueness. Use RANSAC tolerance 3 px at T long edge 640, scaled with resolution and checked empirically. Reject visually indistinguishable candidates. If too few points exist, ask for a larger textured portion.
3. Fit the cheapest valid transformation. Pure translation can initialize a near-fixed-scale object. Default to four-degree-of-freedom partial affine (translation, uniform scale and in-plane rotation). Use homography for planar perspective only when correspondences are distributed and validation error improves materially. Compare errors on withheld tracks, e.g. require at least 20% reduction to upgrade. Use hysteresis and recheck continuity before switching. A 3D pose is a separate D2 contract.
4. A tight ROI can still contain the wall through clear glass. Compare target support with a separate context motion fit. Matching motion is normal during a pan. Do not reject on that alone. When the target's silhouette moves and only background features remain inliers, suppress the overlay. If you cannot distinguish foreground support from background, report unsupported, never declare success on a transparent object.

## Continuous path

    onFrame(frame, token):
        if paused or stale(token): release(frame); return
        gray = obtainTrackingPlane(frame)
        retainHistoryIfEnabled(gray, token)
        if noAnchor: return
        predicted = LK(previousGray, gray, previousPoints)
        checked = forwardBackwardAndBounds(predicted)
        fit = robustFit(referencePointsFor(checked), checked)
        if not geometryOK(fit) or not localSupportAtAction(fit):
            hideImmediately(); enterRecovery(reason); return
        publishAbsoluteTransform(fit, captureTime, token)
        retainInlierTracksAndSwapBuffers()

Use try/finally for all resources including early returns. Start LK window 21×21, pyramid maxLevel 3. Track back from current to previous and reject forward/back error over 1.5 px at 640 long edge, scaled to T. Reject invalid, nonfinite, out-of-view and duplicate points. Preserve original reference indices through filtering. Fit from R to current T rather than repeatedly multiplying noisy incremental transforms. Refresh when surviving tracks fall below 24, error rises or periodic audit is due, initially every 750 ms. Replenish only with direct verified reference matches.

## Lock gates and occlusion

Reject reflected or self-crossing corners, collapsed regions, denominator near zero, implausible jumps, poor inlier coverage, median inlier residual over 2 px at 640 or point sets concentrated on a single edge. Project the actual target point. Require local evidence near the mark, not just the enclosing box. For a press, compare the warped reference neighborhood with current normalized contrast and local inlier support. If a finger covers the button while the board is still visible, hide the press cue. For a move, the start requires support and the entire displayed path must remain inside the validated surface. Never extrapolate a distant endpoint from a tiny patch.

Use states idle → acquiring → locked → uncertain → lost. Require 3 consecutive independent accepted frames for lock. On a failed gate hide immediately, record reason and move to uncertain. After 300 ms sustained failure mark lost. Recovery tries regional redetection, then a bounded wider descriptor search, then explicit reselection. Limit heavy searches to twice per second for three seconds. Require a new confirmed selection after ambiguous loss or if a lookalike may have replaced the original. For an identical-looking substitute the camera cannot establish physical identity. Do not promise that it can. Confirm before replaying any action.

## Non-negotiable stale output rules

Worker sends session epoch, sourceId, generation, geometryRev, anchorId, frameKey, capturedAt, H, status and quality counts. Main thread rejects any mismatched token, non-monotonic frame or stale capture. Keep timestamps in a common clock by tagging input once on main and echoing unchanged. A watchdog independent of the vision loop clears the layer at 180 ms capture age. Clear on tab hide, track end, frame stall, connection loss, source replacement and object clear. Never draw an extrapolated actionable tip during recovery. Compare smoothed and unsmoothed traces; adopt smoothing only if it reduces jitter without violating moving-target accuracy.

## What to do about the glass

Run three recordings with identical background and phone position: opaque patterned box, empty transparent glass and glass with a removable patterned paper band. Log inlier positions relative to the band and background. If only the transparent case fails, support a label or optional coarse object outline with confirmation. Do not use silhouette tracking to claim a precise point on a transparent rotating surface. If even the band fails, diagnose coordinate, mask and temporal coupling before adding a model.
