import {
  polygonSignedArea,
  projectPoint,
  type Matrix3,
  type Point2D,
  type Quad,
  type Size2D,
} from '@handover/geometry';
import {
  TRACKER_CONFIG,
  countTipSupportPoints,
  evaluateTrackingGates,
  isTargetSupported,
  rescalePoint,
  selectRatioMutualMatches,
  type RawMatch,
  type TrackerFrameMeta,
  type TrackingResult,
} from './trackerCore.js';
import { locateTarget, type GrayImage } from './targetAppearance.js';

interface ConfirmedTarget {
  readonly tip: Point2D;
  readonly offset: Point2D;
  readonly position: Point2D;
  readonly capturedAt: number;
  readonly generation: number;
  readonly confirmations: number;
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
  copyTo(dst: CvMatLike): void;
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
interface CvRuntimeLike {
  Mat: new (...args: unknown[]) => CvMatLike;
  MatVector: new () => { push_back(m: CvMatLike): void; delete(): void };
  KeyPointVector: new () => CvKeyPointVectorLike;
  DMatchVectorVector: new () => CvDMatchVectorVectorLike;
  Size: new (width: number, height: number) => unknown;
  TermCriteria: new (type: number, maxCount: number, epsilon: number) => unknown;
  ORB: new (nfeatures?: number) => CvOrbLike;
  BFMatcher: new (normType?: number, crossCheck?: boolean) => CvMatcherLike;
  COLOR_RGBA2GRAY: number;
  CV_8UC1: number;
  CV_8UC4: number;
  CV_32FC2: number;
  CV_32SC2: number;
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
  findHomography(
    srcPts: CvMatLike,
    dstPts: CvMatLike,
    method: number,
    ransacReprojThreshold: number,
    mask?: CvMatLike,
  ): CvMatLike;
  fillConvexPoly?(img: CvMatLike, pts: CvMatLike, color: unknown): void;
  Scalar?: new (v0: number) => unknown;
  matFromArray(rows: number, cols: number, type: number, data: number[]): CvMatLike;
}

export interface InitReferenceResult {
  readonly ok: boolean;
  readonly reason?: 'INSUFFICIENT_AREA' | 'INSUFFICIENT_TEXTURE' | 'INVALID_QUADRILATERAL' | 'NO_ORB_FEATURES';
  readonly areaRatio: number;
  readonly featureCount: number;
  readonly orbKeypoints: number;
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function pointInConvexQuad(p: Point2D, quad: Quad): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = quad[i] as Point2D;
    const b = quad[(i + 1) % 4] as Point2D;
    const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    if (Math.abs(cross) < 1e-6) continue;
    const s = cross > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (sign !== s) return false;
  }
  return sign !== 0;
}

function readKnn(knn: CvDMatchVectorVectorLike): RawMatch[][] {
  const out: RawMatch[][] = [];
  for (let i = 0; i < knn.size(); i++) {
    const vec = knn.get(i);
    try {
      const inner: RawMatch[] = [];
      for (let j = 0; j < vec.size(); j++) {
        const m = vec.get(j);
        inner.push({ queryIdx: m.queryIdx, trainIdx: m.trainIdx, distance: m.distance });
      }
      out.push(inner);
    } finally {
      vec.delete();
    }
  }
  return out;
}

function matToMatrix3(h: CvMatLike): Matrix3 | null {
  if (h.empty() || h.rows !== 3 || h.cols !== 3) return null;
  const d = h.data64F;
  if (!d || d.length < 9) return null;
  const m: Matrix3 = [
    d[0] as number, d[1] as number, d[2] as number,
    d[3] as number, d[4] as number, d[5] as number,
    d[6] as number, d[7] as number, d[8] as number,
  ];
  return m;
}

/**
 * Self-contained OpenCV.js WASM planar tracker (docs/spec/07-tracking.md).
 * - Masks reference features to the selected quadrilateral.
 * - Maps all tracked points directly from immutable reference pixels (R) -> tracking pixels (T).
 * - Uses ORB + mutual ratio test + RANSAC on acquire/refresh, and forward-backward LK while locked.
 * - Explicitly frees every temporary cv.Mat/vector handle in `finally` blocks.
 */
export class OpenCvPlanarTracker {
  private readonly cv: CvRuntimeLike;
  private orb: CvOrbLike;
  private matcher: CvMatcherLike;

