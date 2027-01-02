/**
 * @handover/geometry
 * Pure 2D projective & viewport coordinate math following docs/spec/07-tracking.md.
 *
 * Four spaces:
 *   R — reference image pixels (width W, height H)
 *   T — tracking-frame pixels
 *   V — decoded live video pixels
 *   D — displayed CSS pixels (content box, object-fit: contain centered)
 */

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export interface NormalizedPoint {
  readonly u: number;
  readonly v: number;
}

export interface Size2D {
  readonly width: number;
  readonly height: number;
}

export interface Rect2D {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface ContainLayout {
  readonly scale: number;
  readonly dx: number;
  readonly dy: number;
  readonly renderedWidth: number;
  readonly renderedHeight: number;
}

/** Row-major 3x3 homogeneous matrix: [m00, m01, m02, m10, m11, m12, m20, m21, m22]. */
export type Matrix3 = readonly [
  number, number, number,
  number, number, number,
  number, number, number,
];

export type Quad = readonly [Point2D, Point2D, Point2D, Point2D];

export const GEOMETRY_MODULE_VERSION = 1;
const NEAR_ZERO_DENOMINATOR = 1e-9;
const NEAR_ZERO_DETERMINANT = 1e-12;

export function isFinitePositiveSize(size: Size2D): boolean {
  return (
    Number.isFinite(size.width) &&
    Number.isFinite(size.height) &&
    size.width > 0 &&
    size.height > 0
  );
}

/**
 * Centered `object-fit: contain` mapping from source pixels (W, H) into viewport CSS pixels (w, h).
 */
export function computeContainLayout(source: Size2D, viewport: Size2D): ContainLayout | null {
  if (!isFinitePositiveSize(source) || !isFinitePositiveSize(viewport)) {
    return null;
  }
  const scale = Math.min(viewport.width / source.width, viewport.height / source.height);
  const renderedWidth = source.width * scale;
  const renderedHeight = source.height * scale;
  const dx = (viewport.width - renderedWidth) / 2;
  const dy = (viewport.height - renderedHeight) / 2;
  return { scale, dx, dy, renderedWidth, renderedHeight };
}

/**
 * Maps a pointer in viewport client coordinates into normalized [0, 1] image space.
 * Returns null for letterbox taps outside [0, 1], non-finite input, or invalid sizes.
 */
export function clientToNormalized(
  pointerClient: Point2D,
  contentRect: Rect2D,
  source: Size2D,
): NormalizedPoint | null {
  if (!Number.isFinite(pointerClient.x) || !Number.isFinite(pointerClient.y)) {
    return null;
  }
  const layout = computeContainLayout(source, {
    width: contentRect.width,
    height: contentRect.height,
  });
  if (!layout) return null;

  const u = (pointerClient.x - contentRect.left - layout.dx) / layout.renderedWidth;
  const v = (pointerClient.y - contentRect.top - layout.dy) / layout.renderedHeight;
  if (!Number.isFinite(u) || !Number.isFinite(v)) return null;
  if (u < 0 || u > 1 || v < 0 || v > 1) return null;
  return { u, v };
}

/**
 * Maps normalized [0, 1] coordinates back into viewport CSS pixels (relative to content box).
 */
export function normalizedToViewport(
  uv: NormalizedPoint,
  layout: ContainLayout,
): Point2D | null {
  if (!Number.isFinite(uv.u) || !Number.isFinite(uv.v)) return null;
  if (uv.u < 0 || uv.u > 1 || uv.v < 0 || uv.v > 1) return null;
  return {
    x: layout.dx + uv.u * layout.renderedWidth,
    y: layout.dy + uv.v * layout.renderedHeight,
  };
}

/**
 * Computes rounded canvas backing pixel dimensions and actual post-rounding DPR scales
 * to prevent DPR double-scaling on high-density displays.
 */
export function computeCanvasBackingSize(
  cssSize: Size2D,
  devicePixelRatio: number,
): { backingWidth: number; backingHeight: number; actualScaleX: number; actualScaleY: number } | null {
  if (!isFinitePositiveSize(cssSize) || !Number.isFinite(devicePixelRatio) || devicePixelRatio <= 0) {
    return null;
  }
  const backingWidth = Math.max(1, Math.round(cssSize.width * devicePixelRatio));
  const backingHeight = Math.max(1, Math.round(cssSize.height * devicePixelRatio));
  return {
    backingWidth,
    backingHeight,
    actualScaleX: backingWidth / cssSize.width,
    actualScaleY: backingHeight / cssSize.height,
  };
}

export function identityMatrix(): Matrix3 {
  return [1, 0, 0, 0, 1, 0, 0, 0, 1];
}

export function translationMatrix(tx: number, ty: number): Matrix3 {
  return [1, 0, tx, 0, 1, ty, 0, 0, 1];
}

export function scaleMatrix(sx: number, sy: number, tx = 0, ty = 0): Matrix3 {
  return [sx, 0, tx, 0, sy, ty, 0, 0, 1];
}

export function multiplyMatrix3(a: Matrix3, b: Matrix3): Matrix3 {
  return [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6],
    a[0] * b[1] + a[1] * b[4] + a[2] * b[7],
    a[0] * b[2] + a[1] * b[5] + a[2] * b[8],

    a[3] * b[0] + a[4] * b[3] + a[5] * b[6],
    a[3] * b[1] + a[4] * b[4] + a[5] * b[7],
    a[3] * b[2] + a[4] * b[5] + a[5] * b[8],

    a[6] * b[0] + a[7] * b[3] + a[8] * b[6],
    a[6] * b[1] + a[7] * b[4] + a[8] * b[7],
    a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  ];
}

