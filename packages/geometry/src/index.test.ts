import { describe, expect, it } from 'vitest';
import {
  clientToNormalized,
  composeOverlayMatrix,
  computeCanvasBackingSize,
  computeContainLayout,
  invertMatrix3,
  isConvexClockwise,
  isPointInPolygon,
  multiplyMatrix3,
  normalizedToViewport,
  projectNormalizedOverlayPoint,
  projectPoint,
  translationMatrix,
  type Quad,
} from './index.js';

function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('07-tracking unit oracle', () => {
  it('matches exact 1280x720 in 400x400 contain oracle', () => {
    const layout = computeContainLayout({ width: 1280, height: 720 }, { width: 400, height: 400 });
    expect(layout).not.toBeNull();
    expect(layout?.renderedHeight).toBeCloseTo(225, 6);
    expect(layout?.dy).toBeCloseTo(87.5, 6);
    expect(layout?.dx).toBeCloseTo(0, 6);

    const valid = clientToNormalized(
      { x: 300, y: 200 },
      { left: 0, top: 0, width: 400, height: 400 },
      { width: 1280, height: 720 },
    );
    expect(valid?.u).toBeCloseTo(0.75, 6);
    expect(valid?.v).toBeCloseTo(0.5, 6);

    const letterbox = clientToNormalized(
      { x: 50, y: 50 },
      { left: 0, top: 0, width: 400, height: 400 },
      { width: 1280, height: 720 },
    );
    expect(letterbox).toBeNull();
  });

  it('matches exact (+20, -10) translation oracle when R and T coincide', () => {
    const h = translationMatrix(20, -10);
    const out = projectPoint(h, { x: 640, y: 360 });
    expect(out?.x).toBeCloseTo(660, 6);
    expect(out?.y).toBeCloseTo(350, 6);
  });

  it('C01 v2: projects an ROI-local point using decoded crop pixels', () => {
    const crop = { width: 320, height: 180 };
    const region = { left: 20, top: 10, width: 200, height: 100 };
    const center = { u: 0.5, v: 0.5 };
    const refToTrack = translationMatrix(12, -5);
    expect(projectNormalizedOverlayPoint(center, crop, refToTrack, region)).toEqual({ x: 132, y: 55 });
    expect(projectNormalizedOverlayPoint(center, crop, refToTrack)).toEqual({ x: 172, y: 85 });

    const overlay = composeOverlayMatrix({
      trackSize: { width: 320, height: 180 },
      videoSize: { width: 1280, height: 720 },
      viewportSize: { width: 400, height: 400 },
      refToTrack,
    });
    expect(overlay).not.toBeNull();
    if (overlay) expect(projectNormalizedOverlayPoint(center, crop, overlay, region)).toEqual({ x: 165, y: 156.25 });
  });

  it('C01 v2: rejects invalid ROI bounds and positions instead of clamping', () => {
    const crop = { width: 320, height: 180 };
    const region = { left: 20, top: 10, width: 200, height: 100 };
    const identity = translationMatrix(0, 0);
    for (const invalid of [
      { ...region, left: -1 },
      { ...region, top: Number.NaN },
      { ...region, width: 0 },
      { ...region, width: 301 },
      { ...region, height: 171 },
    ]) {
      expect(projectNormalizedOverlayPoint({ u: 0.5, v: 0.5 }, crop, identity, invalid)).toBeNull();
    }
    expect(projectNormalizedOverlayPoint({ u: 1.01, v: 0.5 }, crop, identity, region)).toBeNull();
    expect(projectNormalizedOverlayPoint({ u: 1, v: 1 }, crop, identity, region)).toEqual({ x: 220, y: 110 });
  });
});

