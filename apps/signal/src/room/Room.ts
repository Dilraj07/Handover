import { DurableObject } from 'cloudflare:workers';
import {
  CreateRoomResponseSchema,
  DecisionRequestSchema,
  DecisionResponseSchema,
  DeleteRoomResponseSchema,
  ErrorEnvelopeSchema,
  GuidanceCapabilitiesSchema,
  GuidanceOfferSchema,
  PROTOCOL_VERSION,
  RedeemInviteRequestSchema,
  RedeemInviteResponseSchema,
  RoomStateResponseSchema,
  RotateInviteResponseSchema,
  SignalingFrameSchema,
  decodeSignalingFrame,
  isMediaSignalingKind,
  negotiateGuidanceCapabilities,
  type ErrorCode,
  type GuidanceOffer,
  type Role,
  type RoomState,
  type SignalingFrame,
} from '@handover/contracts';
import { DEFAULT_RATE_LIMITS } from '../limits/index.js';
import {
  buildRoomCookie,
  constantTimeEqual,
  generatePairingPhrase,
  parseCookieValue,
  randomBase64Url,
  roomCookieName,
  sha256Hex,
} from './crypto.js';

interface RoomRow {
  [key: string]: SqlStorageValue;
  room_id: string;
  state: RoomState;
  epoch: number;
  created_at: number;
  expires_at: number;
  invite_hash: string | null;
  invite_expires_at: number | null;
  pending_id: string | null;
  pending_phrase: string | null;
  grace_expires_at: number | null;
  warned_5m: number;
}

interface MemberRow {
  [key: string]: SqlStorageValue;
  member_id: string;
  role: Role;
  token_hash: string;
  csrf_token: string;
  revoked: number;
  connected: number;
  created_at: number;
  expires_at: number;
}

interface SocketAttachment {
  memberId: string;
  role: Role;
  epoch: number;
  lastRecvSeq: number;
  nextSendSeq: number;
  tokens: number;
  lastRefillMs: number;
  guidanceOffer?: GuidanceOffer;
}

const MAX_JSON_BODY_BYTES = 4096;

function errorJson(code: ErrorCode, status: number, retryable: boolean, extraHeaders?: Record<string, string>): Response {
  const body = ErrorEnvelopeSchema.parse({
    error: { code, retryable, requestId: crypto.randomUUID() },
  });
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  };
  return new Response(JSON.stringify(body), { status, headers });
}

function okJson(body: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  };
  return new Response(JSON.stringify(body), { status, headers });
}

async function readBoundedJson(request: Request, maxBytes = MAX_JSON_BODY_BYTES): Promise<{ ok: true; data: unknown } | { ok: false; status: number; code: ErrorCode }> {
  const reader = request.body?.getReader();
  if (!reader) return { ok: false, status: 400, code: 'BAD_REQUEST' };
  const decoder = new TextDecoder();
  let raw = '';
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        void reader.cancel().catch(() => {});
        return { ok: false, status: 413, code: 'PAYLOAD_TOO_LARGE' };
      }
      raw += decoder.decode(value, { stream: true });
    }
    return { ok: true, data: JSON.parse(raw + decoder.decode()) };
  } catch {
    return { ok: false, status: 400, code: 'BAD_REQUEST' };
  } finally {
    reader.releaseLock();
  }
}

/**
 * SQLite-backed Durable Object authority for a single Handover room.
 * Implements docs/spec/04-rooms.md: atomic invite redemption, consent gating,
 * host-only cookie hashes, CSRF checks, epoch rotation, expiry/grace alarms,
 * and hibernating WebSocket attachments (zero global in-memory socket map).
 */
