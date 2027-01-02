import { z } from 'zod';
import {
  ActiveRoleSchema,
  ArrowSchema,
  CornersSchema,
  EpochSchema,
  NormalizedPointSchema,
  PROTOCOL_VERSION,
  RevisionSchema,
  SeqSchema,
  Sha256HexSchema,
  TrackingStatusSchema,
  UuidSchema,
  parseBoundedJson,
  type ActiveRole,
  type DecodeResult,
} from './primitives.js';

export const MAX_CONTROL_JSON_BYTES = 8 * 1024;
export const MAX_REF_BYTES = 1_048_576;
export const MAX_REF_DIMENSION = 1280;
export const MAX_NEGOTIATED_CHUNK_BYTES = 12_288;
export const DEFAULT_CHUNK_BYTES = 8_192;
export const REF_MIME_TYPES = ['image/jpeg'] as const;
export const MAX_MARKS = 12;
export const MULTIPLE_MARKS_FEATURE = 'multiple-marks';

const MarkBase = {
  color: z.enum(['coral', 'teal', 'yellow', 'white']),
  tip: NormalizedPointSchema,
};

export const GuidanceMarkSchema = z.discriminatedUnion('kind', [
  z.object({ ...MarkBase, kind: z.literal('arrow'), tail: NormalizedPointSchema }).strict(),
  z.object({ ...MarkBase, kind: z.literal('circle') }).strict(),
  z.object({ ...MarkBase, kind: z.literal('pin') }).strict(),
]);

export type GuidanceMark = z.infer<typeof GuidanceMarkSchema>;

const HelloBodySchema = z
  .object({
    role: ActiveRoleSchema,
    maxChunk: z.number().int().min(1).max(MAX_NEGOTIATED_CHUNK_BYTES),
    features: z.array(z.string().min(1).max(64)).max(32),
  })
  .strict();

const RefRequestBodySchema = z
  .object({
    reason: z.enum(['initial', 'blurred', 'changed']),
  })
  .strict();

const RefBeginBodySchema = z
  .object({
    refId: UuidSchema,
    width: z.number().int().min(1).max(MAX_REF_DIMENSION),
    height: z.number().int().min(1).max(MAX_REF_DIMENSION),
    mime: z.enum(REF_MIME_TYPES),
    bytes: z.number().int().min(1).max(MAX_REF_BYTES),
    chunkSize: z.number().int().min(1).max(MAX_NEGOTIATED_CHUNK_BYTES),
    parts: z.number().int().min(1).max(MAX_REF_BYTES),
    sha256: Sha256HexSchema,
    corners: CornersSchema,
  })
  .strict()
  .superRefine((body, ctx) => {
    const expectedParts = Math.ceil(body.bytes / body.chunkSize);
    if (body.parts !== expectedParts) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['parts'],
        message: `parts must equal ceil(bytes / chunkSize) = ${expectedParts}`,
      });
    }
  });

const RefEndBodySchema = z
  .object({
    refId: UuidSchema,
  })
  .strict();

const RefReadyBodySchema = z
  .object({
    refId: UuidSchema,
    sha256: Sha256HexSchema,
  })
  .strict();

const RefCancelBodySchema = z
  .object({
    refId: UuidSchema,
    reason: z.string().min(1).max(128),
  })
  .strict();

const DrawPutBodySchema = z
  .object({
    refId: UuidSchema,
    actionId: UuidSchema,
    baseRev: RevisionSchema,
    tail: NormalizedPointSchema,
    tip: NormalizedPointSchema,
  })
  .strict()
  .superRefine((body, ctx) => {
    const dx = body.tip[0] - body.tail[0];
    const dy = body.tip[1] - body.tail[1];
    if (dx * dx + dy * dy === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'arrow must have non-zero length',
      });
    }
  });

const DrawClearBodySchema = z
  .object({
    refId: UuidSchema,
    actionId: UuidSchema,
    baseRev: RevisionSchema,
  })
  .strict();

const MarksAddBodySchema = DrawClearBodySchema.extend({ mark: GuidanceMarkSchema }).strict();

