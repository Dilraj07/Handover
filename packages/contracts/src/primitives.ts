import { z } from 'zod';

export const PROTOCOL_VERSION = 1 as const;

export const RoomIdSchema = z.string().regex(/^[0-9a-f]{32}$/, 'roomId must be 128-bit lowercase hex');
export type RoomId = z.infer<typeof RoomIdSchema>;

export const UuidSchema = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    'must be a lowercase canonical UUID',
  );
export type Uuid = z.infer<typeof UuidSchema>;

export const Sha256HexSchema = z
  .string()
  .regex(/^[0-9a-f]{64}$/, 'must be a 64-char lowercase hex SHA-256 digest');
export type Sha256Hex = z.infer<typeof Sha256HexSchema>;

/** 32 random bytes base64url-encoded without padding (43 chars). */
export const InviteSecretSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{43}$/, 'inviteSecret must be 32-byte base64url without padding');
export type InviteSecret = z.infer<typeof InviteSecretSchema>;

export const CsrfTokenSchema = z
  .string()
  .min(16)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/, 'csrf token must be URL-safe');
export type CsrfToken = z.infer<typeof CsrfTokenSchema>;

export const PairingPhraseSchema = z
  .string()
  .min(3)
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+){1,5}$/, 'pairingPhrase must be hyphenated lowercase words');
export type PairingPhrase = z.infer<typeof PairingPhraseSchema>;

export const RoleSchema = z.enum(['learner', 'helper', 'pending']);
export type Role = z.infer<typeof RoleSchema>;

export const ActiveRoleSchema = z.enum(['learner', 'helper']);
export type ActiveRole = z.infer<typeof ActiveRoleSchema>;

export const RoomStateSchema = z.enum([
  'NEW',
  'WAITING',
  'PENDING',
  'APPROVED',
  'CONNECTING',
  'LIVE',
  'ENDED',
]);
export type RoomState = z.infer<typeof RoomStateSchema>;

export const TrackingStatusSchema = z.enum([
  'acquiring',
  'locked',
  'lost',
  'paused',
  'unavailable',
]);
export type TrackingStatus = z.infer<typeof TrackingStatusSchema>;

export const EpochSchema = z.number().int().nonnegative().safe();
export const SeqSchema = z.number().int().positive().safe();
export const RevisionSchema = z.number().int().nonnegative().safe();

export const IsoTimestampSchema = z.string().datetime({ offset: true });

export const NormalizedCoordSchema = z.number().finite().min(0).max(1);
export const NormalizedPointSchema = z.tuple([NormalizedCoordSchema, NormalizedCoordSchema]);
export type NormalizedPoint = z.infer<typeof NormalizedPointSchema>;

function cross(o: NormalizedPoint, a: NormalizedPoint, b: NormalizedPoint): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

function polygonSignedArea(corners: readonly [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint]): number {
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    const p1 = corners[i] as NormalizedPoint;
    const p2 = corners[(i + 1) % 4] as NormalizedPoint;
    sum += p1[0] * p2[1] - p2[0] * p1[1];
  }
  return sum / 2;
}

/**
 * Strictly convex, clockwise (in image space where +y points down) quadrilateral:
 * [TL, TR, BR, BL]. Rejects self-crossing, concave, collinear, CCW, and tiny regions.
 */
export const CornersSchema = z
  .tuple([NormalizedPointSchema, NormalizedPointSchema, NormalizedPointSchema, NormalizedPointSchema])
  .superRefine((corners, ctx) => {
    const area = polygonSignedArea(corners);
    // In screen/image coords (+x right, +y down), clockwise order has positive signed area.
    if (area <= 1e-4) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'corners must be clockwise with non-trivial area',
      });
      return;
    }
    for (let i = 0; i < 4; i++) {
      const a = corners[i] as NormalizedPoint;
      const b = corners[(i + 1) % 4] as NormalizedPoint;
      const c = corners[(i + 2) % 4] as NormalizedPoint;
      if (cross(a, b, c) <= 1e-6) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'corners must form a strictly convex clockwise quadrilateral',
        });
        return;
      }
    }
  });
export type Corners = z.infer<typeof CornersSchema>;

export const ArrowSchema = z
  .object({
    tail: NormalizedPointSchema,
    tip: NormalizedPointSchema,
  })
  .strict()
  .superRefine((arrow, ctx) => {
    const dx = arrow.tip[0] - arrow.tail[0];
    const dy = arrow.tip[1] - arrow.tail[1];
    if (dx * dx + dy * dy === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'arrow must have non-zero length',
      });
    }
  });
export type Arrow = z.infer<typeof ArrowSchema>;

export type DecodeFailureCode =
  | 'PAYLOAD_TOO_LARGE'
  | 'INVALID_UTF8'
  | 'INVALID_JSON'
  | 'UNSUPPORTED_VERSION'
  | 'INVALID_PAYLOAD';

export type DecodeResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly code: DecodeFailureCode };

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });

export function parseBoundedJson(
  raw: string | Uint8Array,
  maxBytes: number,
): DecodeResult<unknown> {
  let text: string;
  if (typeof raw === 'string') {
    if (textEncoder.encode(raw).byteLength > maxBytes) {
      return { ok: false, code: 'PAYLOAD_TOO_LARGE' };
    }
    text = raw;
  } else {
    if (raw.byteLength > maxBytes) {
      return { ok: false, code: 'PAYLOAD_TOO_LARGE' };
    }
    try {
      text = textDecoder.decode(raw);
    } catch {
      return { ok: false, code: 'INVALID_UTF8' };
    }
  }

  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, code: 'INVALID_JSON' };
  }
}
