import {
  invertMatrix3,
  isConvexClockwise,
  isFinitePositiveSize,
  polygonSignedArea,
  projectPoint,
  type Matrix3,
  type Point2D,
  type Quad,
  type Size2D,
} from '@handover/geometry';
import type { TrackingStatus } from '@handover/session';

/**
 * Frozen starting parameters from docs/spec/07-tracking.md.
 * Tune prospectively on development corpus only, never loosen to hide drift.
 */
export const TRACKER_CONFIG = {
  trackLongEdgePx: 640,
  minPanelAreaRatio: 0.15,
  minInitFeatures: 40,
  orbRatioTest: 0.75,
  minAcquireCandidates: 16,
  ransacReprojPx: 3.0,
  lkWinSize: 21,
  lkMaxLevel: 3,
  fbMaxErrorPx: 1.5,
  refreshIntervalMs: 500,
  refreshRetryMs: 150,
  maxRefreshAgeMs: 1000,
  minActiveTracks: 24,
  minInliers: 12,
  minInlierRatio: 0.65,
  maxMedianInlierErrorPx: 2.0,
  minHullAreaRatio: 0.2,
  minQuadrants: 3,
  maxFrameJumpDiagRatio: 0.2,
  lockConsecutiveFrames: 3,
  staleWatchdogMs: 180,
  tipSupportRadiusRatio: 0.08,
  minTipSupportPoints: 2,
  minProjectedAreaRatio: 0.04,
  maxProjectedAreaRatio: 2.5,
} as const;

export interface RawMatch {
  readonly queryIdx: number;
  readonly trainIdx: number;
  readonly distance: number;
}

export interface TrackerFrameMeta {
  readonly frameId: number;
  readonly epoch: number;
  readonly refId: string;
  readonly generation: number;
  readonly capturedAt: number;
}

export interface GateRejectionReason {
  readonly code:
    | 'INVALID_MATRIX'
    | 'INSUFFICIENT_INLIERS'
    | 'LOW_INLIER_RATIO'
    | 'HIGH_REPROJ_ERROR'
    | 'LOW_HULL_COVERAGE'
    | 'POOR_QUADRANT_SPREAD'
    | 'INVALID_PROJECTED_QUAD'
    | 'IMPLAUSIBLE_AREA'
    | 'EXCESSIVE_JUMP'
    | 'LOW_TIP_SUPPORT';
  readonly detail: string;
}

export interface TrackingDiagnostics {
  readonly candidateCount: number;
  readonly inlierCount: number;
  readonly inlierRatio: number;
  readonly medianReprojErrorPx: number;
  readonly hullCoverageRatio: number;
  readonly quadrantCount: number;
  readonly jumpDiagRatio: number;
  readonly tipSupportCount: number | null;
  readonly mode: 'acquire' | 'track' | 'refresh';
  readonly processMs: number;
}

export interface TrackingResult {
  readonly frameId: number;
  readonly epoch: number;
  readonly refId: string;
  readonly generation: number;
  readonly capturedAt: number;
  readonly trackSize: Size2D;
  readonly accepted: boolean;
  readonly tipSupported: boolean;
  readonly supportedMarks?: readonly boolean[];
  readonly tipOffset?: Point2D | null;
  readonly markOffsets?: readonly (Point2D | null)[];
  readonly localGuidance?: LocalGuidance;
  readonly matrix: Matrix3 | null;
  readonly projectedCorners: Quad | null;
  readonly reason: GateRejectionReason | null;
  readonly diagnostics: TrackingDiagnostics;
}

export interface LocalGuidance {
  readonly matrix: Matrix3;
  readonly trackSize: Size2D;
  readonly tipOffset: Point2D | null;
  readonly markOffsets: readonly (Point2D | null)[];
}

/**
 * Downsamples source size to fit within `longEdgePx` while preserving full FOV aspect ratio.
 */
