import {
  DEFAULT_CHUNK_BYTES,
  MAX_NEGOTIATED_CHUNK_BYTES,
  MAX_REF_BYTES,
  decodeHvr1Chunk,
  encodeHvr1Chunk,
  type Corners,
} from '@handover/contracts';

export const HIGH_WATER_MARK_BYTES = 256 * 1024;
export const LOW_WATER_MARK_BYTES = 64 * 1024;
export const TRANSFER_TIMEOUT_MS = 15_000;
export const HVR1_HEADER_SIZE = 24;

export function negotiateChunkSize(peerMaxChunk: number, sctpMaxMessageSize?: number): number {
  const sctpCap =
    sctpMaxMessageSize !== undefined && Number.isFinite(sctpMaxMessageSize) && sctpMaxMessageSize > HVR1_HEADER_SIZE
      ? Math.floor(sctpMaxMessageSize - HVR1_HEADER_SIZE)
      : DEFAULT_CHUNK_BYTES;
  const candidate = Math.min(MAX_NEGOTIATED_CHUNK_BYTES, Math.floor(peerMaxChunk), sctpCap);
  return Math.max(1, candidate);
}

export async function sha256HexBytes(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  const view = new Uint8Array(digest);
  let out = '';
  for (const b of view) {
    out += b.toString(16).padStart(2, '0');
  }
  return out;
}

export interface ReferenceMeta {
  readonly refId: string;
  readonly width: number;
  readonly height: number;
  readonly mime: 'image/jpeg';
  readonly bytes: number;
  readonly chunkSize: number;
  readonly parts: number;
  readonly sha256: string;
  readonly corners: Corners;
}

export interface ReferenceSendChannel {
  readonly bufferedAmount: number;
  sendBinary(chunk: ArrayBuffer): void;
  sendControl(json: string): void;
  onBufferedAmountLow?(cb: () => void): void;
}

export interface ReferenceTransferSenderOptions {
  readonly maxChunksPerTurn?: number;
  readonly highWaterMark?: number;
  readonly lowWaterMark?: number;
  readonly timeoutMs?: number;
}

/**
 * Bounded, backpressure-aware HVR1 reference sender (docs/spec/06-protocol.md).
 * Pauses above 256 KiB bufferedAmount, resumes below 64 KiB, drains a few chunks per
 * turn so clear/stop messages are never starved, and aborts after 15 seconds.
 */
export class ReferenceTransferSender {
  private cancelled = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly maxChunksPerTurn: number;
  private readonly highWaterMark: number;
  private readonly lowWaterMark: number;
  private readonly timeoutMs: number;

  constructor(options: ReferenceTransferSenderOptions = {}) {
    this.maxChunksPerTurn = options.maxChunksPerTurn ?? 4;
    this.highWaterMark = options.highWaterMark ?? HIGH_WATER_MARK_BYTES;
    this.lowWaterMark = options.lowWaterMark ?? LOW_WATER_MARK_BYTES;
    this.timeoutMs = options.timeoutMs ?? TRANSFER_TIMEOUT_MS;
  }

  cancel(): void {
    this.cancelled = true;
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  async sendAll(input: {
    refId: string;
    bytes: Uint8Array;
    chunkSize: number;
    beginJson: string;
    endJson: string;
    channel: ReferenceSendChannel;
    yieldTurn?: () => Promise<void>;
  }): Promise<{ ok: true; partsSent: number } | { ok: false; reason: 'CANCELLED' | 'TIMEOUT' | 'INVALID' }> {
    if (input.bytes.byteLength === 0 || input.bytes.byteLength > MAX_REF_BYTES || input.chunkSize < 1) {
      return { ok: false, reason: 'INVALID' };
    }

    let timedOut = false;
    this.timer = setTimeout(() => {
      timedOut = true;
      this.cancel();
    }, this.timeoutMs);

    const yieldFn = input.yieldTurn ?? (() => new Promise<void>((r) => setTimeout(r, 0)));

    try {
      const totalParts = Math.ceil(input.bytes.byteLength / input.chunkSize);
      input.channel.sendControl(input.beginJson);

      let partIndex = 0;
      let sentInTurn = 0;
      while (partIndex < totalParts) {
        if (this.cancelled) {
          return { ok: false, reason: timedOut ? 'TIMEOUT' : 'CANCELLED' };
        }

        if (input.channel.bufferedAmount > this.highWaterMark) {
          await yieldFn();
          if (this.cancelled) {
            return { ok: false, reason: timedOut ? 'TIMEOUT' : 'CANCELLED' };
          }
          // Keep yielding until bufferedAmount drains below low-water mark (never exceed timeout).
          if (input.channel.bufferedAmount > this.lowWaterMark) {
            continue;
          }
        }

        const start = partIndex * input.chunkSize;
        const end = Math.min(start + input.chunkSize, input.bytes.byteLength);
        const chunk = encodeHvr1Chunk({
          refId: input.refId,
          partIndex,
          payload: input.bytes.subarray(start, end),
          maxPayloadBytes: Math.max(MAX_NEGOTIATED_CHUNK_BYTES, input.chunkSize),
        });
        input.channel.sendBinary(chunk.buffer.slice(chunk.byteOffset, chunk.byteOffset + chunk.byteLength) as ArrayBuffer);
        partIndex += 1;
        sentInTurn += 1;

        if (sentInTurn >= this.maxChunksPerTurn && partIndex < totalParts) {
          sentInTurn = 0;
          await yieldFn();
        }
      }

      if (this.cancelled) {
        return { ok: false, reason: timedOut ? 'TIMEOUT' : 'CANCELLED' };
      }

      input.channel.sendControl(input.endJson);
      return { ok: true, partsSent: totalParts };
    } finally {
      if (this.timer !== null) {
        clearTimeout(this.timer);
        this.timer = null;
      }
    }
  }
}

export type ReceiveChunkError =
  | 'NO_ACTIVE_TRANSFER'
  | 'DUPLICATE_PART'
  | 'TRUNCATED_HEADER'
  | 'BAD_MAGIC'
  | 'EMPTY_PAYLOAD'
  | 'OVERSIZED_CHUNK'
  | 'WRONG_REF_ID'
  | 'PART_OUT_OF_RANGE'
  | 'WRONG_PART_SIZE';

export type FinalizeError = 'NO_ACTIVE_TRANSFER' | 'INCOMPLETE' | 'BYTE_COUNT_MISMATCH' | 'DIGEST_MISMATCH';

/**
 * Bounded single-allocation HVR1 reference receiver.
 * Rejects unknown IDs, duplicate parts, wrong final size, overflow, and SHA-256 mismatch.
 */
export class ReferenceTransferReceiver {
  private meta: ReferenceMeta | null = null;
  private buffer: Uint8Array | null = null;
  private receivedParts = new Set<number>();

