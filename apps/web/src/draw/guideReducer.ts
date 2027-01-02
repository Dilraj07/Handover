import { MAX_MARKS, type Arrow, type Corners, type GuidanceMark, type TrackingStatus } from '@handover/contracts';
import { isPointInPolygon } from '@handover/geometry';

export const MAX_RECENT_ACTION_IDS = 128;

export type GuideNackReason =
  | 'INVALID_MESSAGE'
  | 'WRONG_ROLE'
  | 'STALE_EPOCH'
  | 'UNKNOWN_REF'
  | 'REF_NOT_READY'
  | 'STALE_REV'
  | 'OUT_OF_BOUNDS'
  | 'BUSY';

export interface GuideState {
  readonly epoch: number;
  readonly refId: string | null;
  readonly corners: Corners | null;
  readonly refReady: boolean;
  readonly rev: number;
  readonly arrow: Arrow | null;
  readonly marks: readonly GuidanceMark[];
  readonly tracking: TrackingStatus;
  readonly lastActionId: string | null;
  readonly recentActionIds: readonly string[];
  readonly pendingAckActionId: string | null;
  readonly pendingAckSinceMs: number | null;
}

export interface GuideStateSnapshot {
  readonly refId: string;
  readonly rev: number;
  readonly arrow: Arrow | null;
  readonly tracking: TrackingStatus;
  readonly lastActionId: string | null;
}

export type GuideMutationResult =
  | { readonly ok: true; readonly state: GuideState; readonly duplicate: boolean; readonly snapshot: GuideStateSnapshot }
  | { readonly ok: false; readonly state: GuideState; readonly reason: GuideNackReason; readonly currentRev?: number };

export function createInitialGuideState(epoch = 0): GuideState {
  return {
    epoch,
    refId: null,
    corners: null,
    refReady: false,
    rev: 0,
    arrow: null,
    marks: [],
    tracking: 'unavailable',
    lastActionId: null,
    recentActionIds: [],
    pendingAckActionId: null,
    pendingAckSinceMs: null,
  };
}

export function setActiveReference(
  state: GuideState,
  input: { epoch: number; refId: string; corners: Corners; ready: boolean },
): GuideState {
  return {
    ...state,
    epoch: input.epoch,
    refId: input.refId,
    corners: input.corners,
    refReady: input.ready,
    rev: 0,
    arrow: null,
    marks: [],
    tracking: input.ready ? 'acquiring' : 'unavailable',
    lastActionId: null,
    recentActionIds: [],
    pendingAckActionId: null,
    pendingAckSinceMs: null,
  };
}

export function markReferenceReady(state: GuideState, refId: string): GuideState {
  if (state.refId !== refId) return state;
  return { ...state, refReady: true, tracking: 'acquiring' };
}

export function isArrowInsideCorners(arrow: Arrow, corners: Corners): boolean {
  const poly = corners.map(([x, y]) => ({ x, y }));
  return (
    isPointInPolygon({ x: arrow.tail[0], y: arrow.tail[1] }, poly) &&
    isPointInPolygon({ x: arrow.tip[0], y: arrow.tip[1] }, poly)
  );
}

function recordActionId(prev: readonly string[], actionId: string): readonly string[] {
  const next = [...prev, actionId];
  return next.length > MAX_RECENT_ACTION_IDS
    ? next.slice(next.length - MAX_RECENT_ACTION_IDS)
    : next;
}

function buildSnapshot(state: GuideState): GuideStateSnapshot {
  return {
    refId: state.refId ?? '',
    rev: state.rev,
    arrow: state.arrow,
    tracking: state.tracking,
    lastActionId: state.lastActionId,
  };
}

/**
 * Learner-owned atomic `draw.put` handler (docs/spec/06-protocol.md):
 * Validates role, epoch, active reference readiness, actionId deduplication (last 128),
 * baseRev match, non-zero arrow length, and both endpoints inside the selected polygon.
 */
