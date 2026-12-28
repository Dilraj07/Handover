import type { ActiveRole, SignalingFrame } from '@handover/contracts';
import {
  createInitialSessionState,
  sessionReducer,
  type HandoverSessionState,
  type SessionEvent,
} from '@handover/session';
import { BrowserCaptureSource } from '../media/capture.js';
import { WebRtcPeerLink } from './peerLink.js';
import { HttpRoomTransport } from './roomClient.js';

export interface SessionControllerOptions {
  readonly baseOrigin?: string;
  onState?(state: HandoverSessionState): void;
  onControlMessage?(data: string): void;
  onBinaryMessage?(data: ArrayBuffer): void;
  onRemoteTrack?(event: RTCTrackEvent): void;
}

/**
 * Single session orchestrator outside React (docs/spec/03-stack.md, 05-media.md, 08-client.md).
 * Owns HttpRoomTransport, BrowserCaptureSource, WebRtcPeerLink, reconnect timers, and
 * idempotent offline-safe teardown.
 */
export class SessionController {
  private state: HandoverSessionState = createInitialSessionState();
  private readonly transport: HttpRoomTransport;
  private readonly capture: BrowserCaptureSource;
  private peer: WebRtcPeerLink | null = null;
  private controllerGeneration = 0;
  private disconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private iceRestartAttempted = false;
  private disposed = false;
  private pendingRemoteDescriptions: Array<{ type: 'offer' | 'answer'; sdp: string; negotiationId: string }> = [];
  private pendingRemoteCandidates: Array<{
    negotiationId: string;
    candidate: string | null;
    sdpMid: string | null;
    sdpMLineIndex: number | null;
    usernameFragment: string | null;
  }> = [];

  constructor(private readonly options: SessionControllerOptions = {}) {
    this.capture = new BrowserCaptureSource();
    this.transport = new HttpRoomTransport(
      {
        onFrame: (frame) => this.handleSignalFrame(frame),
        onSocketClose: () => this.dispatch({ type: 'peer.away', away: true }),
        onProtocolError: (code) => this.dispatch({ type: 'error', message: `Signaling error: ${code}` }),
      },
      options.baseOrigin,
    );
  }

  get currentState(): HandoverSessionState {
    return this.state;
  }

  get currentPeer(): WebRtcPeerLink | null {
    return this.peer;
  }

  get captureSource(): BrowserCaptureSource {
    return this.capture;
  }

  private dispatch(event: SessionEvent): void {
    this.state = sessionReducer(this.state, event);
    this.options.onState?.(this.state);
  }

  async startAsLearner(): Promise<{ roomId: string; inviteSecret: string; expiresAt: string }> {
    const created = await this.transport.createRoom();
    this.dispatch({
      type: 'room.updated',
      roomId: created.roomId,
      role: 'learner',
      state: 'WAITING',
      epoch: 1,
      expiresAt: created.expiresAt,
    });
    await this.transport.start();
    return {
      roomId: created.roomId,
      inviteSecret: created.inviteSecret,
      expiresAt: created.expiresAt,
    };
  }

  async joinAsHelper(
    roomId: string,
    inviteSecret: string,
  ): Promise<{ pendingId: string; pairingPhrase: string }> {
    const redeemed = await this.transport.redeemInvite(roomId, inviteSecret);
    this.dispatch({
      type: 'room.updated',
      roomId,
      role: 'pending',
      state: 'PENDING',
      epoch: this.transport.currentEpoch,
    });
    this.dispatch({
      type: 'room.pending',
      pendingId: redeemed.pendingId,
      pairingPhrase: redeemed.pairingPhrase,
      epoch: this.transport.currentEpoch,
    });
    await this.transport.start();
    return {
      pendingId: redeemed.pendingId,
      pairingPhrase: redeemed.pairingPhrase,
    };
  }

  async decidePending(pendingId: string, approve: boolean): Promise<void> {
    const res = await this.transport.decide(pendingId, approve);
    this.dispatch({
      type: 'room.updated',
      state: res.state,
      epoch: res.epoch,
    });
    if (approve && this.state.room.role === 'learner') {
      await this.startPeer('learner');
    }
  }

  async reconnectSocket(): Promise<void> {
    if (this.disposed) return;
    await this.transport.start();
  }