export function computeTrackSize(source: Size2D, longEdgePx: number = TRACKER_CONFIG.trackLongEdgePx): Size2D | null {
  if (!isFinitePositiveSize(source) || !Number.isFinite(longEdgePx) || longEdgePx <= 0) {
    return null;
  }
  const longest = Math.max(source.width, source.height);
  if (longest <= longEdgePx) {
    return { width: Math.round(source.width), height: Math.round(source.height) };
  }
  const scale = longEdgePx / longest;
  return {
    width: Math.max(1, Math.round(source.width * scale)),
    height: Math.max(1, Math.round(source.height * scale)),
  };
}

/**
 * Rescales a point from downscaled feature image coordinates back to reference pixels (R).
 */
export function rescalePoint(p: Point2D, fromSize: Size2D, toSize: Size2D): Point2D {
  return {
    x: (p.x * toSize.width) / fromSize.width,
    y: (p.y * toSize.height) / fromSize.height,
  };
}

/**
 * Filters knn=2 forward & reverse Hamming matches using Lowe ratio test,
 * mutual consistency, and duplicate suppression.
 */
export function selectRatioMutualMatches(
  fwdKnn: readonly (readonly RawMatch[])[],
  revKnn: readonly (readonly RawMatch[])[],
  ratio = TRACKER_CONFIG.orbRatioTest,
): { queryIdx: number; trainIdx: number; distance: number }[] {
  const bestReverse = new Map<number, number>();
  for (let t = 0; t < revKnn.length; t++) {
    const pair = revKnn[t];
    if (!pair || pair.length === 0) continue;
    const m0 = pair[0];
    if (!m0) continue;
    if (pair.length >= 2) {
      const m1 = pair[1];
      if (!m1 || m0.distance >= ratio * m1.distance) continue;
    }
    bestReverse.set(m0.queryIdx, m0.trainIdx);
  }

  const usedTrain = new Set<number>();
  const kept: { queryIdx: number; trainIdx: number; distance: number }[] = [];
  for (let q = 0; q < fwdKnn.length; q++) {
    const pair = fwdKnn[q];
    if (!pair || pair.length < 2) continue;
    const m0 = pair[0];
    const m1 = pair[1];
    if (!m0 || !m1) continue;
    if (m0.distance >= ratio * m1.distance) continue;
    // Mutual consistency check
    if (bestReverse.get(m0.trainIdx) !== m0.queryIdx) continue;
    // Duplicate suppression on train index
    if (usedTrain.has(m0.trainIdx)) continue;
    usedTrain.add(m0.trainIdx);
    kept.push({ queryIdx: m0.queryIdx, trainIdx: m0.trainIdx, distance: m0.distance });
  }
  return kept;
}

/**
 * Andrew's monotone chain convex hull area for a set of 2D points.
 */
export function convexHullArea(points: readonly Point2D[]): number {
  if (points.length < 3) return 0;
  const sorted = [...points]
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    .sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  if (sorted.length < 3) return 0;

  const cross = (o: Point2D, a: Point2D, b: Point2D): number =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: Point2D[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2] as Point2D, lower[lower.length - 1] as Point2D, p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Point2D[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i] as Point2D;
    while (upper.length >= 2 && cross(upper[upper.length - 2] as Point2D, upper[upper.length - 1] as Point2D, p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  const hull = lower.concat(upper);
  if (hull.length < 3) return 0;

  let area = 0;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i] as Point2D;
    const b = hull[(i + 1) % hull.length] as Point2D;
    area += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area) / 2;
}

/**
 * Counts how many of the 4 reference panel quadrants contain at least one inlier point.
 */
export function countOccupiedQuadrants(points: readonly Point2D[], refCorners: Quad): number {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const c of refCorners) {
    if (c.x < minX) minX = c.x;
    if (c.x > maxX) maxX = c.x;
    if (c.y < minY) minY = c.y;
    if (c.y > maxY) maxY = c.y;
  }
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;
  const seen = new Set<number>();
  for (const p of points) {
    const col = p.x >= midX ? 1 : 0;
    const row = p.y >= midY ? 2 : 0;
    seen.add(row | col);
    if (seen.size === 4) break;
  }
  return seen.size;
}

export function median(values: readonly number[]): number {
  if (values.length === 0) return Infinity;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[mid] as number)
    : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}

/**
 * Rejects non-finite, singular, reflected (det <= 0), or wildly degenerate 3x3 homographies.
 */