const StateBodySchema = z
  .object({
    refId: UuidSchema,
    rev: RevisionSchema,
    arrow: ArrowSchema.nullable(),
    tracking: TrackingStatusSchema,
    lastActionId: UuidSchema.nullable(),
  })
  .strict();

const MarksStateBodySchema = StateBodySchema.omit({ arrow: true }).extend({
  marks: z.array(GuidanceMarkSchema).max(MAX_MARKS),
}).strict();

const SyncBodySchema = z
  .object({
    refId: UuidSchema,
    knownRev: RevisionSchema,
  })
  .strict();

const StatusBodySchema = z
  .object({
    refId: UuidSchema,
    rev: RevisionSchema,
    tracking: TrackingStatusSchema,
    reason: z.string().min(1).max(128),
  })
  .strict();

const NackBodySchema = z
  .object({
    reason: z.enum([
      'INVALID_MESSAGE',
      'WRONG_ROLE',
      'STALE_EPOCH',
      'UNKNOWN_REF',
      'REF_NOT_READY',
      'STALE_REV',
      'OUT_OF_BOUNDS',
      'UNSUPPORTED_VERSION',
      'BUSY',
    ]),
    offendingSeq: SeqSchema,
    currentRev: RevisionSchema.optional(),
  })
  .strict();

const EnvelopeBase = {
  v: z.literal(PROTOCOL_VERSION),
  epoch: EpochSchema,
  seq: SeqSchema,
};

export const ControlMessageSchema = z.discriminatedUnion('kind', [
  z.object({ ...EnvelopeBase, kind: z.literal('hello'), body: HelloBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('ref.request'), body: RefRequestBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('ref.begin'), body: RefBeginBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('ref.end'), body: RefEndBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('ref.ready'), body: RefReadyBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('ref.cancel'), body: RefCancelBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('draw.put'), body: DrawPutBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('draw.clear'), body: DrawClearBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('marks.add'), body: MarksAddBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('marks.undo'), body: DrawClearBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('marks.state'), body: MarksStateBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('state'), body: StateBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('sync'), body: SyncBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('status'), body: StatusBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('nack'), body: NackBodySchema }).strict(),
]);

export type ControlMessage = z.infer<typeof ControlMessageSchema>;
export type ControlMessageKind = ControlMessage['kind'];

export const CONTROL_MESSAGE_SENDERS: Readonly<Record<ControlMessageKind, readonly ActiveRole[]>> = {
  hello: ['learner', 'helper'],
  'ref.request': ['helper'],
  'ref.begin': ['learner'],
  'ref.end': ['learner'],
  'ref.ready': ['helper'],
  'ref.cancel': ['learner'],
  'draw.put': ['helper'],
  'draw.clear': ['helper'],
  'marks.add': ['helper'],
  'marks.undo': ['helper'],
  'marks.state': ['learner'],
  state: ['learner'],
  sync: ['helper'],
  status: ['learner'],
  nack: ['learner', 'helper'],
};

export function isAllowedControlSender(kind: ControlMessageKind, sender: ActiveRole): boolean {
  return CONTROL_MESSAGE_SENDERS[kind].includes(sender);
}

/**
 * Bounded data-channel control message decoder (<= 8 KiB JSON).
 */
export function decodeControlMessage(raw: string | Uint8Array): DecodeResult<ControlMessage> {
  const parsed = parseBoundedJson(raw, MAX_CONTROL_JSON_BYTES);
  if (!parsed.ok) return parsed;

  if (
    typeof parsed.value === 'object' &&
    parsed.value !== null &&
    'v' in parsed.value &&
    (parsed.value as { v: unknown }).v !== PROTOCOL_VERSION
  ) {
    return { ok: false, code: 'UNSUPPORTED_VERSION' };
  }

  const result = ControlMessageSchema.safeParse(parsed.value);
  if (!result.success) {
    return { ok: false, code: 'INVALID_PAYLOAD' };
  }
  return { ok: true, value: result.data };
}