  get activeRefId(): string | null {
    return this.meta?.refId ?? null;
  }

  get receivedCount(): number {
    return this.receivedParts.size;
  }

  begin(meta: ReferenceMeta): { ok: true } | { ok: false; reason: 'BUSY' | 'INVALID_SIZE' } {
    if (meta.bytes < 1 || meta.bytes > MAX_REF_BYTES || meta.chunkSize < 1) {
      return { ok: false, reason: 'INVALID_SIZE' };
    }
    if (meta.parts !== Math.ceil(meta.bytes / meta.chunkSize)) {
      return { ok: false, reason: 'INVALID_SIZE' };
    }
    if (this.meta !== null) {
      return { ok: false, reason: 'BUSY' };
    }
    this.meta = meta;
    this.buffer = new Uint8Array(meta.bytes);
    this.receivedParts.clear();
    return { ok: true };
  }

  acceptChunk(raw: ArrayBuffer | Uint8Array): { ok: true; partIndex: number } | { ok: false; reason: ReceiveChunkError } {
    if (!this.meta || !this.buffer) {
      return { ok: false, reason: 'NO_ACTIVE_TRANSFER' };
    }
    const decoded = decodeHvr1Chunk(
      raw,
      {
        refId: this.meta.refId,
        totalBytes: this.meta.bytes,
        chunkSize: this.meta.chunkSize,
        totalParts: this.meta.parts,
      },
      Math.max(MAX_NEGOTIATED_CHUNK_BYTES, this.meta.chunkSize),
    );
    if (!decoded.ok) {
      return { ok: false, reason: decoded.code };
    }
    if (this.receivedParts.has(decoded.value.partIndex)) {
      return { ok: false, reason: 'DUPLICATE_PART' };
    }

    const offset = decoded.value.partIndex * this.meta.chunkSize;
    if (offset + decoded.value.payload.byteLength > this.buffer.byteLength) {
      return { ok: false, reason: 'WRONG_PART_SIZE' };
    }
    this.buffer.set(decoded.value.payload, offset);
    this.receivedParts.add(decoded.value.partIndex);
    return { ok: true, partIndex: decoded.value.partIndex };
  }

  async finalize(): Promise<
    { ok: true; meta: ReferenceMeta; bytes: Uint8Array } | { ok: false; reason: FinalizeError }
  > {
    if (!this.meta || !this.buffer) {
      return { ok: false, reason: 'NO_ACTIVE_TRANSFER' };
    }
    if (this.receivedParts.size !== this.meta.parts) {
      this.cancel();
      return { ok: false, reason: 'INCOMPLETE' };
    }

    const digest = await sha256HexBytes(this.buffer);
    if (digest !== this.meta.sha256) {
      this.cancel();
      return { ok: false, reason: 'DIGEST_MISMATCH' };
    }

    const meta = this.meta;
    const bytes = this.buffer;
    this.meta = null;
    this.buffer = null;
    this.receivedParts.clear();
    return { ok: true, meta, bytes };
  }

  cancel(): void {
    this.meta = null;
    this.buffer = null;
    this.receivedParts.clear();
  }
}
