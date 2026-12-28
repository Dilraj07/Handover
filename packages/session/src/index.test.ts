import { describe, expect, it } from 'vitest';
import {
  createInitialSessionState,
  isSessionLive,
  sessionReducer,
  shouldHideOverlay,
} from './index.js';

describe('session state machine', () => {
  it('only reports LIVE when room approved, PC connected, channel open, and first frame arrived', () => {
    let s = createInitialSessionState();
    expect(isSessionLive(s)).toBe(false);

    s = sessionReducer(s, { type: 'room.updated', roomId: 'r1', role: 'helper', state: 'APPROVED', epoch: 2 });
    expect(isSessionLive(s)).toBe(false);

    s = sessionReducer(s, { type: 'peer.connection', state: 'connected' });
    expect(isSessionLive(s)).toBe(false);

    s = sessionReducer(s, { type: 'peer.channel', open: true });
    expect(isSessionLive(s)).toBe(false);

    s = sessionReducer(s, { type: 'peer.firstFrame', received: true });
    expect(isSessionLive(s)).toBe(true);
    // Overlay still hidden until reference ready and tracking locked
    expect(shouldHideOverlay(s)).toBe(true);

    s = sessionReducer(s, { type: 'ref.set', refId: 'ref-1', ready: true });
    s = sessionReducer(s, { type: 'tracking.status', status: 'locked' });
    expect(shouldHideOverlay(s)).toBe(false);
  });

  it('fails closed on disconnect, pause, reset, and end', () => {
    let s = createInitialSessionState();
    s = sessionReducer(s, { type: 'room.updated', roomId: 'r1', role: 'learner', state: 'APPROVED', epoch: 2 });
    s = sessionReducer(s, { type: 'peer.connection', state: 'connected' });
    s = sessionReducer(s, { type: 'peer.channel', open: true });
    s = sessionReducer(s, { type: 'peer.firstFrame', received: true });
    s = sessionReducer(s, { type: 'ref.set', refId: 'ref-1', ready: true });
    s = sessionReducer(s, { type: 'tracking.status', status: 'locked' });
    expect(shouldHideOverlay(s)).toBe(false);

    const paused = sessionReducer(s, { type: 'media.paused', paused: true });
    expect(shouldHideOverlay(paused)).toBe(true);

    const reset = sessionReducer(s, { type: 'room.reset', epoch: 3 });
    expect(reset.room.epoch).toBe(3);
    expect(reset.peer.channelOpen).toBe(false);
    expect(reset.reference.refId).toBeNull();
    expect(shouldHideOverlay(reset)).toBe(true);

    const ended = sessionReducer(s, { type: 'room.ended' });
    expect(ended.room.state).toBe('ENDED');
    expect(ended.peer.connectionState).toBe('closed');
    expect(shouldHideOverlay(ended)).toBe(true);
  });
});
