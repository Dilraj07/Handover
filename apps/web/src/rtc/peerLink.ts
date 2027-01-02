import type { ActiveRole, GuidanceCapabilities, PeerLink } from '@handover/contracts';
import { bindGuidanceV2Handshake, GUIDANCE_V2_CHANNEL_LABEL } from './guidanceV2Handshake.js';
import { BoundedIceBuffer } from './iceBuffer.js';

export const GUIDANCE_CHANNEL_LABEL = 'guidance.v1';

export interface PeerLinkSignalOutput {
  sendDescription(msg: { type: 'offer' | 'answer'; sdp: string; negotiationId: string }): void;
  sendCandidate(msg: {
    negotiationId: string;
    candidate: string | null;
    sdpMid: string | null;
    sdpMLineIndex: number | null;
    usernameFragment: string | null;
  }): void;
}

export interface PeerLinkCallbacks {
  onConnectionState?(state: RTCPeerConnectionState): void;
  onChannelOpen?(channel: RTCDataChannel): void;
  onChannelClose?(): void;
  onControlMessage?(data: string): void;
  onBinaryMessage?(data: ArrayBuffer): void;
  onRemoteTrack?(event: RTCTrackEvent): void;
  onError?(reason: string): void;
}

export interface WebRtcPeerLinkOptions {
  readonly role: ActiveRole;
  readonly iceServers: RTCIceServer[];
  readonly iceTransportPolicy?: RTCIceTransportPolicy;
  readonly discoverGuidanceV2?: (signal: AbortSignal) => Promise<GuidanceCapabilities | null>;
  readonly signal: PeerLinkSignalOutput;
  readonly callbacks: PeerLinkCallbacks;
}

/**
 * Framework-independent WebRTC PeerLink implementing docs/spec/05-media.md:
 * - Learner is impolite, owns sendonly video + sendrecv audio transceivers and creates guidance.v1.
 * - Helper is polite, receives guidance.v1, reuses offered audio transceiver without duplicating.
 * - MDN perfect negotiation with serialized async queue and bounded ICE buffer (128 / 10s).
 */
export class WebRtcPeerLink implements PeerLink {
  private pc: RTCPeerConnection | null = null;
  private channel: RTCDataChannel | null = null;
  private videoTransceiver: RTCRtpTransceiver | null = null;
  private audioSender: RTCRtpSender | null = null;
  private helperAudioTransceiver: RTCRtpTransceiver | null = null;
  private readonly iceBuffer = new BoundedIceBuffer();
  private readonly polite: boolean;

  private makingOffer = false;
  private ignoreOffer = false;
  private isSettingRemoteAnswerPending = false;
  private currentNegotiationId: string | null = null;
  private pendingAudioTrack: MediaStreamTrack | null = null;
  private disposed = false;
  private queue: Promise<void> = Promise.resolve();
  private guidanceV2Abort: AbortController | null = null;
  private guidanceV2Agreement: Promise<GuidanceCapabilities | null> | null = null;
  private closeGuidanceV2: (() => void) | null = null;
  private v2Ready = false;

  constructor(private readonly options: WebRtcPeerLinkOptions) {
    this.polite = options.role === 'helper';
  }

  get connectionState(): RTCPeerConnectionState {
    return this.pc?.connectionState ?? 'closed';
  }

  get dataChannelOpen(): boolean {
    return this.channel?.readyState === 'open';
  }

  get guidanceV2Ready(): boolean {
    return this.v2Ready;
  }

  async start(): Promise<void> {
    if (this.disposed) {
      throw new Error('Cannot start a disposed PeerLink');
    }
    if (this.pc) return;

    const config: RTCConfiguration = {
      iceServers: this.options.iceServers,
      ...(this.options.iceTransportPolicy ? { iceTransportPolicy: this.options.iceTransportPolicy } : {}),
    };
    const pc = new RTCPeerConnection(config);
    this.pc = pc;

    // Subscribe to all events BEFORE attaching any tracks or creating channels.
    pc.ontrack = (ev) => {
      if (this.disposed) return;
      this.options.callbacks.onRemoteTrack?.(ev);
    };

    pc.onconnectionstatechange = () => {
      if (this.disposed) return;
      this.options.callbacks.onConnectionState?.(pc.connectionState);
    };

    pc.onicecandidate = (ev) => {
      if (this.disposed || !this.currentNegotiationId) return;
      const c = ev.candidate;
      this.options.signal.sendCandidate({
        negotiationId: this.currentNegotiationId,
        candidate: c ? c.candidate : null,
        sdpMid: c ? c.sdpMid : null,
        sdpMLineIndex: c ? c.sdpMLineIndex : null,
        usernameFragment: c ? c.usernameFragment : null,
      });
    };

    pc.ondatachannel = (ev) => {
      if (this.disposed) return;
      if (ev.channel.label === GUIDANCE_CHANNEL_LABEL) {
        this.bindChannel(ev.channel);
      } else if (ev.channel.label === GUIDANCE_V2_CHANNEL_LABEL) {
        if (this.options.role !== 'helper' || !this.options.discoverGuidanceV2) ev.channel.close();
        else this.bindGuidanceV2(ev.channel);
      }
    };

    pc.onnegotiationneeded = () => {
      if (this.disposed) return;
      this.enqueue(() => this.createAndSendOffer());
    };

    if (this.options.role === 'learner') {
      const videoTx = pc.addTransceiver('video', { direction: 'sendonly' });
      const audioTx = pc.addTransceiver('audio', { direction: 'sendrecv' });
      this.videoTransceiver = videoTx;
      this.audioSender = audioTx.sender;

      const ch = pc.createDataChannel(GUIDANCE_CHANNEL_LABEL, { ordered: true });
      ch.binaryType = 'arraybuffer';
      this.bindChannel(ch);
    }
  }