export function isValidHomography(m: Matrix3 | null): m is Matrix3 {
  if (!m || m.length !== 9) return false;
  for (const v of m) {
    if (!Number.isFinite(v)) return false;
  }
  if (!invertMatrix3(m)) return false;
  // Upper-left 2x2 determinant checks orientation preservation (rejects reflections)
  const det2 = m[0] * m[4] - m[1] * m[3];
  return Number.isFinite(det2) && det2 > 1e-6;
}

export function projectQuad(matrix: Matrix3, corners: Quad): Quad | null {
  const projected: Point2D[] = [];
  for (const c of corners) {
    const p = projectPoint(matrix, c);
    if (!p) return null;
    projected.push(p);
  }
  return [
    projected[0] as Point2D,
    projected[1] as Point2D,
    projected[2] as Point2D,
    projected[3] as Point2D,
  ];
}

export function countTipSupportPoints(
  refInliers: readonly Point2D[],
  tipR: Point2D,
  refCorners: Quad,
  radiusRatio = TRACKER_CONFIG.tipSupportRadiusRatio,
): number {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const c of refCorners) {
    if (c.x < minX) minX = c.x;
    if (c.x > maxX) maxX = c.x;
    if (c.y < minY) minY = c.y;
    if (c.y > maxY) maxY = c.y;
  }
  const diag = Math.hypot(maxX - minX, maxY - minY);
  const radius = Math.max(1, diag * radiusRatio);
  const r2 = radius * radius;
  let count = 0;
  for (const p of refInliers) {
    const dx = p.x - tipR.x;
    const dy = p.y - tipR.y;
    if (dx * dx + dy * dy <= r2) count++;
  }
  return count;
}

export function maxCornerJumpDiagRatio(prevQuad: Quad, nextQuad: Quad, trackSize: Size2D): number {
  const diag = Math.hypot(trackSize.width, trackSize.height);
  if (!Number.isFinite(diag) || diag <= 0) return Infinity;
  let maxDist = 0;
  for (let i = 0; i < 4; i++) {
    const a = prevQuad[i] as Point2D;
    const b = nextQuad[i] as Point2D;
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d > maxDist) maxDist = d;
  }
  return maxDist / diag;
}

export function isTargetSupported(matrix: Matrix3, tip: Point2D, supportCount: number, trackSize: Size2D): boolean {
  const projected = projectPoint(matrix, tip);
  return supportCount >= TRACKER_CONFIG.minTipSupportPoints && projected !== null &&
    projected.x >= 0 && projected.y >= 0 && projected.x < trackSize.width && projected.y < trackSize.height;
}

/**
 * Checks whether a single candidate homography estimate satisfies all acceptance gates
 * from docs/spec/07-tracking.md section 4.
 */
