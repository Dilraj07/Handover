export const REQUIRED_CV_EXPORTS = [
  'Mat',
  'cvtColor',
  'goodFeaturesToTrack',
  'calcOpticalFlowPyrLK',
  'findHomography',
  'perspectiveTransform',
  'ORB',
  'BFMatcher',
] as const;

export type RequiredCvExport = (typeof REQUIRED_CV_EXPORTS)[number];

export interface CvProbeReport {
  readonly ok: boolean;
  readonly exportsPresent: Readonly<Record<RequiredCvExport, boolean>>;
  readonly missingExports: readonly RequiredCvExport[];
  readonly timingsMs: {
    readonly total: number;
    readonly orbMatch: number;
    readonly homography: number;
    readonly opticalFlow: number;
  };
  readonly metrics: {
    readonly goodFeaturesCount: number;
    readonly orbKeypointsRef: number;
    readonly orbKeypointsShifted: number;
    readonly matchCount: number;
    readonly trackedFlowPoints: number;
    readonly homographyTranslationErrorPx: number | null;
  };
  readonly errors: readonly string[];
}

interface CvLike {
  Mat: new (...args: unknown[]) => CvMatLike;
  MatVector: new () => CvVectorLike<CvMatLike>;
  KeyPointVector: new () => CvKeyPointVectorLike;
  DMatchVectorVector: new () => CvDMatchVectorVectorLike;
  Size: new (width: number, height: number) => unknown;
  TermCriteria: new (type: number, maxCount: number, epsilon: number) => unknown;
  ORB: new () => CvOrbLike;
  BFMatcher: new (normType?: number, crossCheck?: boolean) => CvMatcherLike;
  COLOR_RGBA2GRAY: number;
  CV_8UC1: number;
  CV_8UC4: number;
  CV_32FC2: number;
  NORM_HAMMING: number;
  RANSAC: number;
  TermCriteria_EPS: number;
  TermCriteria_COUNT: number;
  cvtColor(src: CvMatLike, dst: CvMatLike, code: number): void;
  goodFeaturesToTrack(
    img: CvMatLike,
    corners: CvMatLike,
    maxCorners: number,
    qualityLevel: number,
    minDistance: number,
    mask?: CvMatLike,
  ): void;
  calcOpticalFlowPyrLK(
    prevImg: CvMatLike,
    nextImg: CvMatLike,
    prevPts: CvMatLike,
    nextPts: CvMatLike,
    status: CvMatLike,
    err: CvMatLike,
    winSize: unknown,
    maxLevel: number,
    criteria: unknown,
  ): void;
  findHomography(srcPts: CvMatLike, dstPts: CvMatLike, method: number, ransacReprojThreshold: number): CvMatLike;
  perspectiveTransform(src: CvMatLike, dst: CvMatLike, m: CvMatLike): void;
  matFromArray(rows: number, cols: number, type: number, data: number[]): CvMatLike;
  matFromImageData?(data: { data: Uint8ClampedArray; width: number; height: number }): CvMatLike;
}

interface CvDisposable {
  delete(): void;
}
interface CvMatLike extends CvDisposable {
  rows: number;
  cols: number;
  data: Uint8Array;
  data32F: Float32Array;
  data64F: Float64Array;
  empty(): boolean;
  setTo?(scalar: number[]): void;
}
interface CvVectorLike<T> extends CvDisposable {
  size(): number;
  get(index: number): T;
}
interface CvKeyPointVectorLike extends CvDisposable {
  size(): number;
  get(index: number): { pt: { x: number; y: number } };
}
interface CvDMatchVectorLike extends CvDisposable {
  size(): number;
  get(index: number): { queryIdx: number; trainIdx: number; distance: number };
}
interface CvDMatchVectorVectorLike extends CvDisposable {
  size(): number;
  get(index: number): CvDMatchVectorLike;
}
interface CvOrbLike extends CvDisposable {
  detectAndCompute(image: CvMatLike, mask: CvMatLike, keypoints: CvKeyPointVectorLike, descriptors: CvMatLike): void;
}
interface CvMatcherLike extends CvDisposable {
  knnMatch(query: CvMatLike, train: CvMatLike, matches: CvDMatchVectorVectorLike, k: number): void;
}

/**
 * Generates a deterministic high-contrast synthetic textured RGBA image (checkerboard + dots)
 * for validating OpenCV.js WASM exports only (never used in runtime tracking).
 */