export function invertMatrix3(m: Matrix3): Matrix3 | null {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (!Number.isFinite(det) || Math.abs(det) < NEAR_ZERO_DETERMINANT) {
    return null;
  }
  const invDet = 1 / det;
  return [
    A * invDet,
    -(b * i - c * h) * invDet,
    (b * f - c * e) * invDet,

    B * invDet,
    (a * i - c * g) * invDet,
    -(a * f - c * d) * invDet,

    C * invDet,
    -(a * h - b * g) * invDet,
    (a * e - b * d) * invDet,
  ];
}

/**
 * Projects a 2D point through a 3x3 homography.
 * Rejects near-zero homogeneous denominators and non-finite outputs.
 */
export function projectPoint(m: Matrix3, p: Point2D): Point2D | null {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
  const x = m[0] * p.x + m[1] * p.y + m[2];
  const y = m[3] * p.x + m[4] * p.y + m[5];
  const z = m[6] * p.x + m[7] * p.y + m[8];
  if (!Number.isFinite(z) || Math.abs(z) < NEAR_ZERO_DENOMINATOR) {
    return null;
  }
  const px = x / z;
  const py = y / z;
  if (!Number.isFinite(px) || !Number.isFinite(py)) return null;
  return { x: px, y: py };
}

/**
 * Composes D = contain(V -> D) * scale(T -> V) * H(R -> T).
 */
export function composeOverlayMatrix(input: {
  trackSize: Size2D;
  videoSize: Size2D;
  viewportSize: Size2D;
  refToTrack: Matrix3;
}): Matrix3 | null {
  if (!isFinitePositiveSize(input.trackSize) || !isFinitePositiveSize(input.videoSize)) {
    return null;
  }
  const contain = computeContainLayout(input.videoSize, input.viewportSize);
  if (!contain) return null;

  const trackToVideo = scaleMatrix(
    input.videoSize.width / input.trackSize.width,
    input.videoSize.height / input.trackSize.height,
  );
  const videoToDisplay = scaleMatrix(contain.scale, contain.scale, contain.dx, contain.dy);
  return multiplyMatrix3(videoToDisplay, multiplyMatrix3(trackToVideo, input.refToTrack));
}

/** Projects a normalized point in the full reference or a region measured in reference pixels. */
export function projectNormalizedOverlayPoint(
  uv: NormalizedPoint,
  refSize: Size2D,
  overlayMatrix: Matrix3,
  referenceRegion?: Rect2D,
): Point2D | null {
  if (!isFinitePositiveSize(refSize)) return null;
  if (!(uv.u >= 0 && uv.u <= 1 && uv.v >= 0 && uv.v <= 1)) return null;
  if (!referenceRegion) {
    return projectPoint(overlayMatrix, { x: uv.u * refSize.width, y: uv.v * refSize.height });
  }

  const { left, top, width, height } = referenceRegion;
  if (!isFinitePositiveSize(referenceRegion) ||
    !(left >= 0 && top >= 0 && left + width <= refSize.width && top + height <= refSize.height)) return null;
  return projectPoint(overlayMatrix, {
    x: left + uv.u * width,
    y: top + uv.v * height,
  });
}

export function polygonSignedArea(corners: Quad): number {
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    const p1 = corners[i] as Point2D;
    const p2 = corners[(i + 1) % 4] as Point2D;
    sum += p1.x * p2.y - p2.x * p1.y;
  }
  return sum / 2;
}

export function isConvexClockwise(corners: Quad): boolean {
  if (polygonSignedArea(corners) <= 1e-6) return false;
  for (let i = 0; i < 4; i++) {
    const a = corners[i] as Point2D;
    const b = corners[(i + 1) % 4] as Point2D;
    const c = corners[(i + 2) % 4] as Point2D;
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    if (cross <= 1e-6) return false;
  }
  return true;
}

/**
 * Ray-casting point-in-polygon check (includes boundary edges within epsilon).
 */
export function isPointInPolygon(point: Point2D, polygon: readonly Point2D[]): boolean {
  if (polygon.length < 3 || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
    return false;
  }
  const eps = 1e-9;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const pi = polygon[i] as Point2D;
    const pj = polygon[j] as Point2D;

    // Boundary segment check
    const dx = pi.x - pj.x;
    const dy = pi.y - pj.y;
    const cross = (point.x - pj.x) * dy - (point.y - pj.y) * dx;
    if (Math.abs(cross) <= eps) {
      const minX = Math.min(pi.x, pj.x) - eps;
      const maxX = Math.max(pi.x, pj.x) + eps;
      const minY = Math.min(pi.y, pj.y) - eps;
      const maxY = Math.max(pi.y, pj.y) + eps;
      if (point.x >= minX && point.x <= maxX && point.y >= minY && point.y <= maxY) {
        return true;
      }
    }

    const intersect =
      pi.y > point.y !== pj.y > point.y &&
      point.x < ((pj.x - pi.x) * (point.y - pi.y)) / (pj.y - pi.y) + pi.x;
    if (intersect) inside = !inside;
  }
  return inside;
}