export function evaluateTrackingGates(input: {
  matrix: Matrix3 | null;
  refCorners: Quad;
  refInliers: readonly Point2D[];
  reprojErrorsPx: readonly number[];
  candidateCount: number;
  trackSize: Size2D;
  prevValidQuad: Quad | null;
  tipR: Point2D | null;
  mode: 'acquire' | 'track' | 'refresh';
  processMs: number;
}): {
  accepted: boolean;
  tipSupported: boolean;
  projectedCorners: Quad | null;
  reason: GateRejectionReason | null;
  diagnostics: TrackingDiagnostics;
} {
  const inlierCount = input.refInliers.length;
  const inlierRatio = input.candidateCount > 0 ? inlierCount / input.candidateCount : 0;
  const medianReprojErrorPx = median(input.reprojErrorsPx);
  const refArea = Math.abs(polygonSignedArea(input.refCorners));
  const hullArea = convexHullArea(input.refInliers);
  const hullCoverageRatio = refArea > 0 ? hullArea / refArea : 0;
  const quadrantCount = countOccupiedQuadrants(input.refInliers, input.refCorners);
  const tipSupportCount =
    input.tipR !== null ? countTipSupportPoints(input.refInliers, input.tipR, input.refCorners) : null;

  const baseDiag = (jumpDiagRatio: number): TrackingDiagnostics => ({
    candidateCount: input.candidateCount,
    inlierCount,
    inlierRatio,
    medianReprojErrorPx,
    hullCoverageRatio,
    quadrantCount,
    jumpDiagRatio,
    tipSupportCount,
    mode: input.mode,
    processMs: input.processMs,
  });

  const fail = (
    code: GateRejectionReason['code'],
    detail: string,
    projectedCorners: Quad | null = null,
    jumpDiagRatio = 0,
  ) => ({
    accepted: false,
    tipSupported: false,
    projectedCorners,
    reason: { code, detail },
    diagnostics: baseDiag(jumpDiagRatio),
  });

  if (!isValidHomography(input.matrix)) {
    return fail('INVALID_MATRIX', 'Homography matrix missing, singular, or reflected');
  }
  if (inlierCount < TRACKER_CONFIG.minInliers) {
    return fail('INSUFFICIENT_INLIERS', `Only ${inlierCount} inliers (min ${TRACKER_CONFIG.minInliers})`);
  }
  if (inlierRatio < TRACKER_CONFIG.minInlierRatio) {
    return fail('LOW_INLIER_RATIO', `Inlier ratio ${inlierRatio.toFixed(2)} below ${TRACKER_CONFIG.minInlierRatio}`);
  }
  if (medianReprojErrorPx > TRACKER_CONFIG.maxMedianInlierErrorPx) {
    return fail(
      'HIGH_REPROJ_ERROR',
      `Median reprojection error ${medianReprojErrorPx.toFixed(2)} px above ${TRACKER_CONFIG.maxMedianInlierErrorPx}`,
    );
  }
  if (hullCoverageRatio < TRACKER_CONFIG.minHullAreaRatio) {
    return fail(
      'LOW_HULL_COVERAGE',
      `Inlier hull covers ${(hullCoverageRatio * 100).toFixed(1)}% (min ${TRACKER_CONFIG.minHullAreaRatio * 100}%)`,
    );
  }
  if (quadrantCount < TRACKER_CONFIG.minQuadrants) {
    return fail('POOR_QUADRANT_SPREAD', `Points in only ${quadrantCount}/4 quadrants`);
  }

  const projectedCorners = projectQuad(input.matrix, input.refCorners);
  if (!projectedCorners || !isConvexClockwise(projectedCorners)) {
    return fail('INVALID_PROJECTED_QUAD', 'Projected panel polygon is non-convex or inverted', projectedCorners);
  }

  // Verify panel remains meaningfully visible within tracking frame
  const trackArea = input.trackSize.width * input.trackSize.height;
  const projArea = polygonSignedArea(projectedCorners);
  const areaRatio = trackArea > 0 ? projArea / trackArea : 0;
  if (areaRatio < TRACKER_CONFIG.minProjectedAreaRatio || areaRatio > TRACKER_CONFIG.maxProjectedAreaRatio) {
    return fail('IMPLAUSIBLE_AREA', `Projected area ratio ${areaRatio.toFixed(3)} out of bounds`, projectedCorners);
  }
  const marginX = input.trackSize.width * 0.5;
  const marginY = input.trackSize.height * 0.5;
  const visible = projectedCorners.some(
    (c) =>
      c.x >= -marginX &&
      c.x <= input.trackSize.width + marginX &&
      c.y >= -marginY &&
      c.y <= input.trackSize.height + marginY,
  );
  if (!visible) {
    return fail('IMPLAUSIBLE_AREA', 'Projected panel fell completely outside frame', projectedCorners);
  }

  const jumpDiagRatio = input.prevValidQuad
    ? maxCornerJumpDiagRatio(input.prevValidQuad, projectedCorners, input.trackSize)
    : 0;
  if (input.prevValidQuad && jumpDiagRatio > TRACKER_CONFIG.maxFrameJumpDiagRatio) {
    return fail(
      'EXCESSIVE_JUMP',
      `Corner jump ${(jumpDiagRatio * 100).toFixed(1)}% of diagonal exceeds ${TRACKER_CONFIG.maxFrameJumpDiagRatio * 100}%`,
      projectedCorners,
      jumpDiagRatio,
    );
  }

  const tipSupported = input.tipR === null || isTargetSupported(input.matrix, input.tipR, tipSupportCount ?? 0, input.trackSize);

  return {
    accepted: true,
    tipSupported,
    projectedCorners,
    reason: tipSupported
      ? null
      : {
          code: 'LOW_TIP_SUPPORT',
          detail: `Only ${tipSupportCount ?? 0} nearby features at arrow tip`,
        },
    diagnostics: baseDiag(jumpDiagRatio),
  };
}

