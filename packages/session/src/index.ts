/**
 * @handover/session
 * Pure, framework-independent session state model and reducer following docs/spec/08-client.md.
 * Tracks room, local media, peer connection, reference, and tracking independently —
 * never collapsing them into a single `isConnected` boolean.
 */

export const ROOM_STATES = [
  'NEW',
  'WAITING',
  'PENDING',
  'APPROVED',
  'CONNECTING',
  'LIVE',
  'ENDED',
] as const;

export type RoomState = (typeof ROOM_STATES)[number];

export const TRACKING_STATUSES = [
  'acquiring',
  'locked',
  'lost',
  'paused',
  'unavailable',
] as const;

export type TrackingStatus = (typeof TRACKING_STATUSES)[number];

export type SessionRole = 'learner' | 'helper' | 'pending' | null;
export type MediaState = 'idle' | 'requesting' | 'active' | 'denied' | 'error' | 'paused';
export type PeerConnState =
  | 'new'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'failed'
  | 'closed';

export interface HandoverSessionState {
  readonly room: {
    readonly roomId: string | null;
    readonly role: SessionRole;
    readonly state: RoomState;
    readonly epoch: number;
    readonly expiresAt: string | null;
    readonly pendingId: string | null;
    readonly pendingPhrase: string | null;
    readonly warning5Min: boolean;
  };
  readonly media: {
    readonly video: MediaState;
    readonly audio: MediaState;
    readonly paused: boolean;
  };
  readonly peer: {
    readonly connectionState: PeerConnState;
    readonly channelOpen: boolean;
    readonly firstVideoFrame: boolean;
    readonly peerAway: boolean;
    readonly relayAvailable: boolean | null;
  };
  readonly reference: {
    readonly refId: string | null;
    readonly rev: number;
    readonly ready: boolean;
  };
  readonly tracking: TrackingStatus;
  readonly lastError: string | null;
}

export type SessionEvent =
  | {
      readonly type: 'room.updated';
      readonly roomId?: string | null;
      readonly role?: SessionRole;
      readonly state: RoomState;
      readonly epoch: number;
      readonly expiresAt?: string | null;
      readonly warning5Min?: boolean;
    }
  | {
      readonly type: 'room.pending';
      readonly pendingId: string;
      readonly pairingPhrase: string;
      readonly epoch: number;
    }
  | { readonly type: 'room.reset'; readonly epoch: number }
  | { readonly type: 'room.ended' }
  | { readonly type: 'media.video'; readonly state: MediaState }
  | { readonly type: 'media.audio'; readonly state: MediaState }
  | { readonly type: 'media.paused'; readonly paused: boolean }
  | { readonly type: 'peer.connection'; readonly state: PeerConnState }
  | { readonly type: 'peer.channel'; readonly open: boolean }
  | { readonly type: 'peer.firstFrame'; readonly received: boolean }
  | { readonly type: 'peer.away'; readonly away: boolean }
  | { readonly type: 'peer.relay'; readonly available: boolean }
  | { readonly type: 'ref.set'; readonly refId: string; readonly ready: boolean }
  | { readonly type: 'ref.rev'; readonly rev: number }
  | { readonly type: 'ref.clear' }
  | { readonly type: 'tracking.status'; readonly status: TrackingStatus }
  | { readonly type: 'error'; readonly message: string | null };

export function createInitialSessionState(): HandoverSessionState {
  return {
    room: {
      roomId: null,
      role: null,
      state: 'NEW',
      epoch: 0,
      expiresAt: null,
      pendingId: null,
      pendingPhrase: null,
      warning5Min: false,
    },
    media: {
      video: 'idle',
      audio: 'idle',
      paused: false,
    },
    peer: {
      connectionState: 'new',
      channelOpen: false,
      firstVideoFrame: false,
      peerAway: false,
      relayAvailable: null,
    },
    reference: {
      refId: null,
      rev: 0,
      ready: false,
    },
    tracking: 'unavailable',
    lastError: null,
  };
}