  private async startPeer(role: ActiveRole): Promise<void> {
    if (this.disposed) return;
    const gen = ++this.controllerGeneration;
    this.clearDisconnectTimer();
    this.iceRestartAttempted = false;

    if (this.peer) {
      this.peer.cleanup();
      this.peer = null;
    }

    const { turn, relayAvailable } = await this.transport.fetchTurn();
    if (this.disposed || gen !== this.controllerGeneration) return;
    this.dispatch({ type: 'peer.relay', available: relayAvailable });

    const iceServers: RTCIceServer[] = turn
      ? turn.iceServers.map((s) => ({
          urls: s.urls,
          ...(s.username ? { username: s.username } : {}),
          ...(s.credential ? { credential: s.credential } : {}),
        }))
      : [];

    const peer = new WebRtcPeerLink({
      role,
      iceServers,
      signal: {
        sendDescription: (msg) => this.transport.sendDescription(msg),
        sendCandidate: (msg) => this.transport.sendCandidate(msg),
      },
      callbacks: {
        onConnectionState: (connState) => {
          if (gen !== this.controllerGeneration || this.disposed) return;
          this.dispatch({ type: 'peer.connection', state: connState });
          if (connState === 'connected') {
            this.clearDisconnectTimer();
            this.iceRestartAttempted = false;
          } else if (connState === 'disconnected') {
            this.scheduleDisconnectRecovery(gen);
          } else if (connState === 'failed' && role === 'learner' && !this.iceRestartAttempted) {
            this.iceRestartAttempted = true;
            void peer.restartIce();
          }
        },
        onChannelOpen: () => {
          if (gen !== this.controllerGeneration || this.disposed) return;
          this.dispatch({ type: 'peer.channel', open: true });
        },
        onChannelClose: () => {
          if (gen !== this.controllerGeneration || this.disposed) return;
          this.dispatch({ type: 'peer.channel', open: false });
        },
        onControlMessage: (data) => {
          if (gen !== this.controllerGeneration || this.disposed) return;
          this.options.onControlMessage?.(data);
        },
        onBinaryMessage: (data) => {
          if (gen !== this.controllerGeneration || this.disposed) return;
          this.options.onBinaryMessage?.(data);
        },
        onRemoteTrack: (ev) => {
          if (gen !== this.controllerGeneration || this.disposed) return;
          this.options.onRemoteTrack?.(ev);
        },
        onError: (reason) => {
          if (gen !== this.controllerGeneration || this.disposed) return;
          this.dispatch({ type: 'error', message: reason });
        },
      },
    });

    this.peer = peer;
    await peer.start();
    if (this.disposed || gen !== this.controllerGeneration) {
      peer.cleanup();
      return;
    }
    if (role === 'learner' && this.capture.currentVideoTrack) {
      await peer.setVideoTrack(this.capture.currentVideoTrack);
    }
    if (this.capture.currentAudioTrack) {
      await peer.setAudioTrack(this.capture.currentAudioTrack);
    }

    // Flush any signaling messages that arrived while fetchTurn() or peer.start() was awaiting.
    const descs = this.pendingRemoteDescriptions.splice(0);
    const cands = this.pendingRemoteCandidates.splice(0);
    for (const d of descs) {
      peer.handleRemoteDescription(d);
    }
    for (const c of cands) {
      peer.handleRemoteCandidate(c);
    }
  }

  private scheduleDisconnectRecovery(gen: number): void {
    this.clearDisconnectTimer();
    this.disconnectTimer = setTimeout(() => {
      if (this.disposed || gen !== this.controllerGeneration) return;
      if (this.state.room.role === 'learner' && this.peer && !this.iceRestartAttempted) {
        this.iceRestartAttempted = true;
        void this.peer.restartIce();
      }
    }, 3_000);
  }

  private clearDisconnectTimer(): void {
    if (this.disconnectTimer !== null) {
      clearTimeout(this.disconnectTimer);
      this.disconnectTimer = null;
    }
  }

  private handleSignalFrame(frame: SignalingFrame): void {
    switch (frame.kind) {
      case 'state':
        this.dispatch({
          type: 'room.updated',
          state: frame.body.state,
          epoch: frame.epoch,
          expiresAt: frame.body.expiresAt,
          ...(frame.body.warning5Min !== undefined ? { warning5Min: frame.body.warning5Min } : {}),
        });
        break;
      case 'pending':
        this.dispatch({
          type: 'room.pending',
          pendingId: frame.body.pendingId,
          pairingPhrase: frame.body.pairingPhrase,
          epoch: frame.epoch,
        });
        break;
      case 'approved':
        this.dispatch({
          type: 'room.updated',
          role: this.state.room.role === 'pending' ? 'helper' : this.state.room.role,
          state: 'APPROVED',
          epoch: frame.epoch,
        });
        if (this.state.room.role === 'helper' && !this.peer) {
          void this.startPeer('helper');
        }
        break;
      case 'rejected':
        this.dispatch({ type: 'room.updated', state: 'WAITING', epoch: frame.epoch });
        break;
      case 'peer-away':
        this.dispatch({ type: 'peer.away', away: true });
        break;
      case 'reset':
        this.pendingRemoteDescriptions = [];
        this.pendingRemoteCandidates = [];
        this.dispatch({ type: 'room.reset', epoch: frame.epoch });
        if (this.state.room.role === 'learner' || this.state.room.role === 'helper') {
          void this.startPeer(this.state.room.role);
        }
        break;
      case 'ended':
        void this.endSession(false);
        break;
      case 'description':
        if (this.peer) {
          this.peer.handleRemoteDescription(frame.body);
        } else if (this.pendingRemoteDescriptions.length < 16) {
          this.pendingRemoteDescriptions.push(frame.body);
        }
        break;
      case 'candidate':
        if (this.peer) {
          this.peer.handleRemoteCandidate(frame.body);
        } else if (this.pendingRemoteCandidates.length < 128) {
          this.pendingRemoteCandidates.push(frame.body);
        }
        break;
      case 'ping':
      case 'pong':
        break;
    }
  }

  /**
   * Idempotent teardown (docs/spec/05-media.md):
   * 1) Hide overlay & stop local media tracks FIRST
   * 2) Close peer channel, PC, timers, and signaling socket
   * 3) Best-effort DELETE room (succeeds locally even if server is offline)
   */
  async endSession(notifyServer = true): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    this.controllerGeneration += 1;
    this.clearDisconnectTimer();
    this.dispatch({ type: 'room.ended' });
    this.capture.cleanup();
    this.peer?.cleanup();
    this.peer = null;
    if (notifyServer) {
      await this.transport.deleteRoom();
    }
    this.transport.cleanup();
  }
}