describe('C01: 1,000 seeded random contain round trips', () => {
  it('keeps round-trip error below 0.5 CSS px across portrait, landscape, and DPRs', () => {
    const rand = mulberry32(20261228);
    const dprs = [1, 1.25, 1.5, 2, 2.75, 3];

    for (let i = 0; i < 1000; i++) {
      const source = {
        width: 320 + Math.floor(rand() * 1600),
        height: 320 + Math.floor(rand() * 1600),
      };
      if (i % 2 === 1) [source.width, source.height] = [source.height, source.width];
      const rect = {
        left: Math.floor(rand() * 100),
        top: Math.floor(rand() * 100),
        width: 240 + Math.floor(rand() * 1400),
        height: 240 + Math.floor(rand() * 1400),
      };
      const dpr = dprs[i % dprs.length] as number;
      const layout = computeContainLayout(source, { width: rect.width, height: rect.height });
      expect(layout).not.toBeNull();
      if (!layout) continue;

      const u = rand();
      const v = rand();
      const vp = normalizedToViewport({ u, v }, layout);
      expect(vp).not.toBeNull();
      if (!vp) continue;

      const back = clientToNormalized(
        { x: rect.left + vp.x, y: rect.top + vp.y },
        rect,
        source,
      );
      expect(back).not.toBeNull();
      if (!back) continue;

      const vpAgain = normalizedToViewport(back, layout);
      expect(vpAgain).not.toBeNull();
      if (!vpAgain) continue;

      const errCss = Math.hypot(vpAgain.x - vp.x, vpAgain.y - vp.y);
      expect(errCss).toBeLessThan(0.5);

      const backing = computeCanvasBackingSize({ width: rect.width, height: rect.height }, dpr);
      expect(backing).not.toBeNull();
      if (backing) {
        expect(backing.backingWidth / backing.actualScaleX).toBeCloseTo(rect.width, 6);
        expect(backing.backingHeight / backing.actualScaleY).toBeCloseTo(rect.height, 6);
      }
    }
  });
});

describe('projective matrix & polygon gates', () => {
  it('inverts non-singular matrices and rejects singular or near-zero z projections', () => {
    const m = translationMatrix(42, -17);
    const inv = invertMatrix3(m);
    expect(inv).not.toBeNull();
    if (!inv) return;

    const prod = multiplyMatrix3(m, inv);
    expect(prod[0]).toBeCloseTo(1, 9);
    expect(prod[4]).toBeCloseTo(1, 9);
    expect(prod[8]).toBeCloseTo(1, 9);
    expect(prod[2]).toBeCloseTo(0, 9);
    expect(prod[5]).toBeCloseTo(0, 9);

    expect(invertMatrix3([1, 2, 3, 2, 4, 6, 3, 6, 9])).toBeNull();
    // Denominator z = 0
    expect(projectPoint([1, 0, 0, 0, 1, 0, 1, 0, -5], { x: 5, y: 0 })).toBeNull();
  });

  it('composes overlay matrix D = contain(V->D) * scale(T->V) * H(R->T)', () => {
    const overlay = composeOverlayMatrix({
      trackSize: { width: 640, height: 360 },
      videoSize: { width: 1280, height: 720 },
      viewportSize: { width: 400, height: 400 },
      refToTrack: translationMatrix(10, 5), // equals (20, 10) in video space
    });
    expect(overlay).not.toBeNull();
    if (!overlay) return;

    // Point (320, 180) in R==T -> (330, 185) in T -> (660, 370) in V -> scaled by 400/1280 + (0, 87.5)
    const d = projectPoint(overlay, { x: 320, y: 180 });
    expect(d?.x).toBeCloseTo(660 * (400 / 1280), 5);
    expect(d?.y).toBeCloseTo(370 * (400 / 1280) + 87.5, 5);
  });

  it('checks convexity and point-in-polygon membership accurately', () => {
    const quad: Quad = [
      { x: 0.1, y: 0.1 },
      { x: 0.9, y: 0.1 },
      { x: 0.9, y: 0.9 },
      { x: 0.1, y: 0.9 },
    ];
    expect(isConvexClockwise(quad)).toBe(true);
    expect(isPointInPolygon({ x: 0.5, y: 0.5 }, quad)).toBe(true);
    expect(isPointInPolygon({ x: 0.1, y: 0.5 }, quad)).toBe(true); // boundary edge
    expect(isPointInPolygon({ x: 0.05, y: 0.5 }, quad)).toBe(false);
    expect(isPointInPolygon({ x: 0.5, y: 0.95 }, quad)).toBe(false);
  });
});