  // Persistent reference state
  private refSize: Size2D | null = null;
  private refCornersR: Quad | null = null;
  private refKeypointsR: Point2D[] = [];
  private refDescriptors: CvMatLike | null = null;
  private refGray: GrayImage | null = null;
  private confirmedTip: ConfirmedTarget | null = null;
  private confirmedMarks: readonly (ConfirmedTarget | null)[] = [];
  private tipR: Point2D | null = null;

  // Persistent tracking state (reused grayscale buffers, zero drift chain)
  private prevGray: CvMatLike | null = null;
  private prevGraySize: Size2D | null = null;
  private prevTrackSize: Size2D | null = null;
  private activeRefPts: Point2D[] = [];
  private activeTrackPts: Point2D[] = [];
  private prevValidQuad: Quad | null = null;
  private locked = false;
  private lastAcquireMs = -Infinity;
  private lastRefreshAttemptMs = -Infinity;

  constructor(rawCv: unknown) {
    this.cv = rawCv as CvRuntimeLike;
    this.orb = new this.cv.ORB(600);
    this.matcher = new this.cv.BFMatcher(this.cv.NORM_HAMMING, false);
  }

  setTipNormalized(tip: readonly [number, number] | null): void {
    if (!tip || !this.refSize) {
      this.tipR = null;
      return;
    }
    this.tipR = { x: tip[0] * this.refSize.width, y: tip[1] * this.refSize.height };
  }

  initReference(input: {
    rgba: Uint8ClampedArray;
    width: number;
    height: number;
    refWidthR: number;
    refHeightR: number;
    cornersNormalized: readonly (readonly [number, number])[];
  }): InitReferenceResult {
    this.clearReference();

    if (input.cornersNormalized.length !== 4) {
      return { ok: false, reason: 'INVALID_QUADRILATERAL', areaRatio: 0, featureCount: 0, orbKeypoints: 0 };
    }
    const imgSize: Size2D = { width: input.width, height: input.height };
    const refSizeR: Size2D = { width: input.refWidthR, height: input.refHeightR };

    const cornersLocal: Quad = [
      { x: (input.cornersNormalized[0]?.[0] ?? 0) * input.width, y: (input.cornersNormalized[0]?.[1] ?? 0) * input.height },
      { x: (input.cornersNormalized[1]?.[0] ?? 0) * input.width, y: (input.cornersNormalized[1]?.[1] ?? 0) * input.height },
      { x: (input.cornersNormalized[2]?.[0] ?? 0) * input.width, y: (input.cornersNormalized[2]?.[1] ?? 0) * input.height },
      { x: (input.cornersNormalized[3]?.[0] ?? 0) * input.width, y: (input.cornersNormalized[3]?.[1] ?? 0) * input.height },
    ];
    const areaLocal = Math.abs(polygonSignedArea(cornersLocal));
    const areaRatio = areaLocal / Math.max(1, input.width * input.height);

    const temp: CvDisposable[] = [];
    const own = <T extends CvDisposable>(obj: T): T => {
      temp.push(obj);
      return obj;
    };

    try {
      const src = own(new this.cv.Mat(input.height, input.width, this.cv.CV_8UC4));
      src.data.set(input.rgba);
      const gray = own(new this.cv.Mat());
      this.cv.cvtColor(src, gray, this.cv.COLOR_RGBA2GRAY);
      this.refSize = refSizeR;
      this.refCornersR = [
        rescalePoint(cornersLocal[0], imgSize, refSizeR),
        rescalePoint(cornersLocal[1], imgSize, refSizeR),
        rescalePoint(cornersLocal[2], imgSize, refSizeR),
        rescalePoint(cornersLocal[3], imgSize, refSizeR),
      ];
      this.refGray = { ...imgSize, data: new Uint8Array(gray.data) };
      if (areaRatio < TRACKER_CONFIG.minPanelAreaRatio) {
        return { ok: true, areaRatio, featureCount: 0, orbKeypoints: 0 };
      }

      // Build binary quad mask in JavaScript (portable across all OpenCV.js builds)
      const mask = own(new this.cv.Mat(input.height, input.width, this.cv.CV_8UC1));
      const maskData = mask.data;
      maskData.fill(0);
      for (let y = 0; y < input.height; y++) {
        for (let x = 0; x < input.width; x++) {
          if (pointInConvexQuad({ x, y }, cornersLocal)) {
            maskData[y * input.width + x] = 255;
          }
        }
      }

      const corners = own(new this.cv.Mat());
      this.cv.goodFeaturesToTrack(gray, corners, 200, 0.01, 6, mask);
      const featureCount = corners.rows;
      if (featureCount < TRACKER_CONFIG.minInitFeatures) {
        return { ok: true, areaRatio, featureCount, orbKeypoints: 0 };
      }

      const kp = own(new this.cv.KeyPointVector());
      const desc = new this.cv.Mat();
      this.orb.detectAndCompute(gray, mask, kp, desc);
      const orbKeypoints = kp.size();

      if (orbKeypoints < TRACKER_CONFIG.minAcquireCandidates || desc.empty()) {
        desc.delete();
        return { ok: true, areaRatio, featureCount, orbKeypoints };
      }

      const ptsR: Point2D[] = [];
      for (let i = 0; i < orbKeypoints; i++) {
        const pt = kp.get(i).pt;
        ptsR.push(rescalePoint({ x: pt.x, y: pt.y }, imgSize, refSizeR));
      }

      this.refKeypointsR = ptsR;
      this.refDescriptors = desc;
      this.locked = false;
      this.lastAcquireMs = -Infinity;
      this.activeRefPts = [];
      this.activeTrackPts = [];
      this.prevValidQuad = null;

      return { ok: true, areaRatio, featureCount, orbKeypoints };
    } finally {
      for (let i = temp.length - 1; i >= 0; i--) {
        temp[i]?.delete();
      }
    }
  }