export interface WatchdogSnapshot {
  readonly status: TrackingStatus;
  readonly epoch: number;
  readonly refId: string | null;
  readonly generation: number;
  readonly consecutiveAccepted: number;
  readonly lastAcceptedCapturedAt: number | null;
  readonly lastMatrix: Matrix3 | null;
  readonly lastTrackSize: Size2D | null;
  readonly lastProjectedCorners: Quad | null;
  readonly tipSupported: boolean;
  readonly supportedMarks: readonly boolean[];
  readonly tipOffset: Point2D | null;
  readonly markOffsets: readonly (Point2D | null)[];
  readonly localGuidance: LocalGuidance | null;
  readonly reason: GateRejectionReason | null;
}

/**
 * Main-thread monotonic freshness & generation watchdog (docs/spec/07-tracking.md section 5).
 * Enforces:
 *   - 3 consecutive acceptable matches before `locked`
 *   - immediate hide on any failed gate
 *   - 180 ms staleness cutoff on capture timestamp (never completion time)
 *   - strict rejection of old epoch / refId / generation / out-of-order frames (V04)
 */
export class TrackingWatchdog {
  private epoch = 0;
  private refId: string | null = null;
  private generation = 0;
  private status: TrackingStatus = 'unavailable';
  private consecutiveAccepted = 0;
  private lastAcceptedCapturedAt: number | null = null;
  private lastSeenCapturedAt: number | null = null;
  private lastMatrix: Matrix3 | null = null;
  private lastTrackSize: Size2D | null = null;
  private lastProjectedCorners: Quad | null = null;
  private tipSupported = false;
  private supportedMarks: readonly boolean[] = [];
  private tipOffset: Point2D | null = null;
  private markOffsets: readonly (Point2D | null)[] = [];
  private localGuidance: LocalGuidance | null = null;
  private reason: GateRejectionReason | null = null;

  configure(input: { epoch: number; refId: string | null; status?: TrackingStatus }): number {
    this.epoch = input.epoch;
    this.refId = input.refId;
    this.generation += 1;
    this.status = input.status ?? (input.refId ? 'acquiring' : 'unavailable');
    this.resetLock();
    return this.generation;
  }

  bumpGeneration(nextStatus: TrackingStatus = 'acquiring'): number {
    this.generation += 1;
    this.status = nextStatus;
    this.resetLock();
    return this.generation;
  }

  pause(): void {
    this.generation += 1;
    this.status = 'paused';
    this.resetLock();
  }

  private resetLock(): void {
    this.consecutiveAccepted = 0;
    this.lastAcceptedCapturedAt = null;
    this.lastSeenCapturedAt = null;
    this.lastMatrix = null;
    this.lastProjectedCorners = null;
    this.tipSupported = false;
    this.supportedMarks = [];
    this.tipOffset = null;
    this.markOffsets = [];
    this.localGuidance = null;
    this.reason = null;
  }

  get currentGeneration(): number {
    return this.generation;
  }

