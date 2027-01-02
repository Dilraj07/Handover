import { describe, expect, it } from 'vitest';
import {
  applyDrawClear,
  applyDrawPut,
  applyLocalClear,
  applyMarksChange,
  createInitialGuideState,
  isAckOverdue,
  markReferenceReady,
  setActiveReference,
} from './guideReducer.js';

const REF_ID = 'd2ceac9a-468f-4d1c-a2da-729bce7ae7f6';
const CORNERS = [
  [0.2, 0.2],
  [0.8, 0.2],
  [0.8, 0.8],
  [0.2, 0.8],
] as [
  [number, number],
  [number, number],
  [number, number],
  [number, number],
];

describe('guideReducer revision ownership (C04)', () => {
  it('enforces role, epoch, readiness, polygon bounds, and monotonic revision', () => {
    let s = createInitialGuideState(3);
    s = setActiveReference(s, { epoch: 3, refId: REF_ID, corners: CORNERS, ready: false });

    const validArrow = { tail: [0.3, 0.3] as [number, number], tip: [0.6, 0.6] as [number, number] };

    // Before refReady
    expect(
      applyDrawPut(s, { sender: 'helper', epoch: 3, refId: REF_ID, actionId: 'a1', baseRev: 0, arrow: validArrow }),
    ).toMatchObject({ ok: false, reason: 'REF_NOT_READY' });

    s = markReferenceReady(s, REF_ID);

    // Wrong role
    expect(
      applyDrawPut(s, { sender: 'learner', epoch: 3, refId: REF_ID, actionId: 'a1', baseRev: 0, arrow: validArrow }),
    ).toMatchObject({ ok: false, reason: 'WRONG_ROLE' });

    // Stale epoch
    expect(
      applyDrawPut(s, { sender: 'helper', epoch: 2, refId: REF_ID, actionId: 'a1', baseRev: 0, arrow: validArrow }),
    ).toMatchObject({ ok: false, reason: 'STALE_EPOCH' });

    // Out-of-bounds tip outside quad
    expect(
      applyDrawPut(s, {
        sender: 'helper',
        epoch: 3,
        refId: REF_ID,
        actionId: 'a1',
        baseRev: 0,
        arrow: { tail: [0.3, 0.3], tip: [0.95, 0.95] },
      }),
    ).toMatchObject({ ok: false, reason: 'OUT_OF_BOUNDS' });

    // Valid commit advances rev 0 -> 1
    const first = applyDrawPut(s, {
      sender: 'helper',
      epoch: 3,
      refId: REF_ID,
      actionId: 'a1',
      baseRev: 0,
      arrow: validArrow,
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.duplicate).toBe(false);
    expect(first.state.rev).toBe(1);

    // Replayed actionId returns current state with NO second write
    const replay = applyDrawPut(first.state, {
      sender: 'helper',
      epoch: 3,
      refId: REF_ID,
      actionId: 'a1',
      baseRev: 0,
      arrow: validArrow,
    });
    expect(replay.ok).toBe(true);
    if (!replay.ok) return;
    expect(replay.duplicate).toBe(true);
    expect(replay.state.rev).toBe(1);

    // Local clear advances rev 1 -> 2; stale put with baseRev=1 is rejected
    const cleared = applyLocalClear(first.state);
    expect(cleared.rev).toBe(2);
    expect(cleared.arrow).toBeNull();
    expect(
      applyDrawPut(cleared, {
        sender: 'helper',
        epoch: 3,
        refId: REF_ID,
        actionId: 'a2',
        baseRev: 1,
        arrow: validArrow,
      }),
    ).toMatchObject({ ok: false, reason: 'STALE_REV', currentRev: 2 });

    // Remote draw.clear advances rev 2 -> 3
    const remoteClear = applyDrawClear(cleared, {
      sender: 'helper',
      epoch: 3,
      refId: REF_ID,
      actionId: 'a3',
      baseRev: 2,
    });
    expect(remoteClear.ok).toBe(true);
    if (remoteClear.ok) {
      expect(remoteClear.state.rev).toBe(3);
    }
  });

  it('flags overdue acknowledgement after 2 seconds', () => {
    const s = { ...createInitialGuideState(1), pendingAckActionId: 'a9', pendingAckSinceMs: 1000 };
    expect(isAckOverdue(s, 2999)).toBe(false);
    expect(isAckOverdue(s, 3000)).toBe(true);
  });

  it('keeps multiple bounded marks and rejects an out-of-panel or stale edit', () => {
    const state = setActiveReference(createInitialGuideState(3), { epoch: 3, refId: REF_ID, corners: CORNERS, ready: true });
    const action = { sender: 'helper', epoch: 3, refId: REF_ID, actionId: 'mark1', baseRev: 0 } as const;
    const first = applyMarksChange(state, action, { kind: 'circle', color: 'yellow', tip: [0.5, 0.5] });
    if (!first.ok) throw new Error(first.reason);
    expect(applyMarksChange(first.state, { ...action, actionId: 'mark2' }, null)).toMatchObject({ ok: false, reason: 'STALE_REV' });
    expect(applyMarksChange(first.state, { ...action, actionId: 'mark2', baseRev: 1 }, { kind: 'pin', color: 'teal', tip: [0.9, 0.5] })).toMatchObject({ ok: false, reason: 'OUT_OF_BOUNDS' });
    const second = applyMarksChange(first.state, { ...action, actionId: 'mark2', baseRev: 1 }, { kind: 'pin', color: 'teal', tip: [0.7, 0.5] });
    expect(second.state.marks.map((mark) => mark.kind)).toEqual(['circle', 'pin']);
    const full = { ...second.state, marks: Array.from({ length: 12 }, () => ({ kind: 'pin', color: 'teal', tip: [0.7, 0.5] } as const)) };
    expect(applyMarksChange(full, { ...action, actionId: 'mark3', baseRev: 2 }, { kind: 'pin', color: 'teal', tip: [0.7, 0.5] })).toMatchObject({ ok: false, reason: 'BUSY' });
  });
});