  processFrame(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    meta: TrackerFrameMeta,
    markTargets: readonly (readonly [number, number])[] = [],
  ): TrackingResult {
    const t0 = nowMs();
    const trackSize: Size2D = { width, height };
    const refSize = this.refSize;
    const refCorners = this.refCornersR;
    const refGray = this.refGray;

    if (!refSize || !refCorners || !refGray) {
      return {
        ...meta,
        trackSize,
        accepted: false,
        tipSupported: false,
        matrix: null,
        projectedCorners: null,
        reason: { code: 'INSUFFICIENT_INLIERS', detail: 'Reference not initialized' },
        diagnostics: {
          candidateCount: 0,
          inlierCount: 0,
          inlierRatio: 0,
          medianReprojErrorPx: Infinity,
          hullCoverageRatio: 0,
          quadrantCount: 0,
          jumpDiagRatio: 0,
          tipSupportCount: null,
          mode: 'acquire',
          processMs: nowMs() - t0,
        },
      };
    }

    const temp: CvDisposable[] = [];
    const own = <T extends CvDisposable>(obj: T): T => {
      temp.push(obj);
      return obj;
    };

    try {
      const src = own(new this.cv.Mat(height, width, this.cv.CV_8UC4));
      src.data.set(rgba);
      const curGray = new this.cv.Mat();
      this.cv.cvtColor(src, curGray, this.cv.COLOR_RGBA2GRAY);

      const canTrack =
        this.locked &&
        this.prevGray !== null &&
        this.prevGraySize?.width === width &&
        this.prevGraySize?.height === height &&
        this.activeRefPts.length >= TRACKER_CONFIG.minInliers &&
        meta.capturedAt - this.lastAcquireMs < TRACKER_CONFIG.maxRefreshAgeMs;

      const refreshDue = this.activeRefPts.length < TRACKER_CONFIG.minActiveTracks ||
        meta.capturedAt - this.lastAcquireMs >= TRACKER_CONFIG.refreshIntervalMs;
      const tryRefresh = refreshDue && meta.capturedAt - this.lastRefreshAttemptMs >= TRACKER_CONFIG.refreshRetryMs;

      const mode: 'acquire' | 'track' | 'refresh' = canTrack && !tryRefresh
        ? 'track'
        : this.locked
          ? 'refresh'
          : 'acquire';

      let refMatches: Point2D[] = [];
      let trackMatches: Point2D[] = [];

      if (mode === 'track' && this.prevGray) {
        const res = this.runForwardBackwardLk(this.prevGray, curGray, this.activeRefPts, this.activeTrackPts, width, height);
        refMatches = res.refPts;
        trackMatches = res.trackPts;
      }

      // Fall back immediately to ORB acquire/refresh if LK drops below threshold
      let effectiveMode = mode;
      const waitingForPanelRetry = !this.locked && markTargets.length > 0 &&
        meta.capturedAt - this.lastRefreshAttemptMs < TRACKER_CONFIG.refreshRetryMs;
      if (refMatches.length < TRACKER_CONFIG.minInliers && !waitingForPanelRetry) {
        effectiveMode = this.locked ? 'refresh' : 'acquire';
        const orbRes = this.runOrbAcquire(curGray);
        refMatches = orbRes.refPts;
        trackMatches = orbRes.trackPts;
        this.lastRefreshAttemptMs = meta.capturedAt;
        if (effectiveMode === 'refresh' && canTrack && this.prevGray &&
          refMatches.length < TRACKER_CONFIG.minInliers && mode === 'refresh') {
          const flow = this.runForwardBackwardLk(this.prevGray, curGray, this.activeRefPts, this.activeTrackPts, width, height);
          refMatches = flow.refPts;
          trackMatches = flow.trackPts;
          effectiveMode = 'track';
        }
      }

      const candidateCount = refMatches.length;
      let matrix: Matrix3 | null = null;
      const refInliers: Point2D[] = [];
      const trackInliers: Point2D[] = [];
      const reprojErrors: number[] = [];

      if (candidateCount >= TRACKER_CONFIG.minInliers) {
        const srcFlat: number[] = [];
        const dstFlat: number[] = [];
        for (let i = 0; i < candidateCount; i++) {
          const rp = refMatches[i] as Point2D;
          const tp = trackMatches[i] as Point2D;
          srcFlat.push(rp.x, rp.y);
          dstFlat.push(tp.x, tp.y);
        }
        const srcPtsMat = own(this.cv.matFromArray(candidateCount, 1, this.cv.CV_32FC2, srcFlat));
        const dstPtsMat = own(this.cv.matFromArray(candidateCount, 1, this.cv.CV_32FC2, dstFlat));
        const inlierMask = own(new this.cv.Mat());
        const hMat = own(
          this.cv.findHomography(srcPtsMat, dstPtsMat, this.cv.RANSAC, TRACKER_CONFIG.ransacReprojPx, inlierMask),
        );
        matrix = matToMatrix3(hMat);

        if (matrix) {
          for (let i = 0; i < candidateCount; i++) {
            if (inlierMask.data[i] !== 1) continue;
            const rp = refMatches[i] as Point2D;
            const tp = trackMatches[i] as Point2D;
            const proj = projectPoint(matrix, rp);
            if (!proj) continue;
            const err = Math.hypot(proj.x - tp.x, proj.y - tp.y);
            if (Number.isFinite(err) && err <= TRACKER_CONFIG.ransacReprojPx * 1.5) {
              refInliers.push(rp);
              trackInliers.push(tp);
              reprojErrors.push(err);
            }
          }
        }
      }

      const gate = evaluateTrackingGates({
        matrix,
        refCorners,
        refInliers,
        reprojErrorsPx: reprojErrors,
        candidateCount,
        trackSize,
        prevValidQuad: this.locked ? this.prevValidQuad : null,
        tipR: this.tipR,
        mode: effectiveMode,
        processMs: nowMs() - t0,
      });

      if (gate.accepted && gate.projectedCorners) {
        if (effectiveMode !== 'track') this.lastAcquireMs = meta.capturedAt;
        this.locked = true;
        this.activeRefPts = refInliers;
        this.activeTrackPts = trackInliers;
        this.prevValidQuad = gate.projectedCorners;
      } else {
        this.locked = false;
        this.activeRefPts = [];
        this.activeTrackPts = [];
        this.prevValidQuad = null;
      }

      // Rotate owned grayscale buffer cleanly without leaking previous Mat
      if (this.prevGray) this.prevGray.delete();
      this.prevGray = curGray;
      this.prevGraySize = trackSize;
      this.prevTrackSize = trackSize;

      const current = { ...trackSize, data: curGray.data };
      const targetMatrix: Matrix3 = gate.accepted && matrix ? matrix : [width / refSize.width, 0, 0, 0, height / refSize.height, 0, 0, 0, 1];
      const isRecent = (previous: ConfirmedTarget | null | undefined): previous is ConfirmedTarget =>
        !!previous && previous.generation === meta.generation &&
        meta.capturedAt - previous.capturedAt <= TRACKER_CONFIG.staleWatchdogMs;
      const confirm = (tip: Point2D, previous: ConfirmedTarget | null | undefined): ConfirmedTarget | null => {
        const center = projectPoint(targetMatrix, tip);
        if (!center) return null;
        const recent = isRecent(previous) && previous.tip.x === tip.x && previous.tip.y === tip.y ? previous : null;
        const support = gate.accepted && isTargetSupported(targetMatrix, tip, countTipSupportPoints(refInliers, tip, refCorners), trackSize);
        const searchOffset = recent ? { x: recent.position.x - center.x, y: recent.position.y - center.y } : { x: 0, y: 0 };
        const offset = locateTarget(tip, targetMatrix, refSize, refGray, current, support, searchOffset);
        return offset ? {
          tip, offset, position: { x: center.x + offset.x, y: center.y + offset.y },
          capturedAt: meta.capturedAt, generation: meta.generation,
          confirmations: (recent?.confirmations ?? 0) + 1,
        } : null;
      };
      const tip = this.tipR ? confirm(this.tipR, this.confirmedTip) : null;
      const marks = markTargets.map(([u, v], i) => confirm({ x: u * refSize.width, y: v * refSize.height }, this.confirmedMarks[i]));
      this.confirmedTip = tip ?? (this.tipR && isRecent(this.confirmedTip) ? { ...this.confirmedTip, confirmations: 0 } : null);
      this.confirmedMarks = marks.map((mark, i) => {
        const previous = this.confirmedMarks[i];
        return mark ?? (isRecent(previous) ? { ...previous, confirmations: 0 } : null);
      });
      const tipSupported = this.tipR ? tip !== null : gate.tipSupported;
      const lockedOffset = (target: ConfirmedTarget | null) =>
        target && target.confirmations >= TRACKER_CONFIG.lockConsecutiveFrames ? target.offset : null;
      return {
        ...meta,
        trackSize,
        accepted: gate.accepted,
        tipSupported,
        tipOffset: tip?.offset ?? null,
        supportedMarks: marks.map((mark) => mark !== null),
        markOffsets: marks.map((mark) => mark?.offset ?? null),
        localGuidance: { matrix: targetMatrix, trackSize, tipOffset: lockedOffset(tip), markOffsets: marks.map(lockedOffset) },
        matrix: gate.accepted ? matrix : null,
        projectedCorners: gate.accepted ? gate.projectedCorners : null,
        reason: gate.reason ?? (tipSupported ? null : { code: 'LOW_TIP_SUPPORT', detail: 'Target appearance changed' }),
        diagnostics: gate.diagnostics,
      };
    } finally {
      for (let i = temp.length - 1; i >= 0; i--) {
        temp[i]?.delete();
      }
    }
  }