export function sessionReducer(
  prev: HandoverSessionState,
  event: SessionEvent,
): HandoverSessionState {
  switch (event.type) {
    case 'room.updated': {
      const clearPending = event.state !== 'PENDING';
      return {
        ...prev,
        room: {
          ...prev.room,
          ...(event.roomId !== undefined ? { roomId: event.roomId } : {}),
          ...(event.role !== undefined ? { role: event.role } : {}),
          state: event.state,
          epoch: event.epoch,
          ...(event.expiresAt !== undefined ? { expiresAt: event.expiresAt } : {}),
          ...(event.warning5Min !== undefined ? { warning5Min: event.warning5Min } : {}),
          ...(clearPending ? { pendingId: null, pendingPhrase: null } : {}),
        },
        ...(event.state === 'ENDED'
          ? {
              peer: { ...prev.peer, connectionState: 'closed', channelOpen: false, firstVideoFrame: false },
              reference: { refId: null, rev: 0, ready: false },
              tracking: 'unavailable',
            }
          : {}),
      };
    }

    case 'room.pending':
      return {
        ...prev,
        room: {
          ...prev.room,
          state: 'PENDING',
          epoch: event.epoch,
          pendingId: event.pendingId,
          pendingPhrase: event.pairingPhrase,
        },
      };

    case 'room.reset':
      return {
        ...prev,
        room: {
          ...prev.room,
          epoch: event.epoch,
        },
        peer: {
          ...prev.peer,
          connectionState: 'new',
          channelOpen: false,
          firstVideoFrame: false,
          peerAway: false,
        },
        // Fail closed on reconnect: hide overlays and clear unconfirmed reference state.
        reference: { refId: null, rev: 0, ready: false },
        tracking: 'unavailable',
      };

    case 'room.ended':
      return {
        ...prev,
        room: {
          ...prev.room,
          state: 'ENDED',
          pendingId: null,
          pendingPhrase: null,
        },
        media: {
          ...prev.media,
          video: 'idle',
          audio: 'idle',
          paused: true,
        },
        peer: {
          ...prev.peer,
          connectionState: 'closed',
          channelOpen: false,
          firstVideoFrame: false,
        },
        reference: { refId: null, rev: 0, ready: false },
        tracking: 'unavailable',
      };

    case 'media.video':
      return {
        ...prev,
        media: { ...prev.media, video: event.state },
        ...(event.state !== 'active' ? { tracking: 'paused' } : {}),
      };

    case 'media.audio':
      return {
        ...prev,
        media: { ...prev.media, audio: event.state },
      };

    case 'media.paused':
      return {
        ...prev,
        media: {
          ...prev.media,
          paused: event.paused,
          video: event.paused ? 'paused' : prev.media.video,
        },
        tracking: event.paused ? 'paused' : prev.tracking,
      };

    case 'peer.connection':
      return {
        ...prev,
        peer: {
          ...prev.peer,
          connectionState: event.state,
          ...(event.state !== 'connected' ? { firstVideoFrame: false } : {}),
        },
        ...(event.state === 'disconnected' || event.state === 'failed' || event.state === 'closed'
          ? { tracking: 'lost' }
          : {}),
      };

    case 'peer.channel':
      return {
        ...prev,
        peer: { ...prev.peer, channelOpen: event.open },
      };

    case 'peer.firstFrame':
      return {
        ...prev,
        peer: { ...prev.peer, firstVideoFrame: event.received },
      };

    case 'peer.away':
      return {
        ...prev,
        peer: { ...prev.peer, peerAway: event.away },
        ...(event.away ? { tracking: 'lost' } : {}),
      };

    case 'peer.relay':
      return {
        ...prev,
        peer: { ...prev.peer, relayAvailable: event.available },
      };

    case 'ref.set':
      return {
        ...prev,
        reference: { refId: event.refId, rev: 0, ready: event.ready },
        tracking: event.ready ? 'acquiring' : 'unavailable',
      };

    case 'ref.rev':
      return {
        ...prev,
        reference: { ...prev.reference, rev: event.rev },
      };

    case 'ref.clear':
      return {
        ...prev,
        reference: { refId: null, rev: 0, ready: false },
        tracking: 'unavailable',
      };

    case 'tracking.status':
      return {
        ...prev,
        tracking: event.status,
      };

    case 'error':
      return {
        ...prev,
        lastError: event.message,
      };
  }
}

/**
 * Per docs/spec/05-media.md: call LIVE only after approved room, connected PC,
 * open guidance.v1 channel, and first decoded learner video frame.
 */
export function isSessionLive(state: HandoverSessionState): boolean {
  const approvedRoom =
    state.room.state === 'APPROVED' ||
    state.room.state === 'CONNECTING' ||
    state.room.state === 'LIVE';
  return (
    approvedRoom &&
    state.peer.connectionState === 'connected' &&
    state.peer.channelOpen &&
    state.peer.firstVideoFrame &&
    !state.peer.peerAway
  );
}

/**
 * Fail-closed overlay guard: hide arrows unless live, unpaused, reference ready, and tracking locked.
 */
export function shouldHideOverlay(state: HandoverSessionState): boolean {
  return (
    !isSessionLive(state) ||
    state.media.paused ||
    !state.reference.ready ||
    state.tracking !== 'locked'
  );
}
