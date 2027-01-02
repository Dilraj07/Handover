import type { Arrow, Corners, GuidanceMark } from '@handover/contracts';
import {
  composeOverlayMatrix,
  computeContainLayout,
  projectNormalizedOverlayPoint,
  type Matrix3,
  type Point2D,
  type Rect2D,
  type Size2D,
} from '@handover/geometry';

export function shiftProjection(matrix: Matrix3, shift: Point2D | null | undefined): Matrix3 {
  if (!shift || (shift.x === 0 && shift.y === 0)) return matrix;
  const [a, b, c, d, e, f, g, h, i] = matrix;
  return [a + shift.x * g, b + shift.x * h, c + shift.x * i,
    d + shift.y * g, e + shift.y * h, f + shift.y * i, g, h, i];
}

export interface ArrowStyle {
  readonly shaftColor: string;
  readonly outlineColor: string;
  readonly headLengthPx: number;
  readonly lineWidthPx: number;
}

const DEFAULT_STYLE: ArrowStyle = {
  shaftColor: '#FF6B6B',
  outlineColor: '#1A1A1A',
  headLengthPx: 16,
  lineWidthPx: 4,
};

const MARK_COLORS: Record<GuidanceMark['color'], string> = {
  coral: '#FF6B6B', teal: '#4ECDC4', yellow: '#FFD564', white: '#FFFFFF',
};

