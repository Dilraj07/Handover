# 12 | D1 and D2 — Interactive 3D where it changes the task

## D1 — manipulate a known object

Choose one harmless device with documented geometry and rights to the model, e.g. a desk stand with a sliding plate and a hinge. Build from measured dimensions in CadQuery or use permitted CAD. Check the physical unit and orientation against the actual item. Model independent meshes, pivots, axes and travel limits. glTF uses metres. Record measurement source and model revision. An attractive generated model cannot establish hidden mechanical relationships.

Pipeline: import geometry → tessellate at measured tolerance → name selectable meshes → set pivots and rest transforms → verify dimensions → optimize with Meshoptimizer and optional KTX2 → validate after optimization → publish immutable GLB plus constraint manifest. Do not merge parts that must move separately. Require licensed assets and decoder attribution. Reject external network-dependent materials and oversized geometry.

Example constraint schema for authors, not a shipped product model:

    {
      "componentId": "plate",
      "node": "plate_mesh",
      "motion": "prismatic",
      "axisLocal": [0,1,0],
      "minSI": 0,
      "maxSI": 0.045,
      "units": "m"
    }

Use revolute joints in radians and a normalized axis in parent coordinates or local coordinates explicitly defined by schema. Set absolute transforms from rest on each animation frame. Never accumulate frame deltas. Validate limits on both peers; reject rather than clip a proposed invalid instruction. A component may move only as documented. Exploded view is a reversible visualization and cannot become a physical instruction inadvertently.

## Rendering and synchronization

Load Three.js WebGLRenderer, GLTFLoader and any decoders dynamically only after opening a supported asset. Keep React for controls. Use Raycaster to resolve hits to stable component IDs. Ensure consistent transforms and detect wrong pivot orientation with endpoint tests. Orbit, zoom, isolate, explode, reset and repeat should all work with keyboard alternatives. Handle context loss, dispose geometries, textures, controls, animations and materials on close.

Start with ≤3 MiB compressed download for a simple product, ≤50,000 visible triangles, ≤50 draw calls and 1024px textures. Measure decoded texture memory. No shadow map or physics simulation by default. Render only during change. Keep the ordinary call available if asset loading fails.

Negotiate twin.v1 separately. Send model.offer {assetId,version,digest,constraintVersion}, require model.ready with identical digest before any joint operation. model.action carries opId, baseRev, componentId, motion, fromSI, toSI, durationMs and runId. Learner validates state and owns the committed model revision. Replay by absolute target, never applying a repeated rotation twice. Synchronize steps and result, not camera orbit or rendering frames. Without a matching asset show the shared still or local preview only. Private signed URLs never travel in arbitrary peer commands.

## D2 — projected Ghost State

A screen-space overlay and a metric 3D placement have different correctness requirements. Begin with known-size board or markers rigidly fixed to the destination base. A marker stuck to the table does not follow a lifted object. Use calibrated camera intrinsics and distortion coefficients for the actual lens, video crop and output dimensions. Disable projection if zoom, lens, stabilization or crop makes calibration unverifiable.

1. Define camera, marker board, base and moving part coordinate frames. Document units, handedness, matrix order and physical measurement error. Let T_A_B map B into A. Then T_camera_part = T_camera_board × T_board_base × T_base_part(goal). The goal transform attaches to the destination. A separate moving-source pose is needed to compare actual against goal.
2. Detect ordered board corners, solvePnP with known 3D correspondences, reject negative depth, ambiguous planar flips, poor reprojection, unstable pose and insufficient marker support. Use multiple visible markers if necessary. Validate against independent landmarks, not just points used in the fit.
3. Match projection to the camera intrinsics and convert OpenCV camera axes to renderer axes explicitly. For common OpenCV x-right, y-down, z-forward to Three camera x-right, y-up, z-back, apply a basis conversion diag(1,−1,−1,1) in the documented direction. Test corner projection at all four image edges. Correct distortion consistently in both image and virtual layer.
4. Render a translucent final position and optional path. A ghost shows intended configuration only. With no depth map there is no reliable occlusion by real hands. Hide it on pose loss. Never infer successful insertion from visual overlap.
5. Calibrate a per-object error budget based on the smallest separation of distinct target positions. Proposed gate: p95 independent landmark error under one quarter of this separation in projected pixels over tested views, zero wrong-component projections. If no meaningful physical tolerance is established, ship D1 side-by-side only.

## Deferred research

Markerless rigid pose, hand trajectory transfer and automatic 3D generation are separate research tracks. Do not load them at startup. If testing hand trajectories, require both cameras' permission, measure registered tabletop paths first and clear on either side losing alignment. Above-plane hand motion has parallax. Never call tabletop traces accurate 3D hand reconstruction.
