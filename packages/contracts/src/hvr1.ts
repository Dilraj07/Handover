import { UuidSchema } from './primitives.js';
import { MAX_NEGOTIATED_CHUNK_BYTES } from './protocol.js';

/**
 * Binary chunk format (big-endian) from docs/spec/06-protocol.md:
 *   bytes 0–3:  ASCII "HVR1"
 *   bytes 4–19: raw 16-byte reference UUID
 *   bytes 20–23: uint32 zero-based part index
 *   bytes 24+:  payload bytes
 */
export const HVR1_HEADER_BYTES = 24;
const HVR1_MAGIC = [0x48, 0x56, 0x52, 0x31] as const; // "HVR1"

export interface Hvr1Chunk {
  readonly refId: string;
  readonly partIndex: number;
  readonly payload: Uint8Array;
}

export interface Hvr1Expectation {
  readonly refId: string;
  readonly totalBytes: number;
  readonly chunkSize: number;
  readonly totalParts: number;
}

export type Hvr1DecodeErrorCode =
  | 'TRUNCATED_HEADER'
  | 'BAD_MAGIC'
  | 'EMPTY_PAYLOAD'
  | 'OVERSIZED_CHUNK'
  | 'WRONG_REF_ID'
  | 'PART_OUT_OF_RANGE'
  | 'WRONG_PART_SIZE';

export type Hvr1DecodeResult =
  | { readonly ok: true; readonly value: Hvr1Chunk }
  | { readonly ok: false; readonly code: Hvr1DecodeErrorCode };

function uuidToBytes(uuid: string): Uint8Array {
  const parsed = UuidSchema.parse(uuid);
  const hex = parsed.replace(/-/g, '');
  const out = new Uint8Array(16);
  for (let i = 0; i < 16; i++) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToUuid(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < 16; i++) {
    hex += (bytes[i] as number).toString(16).padStart(2, '0');
  }
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function encodeHvr1Chunk(input: {
  refId: string;
  partIndex: number;
  payload: Uint8Array;
  maxPayloadBytes?: number;
}): Uint8Array {
  const maxPayload = input.maxPayloadBytes ?? MAX_NEGOTIATED_CHUNK_BYTES;
  if (!Number.isInteger(input.partIndex) || input.partIndex < 0 || input.partIndex > 0xffffffff) {
    throw new RangeError('partIndex must be a uint32');
  }
  if (input.payload.byteLength === 0) {
    throw new RangeError('payload must be non-empty');
  }
  if (input.payload.byteLength > maxPayload) {
    throw new RangeError(`payload exceeds maxPayloadBytes (${maxPayload})`);
  }

  const uuidBytes = uuidToBytes(input.refId);
  const out = new Uint8Array(HVR1_HEADER_BYTES + input.payload.byteLength);
  out.set(HVR1_MAGIC, 0);
  out.set(uuidBytes, 4);

  const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
  view.setUint32(20, input.partIndex, false);
  out.set(input.payload, HVR1_HEADER_BYTES);
  return out;
}

export function decodeHvr1Chunk(
  input: ArrayBuffer | Uint8Array,
  expected?: Hvr1Expectation,
  maxPayloadBytes = MAX_NEGOTIATED_CHUNK_BYTES,
): Hvr1DecodeResult {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.byteLength < HVR1_HEADER_BYTES) {
    return { ok: false, code: 'TRUNCATED_HEADER' };
  }

  for (let i = 0; i < 4; i++) {
    if (bytes[i] !== HVR1_MAGIC[i]) {
      return { ok: false, code: 'BAD_MAGIC' };
    }
  }

  const payloadLength = bytes.byteLength - HVR1_HEADER_BYTES;
  if (payloadLength === 0) {
    return { ok: false, code: 'EMPTY_PAYLOAD' };
  }
  if (payloadLength > maxPayloadBytes) {
    return { ok: false, code: 'OVERSIZED_CHUNK' };
  }

  const refId = bytesToUuid(bytes.subarray(4, 20));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const partIndex = view.getUint32(20, false);

  if (expected) {
    if (refId !== expected.refId) {
      return { ok: false, code: 'WRONG_REF_ID' };
    }
    if (partIndex >= expected.totalParts) {
      return { ok: false, code: 'PART_OUT_OF_RANGE' };
    }
    const isLast = partIndex === expected.totalParts - 1;
    const expectedSize = isLast
      ? expected.totalBytes - partIndex * expected.chunkSize
      : expected.chunkSize;
    if (payloadLength !== expectedSize) {
      return { ok: false, code: 'WRONG_PART_SIZE' };
    }
  }

  // Copy payload slice to avoid leaking the backing header buffer to callers.
  const payload = bytes.slice(HVR1_HEADER_BYTES);
  return { ok: true, value: { refId, partIndex, payload } };
}