  private runOrbAcquire(curGray: CvMatLike): { refPts: Point2D[]; trackPts: Point2D[] } {
    if (!this.refDescriptors) return { refPts: [], trackPts: [] };
    const temp: CvDisposable[] = [];
    const own = <T extends CvDisposable>(obj: T): T => {
      temp.push(obj);
      return obj;
    };

    try {
      const emptyMask = own(new this.cv.Mat());
      const curKp = own(new this.cv.KeyPointVector());
      const curDesc = own(new this.cv.Mat());
      this.orb.detectAndCompute(curGray, emptyMask, curKp, curDesc);
      if (curDesc.empty() || curKp.size() < TRACKER_CONFIG.minAcquireCandidates) {
        return { refPts: [], trackPts: [] };
      }

      const fwdKnn = own(new this.cv.DMatchVectorVector());
      const revKnn = own(new this.cv.DMatchVectorVector());
      this.matcher.knnMatch(this.refDescriptors, curDesc, fwdKnn, 2);
      this.matcher.knnMatch(curDesc, this.refDescriptors, revKnn, 2);

      const matches = selectRatioMutualMatches(
        readKnn(fwdKnn),
        readKnn(revKnn),
        TRACKER_CONFIG.orbRatioTest,
      );
      if (matches.length < TRACKER_CONFIG.minAcquireCandidates) {
        return { refPts: [], trackPts: [] };
      }

      const refPts: Point2D[] = [];
      const trackPts: Point2D[] = [];
      for (const m of matches) {
        const rp = this.refKeypointsR[m.queryIdx];
        if (!rp) continue;
        const tp = curKp.get(m.trainIdx).pt;
        refPts.push(rp);
        trackPts.push({ x: tp.x, y: tp.y });
      }
      return { refPts, trackPts };
    } finally {
      for (let i = temp.length - 1; i >= 0; i--) {
        temp[i]?.delete();
      }
    }
  }

