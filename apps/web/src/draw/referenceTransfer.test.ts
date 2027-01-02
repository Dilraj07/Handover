import { describe, expect, it } from 'vitest';
import { encodeHvr1Chunk } from '@handover/contracts';
import {
  ReferenceTransferReceiver,
  ReferenceTransferSender,
  negotiateChunkSize,
  sha256HexBytes,
} from './referenceTransfer.js';

const REF_ID = 'd2ceac9a-468f-4d1c-a2da-729bce7ae7f6';
const OTHER_REF_ID = '1013a188-8b1b-473f-9c4e-1fe126403e54';
const CORNERS = [
  [0.1, 0.1],
  [0.9, 0.1],
  [0.9, 0.9],
  [0.1, 0.9],
] as [
  [number, number],
  [number, number],
  [number, number],
  [number, number],
];

describe('reference transfer (C02, C03, C05)', () => {
  it('negotiates chunk size conservatively within bounds', () => {
    expect(negotiateChunkSize(12_288)).toBe(8_192);
    expect(negotiateChunkSize(12_288, 16_000)).toBe(12_288);
    expect(negotiateChunkSize(4_096, 16_000)).toBe(4_096);
    expect(negotiateChunkSize(12_288, 1_024)).toBe(1_000);
  });

  it('C02: transfers byte-exact image across chunkSize 1, exact cap, and final partial payload', async () => {
    for (const [size, chunkSize] of [
      [1, 1],
      [12_288, 12_288],
      [25_000, 12_288],
    ] as const) {
      const payload = new Uint8Array(size);
      for (let i = 0; i < size; i++) payload[i] = (i * 37 + 13) & 0xff;
      const digest = await sha256HexBytes(payload);
      const parts = Math.ceil(size / chunkSize);

      const receiver = new ReferenceTransferReceiver();
      expect(
        receiver.begin({
          refId: REF_ID,
          width: 640,
          height: 480,
          mime: 'image/jpeg',
          bytes: size,
          chunkSize,
          parts,
          sha256: digest,
          corners: CORNERS,
        }),
      ).toEqual({ ok: true });

      const sender = new ReferenceTransferSender({ maxChunksPerTurn: 2 });
      const sentControls: string[] = [];
      const res = await sender.sendAll({
        refId: REF_ID,
        bytes: payload,
        chunkSize,
        beginJson: 'begin',
        endJson: 'end',
        channel: {
          bufferedAmount: 0,
          sendControl: (m) => sentControls.push(m),
          sendBinary: (chunk) => {
            const accepted = receiver.acceptChunk(chunk);
            expect(accepted.ok).toBe(true);
          },
        },
      });

      expect(res).toEqual({ ok: true, partsSent: parts });
      expect(sentControls).toEqual(['begin', 'end']);
      const finalized = await receiver.finalize();
      expect(finalized.ok).toBe(true);
      if (finalized.ok) {
        expect(finalized.bytes).toEqual(payload);
        expect(finalized.meta.sha256).toBe(digest);
      }
    }
  });

  it('keeps a replacement reference when a cancelled digest is still pending', async () => {
    const bytes = new Uint8Array([42]);
    const receiver = new ReferenceTransferReceiver();
    const meta = {
      refId: REF_ID, width: 100, height: 100, mime: 'image/jpeg' as const,
      bytes: bytes.length, chunkSize: bytes.length, parts: 1,
      sha256: await sha256HexBytes(bytes), corners: CORNERS,
    };
    expect(receiver.begin(meta).ok).toBe(true);
    expect(receiver.acceptChunk(encodeHvr1Chunk({ refId: REF_ID, partIndex: 0, payload: bytes })).ok).toBe(true);
    const cancelled = receiver.finalize();
    receiver.cancel();
    expect(receiver.begin({ ...meta, refId: OTHER_REF_ID }).ok).toBe(true);
    expect(receiver.acceptChunk(encodeHvr1Chunk({ refId: OTHER_REF_ID, partIndex: 0, payload: bytes })).ok).toBe(true);

    expect(await cancelled).toEqual({ ok: false, reason: 'NO_ACTIVE_TRANSFER' });
    expect(await receiver.finalize()).toMatchObject({ ok: true, meta: { refId: OTHER_REF_ID } });
  });

  it('C03: rejects duplicate, wrong-refId, missing parts, busy transfer, and bad digest', async () => {
    const payload = new Uint8Array([1, 2, 3, 4, 5]);
    const validDigest = await sha256HexBytes(payload);
    const receiver = new ReferenceTransferReceiver();

    expect(
      receiver.begin({
        refId: REF_ID,
        width: 100,
        height: 100,
        mime: 'image/jpeg',
        bytes: 5,
        chunkSize: 3,
        parts: 2,
        sha256: validDigest,
        corners: CORNERS,
      }),
    ).toEqual({ ok: true });

    // Second concurrent transfer rejected
    expect(
      receiver.begin({
        refId: OTHER_REF_ID,
        width: 100,
        height: 100,
        mime: 'image/jpeg',
        bytes: 5,
        chunkSize: 3,
        parts: 2,
        sha256: validDigest,
        corners: CORNERS,
      }),
    ).toEqual({ ok: false, reason: 'BUSY' });

    // Wrong refId rejected
    const wrongRef = encodeHvr1Chunk({
      refId: OTHER_REF_ID,
      partIndex: 0,
      payload: payload.subarray(0, 3),
    });
    expect(receiver.acceptChunk(wrongRef)).toEqual({ ok: false, reason: 'WRONG_REF_ID' });

    // Valid part 0 accepted; duplicate rejected
    const part0 = encodeHvr1Chunk({
      refId: REF_ID,
      partIndex: 0,
      payload: payload.subarray(0, 3),
    });
    expect(receiver.acceptChunk(part0)).toEqual({ ok: true, partIndex: 0 });
    expect(receiver.acceptChunk(part0)).toEqual({ ok: false, reason: 'DUPLICATE_PART' });

    // Missing part 1 -> INCOMPLETE & cleared
    expect(await receiver.finalize()).toEqual({ ok: false, reason: 'INCOMPLETE' });
    expect(receiver.activeRefId).toBeNull();

    // Bad digest -> DIGEST_MISMATCH & cleared
    receiver.begin({
      refId: REF_ID,
      width: 100,
      height: 100,
      mime: 'image/jpeg',
      bytes: 5,
      chunkSize: 3,
      parts: 2,
      sha256: '0'.repeat(64),
      corners: CORNERS,
    });
    receiver.acceptChunk(part0);
    receiver.acceptChunk(
      encodeHvr1Chunk({ refId: REF_ID, partIndex: 1, payload: payload.subarray(3, 5) }),
    );
    expect(await receiver.finalize()).toEqual({ ok: false, reason: 'DIGEST_MISMATCH' });
    expect(receiver.activeRefId).toBeNull();
  });

  it('C05: waits for the low-water mark after exceeding the high-water mark', async () => {
    const sender = new ReferenceTransferSender({ highWaterMark: 256, lowWaterMark: 64 });
    const drainLevels = [192, 65, 64];
    const bufferedAtSend: number[] = [];
    let buffered = 257;

    const result = await sender.sendAll({
      refId: REF_ID,
      bytes: new Uint8Array([42]),
      chunkSize: 1,
      beginJson: 'begin',
      endJson: 'end',
      channel: {
        get bufferedAmount() {
          return buffered;
        },
        sendControl: () => undefined,
        sendBinary: () => bufferedAtSend.push(buffered),
      },
      yieldTurn: async () => {
        buffered = drainLevels.shift() ?? 0;
      },
    });

    expect(result).toEqual({ ok: true, partsSent: 1 });
    expect(bufferedAtSend).toEqual([64]);
  });

  it('C05: honors backpressure and lets cancel preempt remaining chunks', async () => {
    const payload = new Uint8Array(1000);
    const buffered = 300_000;
    let yieldCalls = 0;
    let binarySent = 0;
    const sender = new ReferenceTransferSender({
      highWaterMark: 256 * 1024,
      lowWaterMark: 64 * 1024,
      maxChunksPerTurn: 1,
    });

    const res = await sender.sendAll({
      refId: REF_ID,
      bytes: payload,
      chunkSize: 100,
      beginJson: 'begin',
      endJson: 'end',
      channel: {
        get bufferedAmount() {
          return buffered;
        },
        sendControl: () => undefined,
        sendBinary: () => {
          binarySent += 1;
        },
      },
      yieldTurn: async () => {
        yieldCalls += 1;
        if (yieldCalls === 2) {
          // Simulate user pressing clear/stop while buffer is still saturated.
          sender.cancel();
        }
      },
    });

    expect(res).toEqual({ ok: false, reason: 'CANCELLED' });
    expect(yieldCalls).toBe(2);
    expect(binarySent).toBe(0);
  });
});
