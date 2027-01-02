import { describe, expect, it } from 'vitest';
import {
  MAX_CONTROL_JSON_BYTES,
  MAX_MARKS,
  decodeControlMessage,
  isAllowedControlSender,
} from './protocol.js';

const REF_ID = 'd2ceac9a-468f-4d1c-a2da-729bce7ae7f6';
const ACTION_ID = '1013a188-8b1b-473f-9c4e-1fe126403e54';
const DIGEST = 'a'.repeat(64);
const CORNERS = [
  [0.1, 0.1],
  [0.9, 0.1],
  [0.9, 0.9],
  [0.1, 0.9],
] as const;

describe('peer control protocol v1', () => {
  it('accepts the golden draw.put example from docs/spec/06-protocol.md', () => {
    const raw =
      '{"v":1,"kind":"draw.put","epoch":3,"seq":7,"body":{"refId":"d2ceac9a-468f-4d1c-a2da-729bce7ae7f6","actionId":"1013a188-8b1b-473f-9c4e-1fe126403e54","baseRev":0,"tail":[0.31,0.42],"tip":[0.58,0.67]}}';
    const res = decodeControlMessage(raw);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.kind).toBe('draw.put');
      expect(res.value.epoch).toBe(3);
      expect(res.value.seq).toBe(7);
    }
  });

  it('validates ref.begin parts math and rejects mismatch or oversized images', () => {
    const okMsg = JSON.stringify({
      v: 1,
      kind: 'ref.begin',
      epoch: 1,
      seq: 2,
      body: {
        refId: REF_ID,
        width: 1280,
        height: 720,
        mime: 'image/jpeg',
        bytes: 10_000,
        chunkSize: 4_096,
        parts: 3,
        sha256: DIGEST,
        corners: CORNERS,
      },
    });
    expect(decodeControlMessage(okMsg).ok).toBe(true);

    const wrongParts = JSON.stringify({
      v: 1,
      kind: 'ref.begin',
      epoch: 1,
      seq: 2,
      body: {
        refId: REF_ID,
        width: 1280,
        height: 720,
        mime: 'image/jpeg',
        bytes: 10_000,
        chunkSize: 4_096,
        parts: 2,
        sha256: DIGEST,
        corners: CORNERS,
      },
    });
    expect(decodeControlMessage(wrongParts)).toEqual({ ok: false, code: 'INVALID_PAYLOAD' });

    const tooWide = JSON.stringify({
      v: 1,
      kind: 'ref.begin',
      epoch: 1,
      seq: 2,
      body: {
        refId: REF_ID,
        width: 1281,
        height: 720,
        mime: 'image/jpeg',
        bytes: 10_000,
        chunkSize: 4_096,
        parts: 3,
        sha256: DIGEST,
        corners: CORNERS,
      },
    });
    expect(decodeControlMessage(tooWide)).toEqual({ ok: false, code: 'INVALID_PAYLOAD' });
  });

  it('enforces allowed sender roles per message kind', () => {
    expect(isAllowedControlSender('draw.put', 'helper')).toBe(true);
    expect(isAllowedControlSender('draw.put', 'learner')).toBe(false);
    expect(isAllowedControlSender('ref.begin', 'learner')).toBe(true);
    expect(isAllowedControlSender('ref.begin', 'helper')).toBe(false);
    expect(isAllowedControlSender('hello', 'learner')).toBe(true);
    expect(isAllowedControlSender('hello', 'helper')).toBe(true);
  });

  it('accepts bounded mark snapshots and rejects an oversized list or an unsupported color', () => {
    const mark = { kind: 'circle', color: 'teal', tip: [0.5, 0.5] };
    const snapshot = { refId: REF_ID, rev: 1, tracking: 'locked', lastActionId: ACTION_ID };
    const decode = (marks: unknown[]) => decodeControlMessage(JSON.stringify({
      v: 1, kind: 'marks.state', epoch: 1, seq: 1, body: { ...snapshot, marks },
    }));
    expect(decode(Array.from({ length: MAX_MARKS }, () => mark)).ok).toBe(true);
    expect(decode(Array.from({ length: MAX_MARKS + 1 }, () => mark)).ok).toBe(false);
    expect(decode([{ ...mark, color: 'chartreuse' }]).ok).toBe(false);
    expect(isAllowedControlSender('marks.add', 'learner')).toBe(false);
    expect(isAllowedControlSender('marks.state', 'helper')).toBe(false);
  });

  it('rejects oversized control JSON, wrong version, zero-length arrow, and seq 0', () => {
    expect(decodeControlMessage(' '.repeat(MAX_CONTROL_JSON_BYTES + 1))).toEqual({
      ok: false,
      code: 'PAYLOAD_TOO_LARGE',
    });

    expect(
      decodeControlMessage(JSON.stringify({ v: 99, kind: 'ref.end', epoch: 1, seq: 1, body: { refId: REF_ID } })),
    ).toEqual({ ok: false, code: 'UNSUPPORTED_VERSION' });

    expect(
      decodeControlMessage(
        JSON.stringify({
          v: 1,
          kind: 'draw.put',
          epoch: 1,
          seq: 1,
          body: { refId: REF_ID, actionId: ACTION_ID, baseRev: 0, tail: [0.5, 0.5], tip: [0.5, 0.5] },
        }),
      ),
    ).toEqual({ ok: false, code: 'INVALID_PAYLOAD' });

    expect(
      decodeControlMessage(JSON.stringify({ v: 1, kind: 'ref.end', epoch: 1, seq: 0, body: { refId: REF_ID } })),
    ).toEqual({ ok: false, code: 'INVALID_PAYLOAD' });
  });
});