export function buildSyntheticTexturedRgba(width: number, height: number, shiftX = 0, shiftY = 0): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sx = x - shiftX;
      const sy = y - shiftY;
      let val = 220;
      if (sx >= 24 && sy >= 24 && sx < width - 24 && sy < height - 24) {
        const cx = Math.floor(sx / 18);
        const cy = Math.floor(sy / 18);
        const checker = ((cx + cy) & 1) === 0;
        const hash = ((cx * 73856093) ^ (cy * 19349663)) & 0x7f;
        const localX = sx % 18;
        const localY = sy % 18;
        const dot = (localX - 9) * (localX - 9) + (localY - 9) * (localY - 9) < 16;
        val = checker ? 30 + hash : 180 + (hash >> 1);
        if (dot) val = (hash & 1) === 0 ? 15 : 245;
      }
      const idx = (y * width + x) * 4;
      out[idx] = val;
      out[idx + 1] = val;
      out[idx + 2] = val;
      out[idx + 3] = 255;
    }
  }
  return out;
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/**
 * Exercises every required OpenCV.js WASM export from docs/spec/07-tracking.md
 * and explicitly deletes all Emscripten heap allocations in finally blocks.
 */
export function runOpenCvProbe(rawCv: unknown): CvProbeReport {
  const t0 = nowMs();
  const cvObj = (rawCv ?? {}) as Record<string, unknown>;
  const exportsPresent: Record<RequiredCvExport, boolean> = {
    Mat: typeof cvObj['Mat'] === 'function',
    cvtColor: typeof cvObj['cvtColor'] === 'function',
    goodFeaturesToTrack: typeof cvObj['goodFeaturesToTrack'] === 'function',
    calcOpticalFlowPyrLK: typeof cvObj['calcOpticalFlowPyrLK'] === 'function',
    findHomography: typeof cvObj['findHomography'] === 'function',
    perspectiveTransform: typeof cvObj['perspectiveTransform'] === 'function',
    ORB: typeof cvObj['ORB'] === 'function',
    BFMatcher: typeof cvObj['BFMatcher'] === 'function',
  };
  const missingExports = REQUIRED_CV_EXPORTS.filter((name) => !exportsPresent[name]);
  const errors: string[] = [];

  if (missingExports.length > 0) {
    return {
      ok: false,
      exportsPresent,
      missingExports,
      timingsMs: { total: nowMs() - t0, orbMatch: 0, homography: 0, opticalFlow: 0 },
      metrics: {
        goodFeaturesCount: 0,
        orbKeypointsRef: 0,
        orbKeypointsShifted: 0,
        matchCount: 0,
        trackedFlowPoints: 0,
        homographyTranslationErrorPx: null,
      },
      errors: [`Missing exports: ${missingExports.join(', ')}`],
    };
  }

  const cv = rawCv as CvLike;
  const W = 320;
  const H = 240;
  const SHIFT_X = 12;
  const SHIFT_Y = -6;

  let orbMatchMs = 0;
  let homographyMs = 0;
  let opticalFlowMs = 0;
  let goodFeaturesCount = 0;
  let orbKeypointsRef = 0;
  let orbKeypointsShifted = 0;
  let matchCount = 0;
  let trackedFlowPoints = 0;
  let homographyTranslationErrorPx: number | null = null;

  const disposables: CvDisposable[] = [];
  const track = <T extends CvDisposable>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  try {
    const rgbaRef = buildSyntheticTexturedRgba(W, H, 0, 0);
    const rgbaShift = buildSyntheticTexturedRgba(W, H, SHIFT_X, SHIFT_Y);

    const srcRef = track(new cv.Mat(H, W, cv.CV_8UC4));
    srcRef.data.set(rgbaRef);
    const srcShift = track(new cv.Mat(H, W, cv.CV_8UC4));
    srcShift.data.set(rgbaShift);

    const grayRef = track(new cv.Mat());
    const grayShift = track(new cv.Mat());
    cv.cvtColor(srcRef, grayRef, cv.COLOR_RGBA2GRAY);
    cv.cvtColor(srcShift, grayShift, cv.COLOR_RGBA2GRAY);

    // Mask test + goodFeaturesToTrack
    const mask = track(new cv.Mat(H, W, cv.CV_8UC1));
    mask.data.fill(255);
    const corners = track(new cv.Mat());
    cv.goodFeaturesToTrack(grayRef, corners, 80, 0.01, 8, mask);
    goodFeaturesCount = corners.rows;

    // ORB + Hamming knnMatch
    const tOrb = nowMs();
    const orb = track(new cv.ORB());
    const kpRef = track(new cv.KeyPointVector());
    const kpShift = track(new cv.KeyPointVector());
    const descRef = track(new cv.Mat());
    const descShift = track(new cv.Mat());
    const emptyMask = track(new cv.Mat());

    orb.detectAndCompute(grayRef, emptyMask, kpRef, descRef);
    orb.detectAndCompute(grayShift, emptyMask, kpShift, descShift);
    orbKeypointsRef = kpRef.size();
    orbKeypointsShifted = kpShift.size();

    const goodSrc: number[] = [];
    const goodDst: number[] = [];
    if (!descRef.empty() && !descShift.empty()) {
      const matcher = track(new cv.BFMatcher(cv.NORM_HAMMING, false));
      const knn = track(new cv.DMatchVectorVector());
      matcher.knnMatch(descRef, descShift, knn, 2);
      for (let i = 0; i < knn.size(); i++) {
        const pair = knn.get(i);
        try {
          if (pair.size() === 2) {
            const m0 = pair.get(0);
            const m1 = pair.get(1);
            if (m0.distance < 0.75 * m1.distance) {
              const pRef = kpRef.get(m0.queryIdx).pt;
              const pShift = kpShift.get(m0.trainIdx).pt;
              goodSrc.push(pRef.x, pRef.y);
              goodDst.push(pShift.x, pShift.y);
            }
          }
        } finally {
          pair.delete();
        }
      }
      matchCount = goodSrc.length / 2;
    }
    orbMatchMs = nowMs() - tOrb;

    // Homography + perspectiveTransform on known translation
    const tH = nowMs();
    if (matchCount >= 8) {
      const srcPtsMat = track(cv.matFromArray(matchCount, 1, cv.CV_32FC2, goodSrc));
      const dstPtsMat = track(cv.matFromArray(matchCount, 1, cv.CV_32FC2, goodDst));
      const hMat = track(cv.findHomography(srcPtsMat, dstPtsMat, cv.RANSAC, 3.0));
      if (!hMat.empty()) {
        const centerIn = track(cv.matFromArray(1, 1, cv.CV_32FC2, [W / 2, H / 2]));
        const centerOut = track(new cv.Mat());
        cv.perspectiveTransform(centerIn, centerOut, hMat);
        const estX = centerOut.data32F[0] ?? Number.NaN;
        const estY = centerOut.data32F[1] ?? Number.NaN;
        homographyTranslationErrorPx = Math.hypot(estX - (W / 2 + SHIFT_X), estY - (H / 2 + SHIFT_Y));
      } else {
        errors.push('findHomography returned empty matrix');
      }
    } else {
      errors.push(`Insufficient ORB matches for homography: ${matchCount}`);
    }
    homographyMs = nowMs() - tH;

    // Pyramidal Lucas-Kanade optical flow
    const tFlow = nowMs();
    if (goodFeaturesCount > 0) {
      const nextPts = track(new cv.Mat());
      const status = track(new cv.Mat());
      const errMat = track(new cv.Mat());
      const winSize = new cv.Size(21, 21);
      const criteria = new cv.TermCriteria(cv.TermCriteria_EPS | cv.TermCriteria_COUNT, 30, 0.01);
      cv.calcOpticalFlowPyrLK(grayRef, grayShift, corners, nextPts, status, errMat, winSize, 3, criteria);
      for (let i = 0; i < status.rows; i++) {
        if (status.data[i] === 1) trackedFlowPoints++;
      }
    }
    opticalFlowMs = nowMs() - tFlow;
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
  } finally {
    for (let i = disposables.length - 1; i >= 0; i--) {
      try {
        disposables[i]?.delete();
      } catch {
        // Ignore double-delete during partial failure cleanup.
      }
    }
  }

  const ok =
    errors.length === 0 &&
    goodFeaturesCount >= 20 &&
    matchCount >= 16 &&
    trackedFlowPoints >= 16 &&
    homographyTranslationErrorPx !== null &&
    homographyTranslationErrorPx <= 2.0;

  return {
    ok,
    exportsPresent,
    missingExports,
    timingsMs: {
      total: nowMs() - t0,
      orbMatch: orbMatchMs,
      homography: homographyMs,
      opticalFlow: opticalFlowMs,
    },
    metrics: {
      goodFeaturesCount,
      orbKeypointsRef,
      orbKeypointsShifted,
      matchCount,
      trackedFlowPoints,
      homographyTranslationErrorPx,
    },
    errors,
  };
}