  acceptResult(result: TrackingResult, nowMs: number): { used: boolean; snapshot: WatchdogSnapshot } {
    // V04: strictly drop stale epoch, refId, generation, or out-of-order capture timestamps.
    if (
      result.epoch !== this.epoch ||
      result.refId !== this.refId ||
      result.generation !== this.generation
    ) {
      return { used: false, snapshot: this.snapshot(nowMs) };
    }
    if (!Number.isFinite(result.capturedAt) || !Number.isFinite(nowMs)) {
      return { used: false, snapshot: this.snapshot(nowMs) };
    }
    if (this.lastSeenCapturedAt !== null && result.capturedAt < this.lastSeenCapturedAt) {
      return { used: false, snapshot: this.snapshot(nowMs) };
    }
    this.lastSeenCapturedAt = result.capturedAt;

    // Stale worker result may never revive an arrow.
    if (nowMs - result.capturedAt > TRACKER_CONFIG.staleWatchdogMs) {
      this.status = 'lost';
      this.consecutiveAccepted = 0;
      this.lastMatrix = null;
      this.lastProjectedCorners = null;
      this.tipSupported = false;
      this.localGuidance = null;
      this.reason = null;
      return { used: false, snapshot: this.snapshot(nowMs) };
    }

    this.localGuidance = result.localGuidance ?? null;
    if (!result.accepted || !result.matrix || !result.projectedCorners) {
      this.status = 'lost';
      this.consecutiveAccepted = 0;
      this.lastAcceptedCapturedAt = null;
      this.lastMatrix = null;
      this.lastProjectedCorners = null;
      this.tipSupported = false;
      this.reason = result.reason;
      return { used: true, snapshot: this.snapshot(nowMs) };
    }

    this.consecutiveAccepted += 1;
    this.lastAcceptedCapturedAt = result.capturedAt;
    this.lastMatrix = result.matrix;
    this.lastTrackSize = result.trackSize;
    this.lastProjectedCorners = result.projectedCorners;
    this.tipSupported = result.tipSupported;
    this.supportedMarks = result.supportedMarks ?? [];
    this.tipOffset = result.tipOffset ?? null;
    this.markOffsets = result.markOffsets ?? [];
    this.reason = result.reason;
    this.status =
      this.consecutiveAccepted >= TRACKER_CONFIG.lockConsecutiveFrames ? 'locked' : 'acquiring';

    return { used: true, snapshot: this.snapshot(nowMs) };
  }

  /**
   * Checks freshness using the common monotonic clock; clears guidance if > 180 ms old.
   */
  tick(nowMs: number): WatchdogSnapshot {
    if (
      this.status === 'locked' &&
      (this.lastAcceptedCapturedAt === null ||
        nowMs - this.lastAcceptedCapturedAt > TRACKER_CONFIG.staleWatchdogMs)
    ) {
      this.status = 'lost';
      this.consecutiveAccepted = 0;
      this.lastMatrix = null;
      this.lastProjectedCorners = null;
      this.tipSupported = false;
    }
    return this.snapshot(nowMs);
  }

  shouldShowArrow(nowMs: number): boolean {
    const snap = this.tick(nowMs);
    return (
      snap.status === 'locked' &&
      snap.tipSupported &&
      snap.lastMatrix !== null &&
      snap.lastTrackSize !== null
    );
  }

  snapshot(nowMs?: number): WatchdogSnapshot {
    if (
      nowMs !== undefined &&
      this.status === 'locked' &&
      (this.lastAcceptedCapturedAt === null ||
        nowMs - this.lastAcceptedCapturedAt > TRACKER_CONFIG.staleWatchdogMs)
    ) {
      this.status = 'lost';
      this.consecutiveAccepted = 0;
      this.lastMatrix = null;
      this.lastProjectedCorners = null;
      this.tipSupported = false;
    }
    const localFresh = this.lastSeenCapturedAt !== null &&
      (nowMs === undefined || nowMs - this.lastSeenCapturedAt <= TRACKER_CONFIG.staleWatchdogMs);
    if (!localFresh) this.localGuidance = null;
    return {
      status: this.status,
      epoch: this.epoch,
      refId: this.refId,
      generation: this.generation,
      consecutiveAccepted: this.consecutiveAccepted,
      lastAcceptedCapturedAt: this.lastAcceptedCapturedAt,
      lastMatrix: this.lastMatrix,
      lastTrackSize: this.lastTrackSize,
      lastProjectedCorners: this.lastProjectedCorners,
      tipSupported: this.tipSupported,
      supportedMarks: this.status === 'locked' ? this.supportedMarks : [],
      tipOffset: this.status === 'locked' ? this.tipOffset : null,
      markOffsets: this.status === 'locked' ? this.markOffsets : [],
      localGuidance: this.localGuidance,
      reason: this.reason,
    };
  }
}