export class Room extends DurableObject {
  private readonly sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.initSchema();
  }

  private initSchema(): void {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS room_state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        room_id TEXT NOT NULL,
        state TEXT NOT NULL,
        epoch INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        invite_hash TEXT,
        invite_expires_at INTEGER,
        pending_id TEXT,
        pending_phrase TEXT,
        grace_expires_at INTEGER,
        warned_5m INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS members (
        member_id TEXT PRIMARY KEY,
        role TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        csrf_token TEXT NOT NULL,
        revoked INTEGER NOT NULL DEFAULT 0,
        connected INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      );
    `);
  }

  private getRoom(): RoomRow | null {
    const rows = this.sql.exec<RoomRow>('SELECT * FROM room_state WHERE id = 1').toArray();
    return rows[0] ?? null;
  }

  private getMemberByTokenHash(tokenHash: string): MemberRow | null {
    const rows = this.sql
      .exec<MemberRow>('SELECT * FROM members WHERE token_hash = ? AND revoked = 0', tokenHash)
      .toArray();
    return rows[0] ?? null;
  }

  private getMemberByRole(role: Role): MemberRow | null {
    const rows = this.sql
      .exec<MemberRow>('SELECT * FROM members WHERE role = ? AND revoked = 0 LIMIT 1', role)
      .toArray();
    return rows[0] ?? null;
  }

  private async authenticateMember(request: Request, room: RoomRow): Promise<MemberRow | null> {
    const cookieToken = parseCookieValue(request.headers.get('Cookie'), roomCookieName(room.room_id));
    if (!cookieToken) return null;
    const tokenHash = await sha256Hex(cookieToken);
    const member = this.getMemberByTokenHash(tokenHash);
    if (!member) return null;
    if (Date.now() >= member.expires_at) return null;
    return member;
  }

  private verifyCsrf(request: Request, member: MemberRow): boolean {
    const provided = request.headers.get('X-CSRF');
    if (!provided) return false;
    return constantTimeEqual(provided, member.csrf_token);
  }

  private async scheduleNextAlarm(room: RoomRow): Promise<void> {
    if (room.state === 'ENDED') {
      await this.ctx.storage.deleteAlarm();
      return;
    }
    const candidates: number[] = [room.expires_at];
    const fiveMinMark = room.expires_at - DEFAULT_RATE_LIMITS.warningWindowMs;
    if (room.warned_5m === 0 && fiveMinMark > Date.now()) {
      candidates.push(fiveMinMark);
    }
    if (room.invite_expires_at !== null && room.state === 'WAITING') {
      candidates.push(room.invite_expires_at);
    }
    if (room.grace_expires_at !== null) {
      candidates.push(room.grace_expires_at);
    }
    const earliest = Math.min(...candidates);
    await this.ctx.storage.setAlarm(Math.max(Date.now() + 1000, earliest));
  }

  private sendFrame(ws: WebSocket, frame: Omit<SignalingFrame, 'v' | 'seq'>): void {
    const att = ws.deserializeAttachment() as SocketAttachment | null;
    if (!att) return;
    const seq = att.nextSendSeq;
    att.nextSendSeq = seq + 1;
    ws.serializeAttachment(att);
    const full = SignalingFrameSchema.parse({ v: PROTOCOL_VERSION, seq, ...frame });
    try {
      ws.send(JSON.stringify(full));
    } catch {
      // Socket already closing/closed; close handler cleans up.
    }
  }

  private broadcastState(room: RoomRow, warning5Min = false): void {
    const sockets = this.ctx.getWebSockets();
    for (const ws of sockets) {
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (!att) continue;
      this.sendFrame(ws, {
        kind: 'state',
        epoch: room.epoch,
        body: {
          state: room.state,
          expiresAt: new Date(room.expires_at).toISOString(),
          ...(warning5Min ? { warning5Min: true } : {}),
        },
      });
    }
  }

  private closeAllSockets(reason: string, code = 1000): void {
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.close(code, reason);
      } catch {
        // Ignore already-closed socket errors.
      }
    }
  }

  private endRoom(reason: 'closed' | 'expired' | 'grace_expired' | 'revoked' | 'error'): RoomRow | null {
    const room = this.getRoom();
    if (!room) return null;
    const nextEpoch = room.epoch + 1;
    this.ctx.storage.transactionSync(() => {
      this.sql.exec(
        `UPDATE room_state
         SET state = 'ENDED', epoch = ?, invite_hash = NULL, invite_expires_at = NULL,
             pending_id = NULL, pending_phrase = NULL, grace_expires_at = NULL
         WHERE id = 1`,
        nextEpoch,
      );
      this.sql.exec('UPDATE members SET revoked = 1, connected = 0');
    });

    const sockets = this.ctx.getWebSockets();
    for (const ws of sockets) {
      this.sendFrame(ws, { kind: 'ended', epoch: nextEpoch, body: { reason } });
    }
    this.closeAllSockets(reason, 1000);
    return this.getRoom();
  }

  private enforceDeadlines(nowMs = Date.now()): RoomRow | null {
    let room = this.getRoom();
    if (!room || room.state === 'ENDED') return room;

    if (nowMs >= room.expires_at) {
      return this.endRoom('expired');
    }

    if (room.grace_expires_at !== null && nowMs >= room.grace_expires_at) {
      return this.endRoom('grace_expired');
    }

    if (room.state === 'WAITING' && room.invite_expires_at !== null && nowMs >= room.invite_expires_at) {
      this.sql.exec('UPDATE room_state SET invite_hash = NULL, invite_expires_at = NULL WHERE id = 1');
      room = this.getRoom();
    }

    if (room && room.warned_5m === 0 && room.expires_at - nowMs <= DEFAULT_RATE_LIMITS.warningWindowMs) {
      this.sql.exec('UPDATE room_state SET warned_5m = 1 WHERE id = 1');
      room = this.getRoom();
      if (room) {
        this.broadcastState(room, true);
      }
    }

    return room;
  }

  override async alarm(): Promise<void> {
    const room = this.enforceDeadlines(Date.now());
    if (room && room.state === 'ENDED') {
      // Purge operational rows after room closes.
      this.sql.exec('DELETE FROM members');
      await this.ctx.storage.deleteAlarm();
      return;
    }
    if (room) {
      await this.scheduleNextAlarm(room);
    }
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();

    if (path === '/internal/ping') {
      const row = this.sql.exec<{ ok: number }>('SELECT 1 AS ok').one();
      return okJson({ ok: row.ok === 1 });
    }

    if (path === '/internal/create' && method === 'POST') {
      return this.handleCreate(request);
    }

    if (path === '/internal/redeem' && method === 'POST') {
      return this.handleRedeem(request);
    }

    if (path === '/internal/state' && method === 'GET') {
      return this.handleGetState(request);
    }

    if (path === '/internal/guidance-capabilities' && (method === 'GET' || method === 'PUT')) {
      return this.handleGuidanceCapabilities(request);
    }

    if (path === '/internal/decision' && method === 'POST') {
      return this.handleDecision(request);
    }

    if (path === '/internal/invite' && method === 'POST') {
      return this.handleRotateInvite(request);
    }

    if (path === '/internal/delete' && method === 'DELETE') {
      return this.handleDelete(request);
    }

    if (path === '/internal/socket' && method === 'GET') {
      return this.handleSocketUpgrade(request);
    }

    return errorJson('NOT_FOUND', 404, false);
  }

  private async handleCreate(request: Request): Promise<Response> {
    const existing = this.getRoom();
    if (existing) {
      return errorJson('CONFLICT', 409, false);
    }

    const roomId = request.headers.get('X-Room-Id');
    const inviteTtlSec = Number(request.headers.get('X-Invite-TTL-Sec') ?? '600');
    const roomTtlSec = Number(request.headers.get('X-Room-TTL-Sec') ?? '3600');
    const secureCookie = request.headers.get('X-Secure-Cookie') !== 'false';
    if (!roomId) {
      return errorJson('BAD_REQUEST', 400, false);
    }

    const now = Date.now();
    const expiresAtMs = now + roomTtlSec * 1000;
    const inviteExpiresAtMs = Math.min(expiresAtMs, now + inviteTtlSec * 1000);
    const inviteSecret = randomBase64Url(32);
    const learnerToken = randomBase64Url(32);
    const csrfToken = randomBase64Url(24);
    const learnerId = crypto.randomUUID();
    const [inviteHash, learnerHash] = await Promise.all([
      sha256Hex(inviteSecret),
      sha256Hex(learnerToken),
    ]);

    this.ctx.storage.transactionSync(() => {
      this.sql.exec(
        `INSERT INTO room_state (
           id, room_id, state, epoch, created_at, expires_at, invite_hash, invite_expires_at,
           pending_id, pending_phrase, grace_expires_at, warned_5m
         ) VALUES (1, ?, 'WAITING', 1, ?, ?, ?, ?, NULL, NULL, NULL, 0)`,
        roomId,
        now,
        expiresAtMs,
        inviteHash,
        inviteExpiresAtMs,
      );
      this.sql.exec(
        `INSERT INTO members (member_id, role, token_hash, csrf_token, revoked, connected, created_at, expires_at)
         VALUES (?, 'learner', ?, ?, 0, 0, ?, ?)`,
        learnerId,
        learnerHash,
        csrfToken,
        now,
        expiresAtMs,
      );
    });

    const room = this.getRoom();
    if (room) {
      await this.scheduleNextAlarm(room);
    }

    const payload = CreateRoomResponseSchema.parse({
      roomId,
      inviteSecret,
      expiresAt: new Date(expiresAtMs).toISOString(),
      csrf: csrfToken,
    });

    return okJson(payload, 201, {
      'Set-Cookie': buildRoomCookie({
        roomId,
        token: learnerToken,
        maxAgeSeconds: roomTtlSec,
        secure: secureCookie,
      }),
    });
  }

  private async handleRedeem(request: Request): Promise<Response> {
    const room = this.enforceDeadlines(Date.now());
    if (!room) return errorJson('NOT_FOUND', 404, false);
    if (room.state === 'ENDED') return errorJson('EXPIRED', 410, false);

    const parsed = await readBoundedJson(request);
    if (!parsed.ok) return errorJson(parsed.code, parsed.status, false);

    const bodyResult = RedeemInviteRequestSchema.safeParse(parsed.data);
    if (!bodyResult.success) return errorJson('BAD_REQUEST', 400, false);

    const secureCookie = request.headers.get('X-Secure-Cookie') !== 'false';
    const providedHash = await sha256Hex(bodyResult.data.inviteSecret);
    const now = Date.now();
    const pendingId = crypto.randomUUID();
    const pairingPhrase = generatePairingPhrase();
    const pendingToken = randomBase64Url(32);
    const csrfToken = randomBase64Url(24);
    const pendingHash = await sha256Hex(pendingToken);

    const outcome = this.ctx.storage.transactionSync((): 'ok' | 'conflict' | 'expired' | 'forbidden' => {
      const current = this.getRoom();
      if (!current || current.state === 'ENDED') {
        return 'expired';
      }
      if (current.state !== 'WAITING') {
        return 'conflict';
      }
      if (!current.invite_hash || current.invite_expires_at === null || now >= current.invite_expires_at) {
        return 'expired';
      }
      if (!constantTimeEqual(providedHash, current.invite_hash)) {
        return 'forbidden';
      }

      // Atomic single-use redemption: invalidate invite immediately and create pending member.
      this.sql.exec(
        `UPDATE room_state
         SET state = 'PENDING', invite_hash = NULL, invite_expires_at = NULL,
             pending_id = ?, pending_phrase = ?
         WHERE id = 1 AND state = 'WAITING'`,
        pendingId,
        pairingPhrase,
      );
      this.sql.exec(
        `INSERT INTO members (member_id, role, token_hash, csrf_token, revoked, connected, created_at, expires_at)
         VALUES (?, 'pending', ?, ?, 0, 0, ?, ?)`,
        pendingId,
        pendingHash,
        csrfToken,
        now,
        current.expires_at,
      );
      return 'ok';
    });

    if (outcome === 'expired') return errorJson('EXPIRED', 410, false);
    if (outcome === 'forbidden') return errorJson('FORBIDDEN', 403, false);
    if (outcome === 'conflict') return errorJson('CONFLICT', 409, false);

    const updated = this.getRoom();
    if (updated) {
      await this.scheduleNextAlarm(updated);
      for (const ws of this.ctx.getWebSockets('learner')) {
        this.sendFrame(ws, {
          kind: 'pending',
          epoch: updated.epoch,
          body: { pendingId, pairingPhrase },
        });
      }
      this.broadcastState(updated);
    }

    const payload = RedeemInviteResponseSchema.parse({
      pendingId,
      pairingPhrase,
      csrf: csrfToken,
    });
    const maxAgeSec = Math.max(1, Math.floor((room.expires_at - now) / 1000));
    return okJson(payload, 201, {
      'Set-Cookie': buildRoomCookie({
        roomId: room.room_id,
        token: pendingToken,
        maxAgeSeconds: maxAgeSec,
        secure: secureCookie,
      }),
    });
  }

  private async handleGetState(request: Request): Promise<Response> {
    const room = this.enforceDeadlines(Date.now());
    if (!room) return errorJson('NOT_FOUND', 404, false);

    const member = await this.authenticateMember(request, room);
    if (!member) return errorJson('UNAUTHORIZED', 401, false);
    if (room.state === 'ENDED') return errorJson('EXPIRED', 410, false);

    const showPending = room.state === 'PENDING' && (member.role === 'learner' || member.role === 'pending');
    const payload = RoomStateResponseSchema.parse({
      role: member.role,
      state: room.state,
      expiresAt: new Date(room.expires_at).toISOString(),
      epoch: room.epoch,
      csrf: member.csrf_token,
      ...(showPending && room.pending_id ? { pendingId: room.pending_id } : {}),
      ...(showPending && room.pending_phrase ? { pendingPhrase: room.pending_phrase } : {}),
    });
    return okJson(payload, 200);
  }

  private async handleGuidanceCapabilities(request: Request): Promise<Response> {
    let offer: GuidanceOffer | undefined;
    if (request.method === 'PUT') {
      const parsed = await readBoundedJson(request, 512);
      if (!parsed.ok) return errorJson(parsed.code, parsed.status, false);
      const decoded = GuidanceOfferSchema.safeParse(parsed.data);
      if (!decoded.success) return errorJson('BAD_REQUEST', 400, false);
      offer = decoded.data;
    }

    const initial = this.enforceDeadlines();
    if (!initial) return errorJson('NOT_FOUND', 404, false);
    const member = await this.authenticateMember(request, initial);
    if (!member) return errorJson('UNAUTHORIZED', 401, false);
    const room = this.enforceDeadlines();
    if (!room || room.state === 'ENDED') return errorJson('EXPIRED', 410, false);
    if (member.role === 'pending' || (room.state !== 'APPROVED' && room.state !== 'CONNECTING' && room.state !== 'LIVE') ||
      (offer && !this.verifyCsrf(request, member))) return errorJson('FORBIDDEN', 403, false);

    const socket = this.findSocketsByMember(member.member_id).find((ws) => ws.readyState === WebSocket.OPEN);
    const attachment = socket?.deserializeAttachment() as SocketAttachment | undefined;
    if (!socket || attachment?.epoch !== room.epoch || (offer && offer.epoch !== room.epoch)) {
      return errorJson('CONFLICT', 409, false);
    }
    if (offer) {
      const prior = attachment.guidanceOffer;
      const features = offer.features;
      if (prior?.epoch === room.epoch && (
        prior.supportedGuidanceVersions.length !== offer.supportedGuidanceVersions.length ||
        prior.features.length !== features.length || prior.features.some((feature) => !features.includes(feature))
      )) return errorJson('CONFLICT', 409, false);
      attachment.guidanceOffer = offer;
      socket.serializeAttachment(attachment);
    }

    const peer = this.findPeerSocket(member.role);
    const peerAttachment = peer?.readyState === WebSocket.OPEN ? peer.deserializeAttachment() as SocketAttachment | null : null;
    const allowed = (request.headers.get('X-Guidance-Features') ?? '').split(',');
    return okJson(GuidanceCapabilitiesSchema.parse(negotiateGuidanceCapabilities(
      room.epoch, attachment.guidanceOffer, peerAttachment?.guidanceOffer, allowed,
    )));
  }

  private async handleDecision(request: Request): Promise<Response> {
    const room = this.enforceDeadlines(Date.now());
    if (!room) return errorJson('NOT_FOUND', 404, false);
    if (room.state === 'ENDED') return errorJson('EXPIRED', 410, false);

    const member = await this.authenticateMember(request, room);
    if (!member) return errorJson('UNAUTHORIZED', 401, false);
    if (member.role !== 'learner') return errorJson('FORBIDDEN', 403, false);
    if (!this.verifyCsrf(request, member)) return errorJson('FORBIDDEN', 403, false);

    const parsed = await readBoundedJson(request);
    if (!parsed.ok) return errorJson(parsed.code, parsed.status, false);

    const bodyResult = DecisionRequestSchema.safeParse(parsed.data);
    if (!bodyResult.success) return errorJson('BAD_REQUEST', 400, false);

    if (room.state !== 'PENDING' || room.pending_id !== bodyResult.data.pendingId) {
      return errorJson('CONFLICT', 409, false);
    }

    const nextEpoch = room.epoch + 1;
    if (bodyResult.data.approve) {
      this.ctx.storage.transactionSync(() => {
        this.sql.exec(
          `UPDATE room_state SET state = 'APPROVED', epoch = ?, pending_id = NULL, pending_phrase = NULL WHERE id = 1`,
          nextEpoch,
        );
        this.sql.exec(
          `UPDATE members SET role = 'helper' WHERE member_id = ? AND role = 'pending' AND revoked = 0`,
          bodyResult.data.pendingId,
        );
      });

      const updated = this.getRoom();
      if (updated) {
        // Update pending socket attachment to helper so hibernation & routing reflect approved role.
        for (const ws of this.ctx.getWebSockets('pending')) {
          const att = ws.deserializeAttachment() as SocketAttachment | null;
          if (att && att.memberId === bodyResult.data.pendingId) {
            att.role = 'helper';
            att.epoch = updated.epoch;
            att.lastRecvSeq = 0;
            ws.serializeAttachment(att);
            this.sendFrame(ws, { kind: 'approved', epoch: updated.epoch, body: {} });
          }
        }
        for (const ws of this.ctx.getWebSockets('learner')) {
          const att = ws.deserializeAttachment() as SocketAttachment | null;
          if (att) {
            att.epoch = updated.epoch;
            att.lastRecvSeq = 0;
            ws.serializeAttachment(att);
          }
          this.sendFrame(ws, { kind: 'approved', epoch: updated.epoch, body: {} });
        }
        this.broadcastState(updated);
        await this.scheduleNextAlarm(updated);
        return okJson(DecisionResponseSchema.parse({ state: updated.state, epoch: updated.epoch }));
      }
    } else {
      this.ctx.storage.transactionSync(() => {
        this.sql.exec(
          `UPDATE room_state SET state = 'WAITING', epoch = ?, pending_id = NULL, pending_phrase = NULL, invite_hash = NULL, invite_expires_at = NULL WHERE id = 1`,
          nextEpoch,
        );
        this.sql.exec(
          `UPDATE members SET revoked = 1, connected = 0 WHERE member_id = ? AND role = 'pending'`,
          bodyResult.data.pendingId,
        );
      });

      const updated = this.getRoom();
      if (updated) {
        for (const ws of this.ctx.getWebSockets('pending')) {
          this.sendFrame(ws, { kind: 'rejected', epoch: updated.epoch, body: { reason: 'rejected' } });
          try {
            ws.close(1008, 'rejected');
          } catch {
            // Already closed.
          }
        }
        this.broadcastState(updated);
        await this.scheduleNextAlarm(updated);
        return okJson(DecisionResponseSchema.parse({ state: updated.state, epoch: updated.epoch }));
      }
    }

    return errorJson('INTERNAL_ERROR', 500, false);
  }

  private async handleRotateInvite(request: Request): Promise<Response> {
    const room = this.enforceDeadlines(Date.now());
    if (!room) return errorJson('NOT_FOUND', 404, false);
    if (room.state === 'ENDED') return errorJson('EXPIRED', 410, false);

    const member = await this.authenticateMember(request, room);
    if (!member) return errorJson('UNAUTHORIZED', 401, false);
    if (member.role !== 'learner') return errorJson('FORBIDDEN', 403, false);
    if (!this.verifyCsrf(request, member)) return errorJson('FORBIDDEN', 403, false);
    if (room.state !== 'WAITING') return errorJson('CONFLICT', 409, false);

    const inviteTtlSec = Number(request.headers.get('X-Invite-TTL-Sec') ?? '600');
    const now = Date.now();
    const inviteExpiresAtMs = Math.min(room.expires_at, now + inviteTtlSec * 1000);
    const inviteSecret = randomBase64Url(32);
    const inviteHash = await sha256Hex(inviteSecret);

    this.sql.exec(
      'UPDATE room_state SET invite_hash = ?, invite_expires_at = ? WHERE id = 1',
      inviteHash,
      inviteExpiresAtMs,
    );
    const updated = this.getRoom();
    if (updated) {
      await this.scheduleNextAlarm(updated);
    }

    return okJson(
      RotateInviteResponseSchema.parse({
        inviteSecret,
        expiresAt: new Date(inviteExpiresAtMs).toISOString(),
      }),
    );
  }

  private async handleDelete(request: Request): Promise<Response> {
    const room = this.enforceDeadlines(Date.now());
    if (!room) return errorJson('NOT_FOUND', 404, false);
    if (room.state === 'ENDED') {
      return okJson(DeleteRoomResponseSchema.parse({ state: 'ENDED' }));
    }

    const member = await this.authenticateMember(request, room);
    if (!member) return errorJson('UNAUTHORIZED', 401, false);
    if (member.role === 'pending') return errorJson('FORBIDDEN', 403, false);
    if (!this.verifyCsrf(request, member)) return errorJson('FORBIDDEN', 403, false);

    this.endRoom('closed');
    await this.ctx.storage.deleteAlarm();
    return okJson(DeleteRoomResponseSchema.parse({ state: 'ENDED' }));
  }

  private async handleSocketUpgrade(request: Request): Promise<Response> {
    const upgradeHeader = request.headers.get('Upgrade');
    if (upgradeHeader?.toLowerCase() !== 'websocket') {
      return errorJson('BAD_REQUEST', 400, false);
    }

    const room = this.enforceDeadlines(Date.now());
    if (!room) return errorJson('NOT_FOUND', 404, false);
    if (room.state === 'ENDED') return errorJson('EXPIRED', 410, false);

    const member = await this.authenticateMember(request, room);
    if (!member) return errorJson('UNAUTHORIZED', 401, false);

    // Close any previous socket for the same member and bump shared epoch.
    // Also treat reconnects within the grace window (after old socket closed first) as a reset.
    const existingForMember = this.findSocketsByMember(member.member_id);
    const isApprovedState =
      room.state === 'APPROVED' || room.state === 'CONNECTING' || room.state === 'LIVE';
    const replaced =
      existingForMember.length > 0 || (isApprovedState && room.grace_expires_at !== null);
    const nextEpoch = replaced ? room.epoch + 1 : room.epoch;

    this.ctx.storage.transactionSync(() => {
      this.sql.exec('UPDATE members SET connected = 1 WHERE member_id = ?', member.member_id);
      this.sql.exec('UPDATE room_state SET epoch = ?, grace_expires_at = NULL WHERE id = 1', nextEpoch);
    });

    for (const oldWs of existingForMember) {
      try {
        oldWs.close(1000, 'replaced');
      } catch {
        // Ignore already-closed sockets.
      }
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    const attachment: SocketAttachment = {
      memberId: member.member_id,
      role: member.role,
      epoch: nextEpoch,
      lastRecvSeq: 0,
      nextSendSeq: 1,
      tokens: DEFAULT_RATE_LIMITS.signalingBurst,
      lastRefillMs: Date.now(),
    };

    this.ctx.acceptWebSocket(server, [member.role]);
    server.serializeAttachment(attachment);

    const updated = this.getRoom();
    if (updated) {
      if (replaced) {
        for (const ws of this.ctx.getWebSockets()) {
          const att = ws.deserializeAttachment() as SocketAttachment | null;
          if (!att) continue;
          att.epoch = updated.epoch;
          att.lastRecvSeq = 0;
          delete att.guidanceOffer;
          ws.serializeAttachment(att);
          this.sendFrame(ws, { kind: 'reset', epoch: updated.epoch, body: {} });
        }
      }
      this.sendFrame(server, {
        kind: 'state',
        epoch: updated.epoch,
        body: {
          state: updated.state,
          expiresAt: new Date(updated.expires_at).toISOString(),
        },
      });
      if (updated.state === 'PENDING' && member.role === 'learner' && updated.pending_id && updated.pending_phrase) {
        this.sendFrame(server, {
          kind: 'pending',
          epoch: updated.epoch,
          body: { pendingId: updated.pending_id, pairingPhrase: updated.pending_phrase },
        });
      }
      await this.scheduleNextAlarm(updated);
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  private findSocketsByMember(memberId: string): WebSocket[] {
    const out: WebSocket[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (att?.memberId === memberId) {
        out.push(ws);
      }
    }
    return out;
  }

  private findPeerSocket(senderRole: Role): WebSocket | null {
    const targetRole: Role | null =
      senderRole === 'learner' ? 'helper' : senderRole === 'helper' ? 'learner' : null;
    if (!targetRole) return null;
    const member = this.getMemberByRole(targetRole);
    if (!member) return null;
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (att?.memberId === member.member_id) {
        return ws;
      }
    }
    return null;
  }

  private consumeSocketToken(att: SocketAttachment, nowMs: number): boolean {
    const elapsedSec = Math.max(0, (nowMs - att.lastRefillMs) / 1000);
    att.tokens = Math.min(
      DEFAULT_RATE_LIMITS.signalingBurst,
      att.tokens + elapsedSec * DEFAULT_RATE_LIMITS.signalingRefillPerSecond,
    );
    att.lastRefillMs = nowMs;
    if (att.tokens < 1) return false;
    att.tokens -= 1;
    return true;
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const room = this.enforceDeadlines(Date.now());
    if (!room || room.state === 'ENDED') {
      ws.close(1000, 'ended');
      return;
    }

    const att = ws.deserializeAttachment() as SocketAttachment | null;
    if (!att) {
      ws.close(1008, 'unauthorized');
      return;
    }

    // Re-check member revocation on every message (never trust stale attachment alone).
    const memberRows = this.sql
      .exec<MemberRow>('SELECT * FROM members WHERE member_id = ? AND revoked = 0', att.memberId)
      .toArray();
    const member = memberRows[0];
    if (!member) {
      ws.close(1008, 'revoked');
      return;
    }

    // Sync role if promoted from pending -> helper after approval.
    att.role = member.role;

    const nowMs = Date.now();
    if (!this.consumeSocketToken(att, nowMs)) {
      ws.serializeAttachment(att);
      ws.close(1008, 'rate_limited');
      return;
    }

    const raw = typeof message === 'string' ? message : new Uint8Array(message);
    const decoded = decodeSignalingFrame(raw);
    if (!decoded.ok) {
      ws.serializeAttachment(att);
      ws.close(decoded.code === 'PAYLOAD_TOO_LARGE' ? 1009 : 1008, decoded.code);
      return;
    }

    const frame = decoded.value;
    if (frame.seq <= att.lastRecvSeq) {
      ws.serializeAttachment(att);
      return;
    }
    att.lastRecvSeq = frame.seq;
    ws.serializeAttachment(att);

    if (frame.kind === 'ping') {
      this.sendFrame(ws, { kind: 'pong', epoch: room.epoch, body: {} });
      return;
    }

    if (frame.kind === 'pong') {
      return;
    }

    if (isMediaSignalingKind(frame.kind)) {
      // Only approved learner/helper peers may exchange SDP/ICE, and only for the active epoch.
      if (member.role === 'pending' || (room.state !== 'APPROVED' && room.state !== 'CONNECTING' && room.state !== 'LIVE')) {
        ws.close(1008, 'not_approved');
        return;
      }
      if (frame.epoch !== room.epoch) {
        return;
      }
      const peerWs = this.findPeerSocket(member.role);
      if (!peerWs) {
        this.sendFrame(ws, { kind: 'peer-away', epoch: room.epoch, body: {} });
        return;
      }
      this.sendFrame(peerWs, {
        kind: frame.kind,
        epoch: room.epoch,
        body: frame.body,
      } as Omit<SignalingFrame, 'v' | 'seq'>);
    }
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    const att = ws.deserializeAttachment() as SocketAttachment | null;
    if (!att) return;
    const room = this.getRoom();
    if (!room || room.state === 'ENDED') return;

    // Ignore close events from a superseded socket when a newer socket for the same member exists.
    const remainingForMember = this.findSocketsByMember(att.memberId).filter((s) => s !== ws);
    if (remainingForMember.length > 0) {
      return;
    }

    this.sql.exec('UPDATE members SET connected = 0 WHERE member_id = ?', att.memberId);

    // If an active member disconnects during an approved/live session, start 30s grace timer.
    if (
      (att.role === 'learner' || att.role === 'helper') &&
      (room.state === 'APPROVED' || room.state === 'CONNECTING' || room.state === 'LIVE')
    ) {
      const graceExpiresAt = Math.min(room.expires_at, Date.now() + DEFAULT_RATE_LIMITS.gracePeriodMs);
      this.sql.exec('UPDATE room_state SET grace_expires_at = ? WHERE id = 1', graceExpiresAt);
      const updated = this.getRoom();
      if (updated) {
        const peer = this.findPeerSocket(att.role);
        if (peer) {
          this.sendFrame(peer, { kind: 'peer-away', epoch: updated.epoch, body: {} });
        }
        await this.scheduleNextAlarm(updated);
      }
    }
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }
}
