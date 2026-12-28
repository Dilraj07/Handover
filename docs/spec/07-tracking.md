# 07 | Spatial implementation and numerical tests

## Transform convention

Use four spaces: R reference pixels, T tracking-frame pixels, V decoded live video pixels, D displayed CSS pixels. World coordinates and depth do not exist in M1. One matrix maps column vectors in R directly to T. Never compose an unbounded chain of frame-to-frame estimates. Normalize homogeneous points by the third component and reject a near-zero denominator.

For reference size W,H and contain viewport w,h:

    s = min(w/W, h/H)
    dx = (w - W*s)/2
    dy = (h - H*s)/2
    u = (pointer.clientX - rect.left - dx)/(W*s)
    v = (pointer.clientY - rect.top  - dy)/(H*s)

Use the content box without borders or padding. Reject letterbox taps outside [0,1]. Use object-fit contain centered throughout M1. Store normalized continuous coordinates; render at (u*W,v*H). Do not mix canvas backing pixels and CSS pixels. Set canvas.width to rounded CSS width times devicePixelRatio and scale the drawing context once after resizing. Use the actual ratio after rounding. ResizeObserver invalidates layout matrices. CSS mirroring is disabled.

For the live overlay compute D = contain(V→D) × scale(T→V) × H(R→T) × [uW,vH,1]. Divide by homogeneous z. Reference feature extraction on a downscaled image must return points rescaled to R before fitting. Tracking downsampling preserves the full field of view. Set T long edge 640 for initial testing. If frame orientation or source changes hide the arrow, increment geometry generation and invalidate pending results. Force recapture for camera change.

**Unit oracle**: A 1280×720 image in 400×400 has scaled height 225 and top margin 87.5. Pointer (300,200) maps to (0.75,0.5). Pointer (50,50) is invalid. If R and T coincide and H translates by (+20,−10), the center (640,360) becomes (660,350). Assert round-trip error below 0.5 CSS px for accepted inputs across portrait, landscape and DPR changes.

## A1 dependency probe

Build or verify the actual OpenCV.js distribution. Exercise Mat, cvtColor, goodFeaturesToTrack, calcOpticalFlowPyrLK, findHomography, perspectiveTransform, ORB, descriptor matching and masks in the target worker. Bindings differ by build. If exports are missing build a pinned Emscripten wrapper exposing tested C++ calls for core, imgproc, features2d, calib3d and video. Do not rely on global cv becoming ready before WASM resolves. Provide worker ready or typed error. Self-host loader and WASM. If unsupported, offer pinned still guidance only.

## Tracker implementation

1. Decode the final reference. Convert RGBA to grayscale. Mask the chosen quadrilateral, removing external corners. Reject a region smaller than 15% of the frame or with fewer than 40 distributed features at initialization. Offer move closer or use a more textured surface. Reject repetitive-only patterns. Store ORB descriptors and original R positions. Use separate grayscale buffers for current and previous T.
2. Acquire on a fresh frame using ORB, Hamming nearest two, distance ratio initially 0.75 and mutual consistency. Reject duplicates and ambiguous competing regions. Require at least 16 candidate correspondences. Fit R→T with RANSAC reprojection tolerance 3 T pixels. Reject singular or reflected projections. Seed LK with accepted inliers and their immutable R coordinates.
3. While locked, track last T points into current T with pyramidal Lucas–Kanade, initial 21×21 window, maxLevel 3. Run reverse optical flow. Keep successful finite points in bounds with forward-backward error ≤1.5 T pixels. Refit R→current T from original reference correspondences. Refresh descriptor matches at least every 500 ms and when fewer than 24 tracks remain. New points need verified reference correspondences.
4. Initial acceptance thresholds: at least 12 inliers, ratio ≥0.65, median inlier error ≤2 T px, reference inlier hull covers ≥20% of selected area, points in at least 3 of 4 panel quadrants. Projected polygon must be convex with consistent orientation, visible target, finite corners and credible area. Reject jumps over 20% frame diagonal between adjacent valid frames until reacquired. Verify the tip has nearby support and local texture consistent with the reference. Mask the arrow for local occlusion or insufficient support even when the outer frame still matches.
5. Require 3 consecutive acceptable matches to lock. Hide immediately on any failed gate. A main-thread freshness watchdog clears guidance when the last processed capture is older than 180 ms, the tab hides, video stalls or a generation changes. A stale worker result may never revive an arrow. Use capture timestamps in a common monotonic clock, not completion time. Reacquire against the original image. If more than one plausible match exists require manual realignment, never choose by proximity alone.
6. Smooth projected corners only after valid geometry if jitter warrants it. Measure lag and tip error before adopting smoothing. Do not extrapolate through tracking loss. UI says alignment uncertain rather than reporting a guessed confidence percentage.

## Resource ownership

Use requestVideoFrameCallback where available. Fallback to animation frames only when decoded video time changes. One transferred ImageBitmap in flight; skip busy frames, never queue a backlog. Worker returns frameId, epoch, refId, generation, capturedAt, status, matrix and diagnostic counts. Close transferred bitmaps in finally. Free cv.Mat, vectors, keypoints, masks, detector and matcher handles explicitly. Reuse scratch buffers. Stop callback loops on pause. Test 30 minutes with forced loss and repeated recapture. If slow, downsample and recalibrate thresholds before broadening support. Never extend the freshness timeout just to make the UI look stable.

All cutoffs above are starting parameters. Tune on a development corpus, freeze versioned settings, then evaluate unseen devices and scenes as specified in 12.
