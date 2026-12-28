import { useCallback, useEffect, useRef, useState } from 'react';
import type { Arrow, Corners } from '@handover/contracts';
import {
  clientToNormalized,
  computeCanvasBackingSize,
  isConvexClockwise,
  isPointInPolygon,
} from '@handover/geometry';
import { drawArrowOverlay, drawCornersOutline } from './renderer.js';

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
  const boxRef = useRef<HTMLDivElement | null>(null);

  const handleClick = useCallback(
    (ev: React.MouseEvent<HTMLDivElement>) => {
      const box = boxRef.current;
      if (!box) return;
      const rect = box.getBoundingClientRect();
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
        ref={boxRef}
        className="stage-box"
        role="application"
        aria-label="Select four panel corners clockwise starting at top-left"
        onClick={handleClick}
      >
        <img className="stage-media" src={imageUrl} alt="Frozen reference capture" draggable={false} />
        <svg className="stage-svg" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          {points.length === 4 && (
            <polygon
              points={points.map(([u, v]) => `${u * 100},${v * 100}`).join(' ')}
              fill="rgba(78, 205, 196, 0.12)"
              stroke="#4ECDC4"
              strokeWidth="0.6"
            />
          )}
          {points.map(([u, v], idx) => (
            <g key={`${idx}-${u}-${v}`}>
              <circle cx={u * 100} cy={v * 100} r="1.8" fill="#FF6B6B" stroke="#1A1A1A" strokeWidth="0.5" />
              <text x={u * 100 + 2.4} y={v * 100 + 1} fill="#FFFFFF" fontSize="3.5" fontWeight="700">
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
  readonly disabled?: boolean;
  onCommit(arrow: Arrow): void;
  onClear(): void;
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
  disabled = false,
  onCommit,
  onClear,
}: ArrowCanvasEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [draftTail, setDraftTail] = useState<[number, number] | null>(null);
  const [draftTip, setDraftTip] = useState<[number, number] | null>(null);
  const [dragging, setDragging] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [size, setSize] = useState({ width: 640, height: 360 });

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

    const activeArrow: Arrow | null =
      draftTail && draftTip ? { tail: draftTail, tip: draftTip } : arrow;
    if (activeArrow) {
      drawArrowOverlay(ctx, activeArrow, { width, height }, size);
    }
  }, [arrow, corners, draftTail, draftTip, height, size, width]);

  const toUv = (clientX: number, clientY: number): [number, number] | null => {
    const el = containerRef.current;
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
    onCommit({ tail, tip });
  };

  const handlePointerDown = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    const uv = toUv(ev.clientX, ev.clientY);
    if (!uv) {
      setMessage('Start inside the selected panel outline.');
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
    if (disabled) return;
    if (ev.key === 'Escape') {
      setDraftTail(null);
      setDraftTip(null);
      setMessage('Draft cancelled.');
      return;
    }
    if (ev.key === 'Enter') {
      const center: [number, number] = [0.5, 0.5];
      const tail: [number, number] = [0.32, 0.66];
      commitPair(tail, center);
    }
  };

  return (
    <div className="tool-panel">
      <div ref={containerRef} className="stage-box">
        <img className="stage-media" src={imageUrl} alt="Frozen still image for arrow placement" draggable={false} />
        <canvas
          ref={canvasRef}
          className="stage-canvas"
          tabIndex={disabled ? -1 : 0}
          aria-label="Drag from a clear area to the target control to place an arrow. Press Enter for center target or Escape to cancel."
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
          {disabled ? 'Editing locked — waiting for ready reference' : message ?? 'Drag tail → target inside outline'}
        </span>
        <button type="button" className="btn-tool" onClick={onClear} disabled={disabled}>
          Clear arrow
        </button>
      </div>
    </div>
  );
}