  private runForwardBackwardLk(
    prevGray: CvMatLike,
    curGray: CvMatLike,
    refPts: readonly Point2D[],
    prevPts: readonly Point2D[],
    width: number,
    height: number,
  ): { refPts: Point2D[]; trackPts: Point2D[] } {
    const n = Math.min(refPts.length, prevPts.length);
    if (n === 0) return { refPts: [], trackPts: [] };

    const temp: CvDisposable[] = [];
    const own = <T extends CvDisposable>(obj: T): T => {
      temp.push(obj);
      return obj;
    };

    try {
      const flatPrev: number[] = [];
      for (let i = 0; i < n; i++) {
        const p = prevPts[i] as Point2D;
        flatPrev.push(p.x, p.y);
      }
      const prevMat = own(this.cv.matFromArray(n, 1, this.cv.CV_32FC2, flatPrev));
      const nextMat = own(new this.cv.Mat());
      const statusFwd = own(new this.cv.Mat());
      const errFwd = own(new this.cv.Mat());
      const backMat = own(new this.cv.Mat());
      const statusRev = own(new this.cv.Mat());
      const errRev = own(new this.cv.Mat());

      const winSize = new this.cv.Size(TRACKER_CONFIG.lkWinSize, TRACKER_CONFIG.lkWinSize);
      const criteria = new this.cv.TermCriteria(
        this.cv.TermCriteria_EPS | this.cv.TermCriteria_COUNT,
        30,
        0.01,
      );

      this.cv.calcOpticalFlowPyrLK(prevGray, curGray, prevMat, nextMat, statusFwd, errFwd, winSize, TRACKER_CONFIG.lkMaxLevel, criteria);
      this.cv.calcOpticalFlowPyrLK(curGray, prevGray, nextMat, backMat, statusRev, errRev, winSize, TRACKER_CONFIG.lkMaxLevel, criteria);

      const keptRef: Point2D[] = [];
      const keptTrack: Point2D[] = [];
      for (let i = 0; i < n; i++) {
        if (statusFwd.data[i] !== 1 || statusRev.data[i] !== 1) continue;
        const nx = nextMat.data32F[i * 2] ?? Number.NaN;
        const ny = nextMat.data32F[i * 2 + 1] ?? Number.NaN;
        const bx = backMat.data32F[i * 2] ?? Number.NaN;
        const by = backMat.data32F[i * 2 + 1] ?? Number.NaN;
        const orig = prevPts[i] as Point2D;
        const rp = refPts[i] as Point2D;
        if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(bx) || !Number.isFinite(by)) continue;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const fbErr = Math.hypot(orig.x - bx, orig.y - by);
        if (fbErr > TRACKER_CONFIG.fbMaxErrorPx) continue;
        keptRef.push(rp);
        keptTrack.push({ x: nx, y: ny });
      }
      return { refPts: keptRef, trackPts: keptTrack };
    } finally {
      for (let i = temp.length - 1; i >= 0; i--) {
        temp[i]?.delete();
      }
    }
  }

  get debugPrevTrackSize(): Size2D | null {
    return this.prevTrackSize;
  }

  clearReference(): void {
    if (this.refDescriptors) {
      this.refDescriptors.delete();
      this.refDescriptors = null;
    }
    if (this.prevGray) {
      this.prevGray.delete();
      this.prevGray = null;
    }
    this.prevGraySize = null;
    this.prevTrackSize = null;
    this.refSize = null;
    this.refGray = null;
    this.confirmedTip = null;
    this.confirmedMarks = [];
    this.refCornersR = null;
    this.refKeypointsR = [];
    this.activeRefPts = [];
    this.activeTrackPts = [];
    this.prevValidQuad = null;
    this.tipR = null;
    this.locked = false;
    this.lastAcquireMs = -Infinity;
    this.lastRefreshAttemptMs = -Infinity;
  }

  dispose(): void {
    this.clearReference();
    this.orb.delete();
    this.matcher.delete();
  }
}
