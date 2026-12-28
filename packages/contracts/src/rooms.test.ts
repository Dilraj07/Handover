import { describe, expect, it } from 'vitest';
import {
  CreateRoomRequestSchema,
  CreateRoomResponseSchema,
  MAX_SIGNALING_FRAME_BYTES,
  RoomStateResponseSchema,
  decodeSignalingFrame,
  isMediaSignalingKind,
} from './rooms.js';

const NEGOTIATION_ID = '1013a188-8b1b-473f-9c4e-1fe126403e54';

describe('room HTTP contracts', () => {
  it('enforces empty strict create request and valid response', () => {
    expect(CreateRoomRequestSchema.safeParse({}).success).toBe(true);
    expect(CreateRoomRequestSchema.safeParse({ role: 'helper' }).success).toBe(false);

    expect(
      CreateRoomResponseSchema.safeParse({
        roomId: '0123456789abcdef0123456789abcdef',
        inviteSecret: 'a'.repeat(43),
        expiresAt: '2026-12-28T17:00:00Z',
        csrf: 'csrf_token_12345678',
      }).success,
    ).toBe(true);
  });

  it('never permits inviteSecret in GET room state response', () => {
    expect(
      RoomStateResponseSchema.safeParse({
        role: 'learner',
        state: 'WAITING',
        expiresAt: '2026-12-28T17:00:00Z',
        epoch: 1,
        csrf: 'csrf_token_12345678',
        inviteSecret: 'a'.repeat(43),
      }).success,
    ).toBe(false);
  });
});

describe('signaling frame decoding', () => {
  it('round-trips valid offer description and null end-of-candidates marker', () => {
    const offer = JSON.stringify({
      v: 1,
      kind: 'description',
      epoch: 2,
      seq: 1,
      body: { type: 'offer', sdp: 'v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\n', negotiationId: NEGOTIATION_ID },
    });
    const decodedOffer = decodeSignalingFrame(offer);
    expect(decodedOffer.ok).toBe(true);
    if (decodedOffer.ok) {
      expect(isMediaSignalingKind(decodedOffer.value.kind)).toBe(true);
    }

    const endCand = JSON.stringify({
      v: 1,
      kind: 'candidate',
      epoch: 2,
      seq: 2,
      body: {
        negotiationId: NEGOTIATION_ID,
        candidate: null,
        sdpMid: null,
        sdpMLineIndex: null,
        usernameFragment: null,
      },
    });
    expect(decodeSignalingFrame(endCand).ok).toBe(true);
  });

  it('rejects oversized frames, unsupported version, unknown keys, and never leaks SDP', () => {
    const huge = 'x'.repeat(MAX_SIGNALING_FRAME_BYTES + 1);
    expect(decodeSignalingFrame(huge)).toEqual({ ok: false, code: 'PAYLOAD_TOO_LARGE' });

    const wrongVersion = JSON.stringify({ v: 2, kind: 'ping', epoch: 1, seq: 1, body: {} });
    expect(decodeSignalingFrame(wrongVersion)).toEqual({ ok: false, code: 'UNSUPPORTED_VERSION' });

    const invalidMedia = JSON.stringify({
      v: 1,
      kind: 'description',
      epoch: 1,
      seq: 1,
      body: { type: 'offer', sdp: 'SECRET_SDP_DATA', negotiationId: 'not-a-uuid' },
    });
    const res = decodeSignalingFrame(invalidMedia);
    expect(res).toEqual({ ok: false, code: 'INVALID_PAYLOAD' });
    expect(JSON.stringify(res)).not.toContain('SECRET_SDP_DATA');

    const extraField = JSON.stringify({
      v: 1,
      kind: 'ping',
      epoch: 1,
      seq: 1,
      sender: 'learner',
      body: {},
    });
    expect(decodeSignalingFrame(extraField)).toEqual({ ok: false, code: 'INVALID_PAYLOAD' });

    // Invalid UTF-8 bytes
    expect(decodeSignalingFrame(new Uint8Array([0xff, 0xfe]))).toEqual({
      ok: false,
      code: 'INVALID_UTF8',
    });
  });
});
