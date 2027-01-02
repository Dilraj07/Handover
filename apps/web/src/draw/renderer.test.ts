import { expect, it, vi } from 'vitest';
import { translationMatrix } from '@handover/geometry';
import { drawProjectedArrowOverlay, drawProjectedMark } from './renderer.js';

it('projects arrow and circle targets from the selected region of the decoded crop', () => {
  const drawing = {
    arc: vi.fn(),
    beginPath() {},
    clip() {},
    fill() {},
    lineTo() {},
    moveTo() {},
    rect() {},
    restore() {},
    save() {},
    stroke() {},
  };
  const canvas = drawing as unknown as CanvasRenderingContext2D;
  const projection = {
    refSize: { width: 320, height: 180 },
    referenceRegion: { left: 20, top: 10, width: 200, height: 100 },
    trackSize: { width: 320, height: 180 },
    videoSize: { width: 1280, height: 720 },
    viewportSize: { width: 400, height: 400 },
    refToTrack: translationMatrix(12, -5),
  };
  const tip = [0.5, 0.5] as const;

  expect(drawProjectedArrowOverlay(canvas, { ...projection, arrow: { tail: [0.2, 0.2], tip } })).toBe(true);
  drawProjectedMark(canvas, { kind: 'circle', color: 'teal', tip }, 1, projection);

  expect(drawing.arc.mock.calls.map(([x, y]) => [x, y])).toEqual([[165, 156.25], [165, 156.25]]);
});