export function applyDrawPut(
  state: GuideState,
  input: {
    sender: 'learner' | 'helper';
    epoch: number;
    refId: string;
    actionId: string;
    baseRev: number;
    arrow: Arrow;
  },
): GuideMutationResult {
  if (input.sender !== 'helper') {
    return { ok: false, state, reason: 'WRONG_ROLE', currentRev: state.rev };
  }
  if (input.epoch !== state.epoch) {
    return { ok: false, state, reason: 'STALE_EPOCH', currentRev: state.rev };
  }
  if (!state.refId || input.refId !== state.refId || !state.corners) {
    return { ok: false, state, reason: 'UNKNOWN_REF', currentRev: state.rev };
  }
  if (!state.refReady) {
    return { ok: false, state, reason: 'REF_NOT_READY', currentRev: state.rev };
  }
  // Idempotent duplicate inside recent 128 action window -> return current state, no second write.
  if (state.recentActionIds.includes(input.actionId)) {
    return { ok: true, state, duplicate: true, snapshot: buildSnapshot(state) };
  }
  if (input.baseRev !== state.rev) {
    return { ok: false, state, reason: 'STALE_REV', currentRev: state.rev };
  }
  const dx = input.arrow.tip[0] - input.arrow.tail[0];
  const dy = input.arrow.tip[1] - input.arrow.tail[1];
  if (dx * dx + dy * dy === 0) {
    return { ok: false, state, reason: 'INVALID_MESSAGE', currentRev: state.rev };
  }
  if (!isArrowInsideCorners(input.arrow, state.corners)) {
    return { ok: false, state, reason: 'OUT_OF_BOUNDS', currentRev: state.rev };
  }

  const next: GuideState = {
    ...state,
    rev: state.rev + 1,
    arrow: input.arrow,
    marks: [],
    lastActionId: input.actionId,
    recentActionIds: recordActionId(state.recentActionIds, input.actionId),
  };
  return { ok: true, state: next, duplicate: false, snapshot: buildSnapshot(next) };
}

/**
 * Learner-owned atomic `draw.clear` handler.
 */
export function applyDrawClear(
  state: GuideState,
  input: {
    sender: 'learner' | 'helper';
    epoch: number;
    refId: string;
    actionId: string;
    baseRev: number;
  },
): GuideMutationResult {
  if (input.sender !== 'helper') {
    return { ok: false, state, reason: 'WRONG_ROLE', currentRev: state.rev };
  }
  if (input.epoch !== state.epoch) {
    return { ok: false, state, reason: 'STALE_EPOCH', currentRev: state.rev };
  }
  if (!state.refId || input.refId !== state.refId) {
    return { ok: false, state, reason: 'UNKNOWN_REF', currentRev: state.rev };
  }
  if (state.recentActionIds.includes(input.actionId)) {
    return { ok: true, state, duplicate: true, snapshot: buildSnapshot(state) };
  }
  if (input.baseRev !== state.rev) {
    return { ok: false, state, reason: 'STALE_REV', currentRev: state.rev };
  }

  const next: GuideState = {
    ...state,
    rev: state.rev + 1,
    arrow: null,
    marks: [],
    lastActionId: input.actionId,
    recentActionIds: recordActionId(state.recentActionIds, input.actionId),
  };
  return { ok: true, state: next, duplicate: false, snapshot: buildSnapshot(next) };
}

export function applyMarksChange(
  state: GuideState,
  input: Parameters<typeof applyDrawClear>[1],
  mark: GuidanceMark | null,
): GuideMutationResult {
  const validated = applyDrawClear(state, input);
  if (!validated.ok || validated.duplicate) return validated;
  if (!state.refReady || !state.corners) return { ok: false, state, reason: 'REF_NOT_READY', currentRev: state.rev };
  if (mark) {
    const points = mark.kind === 'arrow' ? [mark.tail, mark.tip] : [mark.tip];
    const polygon = state.corners.map(([x, y]) => ({ x, y }));
    if (points.some(([x, y]) => !isPointInPolygon({ x, y }, polygon))) {
      return { ok: false, state, reason: 'OUT_OF_BOUNDS', currentRev: state.rev };
    }
    if (mark.kind === 'arrow' && mark.tail[0] === mark.tip[0] && mark.tail[1] === mark.tip[1]) {
      return { ok: false, state, reason: 'INVALID_MESSAGE', currentRev: state.rev };
    }
    if (state.marks.length >= MAX_MARKS) return { ok: false, state, reason: 'BUSY', currentRev: state.rev };
  }
  return { ...validated, state: { ...validated.state, marks: mark ? [...state.marks, mark] : state.marks.slice(0, -1) } };
}

/**
 * Immediate local clear (never blocked by remote state or backpressure).
 */
export function applyLocalClear(state: GuideState): GuideState {
  if (!state.refId) return state;
  return {
    ...state,
    rev: state.rev + 1,
    arrow: null,
    marks: [],
    lastActionId: null,
  };
}

/**
 * Helper-side acknowledgement tracking: returns whether ack has timed out (> 2000 ms).
 * Timeout triggers `sync`, never marks success.
 */
export function isAckOverdue(state: GuideState, nowMs: number, timeoutMs = 2000): boolean {
  return state.pendingAckActionId !== null && state.pendingAckSinceMs !== null && nowMs - state.pendingAckSinceMs >= timeoutMs;
}