function drawMarkBadge(ctx: CanvasRenderingContext2D, mark: GuidanceMark, x: number, y: number, number: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, mark.kind === 'circle' ? 16 : 11, 0, Math.PI * 2);
  ctx.strokeStyle = '#171717';
  ctx.lineWidth = 6;
  ctx.stroke();
  if (mark.kind === 'pin') {
    ctx.fillStyle = MARK_COLORS[mark.color];
    ctx.fill();
    ctx.fillStyle = '#171717';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(number), x, y);
  } else {
    ctx.strokeStyle = MARK_COLORS[mark.color];
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawFrozenMark(ctx: CanvasRenderingContext2D, mark: GuidanceMark, number: number, source: Size2D, size: Size2D): void {
  if (mark.kind === 'arrow') {
    drawArrowOverlay(ctx, mark, source, size, { ...DEFAULT_STYLE, shaftColor: MARK_COLORS[mark.color] });
    return;
  }
  const photo = computeContainLayout(source, size);
  if (!photo) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(photo.dx, photo.dy, photo.renderedWidth, photo.renderedHeight);
  ctx.clip();
  drawMarkBadge(ctx, mark, photo.dx + mark.tip[0] * photo.renderedWidth, photo.dy + mark.tip[1] * photo.renderedHeight, number);
  ctx.restore();
}

export function drawProjectedMark(
  ctx: CanvasRenderingContext2D,
  mark: GuidanceMark,
  number: number,
  input: Omit<Parameters<typeof drawProjectedArrowOverlay>[1], 'arrow' | 'style'>,
): void {
  if (mark.kind === 'arrow') {
    drawProjectedArrowOverlay(ctx, { ...input, arrow: mark, style: { ...DEFAULT_STYLE, shaftColor: MARK_COLORS[mark.color] } });
    return;
  }
  const matrix = composeOverlayMatrix(input);
  const photo = computeContainLayout(input.videoSize, input.viewportSize);
  if (!matrix || !photo) return;
  const tip = projectNormalizedOverlayPoint({ u: mark.tip[0], v: mark.tip[1] }, input.refSize, matrix, input.referenceRegion);
  if (!tip) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(photo.dx, photo.dy, photo.renderedWidth, photo.renderedHeight);
  ctx.clip();
  drawMarkBadge(ctx, mark, tip.x, tip.y, number);
  ctx.restore();
}

/**
 * Draws the active reference quadrilateral outline (clockwise TL -> TR -> BR -> BL)
 * clipped to the centered `object-fit: contain` image box.
 */
export function drawCornersOutline(
  ctx: CanvasRenderingContext2D,
  corners: Corners,
  sourceSize: Size2D,
  cssSize: Size2D,
  dashed = false,
): void {
  const layout = computeContainLayout(sourceSize, cssSize);
  if (!layout) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(layout.dx, layout.dy, layout.renderedWidth, layout.renderedHeight);
  ctx.clip();

  ctx.beginPath();
  corners.forEach(([u, v], idx) => {
    const x = layout.dx + u * layout.renderedWidth;
    const y = layout.dy + v * layout.renderedHeight;
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();

  ctx.lineWidth = 2;
  ctx.strokeStyle = dashed ? '#4ECDC4' : '#FFFFFF';
  ctx.setLineDash(dashed ? [6, 6] : []);
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws a high-contrast anchored arrow with fixed CSS arrowhead size.
 * Tip sits exactly at target; shaft has a dark outline for legibility on any surface.
 */
export function drawArrowOverlay(
  ctx: CanvasRenderingContext2D,
  arrow: Arrow,
  sourceSize: Size2D,
  cssSize: Size2D,
  style: ArrowStyle = DEFAULT_STYLE,
): void {
  const layout = computeContainLayout(sourceSize, cssSize);
  if (!layout) return;

  const x1 = layout.dx + arrow.tail[0] * layout.renderedWidth;
  const y1 = layout.dy + arrow.tail[1] * layout.renderedHeight;
  const x2 = layout.dx + arrow.tip[0] * layout.renderedWidth;
  const y2 = layout.dy + arrow.tip[1] * layout.renderedHeight;
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const head = style.headLengthPx;

  ctx.save();
  ctx.beginPath();
  ctx.rect(layout.dx, layout.dy, layout.renderedWidth, layout.renderedHeight);
  ctx.clip();

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawPath = () => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
  };

  // High-contrast dark outline
  drawPath();
  ctx.lineWidth = style.lineWidthPx + 4;
  ctx.strokeStyle = style.outlineColor;
  ctx.stroke();

  // Primary shaft & head
  drawPath();
  ctx.lineWidth = style.lineWidthPx;
  ctx.strokeStyle = style.shaftColor;
  ctx.stroke();

  // Exact target reticle dot
  ctx.beginPath();
  ctx.arc(x2, y2, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#4ECDC4';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#1A1A1A';
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws an anchored arrow onto the live learner video canvas using
 * D = contain(V -> D) * scale(T -> V) * H(R -> T) * referencePoint.
 * Endpoints are normalized within the selected region when supplied, or the full reference.
 */
export function drawProjectedArrowOverlay(
  ctx: CanvasRenderingContext2D,
  input: {
    arrow: Arrow;
    refSize: Size2D;
    referenceRegion?: Rect2D;
    trackSize: Size2D;
    videoSize: Size2D;
    viewportSize: Size2D;
    refToTrack: Matrix3;
    style?: ArrowStyle;
  },
): boolean {
  const overlayMatrix = composeOverlayMatrix({
    trackSize: input.trackSize,
    videoSize: input.videoSize,
    viewportSize: input.viewportSize,
    refToTrack: input.refToTrack,
  });
  if (!overlayMatrix) return false;

  const p1 = projectNormalizedOverlayPoint(
    { u: input.arrow.tail[0], v: input.arrow.tail[1] },
    input.refSize,
    overlayMatrix,
    input.referenceRegion,
  );
  const p2 = projectNormalizedOverlayPoint(
    { u: input.arrow.tip[0], v: input.arrow.tip[1] },
    input.refSize,
    overlayMatrix,
    input.referenceRegion,
  );
  if (!p1 || !p2) return false;

  const contain = computeContainLayout(input.videoSize, input.viewportSize);
  if (!contain) return false;

  const style = input.style ?? DEFAULT_STYLE;
  const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
  const head = style.headLengthPx;

  ctx.save();
  ctx.beginPath();
  ctx.rect(contain.dx, contain.dy, contain.renderedWidth, contain.renderedHeight);
  ctx.clip();

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawPath = () => {
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.moveTo(p2.x, p2.y);
    ctx.lineTo(p2.x - head * Math.cos(angle - Math.PI / 6), p2.y - head * Math.sin(angle - Math.PI / 6));
    ctx.moveTo(p2.x, p2.y);
    ctx.lineTo(p2.x - head * Math.cos(angle + Math.PI / 6), p2.y - head * Math.sin(angle + Math.PI / 6));
  };

  drawPath();
  ctx.lineWidth = style.lineWidthPx + 4;
  ctx.strokeStyle = style.outlineColor;
  ctx.stroke();

  drawPath();
  ctx.lineWidth = style.lineWidthPx;
  ctx.strokeStyle = style.shaftColor;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(p2.x, p2.y, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#4ECDC4';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#1A1A1A';
  ctx.stroke();

  ctx.restore();
  return true;
}