  private bindChannel(ch: RTCDataChannel): void {
    this.channel = ch;
    ch.binaryType = 'arraybuffer';
    ch.onopen = () => {
      if (this.disposed) return;
      this.options.callbacks.onChannelOpen?.(ch);
      if (this.options.discoverGuidanceV2) void this.prepareGuidanceV2();
    };
    ch.onclose = () => {
      if (this.disposed) return;
      this.guidanceV2Abort?.abort();
      this.closeGuidanceV2?.();
      this.options.callbacks.onChannelClose?.();
    };
    ch.onmessage = (ev) => {
      if (this.disposed) return;
      if (typeof ev.data === 'string') {
        this.options.callbacks.onControlMessage?.(ev.data);
      } else if (ev.data instanceof ArrayBuffer) {
        this.options.callbacks.onBinaryMessage?.(ev.data);
      }
    };
  }

  private discoverGuidanceV2(): Promise<GuidanceCapabilities | null> {
    if (!this.guidanceV2Agreement && this.options.discoverGuidanceV2) {
      this.guidanceV2Abort = new AbortController();
      this.guidanceV2Agreement = this.options.discoverGuidanceV2(this.guidanceV2Abort.signal).catch(() => null);
    }
    return this.guidanceV2Agreement ?? Promise.resolve(null);
  }

  private async prepareGuidanceV2(): Promise<void> {
    const common = await this.discoverGuidanceV2();
    if (!common || this.options.role !== 'learner' || this.disposed || !this.pc ||
      !this.dataChannelOpen || this.closeGuidanceV2) return;
    try {
      this.bindGuidanceV2(this.pc.createDataChannel(GUIDANCE_V2_CHANNEL_LABEL, { ordered: true }));
    } catch {
      // The optional probe can fail independently of the v1 call.
    }
  }

  private bindGuidanceV2(channel: RTCDataChannel): void {
    if (this.closeGuidanceV2 || !channel.ordered || channel.maxRetransmits !== null || channel.maxPacketLifeTime !== null) {
      channel.close();
      return;
    }
    this.closeGuidanceV2 = bindGuidanceV2Handshake(channel, this.options.role, this.discoverGuidanceV2(), (ready) => {
      this.v2Ready = ready;
    });
  }

  async setVideoTrack(track: MediaStreamTrack | null): Promise<void> {
    const transceiver = this.videoTransceiver;
    if (!transceiver || this.disposed) return;
    transceiver.direction = track ? 'sendonly' : 'inactive';
    await transceiver.sender.replaceTrack(track);
  }

  async setAudioTrack(track: MediaStreamTrack | null): Promise<void> {
    this.pendingAudioTrack = track;
    if (!this.audioSender || this.disposed) return;
    await this.audioSender.replaceTrack(track);
    if (this.helperAudioTransceiver && this.pendingAudioTrack === track) {
      this.helperAudioTransceiver.direction = track ? 'sendrecv' : 'recvonly';
    }
  }

  handleRemoteDescription(msg: {
    type: 'offer' | 'answer';
    sdp: string;
    negotiationId: string;
  }): void {
    if (this.disposed) return;
    this.enqueue(async () => {
      const pc = this.pc;
      if (!pc || this.disposed) return;

      const readyForOffer =
        !this.makingOffer &&
        (pc.signalingState === 'stable' || this.isSettingRemoteAnswerPending);
      const offerCollision = msg.type === 'offer' && !readyForOffer;

      this.ignoreOffer = !this.polite && offerCollision;
      if (this.ignoreOffer) {
        return;
      }

      this.currentNegotiationId = msg.negotiationId;
      this.isSettingRemoteAnswerPending = msg.type === 'answer';

      try {
        await pc.setRemoteDescription({ type: msg.type, sdp: msg.sdp });
      } finally {
        this.isSettingRemoteAnswerPending = false;
      }

      await this.flushBufferedCandidates(msg.negotiationId);

      if (msg.type === 'offer') {
        if (this.options.role === 'helper') {
          this.alignHelperAudioTransceiver(pc);
          if (this.audioSender && this.pendingAudioTrack) {
            await this.audioSender.replaceTrack(this.pendingAudioTrack);
          }
        }
        await pc.setLocalDescription();
        const local = pc.localDescription;
        if (local && local.sdp) {
          this.options.signal.sendDescription({
            type: 'answer',
            sdp: local.sdp,
            negotiationId: msg.negotiationId,
          });
        }
      }
    });
  }

