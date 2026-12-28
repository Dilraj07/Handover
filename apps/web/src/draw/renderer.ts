import type { Arrow, Corners } from '@handover/contracts';
import { computeContainLayout, type Size2D } from '@handover/geometry';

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
