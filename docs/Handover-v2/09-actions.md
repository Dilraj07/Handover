# 09 | Action engine and client implementation

## Geometry contract

Use normalized points in the original selected ROI. The reference JPEG also contains context. Convert ROI coordinates to reference pixels before applying H. For an ROI at [rx,ry,rw,rh] measured in decoded crop pixels, an action at [u,v] maps to [rx+u*rw,ry+v*rh,1]. Compute the projected point in T, divide by homogeneous z, scale to upright video V and apply the video-to-CSS display transform. Clip outside the source region. Never use preview CSS dimensions as source resolution.

For a container using centered object-fit contain:

    s = min(containerWidth/videoWidth, containerHeight/videoHeight)
    dx = (containerWidth - videoWidth*s)/2
    dy = (containerHeight - videoHeight*s)/2
    u = (clientX - contentLeft - dx)/(videoWidth*s)
    v = (clientY - contentTop  - dy)/(videoHeight*s)

Reject letterbox input. Do not clamp outside taps to edge buttons. Use content rectangle without padding or border. Normalize orientation once. Rear camera unmirrored. If a preview is visually mirrored, explicitly invert x exactly once. Use ResizeObserver to update CSS transform. Set backing canvas size to rounded CSS size × devicePixelRatio and scale once using actual ratios. A CSS-only resize rerenders; a source aspect or crop change invalidates tracking.

Oracle: 1280×720 inside 400×400 has top margin 87.5. Local (300,200) maps to (0.75,0.5). (50,50) is invalid. If ROI in the crop is [20,10,200,100], its center is (120,60). With R→T translation (+12,−5) expect (132,55) before display mapping. Unit-test reverse mappings with DPR 1, 1.25, 2 and 3.

## Action schema

Each action includes UUID id, type and durationMs integer 300–5000. Optional plain text instruction max 200 chars. Positions normalized within ROI, not in the live viewport. Radius is a fraction of the shorter ROI dimension. Reject points outside the supported mask. Validate both endpoints and sampled arcs. Generate all animations locally from semantic commands. One active action per anchor.

| type | Fields and validation | Display and completion |
|---|---|---|
| highlight | center, radius 0.03–0.45 | Outline with contrasting border and text |
| press | center, radius 0.03–0.25 | Two shrinking rings then stable target, no physical command |
| turn | center, radius 0.06–0.45, signed degrees from −360 to 360 excluding 0 | Positive clockwise in upright image coordinates. Arc and angle label. Illustrative unless calibrated |
| move | path of 2–24 points, nonzero length | Animate a chevron along arc length. Keep a static dashed path visible |
| arrow | tail, tip, nonzero length | Compatibility control, always hide when anchor invalid |

Move in L demonstrates direction within a single reference plane, such as sliding a switch along its track. It cannot position an untracked second object in the world. A ghost destination that should remain stationary as the source moves needs a separate target frame per 12. Defer insert, connect, remove and align across independent objects. Never misrepresent a screen-space translation as a metric distance.

## Interaction flow

Helper: Pick target → drag on latched live frame → wait for outline confirmation → place action on the confirmed magnified crop → preview → Send. Keep live thumbnail alongside. A helper can ask the learner to reframe. Preview stays local. Client sends one operation on commit, never every pointermove. While awaiting state, allow cancel or clear. Label statuses Proposed, Received, Visible, Tracking lost, Learner confirmed.

Learner: See a neutral outline before guidance. Use a high-contrast small overlay with accessible text away from the target. Replay restarts from zero with a fresh runId. The same runId never starts twice. Hide on invalid lock, pause the animation and require explicit repeat after recovery. Done sends confirmation for current action and run only. A subsequent action cannot inherit a previous confirmation. If the learner clears or stops, cancel local animation before any network I/O.

## Client design

Keep registration, playback, transport and Canvas independent of React. Implement pure reducers for session and actions. Use requestAnimationFrame only when the geometry or active animation changes. Render text and arrowheads at consistent CSS size. Transform the path and sampled arc into the surface, not just its center. Never send frame-rate state into React. Use bounded live-region announcements for transitions.

Support keyboard box creation, arrow-key nudging, Shift coarse movement, Enter commit, Escape cancel, stylus, pointer capture, pointercancel and two-tap alternatives. Touch-action none only on editor surface. Provide static direction glyphs plus text under reduced motion. Keep End reachable at 200% zoom and in landscape. Pause camera stops tracks, clears history and removes overlay. Local mute and camera state are distinct. On pagehide and unmount run an idempotent disposer, abort outstanding transfers and ignore stale callbacks. Require a gesture to resume. Remind users if sharing a link backgrounded the phone and stopped capture.
