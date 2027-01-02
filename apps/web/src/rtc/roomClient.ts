import {
  CreateRoomResponseSchema,
  DecisionResponseSchema,
  DeleteRoomResponseSchema,
  ErrorEnvelopeSchema,
  GuidanceCapabilitiesSchema,
  PROTOCOL_VERSION,
  RedeemInviteResponseSchema,
  RoomStateResponseSchema,
  RotateInviteResponseSchema,
  TurnResponseSchema,
  decodeSignalingFrame,
  type CreateRoomResponse,
  type DecisionResponse,
  type DeleteRoomResponse,
  type ErrorCode,
  type GuidanceCapabilities,
  type RedeemInviteResponse,
  type RoomStateResponse,
  type RoomTransport,
  type RotateInviteResponse,
  type SignalingFrame,
  type TurnResponse,
} from '@handover/contracts';

export class RoomApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    readonly retryable: boolean,
  ) {
    super(`Room API error (${status}: ${code})`);
    this.name = 'RoomApiError';
  }
}

export interface RoomTransportCallbacks {
  onFrame(frame: SignalingFrame): void;
  onSocketOpen?(): void;
  onSocketClose?(code: number, reason: string): void;
  onProtocolError?(code: string): void;
}

/**
 * Same-origin HTTP + hibernating WebSocket room client.
 * Holds CSRF nonces strictly in memory — never writes secrets to Web Storage.
 */
export class HttpRoomTransport implements RoomTransport {
  private ws: WebSocket | null = null;
  private roomId: string | null = null;
  private csrf: string | null = null;
  private epoch = 0;
  private nextSeq = 1;
  private disposed = false;

  constructor(
    private readonly callbacks: RoomTransportCallbacks,
    private readonly baseOrigin: string = typeof window !== 'undefined' ? window.location.origin : '',
  ) {}

  get currentRoomId(): string | null {
    return this.roomId;
  }

  get currentEpoch(): number {
    return this.epoch;
  }

  setEpoch(epoch: number): void {
    this.epoch = epoch;
  }

