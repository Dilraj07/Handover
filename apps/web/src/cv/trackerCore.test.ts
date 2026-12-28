import { describe, expect, it } from 'vitest';
import { translationMatrix, type Point2D, type Quad } from '@handover/geometry';
import {
  TRACKER_CONFIG,
  TrackingWatchdog,
  computeTrackSize,
  convexHullArea,
  countOccupiedQuadrants,
  evaluateTrackingGates,
  isValidHomography,
  selectRatioMutualMatches,
  type TrackingResult,
} from './trackerCore.js';

const REF_QUAD: Quad = [
  { x: 100, y: 100 },
  { x: 540, y: 100 },
  { x: 540, y: 380 },
  { x: 100, y: 380 },
];

const SPREAD_INLIERS: Point2D[] = [
  // Top-left quadrant
  { x: 140, y: 130 }, { x: 190, y: 150 }, { x: 240, y: 140 }, { x: 280, y: 180 },
  // Top-right quadrant
  { x: 360, y: 130 }, { x: 420, y: 150 }, { x: 440, y: 165 }, { x: 480, y: 140 }, { x: 500, y: 190 },
  // Bottom-right quadrant
  { x: 360, y: 270 }, { x: 430, y: 320 }, { x: 490, y: 340 }, { x: 470, y: 280 },
  // Bottom-left quadrant
  { x: 140, y: 310 }, { x: 200, y: 340 }, { x: 260, y: 280 }, { x: 180, y: 260 },
];

function makeOkResult(overrides: Partial<TrackingResult> = {}): TrackingResult {
  const mat = translationMatrix(10, -5);
  const evaluated = evaluateTrackingGates({
    matrix: mat,
    refCorners: REF_QUAD,
    refInliers: SPREAD_INLIERS,
    reprojErrorsPx: SPREAD_INLIERS.map(() => 0.4),
    candidateCount: 20,
    trackSize: { width: 640, height: 480 },
    prevValidQuad: null,
    tipR: { x: 420, y: 150 },
    mode: 'acquire',
    processMs: 12,
  });
  return {
    frameId: 1,
    epoch: 2,
    refId: 'ref-1',
    generation: 1,
    capturedAt: 1000,
    trackSize: { width: 640, height: 480 },
    matrix: mat,
    ...evaluated,
    ...overrides,
  };
}

describe('trackerCore geometry & matching helpers', () => {
  it('computes downscaled track size preserving aspect ratio', () => {
    expect(computeTrackSize({ width: 1280, height: 720 }, 640)).toEqual({ width: 640, height: 360 });
    expect(computeTrackSize({ width: 720, height: 1280 }, 640)).toEqual({ width: 360, height: 640 });
    expect(computeTrackSize({ width: 480, height: 360 }, 640)).toEqual({ width: 480, height: 360 });
  });

  it('enforces Lowe ratio test, mutual consistency, and duplicate suppression', () => {
    const fwd = [
      [{ queryIdx: 0, trainIdx: 10, distance: 10 }, { queryIdx: 0, trainIdx: 11, distance: 30 }], // ok
      [{ queryIdx: 1, trainIdx: 12, distance: 25 }, { queryIdx: 1, trainIdx: 13, distance: 28 }], // fails ratio
      [{ queryIdx: 2, trainIdx: 14, distance: 8 }, { queryIdx: 2, trainIdx: 15, distance: 40 }],  // fails mutual
    ];
    const rev: { queryIdx: number; trainIdx: number; distance: number }[][] = [];
    rev[10] = [{ queryIdx: 10, trainIdx: 0, distance: 10 }, { queryIdx: 10, trainIdx: 5, distance: 30 }];
    rev[14] = [{ queryIdx: 14, trainIdx: 99, distance: 8 }, { queryIdx: 14, trainIdx: 2, distance: 40 }];

    const kept = selectRatioMutualMatches(fwd, rev, 0.75);
    expect(kept).toEqual([{ queryIdx: 0, trainIdx: 10, distance: 10 }]);
  });

  it('rejects reflected and singular homographies', () => {
    expect(isValidHomography(translationMatrix(12, -4))).toBe(true);
    expect(isValidHomography([-1, 0, 0, 0, 1, 0, 0, 0, 1])).toBe(false); // reflection
    expect(isValidHomography([0, 0, 0, 0, 0, 0, 0, 0, 1])).toBe(false); // singular
  });

  it('computes convex hull area and quadrant spread accurately', () => {
    expect(convexHullArea(REF_QUAD)).toBeCloseTo(440 * 280, 3);
    expect(countOccupiedQuadrants(SPREAD_INLIERS, REF_QUAD)).toBe(4);
    expect(countOccupiedQuadrants(SPREAD_INLIERS.slice(0, 4), REF_QUAD)).toBe(1);
  });
});

