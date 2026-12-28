import { describe, expect, it } from 'vitest';
import { BoundedIceBuffer, MAX_BUFFERED_ICE_AGE_MS, MAX_BUFFERED_ICE_CANDIDATES } from './iceBuffer.js';

describe('BoundedIceBuffer', () => {
  it('drains only candidates matching the requested negotiationId', () => {
    const buf = new BoundedIceBuffer();
    expect(buf.push('neg-1', { candidate: 'a' }, 1000)).toEqual({ ok: true });
    expect(buf.push('neg-2', { candidate: 'b' }, 1000)).toEqual({ ok: true });
    expect(buf.push('neg-1', null, 1001)).toEqual({ ok: true });

    const drained = buf.drain('neg-1', 1500);
    expect(drained).toEqual([{ candidate: 'a' }, null]);
    expect(buf.size).toBe(1);
  });

  it('drops expired candidates older than 10 seconds', () => {
    const buf = new BoundedIceBuffer();
    buf.push('neg-1', { candidate: 'old' }, 0);
    buf.push('neg-1', { candidate: 'fresh' }, MAX_BUFFERED_ICE_AGE_MS);
    expect(buf.drain('neg-1', MAX_BUFFERED_ICE_AGE_MS + 1)).toEqual([{ candidate: 'fresh' }]);
  });

  it('reports OVERFLOW at 128 buffered entries', () => {
    const buf = new BoundedIceBuffer();
    for (let i = 0; i < MAX_BUFFERED_ICE_CANDIDATES; i++) {
      expect(buf.push('neg-1', { candidate: `c-${i}` }, 1000)).toEqual({ ok: true });
    }
    expect(buf.push('neg-1', { candidate: 'overflow' }, 1000)).toEqual({
      ok: false,
      reason: 'OVERFLOW',
    });
  });
});
