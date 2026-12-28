import { DurableObject } from 'cloudflare:workers';

/**
 * SQLite-backed Durable Object authority for a single Handover room.
 * Ticket A4 implements membership persistence, invite redemption, consent,
 * epoch rotation, expiry alarms, and hibernating WebSocket attachments.
 */
export class Room extends DurableObject {
  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/internal/ping') {
      // Verify SQLite storage is accessible without creating user-visible room state.
      const row = this.ctx.storage.sql
        .exec<{ ok: number }>('SELECT 1 AS ok')
        .one();
      return Response.json({ ok: row.ok === 1 });
    }
    return Response.json({ error: { code: 'NOT_FOUND', retryable: false, requestId: 'internal' } }, { status: 404 });
  }
}
