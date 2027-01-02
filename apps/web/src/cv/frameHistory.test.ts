import { expect, it } from 'vitest';
import { FrameHistory } from './frameHistory.js';

const scope = { historyId: 1, epoch: 3, sourceId: 'test-source', generation: 2, geometryRev: 1, width: 480, height: 270 };

function sample(frameId: number, capturedAt: number, width = 480, height = 270) {
  return {
    historyId: 1, frameId, capturedAt, mediaTime: frameId / 30, width, height,
    pixels: new Uint8Array(width * height).fill(17),
  };
}

it('F03 bounds history by count and age, zeroing evicted frames', () => {
  const history = new FrameHistory();
  expect(history.start(scope)).toBe(true);
  const first = sample(1, 0);
  expect(history.append(first, 0)).toBe(true);
  for (let i = 1; i <= 30; i++) {
    const time = i * (1000 / 15);
    expect(history.append(sample(i + 1, time), time)).toBe(true);
  }
  const frames = history.recent(1, 2000);
  expect(frames).toHaveLength(30);
  expect(frames.at(-1)?.frameId).toBe(31);
  expect(frames[0]?.frameId).toBe(2);
  expect(first.pixels.every((byte) => byte === 0)).toBe(true);
  expect(history.recent(1, 4001)).toHaveLength(0);
  expect(frames.every((frame) => frame.pixels.every((byte) => byte === 0))).toBe(true);
});

it('F03/F05 rejects stale, future and out-of-order frames across a history reset', () => {
  const history = new FrameHistory();
  history.start(scope);
  const kept = sample(2, 100);
  expect(history.append(kept, 100)).toBe(true);
  for (const [rejected, now] of [
    [sample(1, 200), 300],
    [sample(3, 120), 300],
    [sample(3, 400), 300],
    [sample(3, 200), 2_201],
  ] as const) {
    expect(history.append(rejected, now)).toBe(false);
    expect(rejected.pixels.every((byte) => byte === 0)).toBe(true);
  }
  expect(history.clear(1)).toBe(true);
  expect(kept.pixels.every((byte) => byte === 0)).toBe(true);
  expect(history.start(scope)).toBe(false);
  expect(history.start({ ...scope, historyId: 2, geometryRev: 2 })).toBe(true);
  expect(history.clear(1)).toBe(false);
  expect(history.append(sample(4, 2_300), 2_300)).toBe(false);
  const fresh = { ...sample(1, 2_300), historyId: 2 };
  expect(history.append(fresh, 2_300)).toBe(true);
  expect(history.recent(2, 2_300)).toEqual([fresh]);
});
