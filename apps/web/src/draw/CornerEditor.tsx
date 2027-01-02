import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_MARKS, type Arrow, type Corners, type GuidanceMark } from '@handover/contracts';
import {
  clientToNormalized,
  computeCanvasBackingSize,
  isConvexClockwise,
  isPointInPolygon,
} from '@handover/geometry';
import { drawArrowOverlay, drawCornersOutline, drawFrozenMark } from './renderer.js';

interface CornerSelectorProps {
  readonly imageUrl: string;
  readonly width: number;
  readonly height: number;
  readonly corners: Corners | null;
  onChange(corners: Corners | null): void;
}

const CORNER_LABELS = ['TL', 'TR', 'BR', 'BL'] as const;

/**
 * Static, calm, accessible 4-corner selector on a frozen still image.
 * Accepts clockwise TL -> TR -> BR -> BL taps/clicks or preset full-frame keyboard shortcut.
 */
export function CornerSelector({ imageUrl, width, height, corners, onChange }: CornerSelectorProps) {
  const [points, setPoints] = useState<Array<[number, number]>>(() =>
    corners ? [...corners] : [],
  );
  const [error, setError] = useState<string | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const markerUnit = Math.min(width, height) / 100;

  const handleClick = useCallback(
    (ev: React.MouseEvent<HTMLDivElement>) => {
      const image = imageRef.current;
      if (!image) return;
      const rect = image.getBoundingClientRect();
      const uv = clientToNormalized(
        { x: ev.clientX, y: ev.clientY },
        { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        { width, height },
      );
      if (!uv) {
        setError('Tap inside the image area (outside letterbox bars).');
        return;
      }
      setError(null);
      const next = points.length >= 4 ? [[uv.u, uv.v] as [number, number]] : [...points, [uv.u, uv.v] as [number, number]];
      setPoints(next);
      if (next.length === 4) {
        const [p0, p1, p2, p3] = next;
        if (!p0 || !p1 || !p2 || !p3) return;
        const quad = [p0, p1, p2, p3].map(([x, y]) => ({ x, y })) as [
          { x: number; y: number },
          { x: number; y: number },
          { x: number; y: number },
          { x: number; y: number },
        ];
        if (!isConvexClockwise(quad)) {
          setError('Select 4 non-crossing corners clockwise starting at Top-Left.');
          onChange(null);
          return;
        }
        onChange([p0, p1, p2, p3]);
      } else {
        onChange(null);
      }
    },
    [height, onChange, points, width],
  );

  const applyDefaultQuad = useCallback(() => {
    const quad: Corners = [
      [0.08, 0.08],
      [0.92, 0.08],
      [0.92, 0.92],
      [0.08, 0.92],
    ];
    setPoints([...quad]);
    setError(null);
    onChange(quad);
  }, [onChange]);

  const reset = useCallback(() => {
    setPoints([]);
    setError(null);
    onChange(null);
  }, [onChange]);

  return (
    <div className="tool-panel">
      <div
        className="stage-box"
        role="application"
        aria-label="Select four panel corners clockwise starting at top-left"
        onClick={handleClick}
      >
        <img ref={imageRef} className="stage-media" src={imageUrl} alt="Frozen reference capture" draggable={false} />
        <svg className="stage-svg" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          {points.length === 4 && (
            <polygon
              points={points.map(([u, v]) => `${u * width},${v * height}`).join(' ')}
              fill="rgba(78, 205, 196, 0.12)"
              stroke="#4ECDC4"
              strokeWidth={0.6 * markerUnit}
            />
          )}
          {points.map(([u, v], idx) => (
            <g key={`${idx}-${u}-${v}`}>
              <circle cx={u * width} cy={v * height} r={1.8 * markerUnit} fill="#FF6B6B" stroke="#1A1A1A" strokeWidth={0.5 * markerUnit} />
              <text x={u * width + 2.4 * markerUnit} y={v * height + markerUnit} fill="#FFFFFF" fontSize={3.5 * markerUnit} fontWeight="700">
                {CORNER_LABELS[idx]}
              </text>
            </g>
          ))}
        </svg>
      </div>

      <div className="tool-row">
        <span className="tool-status" aria-live="polite">
          {points.length < 4
            ? `Tap corner ${CORNER_LABELS[points.length] ?? ''} (${points.length}/4)`
            : error
              ? 'Invalid corners'
              : '4 corners valid'}
        </span>
        <div className="tool-buttons">
          <button type="button" className="btn-tool" onClick={applyDefaultQuad}>
            Use inset frame
          </button>
          <button type="button" className="btn-tool" onClick={reset}>
            Reset corners
          </button>
        </div>
      </div>
      {error && (
        <p className="tool-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

interface ArrowCanvasEditorProps {
  readonly imageUrl: string;
  readonly width: number;
  readonly height: number;
  readonly corners: Corners;
  readonly arrow: Arrow | null;
  readonly marks: readonly GuidanceMark[];
  readonly multiple: boolean;
  readonly disabled?: boolean;
  onCommit(mark: GuidanceMark): void;
  onClear(): void;
  onUndo(): void;
}

/**
 * Helper arrow editor on a frozen still image (never on live video).
 * Supports pointer-capture drag, accessible two-click tail->tip, and keyboard nudging/commit.
 */
export function ArrowCanvasEditor({
  imageUrl,
  width,
  height,
  corners,
  arrow,
  marks,
  multiple,
  disabled = false,
  onCommit,
  onClear,
  onUndo,
}: ArrowCanvasEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [draftTail, setDraftTail] = useState<[number, number] | null>(null);
  const [draftTip, setDraftTip] = useState<[number, number] | null>(null);
  const [dragging, setDragging] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [size, setSize] = useState({ width: 640, height: 360 });
  const [tool, setTool] = useState<GuidanceMark['kind']>('arrow');
  const [color, setColor] = useState<GuidanceMark['color']>('coral');
  const activeTool = multiple ? tool : 'arrow';
  const atLimit = multiple && marks.length >= MAX_MARKS;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const backing = computeCanvasBackingSize(size, dpr);
    if (!backing) return;

    canvas.width = backing.backingWidth;
    canvas.height = backing.backingHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(backing.actualScaleX, 0, 0, backing.actualScaleY, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);
    drawCornersOutline(ctx, corners, { width, height }, size, false);

    if (arrow) drawArrowOverlay(ctx, arrow, { width, height }, size);
    marks.forEach((mark, index) => drawFrozenMark(ctx, mark, index + 1, { width, height }, size));
    if (draftTail && draftTip) drawFrozenMark(ctx, { kind: 'arrow', color, tail: draftTail, tip: draftTip }, marks.length + 1, { width, height }, size);
  }, [arrow, color, corners, draftTail, draftTip, height, marks, size, width]);

  const toUv = (clientX: number, clientY: number): [number, number] | null => {
    const el = canvasRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const uv = clientToNormalized(
      { x: clientX, y: clientY },
      { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
      { width, height },
    );
    if (!uv) return null;
    const poly = corners.map(([x, y]) => ({ x, y }));
    if (!isPointInPolygon({ x: uv.u, y: uv.v }, poly)) return null;
    return [uv.u, uv.v];
  };

  const commitPair = (tail: [number, number], tip: [number, number]) => {
    const dx = tip[0] - tail[0];
    const dy = tip[1] - tail[1];
    if (dx * dx + dy * dy < 1e-5) {
      setMessage('Arrow is too short — drag or pick a distinct target.');
      return;
    }
    setMessage(null);
    onCommit({ kind: 'arrow', color, tail, tip });
  };

  const handlePointerDown = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled || atLimit) return;
    const uv = toUv(ev.clientX, ev.clientY);
    if (!uv) {
      setMessage('Start inside the selected panel outline.');
      return;
    }
    if (activeTool !== 'arrow') {
      setMessage(null);
      onCommit({ kind: activeTool, color, tip: uv });
      return;
    }
    ev.currentTarget.setPointerCapture(ev.pointerId);
    setDraftTail(uv);
    setDraftTip(uv);
    setDragging(true);
    setMessage(null);
  };

  const handlePointerMove = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragging || !draftTail) return;
    const uv = toUv(ev.clientX, ev.clientY);
    if (uv) setDraftTip(uv);
  };

  const handlePointerUp = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragging || !draftTail) return;
    setDragging(false);
    const uv = toUv(ev.clientX, ev.clientY);
    if (!uv) {
      setDraftTail(null);
      setDraftTip(null);
      setMessage('Released outside the panel — arrow cancelled.');
      return;
    }
    commitPair(draftTail, uv);
    setDraftTail(null);
    setDraftTip(null);
  };

  const handlePointerCancel = () => {
    setDragging(false);
    setDraftTail(null);
    setDraftTip(null);
  };

  const handleKeyDown = (ev: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (disabled || atLimit) return;
    if (ev.key === 'Escape') {
      setDraftTail(null);
      setDraftTip(null);
      setMessage('Draft cancelled.');
      return;
    }
    if (ev.key === 'Enter') {
      const center: [number, number] = [0.5, 0.5];
      const tail: [number, number] = [0.32, 0.66];
      if (activeTool === 'arrow') commitPair(tail, center);
      else onCommit({ kind: activeTool, color, tip: center });
    }
  };

  return (
    <div className="tool-panel">
      {multiple && <div className="tool-buttons">
        <label>Tool <select aria-label="Tool" value={tool} onChange={(event) => setTool(event.target.value as GuidanceMark['kind'])}>
          <option value="arrow">Arrow</option><option value="circle">Circle</option><option value="pin">Numbered pin</option>
        </select></label>
        <label>Color <select aria-label="Color" value={color} onChange={(event) => setColor(event.target.value as GuidanceMark['color'])}>
          <option value="coral">Coral</option><option value="teal">Teal</option><option value="yellow">Yellow</option><option value="white">White</option>
        </select></label>
      </div>}
      <div ref={containerRef} className="stage-box">
        <img className="stage-media" src={imageUrl} alt="Frozen still image for arrow placement" draggable={false} />
        <canvas
          ref={canvasRef}
          className="stage-canvas"
          tabIndex={disabled || atLimit ? -1 : 0}
          aria-label={activeTool === 'arrow' ? 'Drag from a clear area to the target control to place an arrow. Press Enter for center target or Escape to cancel.' : 'Click a target inside the panel or press Enter for the center.'}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onKeyDown={handleKeyDown}
        />
        <span className="frozen-badge">FROZEN STILL</span>
      </div>

      <div className="tool-row">
        <span className="tool-status" aria-live="polite">
          {multiple && <span>{marks.length} of {MAX_MARKS} marks. </span>}
          {disabled ? 'Waiting for the learner to confirm' : atLimit ? 'Undo or clear a mark to add another.' : message ?? (activeTool === 'arrow' ? 'Drag from the arrow tail to its target' : 'Click a target inside the panel')}
        </span>
        <div className="tool-buttons">
          {multiple && <button type="button" className="btn-tool" onClick={onUndo} disabled={disabled || marks.length === 0}>Undo last mark</button>}
          <button type="button" className="btn-tool" onClick={onClear} disabled={disabled || (!arrow && marks.length === 0)}>{multiple ? 'Clear all marks' : 'Clear arrow'}</button>
        </div>
      </div>
    </div>
  );
}