describe('evaluateTrackingGates', () => {
  it('accepts well-supported planar lock with tip support', () => {
    const out = evaluateTrackingGates({
      matrix: translationMatrix(8, -4),
      refCorners: REF_QUAD,
      refInliers: SPREAD_INLIERS,
      reprojErrorsPx: SPREAD_INLIERS.map(() => 0.6),
      candidateCount: 20,
      trackSize: { width: 640, height: 480 },
      prevValidQuad: null,
      tipR: { x: 420, y: 150 },
      mode: 'track',
      processMs: 9,
    });
    expect(out.accepted).toBe(true);
    expect(out.tipSupported).toBe(true);
    expect(out.reason).toBeNull();
  });

  it('masks tip locally when arrow tip loses nearby support (V02)', () => {
    const withoutTopRightCorner = SPREAD_INLIERS.filter((p) => !(p.x > 340 && p.y < 220));
    const out = evaluateTrackingGates({
      matrix: translationMatrix(0, 0),
      refCorners: REF_QUAD,
      refInliers: withoutTopRightCorner,
      reprojErrorsPx: withoutTopRightCorner.map(() => 0.5),
      candidateCount: 16,
      trackSize: { width: 640, height: 480 },
      prevValidQuad: null,
      tipR: { x: 495, y: 135 },
      mode: 'track',
      processMs: 9,
    });
    expect(out.accepted).toBe(true);
    expect(out.tipSupported).toBe(false);
    expect(out.reason?.code).toBe('LOW_TIP_SUPPORT');
  });

  it('rejects excessive frame-to-frame corner jump (>20% diagonal)', () => {
    const prev: Quad = [
      { x: 100, y: 100 }, { x: 540, y: 100 }, { x: 540, y: 380 }, { x: 100, y: 380 },
    ];
    const out = evaluateTrackingGates({
      matrix: translationMatrix(220, 0),
      refCorners: REF_QUAD,
      refInliers: SPREAD_INLIERS,
      reprojErrorsPx: SPREAD_INLIERS.map(() => 0.4),
      candidateCount: 20,
      trackSize: { width: 640, height: 480 },
      prevValidQuad: prev,
      tipR: null,
      mode: 'track',
      processMs: 8,
    });
    expect(out.accepted).toBe(false);
    expect(out.reason?.code).toBe('EXCESSIVE_JUMP');
  });
});

describe('TrackingWatchdog (V03/V04)', () => {
  it('requires 3 consecutive valid frames to lock and hides immediately on failure', () => {
    const wd = new TrackingWatchdog();
    const gen = wd.configure({ epoch: 2, refId: 'ref-1' });
    expect(wd.acceptResult(makeOkResult({ generation: gen, frameId: 1, capturedAt: 100 }), 120).snapshot.status).toBe('acquiring');
    expect(wd.acceptResult(makeOkResult({ generation: gen, frameId: 2, capturedAt: 133 }), 150).snapshot.status).toBe('acquiring');
    expect(wd.acceptResult(makeOkResult({ generation: gen, frameId: 3, capturedAt: 166 }), 180).snapshot.status).toBe('locked');
    expect(wd.shouldShowArrow(200)).toBe(true);

    // Single failed frame hides immediately
    wd.acceptResult(makeOkResult({ generation: gen, frameId: 4, capturedAt: 200, accepted: false, matrix: null, projectedCorners: null }), 220);
    expect(wd.shouldShowArrow(220)).toBe(false);
    expect(wd.snapshot().status).toBe('lost');
  });

  it('rejects 500 ms delayed worker result and previous generation result (V04)', () => {
    const wd = new TrackingWatchdog();
    const gen1 = wd.configure({ epoch: 2, refId: 'ref-1' });
    wd.acceptResult(makeOkResult({ generation: gen1, frameId: 1, capturedAt: 100 }), 120);
    wd.acceptResult(makeOkResult({ generation: gen1, frameId: 2, capturedAt: 133 }), 150);
    wd.acceptResult(makeOkResult({ generation: gen1, frameId: 3, capturedAt: 166 }), 180);
    expect(wd.shouldShowArrow(200)).toBe(true);

    // Watchdog expires after 180 ms
    expect(wd.shouldShowArrow(166 + TRACKER_CONFIG.staleWatchdogMs + 1)).toBe(false);
    expect(wd.snapshot().status).toBe('lost');

    // Late 500 ms result cannot revive arrow
    const late = wd.acceptResult(makeOkResult({ generation: gen1, frameId: 4, capturedAt: 200 }), 700);
    expect(late.used).toBe(false);
    expect(wd.shouldShowArrow(700)).toBe(false);

    // Resize / source change bumps generation -> old generation result ignored
    const gen2 = wd.bumpGeneration('acquiring');
    expect(gen2).toBeGreaterThan(gen1);
    const oldGen = wd.acceptResult(makeOkResult({ generation: gen1, frameId: 5, capturedAt: 710 }), 720);
    expect(oldGen.used).toBe(false);
    expect(wd.snapshot().status).toBe('acquiring');
  });
});