  private async requestJson(path: string, init: RequestInit): Promise<unknown> {
    const res = await fetch(`${this.baseOrigin}${path}`, {
      credentials: 'same-origin',
      ...init,
      headers: {
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(this.csrf ? { 'X-CSRF': this.csrf } : {}),
        ...(init.headers ?? {}),
      },
    });
    const text = await res.text();
    let json: unknown = null;
    if (text.length > 0) {
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }
    }
    if (!res.ok) {
      const parsedErr = ErrorEnvelopeSchema.safeParse(json);
      if (parsedErr.success) {
        throw new RoomApiError(res.status, parsedErr.data.error.code, parsedErr.data.error.retryable);
      }
      throw new RoomApiError(res.status, 'INTERNAL_ERROR', res.status >= 500);
    }
    return json;
  }

  async createRoom(): Promise<CreateRoomResponse> {
    const json = await this.requestJson('/api/v1/rooms', {
      method: 'POST',
      body: '{}',
    });
    const data = CreateRoomResponseSchema.parse(json);
    this.roomId = data.roomId;
    this.csrf = data.csrf;
    this.epoch = 1;
    return data;
  }

  async redeemInvite(roomId: string, inviteSecret: string): Promise<RedeemInviteResponse> {
    const json = await this.requestJson(`/api/v1/rooms/${roomId}/redeem`, {
      method: 'POST',
      body: JSON.stringify({ inviteSecret }),
    });
    const data = RedeemInviteResponseSchema.parse(json);
    this.roomId = roomId;
    this.csrf = data.csrf;
    return data;
  }

  async getState(roomId: string): Promise<RoomStateResponse> {
    const json = await this.requestJson(`/api/v1/rooms/${roomId}`, {
      method: 'GET',
    });
    const data = RoomStateResponseSchema.parse(json);
    this.roomId = roomId;
    this.csrf = data.csrf;
    this.epoch = data.epoch;
    return data;
  }

  async decide(pendingId: string, approve: boolean): Promise<DecisionResponse> {
    if (!this.roomId) throw new Error('No active room');
    const json = await this.requestJson(`/api/v1/rooms/${this.roomId}/decision`, {
      method: 'POST',
      body: JSON.stringify({ pendingId, approve }),
    });
    const data = DecisionResponseSchema.parse(json);
    this.epoch = data.epoch;
    return data;
  }

  async rotateInvite(): Promise<RotateInviteResponse> {
    if (!this.roomId) throw new Error('No active room');
    const json = await this.requestJson(`/api/v1/rooms/${this.roomId}/invite`, {
      method: 'POST',
    });
    return RotateInviteResponseSchema.parse(json);
  }

  async fetchTurn(): Promise<{ turn: TurnResponse | null; relayAvailable: boolean }> {
    if (!this.roomId) throw new Error('No active room');
    try {
      const json = await this.requestJson(`/api/v1/rooms/${this.roomId}/turn`, {
        method: 'POST',
      });
      return { turn: TurnResponseSchema.parse(json), relayAvailable: true };
    } catch (err) {
      if (err instanceof RoomApiError && err.status === 503) {
        return { turn: null, relayAvailable: false };
      }
      throw err;
    }
  }

  async discoverGuidanceV2(epoch: number, stop: AbortSignal): Promise<GuidanceCapabilities | null> {
    if (!this.roomId) return null;
    const path = `/api/v1/rooms/${this.roomId}/guidance-capabilities`;
    try {
      const signal = AbortSignal.any([stop, AbortSignal.timeout(2_000)]);
      let common = GuidanceCapabilitiesSchema.parse(await this.requestJson(path, {
        method: 'PUT',
        signal,
        body: JSON.stringify({ epoch, supportedGuidanceVersions: [1, 2], features: [] }),
      }));
      while (common.epoch === epoch && common.commonGuidanceVersion === 1 && !signal.aborted) {
        await new Promise<void>((resolve) => setTimeout(resolve, 150));
        signal.throwIfAborted();
        common = GuidanceCapabilitiesSchema.parse(await this.requestJson(path, { method: 'GET', signal }));
      }
      return !signal.aborted && common.epoch === epoch && common.commonGuidanceVersion === 2 &&
        common.commonFeatures.length === 0 ? common : null;
    } catch {
      return null;
    }
  }

  async deleteRoom(): Promise<DeleteRoomResponse | null> {
    if (!this.roomId) return null;
    try {
      const json = await this.requestJson(`/api/v1/rooms/${this.roomId}`, {
        method: 'DELETE',
      });
      return DeleteRoomResponseSchema.parse(json);
    } catch {
      // Offline teardown must still succeed locally.
      return null;
    }
  }

  async start(): Promise<void> {
    if (this.disposed) throw new Error('Cannot start a disposed RoomTransport');
    if (!this.roomId) throw new Error('Room ID must be set before opening signaling socket');
    this.closeSocket();

    const wsOrigin = this.baseOrigin.replace(/^http/, 'ws');
    const ws = new WebSocket(`${wsOrigin}/api/v1/rooms/${this.roomId}/socket`);
    this.ws = ws;
    this.nextSeq = 1;

    await new Promise<void>((resolve, reject) => {
      let opened = false;
      ws.onopen = () => {
        if (this.disposed || this.ws !== ws) return;
        opened = true;
        this.callbacks.onSocketOpen?.();
        resolve();
      };
      ws.onerror = () => {
        if (!opened) {
          reject(new Error('Signaling WebSocket failed to open'));
        }
      };
      ws.onmessage = (ev) => {
        if (this.disposed || this.ws !== ws) return;
        const decoded = decodeSignalingFrame(
          typeof ev.data === 'string' ? ev.data : new Uint8Array(ev.data as ArrayBuffer),
        );
        if (!decoded.ok) {
          this.callbacks.onProtocolError?.(decoded.code);
          return;
        }
        this.epoch = decoded.value.epoch;
        this.callbacks.onFrame(decoded.value);
      };
      ws.onclose = (ev) => {
        if (this.disposed || this.ws !== ws) return;
        this.callbacks.onSocketClose?.(ev.code, ev.reason);
      };
    });
  }

  send(frame: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return;
    }
    this.ws.send(frame);
  }

  sendDescription(msg: { type: 'offer' | 'answer'; sdp: string; negotiationId: string }): void {
    const seq = this.nextSeq++;
    this.send(
      JSON.stringify({
        v: PROTOCOL_VERSION,
        kind: 'description',
        epoch: this.epoch,
        seq,
        body: msg,
      }),
    );
  }

  sendCandidate(msg: {
    negotiationId: string;
    candidate: string | null;
    sdpMid: string | null;
    sdpMLineIndex: number | null;
    usernameFragment: string | null;
  }): void {
    const seq = this.nextSeq++;
    this.send(
      JSON.stringify({
        v: PROTOCOL_VERSION,
        kind: 'candidate',
        epoch: this.epoch,
        seq,
        body: msg,
      }),
    );
  }

  sendPing(): void {
    const seq = this.nextSeq++;
    this.send(
      JSON.stringify({
        v: PROTOCOL_VERSION,
        kind: 'ping',
        epoch: this.epoch,
        seq,
        body: {},
      }),
    );
  }

  private closeSocket(): void {
    if (!this.ws) return;
    const old = this.ws;
    this.ws = null;
    old.onopen = null;
    old.onmessage = null;
    old.onerror = null;
    old.onclose = null;
    try {
      old.close(1000, 'closing');
    } catch {
      // Already closed.
    }
  }

  async stop(): Promise<void> {
    this.closeSocket();
  }

  cleanup(): void {
    this.disposed = true;
    this.closeSocket();
    this.csrf = null;
  }
}
