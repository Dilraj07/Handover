import { describe, expect, it, vi } from 'vitest';

// Mock cloudflare:workers module for Node unit tests; real DO binding is verified by npm run test:rooms.
vi.mock('cloudflare:workers', () => ({
  DurableObject: class DurableObject {
    constructor(
      readonly ctx?: unknown,
      readonly env?: unknown,
    ) {}
  },
}));

import { handleRequest, type SignalEnv } from './index.js';

function makeEnv(overrides?: Partial<SignalEnv>): SignalEnv {
  return {
    APP_ORIGIN: 'http://127.0.0.1:8787',
    ENVIRONMENT: 'local',
    PROTOCOL_VERSION: '1',
    INVITE_TTL_SEC: '600',
    ROOM_TTL_SEC: '3600',
    MAX_REF_BYTES: '1048576',
    ENABLE_LIBRARY: 'false',
    ...overrides,
  };
}

describe('signal Worker routing and health endpoints', () => {
  it('returns ok and security headers on /healthz', async () => {
    const res = await handleRequest(new Request('http://127.0.0.1:8787/healthz'), makeEnv());
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({
      status: 'ok',
      service: 'handover-signal',
      protocolVersion: 1,
      environment: 'local',
    });
  });

  it('returns 500 on /healthz if config is invalid', async () => {
    const res = await handleRequest(
      new Request('http://127.0.0.1:8787/healthz'),
      makeEnv({ ENVIRONMENT: 'production', APP_ORIGIN: 'http://insecure.example' }),
    );
    expect(res.status).toBe(500);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('INTERNAL_ERROR');
  });

  it('returns 503 on /readyz when ROOMS binding is absent', async () => {
    const res = await handleRequest(new Request('http://127.0.0.1:8787/readyz'), makeEnv());
    expect(res.status).toBe(503);
    const body = (await res.json()) as { status: string; checks: { roomsBinding: string } };
    expect(body.status).toBe('degraded');
    expect(body.checks.roomsBinding).toBe('error');
  });

  it('never swallows unknown /api/v1/* routes into SPA assets', async () => {
    const assetsFetch = vi.fn(async () => new Response('<html>SPA</html>', { status: 200 }));
    const stubRooms = {} as unknown as NonNullable<SignalEnv['ROOMS']>;
    const res = await handleRequest(
      new Request('http://127.0.0.1:8787/api/v1/rooms/unknown'),
      makeEnv({ ASSETS: { fetch: assetsFetch } as unknown as Fetcher, ROOMS: stubRooms }),
    );
    expect(res.status).toBe(404);
    expect(assetsFetch).not.toHaveBeenCalled();
    expect(res.headers.get('Content-Type')).toContain('application/json');
  });

  it('returns 503 JSON on /api/v1/* when ROOMS binding is absent', async () => {
    const assetsFetch = vi.fn(async () => new Response('<html>SPA</html>', { status: 200 }));
    const res = await handleRequest(
      new Request('http://127.0.0.1:8787/api/v1/rooms'),
      makeEnv({ ASSETS: { fetch: assetsFetch } as unknown as Fetcher }),
    );
    expect(res.status).toBe(503);
    expect(assetsFetch).not.toHaveBeenCalled();
    expect(res.headers.get('Content-Type')).toContain('application/json');
  });

  it('leaves the capability route off by default without looking up a room', async () => {
    const idFromName = vi.fn();
    const res = await handleRequest(
      new Request(`http://127.0.0.1:8787/api/v1/rooms/${'a'.repeat(32)}/guidance-capabilities`),
      makeEnv({ ROOMS: { idFromName } as unknown as NonNullable<SignalEnv['ROOMS']> }),
    );
    expect(res.status).toBe(404);
    expect(idFromName).not.toHaveBeenCalled();
  });

  it('serves SPA assets for non-API routes', async () => {
    const assetsFetch = vi.fn(
      async () => new Response('<!doctype html><title>Handover</title>', { status: 200, headers: { 'Content-Type': 'text/html' } }),
    );
    const res = await handleRequest(
      new Request('http://127.0.0.1:8787/join/abc'),
      makeEnv({ ASSETS: { fetch: assetsFetch } as unknown as Fetcher }),
    );
    expect(res.status).toBe(200);
    expect(assetsFetch).toHaveBeenCalledTimes(1);
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
  });
});
