import { describe, expect, it } from 'vitest';
import { HVR1_HEADER_BYTES, decodeHvr1Chunk, encodeHvr1Chunk } from './hvr1.js';
import { MAX_NEGOTIATED_CHUNK_BYTES } from './protocol.js';

const REF_ID = 'd2ceac9a-468f-4d1c-a2da-729bce7ae7f6';
const OTHER_REF_ID = '1013a188-8b1b-473f-9c4e-1fe126403e54';

describe('HVR1 binary chunk framing', () => {
  it('round-trips single-byte, exact-cap, and final partial chunks', () => {
    // 1-byte chunk
    const oneByte = encodeHvr1Chunk({ refId: REF_ID, partIndex: 0, payload: new Uint8Array([42]) });
    expect(oneByte.byteLength).toBe(HVR1_HEADER_BYTES + 1);
    const decodedOne = decodeHvr1Chunk(oneByte, {
      refId: REF_ID,
      totalBytes: 1,
      chunkSize: 1,
      totalParts: 1,
    });
    expect(decodedOne.ok).toBe(true);
    if (decodedOne.ok) {
      expect(decodedOne.value.refId).toBe(REF_ID);
      expect(decodedOne.value.partIndex).toBe(0);
      expect(Array.from(decodedOne.value.payload)).toEqual([42]);
    }

    // Exact cap chunk + partial last chunk
    const fullPayload = new Uint8Array(MAX_NEGOTIATED_CHUNK_BYTES).fill(0xab);
    const encodedFull = encodeHvr1Chunk({ refId: REF_ID, partIndex: 0, payload: fullPayload });
    const decodedFull = decodeHvr1Chunk(encodedFull, {
      refId: REF_ID,
      totalBytes: MAX_NEGOTIATED_CHUNK_BYTES + 7,
      chunkSize: MAX_NEGOTIATED_CHUNK_BYTES,
      totalParts: 2,
    });
    expect(decodedFull.ok).toBe(true);

    const lastPayload = new Uint8Array(7).fill(0xcd);
    const encodedLast = encodeHvr1Chunk({ refId: REF_ID, partIndex: 1, payload: lastPayload });
    const decodedLast = decodeHvr1Chunk(encodedLast, {
      refId: REF_ID,
      totalBytes: MAX_NEGOTIATED_CHUNK_BYTES + 7,
      chunkSize: MAX_NEGOTIATED_CHUNK_BYTES,
      totalParts: 2,
    });
    expect(decodedLast.ok).toBe(true);
    if (decodedLast.ok) {
      expect(decodedLast.value.partIndex).toBe(1);
      expect(decodedLast.value.payload.byteLength).toBe(7);
    }
  });

  it('handles subarray views with non-zero byteOffset', () => {
    const chunk = encodeHvr1Chunk({ refId: REF_ID, partIndex: 3, payload: new Uint8Array([1, 2, 3]) });
    const backing = new Uint8Array(chunk.byteLength + 10);
    backing.set(chunk, 5);
    const view = backing.subarray(5, 5 + chunk.byteLength);

    const res = decodeHvr1Chunk(view);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.partIndex).toBe(3);
      expect(Array.from(res.value.payload)).toEqual([1, 2, 3]);
    }
  });

  it('rejects bad magic, truncated header, wrong refId, out-of-range part, wrong last size, and empty/oversized payload', () => {
    expect(decodeHvr1Chunk(new Uint8Array(23))).toEqual({ ok: false, code: 'TRUNCATED_HEADER' });

    const valid = encodeHvr1Chunk({ refId: REF_ID, partIndex: 0, payload: new Uint8Array([9, 8]) });

    const badMagic = valid.slice();
    badMagic[0] = 0x58;
    expect(decodeHvr1Chunk(badMagic)).toEqual({ ok: false, code: 'BAD_MAGIC' });

    expect(decodeHvr1Chunk(valid.subarray(0, HVR1_HEADER_BYTES))).toEqual({
      ok: false,
      code: 'EMPTY_PAYLOAD',
    });

    const oversized = new Uint8Array(HVR1_HEADER_BYTES + MAX_NEGOTIATED_CHUNK_BYTES + 1);
    oversized.set([0x48, 0x56, 0x52, 0x31], 0);
    expect(decodeHvr1Chunk(oversized)).toEqual({ ok: false, code: 'OVERSIZED_CHUNK' });

    expect(
      decodeHvr1Chunk(valid, { refId: OTHER_REF_ID, totalBytes: 2, chunkSize: 2, totalParts: 1 }),
    ).toEqual({ ok: false, code: 'WRONG_REF_ID' });

    const badIndex = encodeHvr1Chunk({ refId: REF_ID, partIndex: 1, payload: new Uint8Array([1, 2]) });
    expect(
      decodeHvr1Chunk(badIndex, { refId: REF_ID, totalBytes: 2, chunkSize: 2, totalParts: 1 }),
    ).toEqual({ ok: false, code: 'PART_OUT_OF_RANGE' });

    expect(
      decodeHvr1Chunk(valid, { refId: REF_ID, totalBytes: 3, chunkSize: 3, totalParts: 1 }),
    ).toEqual({ ok: false, code: 'WRONG_PART_SIZE' });
  });
});
