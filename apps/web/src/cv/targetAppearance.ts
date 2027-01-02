import { projectPoint, type Matrix3, type Point2D, type Size2D } from '@handover/geometry';

export interface GrayImage extends Size2D {
  readonly data: Uint8Array;
}

function sample(image: GrayImage, x: number, y: number): number | null {
  if (x < 0 || y < 0 || x >= image.width - 1 || y >= image.height - 1) return null;
  const left = Math.floor(x);
  const top = Math.floor(y);
  const dx = x - left;
  const dy = y - top;
  const i = top * image.width + left;
  const above = (image.data[i] ?? 0) * (1 - dx) + (image.data[i + 1] ?? 0) * dx;
  const below = (image.data[i + image.width] ?? 0) * (1 - dx) + (image.data[i + image.width + 1] ?? 0) * dx;
  return above * (1 - dy) + below * dy;
}

function targetPatch(
  tip: Point2D,
  matrix: Matrix3,
  referenceSize: Size2D,
  reference: GrayImage,
): { point: Point2D; brightness: number }[] {
  const scaleX = referenceSize.width / reference.width;
  const scaleY = referenceSize.height / reference.height;
  const patch: { point: Point2D; brightness: number }[] = [];
  for (let dy = -8; dy <= 8; dy += 2) {
    for (let dx = -8; dx <= 8; dx += 2) {
      const brightness = sample(reference, tip.x / scaleX + dx, tip.y / scaleY + dy);
      const point = projectPoint(matrix, { x: tip.x + dx * scaleX, y: tip.y + dy * scaleY });
      if (brightness !== null && point) patch.push({ point, brightness });
    }
  }
  return patch;
}

function scorePatch(patch: ReturnType<typeof targetPatch>, frame: GrayImage, shiftX: number, shiftY: number): number {
  let count = 0;
  let sumReference = 0;
  let sumFrame = 0;
  let sumReferenceSquared = 0;
  let sumFrameSquared = 0;
  let sumProduct = 0;

  for (const { point, brightness: a } of patch) {
    const b = sample(frame, point.x + shiftX, point.y + shiftY);
    if (b === null) continue;
    count++;
    sumReference += a;
    sumFrame += b;
    sumReferenceSquared += a * a;
    sumFrameSquared += b * b;
    sumProduct += a * b;
  }

  if (count < 41) return -1;
  const varReference = sumReferenceSquared - sumReference * sumReference / count;
  const varFrame = sumFrameSquared - sumFrame * sumFrame / count;
  const covariance = sumProduct - sumReference * sumFrame / count;
  const minVariance = 8 * 8 * count;
  return varReference >= minVariance && varFrame >= minVariance
    ? covariance / Math.sqrt(varReference * varFrame) : -1;
}

export function locateTarget(
  tip: Point2D,
  matrix: Matrix3,
  referenceSize: Size2D,
  reference: GrayImage,
  frame: GrayImage,
  panelSupportsTarget: boolean,
  previousOffset: Point2D | null,
): Point2D | null {
  const patch = targetPatch(tip, matrix, referenceSize, reference);
  if (panelSupportsTarget && (!previousOffset || Math.hypot(previousOffset.x, previousOffset.y) < 2) &&
      scorePatch(patch, frame, 0, 0) >= 0.72) return { x: 0, y: 0 };
  if (!previousOffset || patch.length < 41) return null;
  const center = projectPoint(matrix, tip);
  if (!center) return null;

  const candidates: { x: number; y: number; score: number }[] = [];
  for (let y = -24; y <= 24; y += 2) {
    for (let x = -24; x <= 24; x += 2) {
      const dx = previousOffset.x + x;
      const dy = previousOffset.y + y;
      if (center.x + dx < 0 || center.x + dx >= frame.width || center.y + dy < 0 || center.y + dy >= frame.height) continue;
      const score = scorePatch(patch, frame, dx, dy);
      if (score >= 0.76) candidates.push({ x: dx, y: dy, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  if (!best || best.score < 0.9 || candidates.some((other) =>
    Math.hypot(other.x - best.x, other.y - best.y) >= 6 && best.score - other.score < 0.08)) return null;
  return { x: best.x, y: best.y };
}
