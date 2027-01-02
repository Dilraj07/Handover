# 10 | Minimum computation for measured quality

## Baseline before optimization

Profile the same device and scene with four builds or flags: video only, video plus capture history, active tracking, then tracking plus action playback. Use the same light and network. Record setup time, CPU profiler samples, long tasks, JS and WASM allocations, media drops, frame age, tracking fps, processed pixel rate, thermal symptoms and elapsed battery change. Compare like-for-like runs with the device unplugged or plugged consistently. Never infer zero cost from an unavailable browser counter.

## Initial quality tiers

| Tier | Camera request | T long edge | Target cadence | Interior point budget | History |
|---|---|---:|---:|---:|---|
| Economy | 480p | 320 | 10 Hz | 40 | 20 grayscale frames |
| Standard | 720p | 480 | 15 Hz | 80 | 30 grayscale frames |
| High | 720p | 640 | 20 Hz | 110 | 40 grayscale frames |

Start standard if capture works. Select by measured frame times, not device brand. A profile only counts as supported if accuracy gates pass. Track one object. Use actual negotiated resolution. At 16:9 these rings require about 1.10, 3.71 and 8.79 MiB respectively. Enforce a 10 MiB ring limit by reducing retained frame count for taller ratios. Account separately for RGBA copies, WASM heap, decoder, feature vectors and renderer. Reject late requests outside the actual retained interval.

## Scheduling

- No camera before consent. No ML, 3D or feature extraction at rest. While live selection is armed, only downsample into grayscale history if no anchor is active. If this alone consumes too much power, provide a visible assist-on-demand mode that warms history before selection.
- Use requestVideoFrameCallback, with a frame-change fallback. One transferable bitmap in flight, drop intermediate frames. A worker acknowledges disposal or transfer completion even on exceptions. Never queue whole video frames in a promise chain.
- Reuse grayscale matrices and typed arrays. Close ImageBitmap and VideoFrame resources if used. Delete cv.Mat, MatVector, masks, descriptors, KeyPointVector, detector, matcher and temporary homography allocations in finally blocks. Pool GPU textures. No per-frame JPEG encoding.
- Keep the sparse loop proportional to selected feature count. Search outside the region only on recovery. Cap heavy initializations. Idle Canvas does not repaint. Disable detailed 3D on loss of WebGL context and restore only after resource revalidation.

## Adaptive controller

Compute rolling p95 tracking duration and input age in five-second windows, using local source timestamps. Budget standard tracking p95 ≤50 ms at 15 Hz. When p95 exceeds 80% of interval or stale drop share exceeds 10% in two consecutive windows, disable nonessential effects and heavy recovery first, then reduce points within tested limits, then drop one tier. Reinitialize scaled coordinates and history on tier change and hide until lock returns. Do not reduce below the quality floor simply to sustain fps.

After six healthy windows below 50% of interval and under 3% drops, allow one upgrade. No more than one tier change per 30 seconds. If user-visible geometry is unstable at the lowest tier, switch to labelled still. Use WebRTC sender parameters for network adaptation separately from CV load. If bandwidth is fine and vision is slow, do not degrade call video unnecessarily.

## ML admission test

Only investigate after repeated specific failures on representative targets. Compare baseline plus better ROI against on-demand segmentation on device. Candidate ONNX Runtime Web with small licensed model, lazy loaded and cached locally. Check WASM support before optional WebGPU. Measure first download bytes, initialization latency, p95 inference, peak memory, false locks and energy. Never run two GPU pipelines at full load without profiling. ML may propose a mask or recovery candidate, never bypass identity and geometry gates. If it cannot improve held-out supported cases at acceptable cost, leave it off. Missing model or offline mode must leave live manual selection working.

## Performance evidence

Run fixed sequences at least three times per supported device tier. Include 60 minutes of live video, 30 independent selections, 10 occlusions and repeated leave/rejoin. Record cold versus warm WASM. Compare post-warm-up memory between identical idle checkpoints, accounting for reserved WASM heap. Inspect outstanding handles separately from process RSS. A steady increase across three equal cycles or orphaned resources blocks release pending investigation.
