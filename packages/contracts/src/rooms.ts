import { z } from 'zod';
import {
  CsrfTokenSchema,
  EpochSchema,
  InviteSecretSchema,
  IsoTimestampSchema,
  PROTOCOL_VERSION,
  PairingPhraseSchema,
  RoleSchema,
  RoomIdSchema,
  RoomStateSchema,
  SeqSchema,
  UuidSchema,
  parseBoundedJson,
  type DecodeResult,
} from './primitives.js';

export const MAX_SIGNALING_FRAME_BYTES = 64 * 1024;
export const MAX_SDP_LENGTH = 48 * 1024;
export const MAX_CANDIDATE_LENGTH = 4 * 1024;

// --- HTTP API Contracts (/api/v1) ---

export const CreateRoomRequestSchema = z.object({}).strict();
export type CreateRoomRequest = z.infer<typeof CreateRoomRequestSchema>;

export const CreateRoomResponseSchema = z
  .object({
    roomId: RoomIdSchema,
    inviteSecret: InviteSecretSchema,
    expiresAt: IsoTimestampSchema,
    csrf: CsrfTokenSchema,
  })
  .strict();
export type CreateRoomResponse = z.infer<typeof CreateRoomResponseSchema>;

export const RedeemInviteRequestSchema = z
  .object({
    inviteSecret: InviteSecretSchema,
  })
  .strict();
export type RedeemInviteRequest = z.infer<typeof RedeemInviteRequestSchema>;

export const RedeemInviteResponseSchema = z
  .object({
    pendingId: UuidSchema,
    pairingPhrase: PairingPhraseSchema,
    csrf: CsrfTokenSchema,
  })
  .strict();
export type RedeemInviteResponse = z.infer<typeof RedeemInviteResponseSchema>;

export const RoomStateResponseSchema = z
  .object({
    role: RoleSchema,
    state: RoomStateSchema,
    expiresAt: IsoTimestampSchema,
    epoch: EpochSchema,
    csrf: CsrfTokenSchema,
    pendingId: UuidSchema.optional(),
    pendingPhrase: PairingPhraseSchema.optional(),
  })
  .strict();
export type RoomStateResponse = z.infer<typeof RoomStateResponseSchema>;

export const DecisionRequestSchema = z
  .object({
    pendingId: UuidSchema,
    approve: z.boolean(),
  })
  .strict();
export type DecisionRequest = z.infer<typeof DecisionRequestSchema>;

export const DecisionResponseSchema = z
  .object({
    state: RoomStateSchema,
    epoch: EpochSchema,
  })
  .strict();
export type DecisionResponse = z.infer<typeof DecisionResponseSchema>;

export const RotateInviteResponseSchema = z
  .object({
    inviteSecret: InviteSecretSchema,
    expiresAt: IsoTimestampSchema,
  })
  .strict();
export type RotateInviteResponse = z.infer<typeof RotateInviteResponseSchema>;

export const IceServerSchema = z
  .object({
    urls: z.union([z.string().min(1).max(512), z.array(z.string().min(1).max(512)).min(1).max(8)]),
    username: z.string().min(1).max(256).optional(),
    credential: z.string().min(1).max(256).optional(),
  })
  .strict();
export type IceServer = z.infer<typeof IceServerSchema>;

export const TurnResponseSchema = z
  .object({
    iceServers: z.array(IceServerSchema).min(1).max(8),
    expiresAt: IsoTimestampSchema,
  })
  .strict();
export type TurnResponse = z.infer<typeof TurnResponseSchema>;

export const DeleteRoomResponseSchema = z
  .object({
    state: z.literal('ENDED'),
  })
  .strict();
export type DeleteRoomResponse = z.infer<typeof DeleteRoomResponseSchema>;

// --- WebSocket Signaling Frames ---

const EmptyBodySchema = z.object({}).strict();

const StateSignalBodySchema = z
  .object({
    state: RoomStateSchema,
    expiresAt: IsoTimestampSchema,
    warning5Min: z.boolean().optional(),
  })
  .strict();

const PendingSignalBodySchema = z
  .object({
    pendingId: UuidSchema,
    pairingPhrase: PairingPhraseSchema,
  })
  .strict();

const RejectedSignalBodySchema = z
  .object({
    reason: z.enum(['rejected', 'expired', 'revoked']).optional(),
  })
  .strict();

const EndedSignalBodySchema = z
  .object({
    reason: z.enum(['closed', 'expired', 'grace_expired', 'revoked', 'error']).optional(),
  })
  .strict();

const DescriptionBodySchema = z
  .object({
    type: z.enum(['offer', 'answer']),
    sdp: z.string().min(1).max(MAX_SDP_LENGTH),
    negotiationId: UuidSchema,
  })
  .strict();

const CandidateBodySchema = z
  .object({
    negotiationId: UuidSchema,
    candidate: z.string().max(MAX_CANDIDATE_LENGTH).nullable(),
    sdpMid: z.string().max(128).nullable(),
    sdpMLineIndex: z.number().int().nonnegative().max(64).nullable(),
    usernameFragment: z.string().max(256).nullable(),
  })
  .strict();

const EnvelopeBase = {
  v: z.literal(PROTOCOL_VERSION),
  epoch: EpochSchema,
  seq: SeqSchema,
};

export const SignalingFrameSchema = z.discriminatedUnion('kind', [
  z.object({ ...EnvelopeBase, kind: z.literal('state'), body: StateSignalBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('pending'), body: PendingSignalBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('approved'), body: EmptyBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('rejected'), body: RejectedSignalBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('peer-away'), body: EmptyBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('reset'), body: EmptyBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('ended'), body: EndedSignalBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('ping'), body: EmptyBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('pong'), body: EmptyBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('description'), body: DescriptionBodySchema }).strict(),
  z.object({ ...EnvelopeBase, kind: z.literal('candidate'), body: CandidateBodySchema }).strict(),
]);

export type SignalingFrame = z.infer<typeof SignalingFrameSchema>;
export type SignalingFrameKind = SignalingFrame['kind'];

export function isMediaSignalingKind(kind: SignalingFrameKind): boolean {
  return kind === 'description' || kind === 'candidate';
}

/**
 * Bounded signaling frame decoder. Never returns or echoes raw SDP/ICE text on error.
 */
export function decodeSignalingFrame(raw: string | Uint8Array): DecodeResult<SignalingFrame> {
  const parsed = parseBoundedJson(raw, MAX_SIGNALING_FRAME_BYTES);
  if (!parsed.ok) return parsed;

  if (
    typeof parsed.value === 'object' &&
    parsed.value !== null &&
    'v' in parsed.value &&
    (parsed.value as { v: unknown }).v !== PROTOCOL_VERSION
  ) {
    return { ok: false, code: 'UNSUPPORTED_VERSION' };
  }

  const result = SignalingFrameSchema.safeParse(parsed.value);
  if (!result.success) {
    return { ok: false, code: 'INVALID_PAYLOAD' };
  }
  return { ok: true, value: result.data };
}