  handleRemoteCandidate(msg: {
    negotiationId: string;
    candidate: string | null;
    sdpMid: string | null;
    sdpMLineIndex: number | null;
    usernameFragment: string | null;
  }): void {
    if (this.disposed) return;
    this.enqueue(async () => {
      const pc = this.pc;
      if (!pc || this.disposed || this.ignoreOffer) return;

      const init: RTCIceCandidateInit | null =
        msg.candidate === null
          ? null
          : {
              candidate: msg.candidate,
              sdpMid: msg.sdpMid,
              sdpMLineIndex: msg.sdpMLineIndex,
              usernameFragment: msg.usernameFragment,
            };

      if (!pc.remoteDescription || this.currentNegotiationId !== msg.negotiationId) {
        const pushed = this.iceBuffer.push(msg.negotiationId, init);
        if (!pushed.ok) {
          this.options.callbacks.onError?.('ICE candidate buffer overflow');
        }
        return;
      }

      await this.safeAddCandidate(pc, init);
    });
  }

  private alignHelperAudioTransceiver(pc: RTCPeerConnection): void {
    const audioTx = pc.getTransceivers().find((tx) => tx.receiver.track.kind === 'audio');
    if (!audioTx) return;
    audioTx.direction = this.pendingAudioTrack ? 'sendrecv' : 'recvonly';
    this.audioSender = audioTx.sender;
    this.helperAudioTransceiver = audioTx;
  }

  private async createAndSendOffer(): Promise<void> {
    const pc = this.pc;
    if (!pc || this.disposed) return;
    try {
      this.makingOffer = true;
      const negotiationId = crypto.randomUUID();
      this.currentNegotiationId = negotiationId;
      await pc.setLocalDescription();
      const local = pc.localDescription;
      if (local && local.sdp) {
        this.options.signal.sendDescription({
          type: 'offer',
          sdp: local.sdp,
          negotiationId,
        });
      }
    } catch {
      this.options.callbacks.onError?.('Failed to create WebRTC offer');
    } finally {
      this.makingOffer = false;
    }
  }

  private async flushBufferedCandidates(negotiationId: string): Promise<void> {
    const pc = this.pc;
    if (!pc) return;
    const candidates = this.iceBuffer.drain(negotiationId);
    for (const c of candidates) {
      await this.safeAddCandidate(pc, c);
    }
  }

  private async safeAddCandidate(pc: RTCPeerConnection, init: RTCIceCandidateInit | null): Promise<void> {
    try {
      await pc.addIceCandidate(init);
    } catch {
      if (!this.ignoreOffer) {
        this.options.callbacks.onError?.('Failed to apply remote ICE candidate');
      }
    }
  }

  private enqueue(task: () => Promise<void>): void {
    this.queue = this.queue.then(task).catch(() => {
      if (!this.disposed) {
        this.options.callbacks.onError?.('WebRTC signaling task failed');
      }
    });
  }

  sendControl(message: string): void {
    if (!this.channel || this.channel.readyState !== 'open') {
      throw new Error('guidance.v1 data channel is not open');
    }
    this.channel.send(message);
  }

  sendBinary(chunk: ArrayBuffer): void {
    if (!this.channel || this.channel.readyState !== 'open') {
      throw new Error('guidance.v1 data channel is not open');
    }
    this.channel.send(chunk);
  }

  get bufferedAmount(): number {
    return this.channel?.bufferedAmount ?? 0;
  }

  async restartIce(): Promise<void> {
    if (!this.pc || this.disposed) return;
    this.pc.restartIce();
  }

  async stop(): Promise<void> {
    this.cleanup();
  }

  cleanup(): void {
    this.disposed = true;
    this.guidanceV2Abort?.abort();
    this.closeGuidanceV2?.();
    this.iceBuffer.clear();
    if (this.channel) {
      this.channel.onopen = null;
      this.channel.onclose = null;
      this.channel.onmessage = null;
      try {
        this.channel.close();
      } catch {
        // Ignore already-closed channel.
      }
      this.channel = null;
    }
    if (this.pc) {
      this.pc.ontrack = null;
      this.pc.onicecandidate = null;
      this.pc.onconnectionstatechange = null;
      this.pc.ondatachannel = null;
      this.pc.onnegotiationneeded = null;
      try {
        this.pc.close();
      } catch {
        // Ignore already-closed PC.
      }
      this.pc = null;
    }
    this.videoTransceiver = null;
    this.audioSender = null;
    this.helperAudioTransceiver = null;
  }
}
