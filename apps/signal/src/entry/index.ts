import {
  CreateRoomRequestSchema,
  ErrorEnvelopeSchema,
  HealthzResponseSchema,
  ReadyzResponseSchema,
  RoomIdSchema,
  parseAppConfig,
  type ErrorCode,
} from '@handover/contracts';
import { DEFAULT_RATE_LIMITS, TokenBucketLimiter } from '../limits/index.js';
import { constantTimeEqual, parseCookieValue, randomHex, roomCookieName } from '../room/crypto.js';
import { Room } from '../room/Room.js';

export { Room };

export interface SignalEnv {
  ASSETS?: Fetcher;
  ROOMS?: DurableObjectNamespace<Room>;
  APP_ORIGIN: string;
  ENVIRONMENT: string;
  PROTOCOL_VERSION: string;
  INVITE_TTL_SEC?: string;
  ROOM_TTL_SEC?: string;
  MAX_REF_BYTES?: string;
  ENABLE_LIBRARY?: string;
  ENABLE_GUIDANCE_V2?: string;
  ENABLE_LIVE_SELECTION?: string;
  ENABLE_OBJECT_TRACKING?: string;
  ENABLE_GUIDANCE_ACTIONS?: string;
  TURN_ISSUER_URL?: string;
  TURN_API_TOKEN?: string;
}

const createLimiter = new TokenBucketLimiter(
  DEFAULT_RATE_LIMITS.createPerMinute,
  DEFAULT_RATE_LIMITS.createPerMinute / 60,
);
const joinLimiter = new TokenBucketLimiter(
  DEFAULT_RATE_LIMITS.joinAttemptsPerMinute,
  DEFAULT_RATE_LIMITS.joinAttemptsPerMinute / 60,
);

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(self), microphone=(self)',
  'Cache-Control': 'no-store',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' blob: data:; connect-src 'self' wss:; worker-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
};

function withHeaders(response: Response, extra?: Record<string, string>): Response {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    headers.set(k, v);
  }
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      headers.set(k, v);
    }
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function jsonResponse(body: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return withHeaders(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    }),
    extraHeaders,
  );
}

function errorResponse(code: ErrorCode, status: number, retryable: boolean, extraHeaders?: Record<string, string>): Response {
  const requestId = crypto.randomUUID();
  const payload = ErrorEnvelopeSchema.parse({
    error: { code, retryable, requestId },
  });
  return jsonResponse(payload, status, extraHeaders);
}

function safeParseConfig(env: SignalEnv) {
  try {
    return parseAppConfig({
      APP_ORIGIN: env.APP_ORIGIN,
      ENVIRONMENT: env.ENVIRONMENT,
      PROTOCOL_VERSION: env.PROTOCOL_VERSION,
      INVITE_TTL_SEC: env.INVITE_TTL_SEC,
      ROOM_TTL_SEC: env.ROOM_TTL_SEC,
      MAX_REF_BYTES: env.MAX_REF_BYTES,
      ENABLE_LIBRARY: env.ENABLE_LIBRARY,
      ENABLE_GUIDANCE_V2: env.ENABLE_GUIDANCE_V2,
      ENABLE_LIVE_SELECTION: env.ENABLE_LIVE_SELECTION,
      ENABLE_OBJECT_TRACKING: env.ENABLE_OBJECT_TRACKING,
      ENABLE_GUIDANCE_ACTIONS: env.ENABLE_GUIDANCE_ACTIONS,
    });
  } catch {
    return null;
  }
}

function isExactOrigin(request: Request, expectedOrigin: string): boolean {
  const origin = request.headers.get('Origin');
  return origin !== null && origin === expectedOrigin;
}

function rateLimitKey(request: Request, scope: string): string {
  // Coarse ephemeral bucket key; never persisted to DB or logged.
  const client = request.headers.get('CF-Connecting-IP') ?? 'local';
  return `${scope}:${client}`;
}

export async function handleRequest(request: Request, env: SignalEnv): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (path === '/healthz') {
    const config = safeParseConfig(env);
    if (!config) {
      return errorResponse('INTERNAL_ERROR', 500, false);
    }
    const payload = HealthzResponseSchema.parse({
      status: 'ok',
      service: 'handover-signal',
      protocolVersion: config.PROTOCOL_VERSION,
      environment: config.ENVIRONMENT,
    });
    return jsonResponse(payload, 200);
  }

  if (path === '/readyz') {
    const config = safeParseConfig(env);
    let roomsBindingOk = false;
    if (env.ROOMS) {
      try {
        const stub = env.ROOMS.get(env.ROOMS.idFromName('__readyz_probe__'));
        const res = await stub.fetch('https://internal/internal/ping');
        roomsBindingOk = res.ok;
      } catch {
        roomsBindingOk = false;
      }
    }

    const ready = config !== null && roomsBindingOk;
    const turnConfigured = Boolean(env.TURN_ISSUER_URL && env.TURN_API_TOKEN);
    const payload = ReadyzResponseSchema.parse({
      status: ready ? 'ready' : 'degraded',
      service: 'handover-signal',
      checks: {
        config: config ? 'ok' : 'error',
        roomsBinding: roomsBindingOk ? 'ok' : 'error',
        turn: turnConfigured ? 'configured' : 'unconfigured',
        library: config?.ENABLE_LIBRARY ? 'enabled' : 'disabled',
      },
    });
    return jsonResponse(payload, ready ? 200 : 503);
  }

  // Always handle /api/* in the Worker so SPA routing never swallows API errors.
  if (path === '/api' || path.startsWith('/api/')) {
    const config = safeParseConfig(env);
    if (!config || !env.ROOMS) {
      return errorResponse('DEPENDENCY_UNAVAILABLE', 503, true);
    }

    const secureCookie = config.APP_ORIGIN.startsWith('https://');

    // POST /api/v1/rooms
    if (path === '/api/v1/rooms' && method === 'POST') {
      if (!isExactOrigin(request, config.APP_ORIGIN)) {
        return errorResponse('FORBIDDEN', 403, false);
      }
      const limit = createLimiter.consume(rateLimitKey(request, 'create'));
      if (!limit.allowed) {
        return errorResponse('RATE_LIMITED', 429, true, { 'Retry-After': String(limit.retryAfterSec) });
      }
      const raw = await request.text();
      let json: unknown;
      try {
        json = JSON.parse(raw);
      } catch {
        return errorResponse('BAD_REQUEST', 400, false);
      }
      if (!CreateRoomRequestSchema.safeParse(json).success) {
        return errorResponse('BAD_REQUEST', 400, false);
      }

      const roomId = randomHex(16);
      const stub = env.ROOMS.get(env.ROOMS.idFromName(roomId));
      const doRes = await stub.fetch('https://internal/internal/create', {
        method: 'POST',
        headers: {
          'X-Room-Id': roomId,
          'X-Invite-TTL-Sec': String(config.INVITE_TTL_SEC),
          'X-Room-TTL-Sec': String(config.ROOM_TTL_SEC),
          'X-Secure-Cookie': String(secureCookie),
        },
      });
      return withHeaders(doRes);
    }

    // /api/v1/rooms/{id}[/{action}]
    const roomMatch = /^\/api\/v1\/rooms\/([^/]+)(?:\/([^/]+))?$/.exec(path);
    if (roomMatch) {
      const roomId = roomMatch[1] as string;
      const action = roomMatch[2];
      if (!RoomIdSchema.safeParse(roomId).success) {
        return errorResponse('NOT_FOUND', 404, false);
      }

      if (action === 'guidance-capabilities' && (method === 'GET' || method === 'PUT')) {
        if (!config.ENABLE_GUIDANCE_V2) return errorResponse('NOT_FOUND', 404, false);
        if (method === 'PUT' && !isExactOrigin(request, config.APP_ORIGIN)) {
          return errorResponse('FORBIDDEN', 403, false);
        }
        const cookie = request.headers.get('Cookie');
        if (!cookie || !parseCookieValue(cookie, roomCookieName(roomId))) {
          return errorResponse('UNAUTHORIZED', 401, false);
        }
        const features = [
          config.ENABLE_LIVE_SELECTION ? 'liveSelection' : '',
          config.ENABLE_OBJECT_TRACKING ? 'objectTracking' : '',
          config.ENABLE_GUIDANCE_ACTIONS ? 'actions' : '',
        ].filter(Boolean);
        const stub = env.ROOMS.get(env.ROOMS.idFromName(roomId));
        return withHeaders(await stub.fetch('https://internal/internal/guidance-capabilities', {
          method,
          headers: {
            Cookie: cookie,
            'X-CSRF': request.headers.get('X-CSRF') ?? '',
            'X-Guidance-Features': features.join(','),
          },
          ...(method === 'PUT' ? { body: request.body } : {}),
        }));
      }

      const stub = env.ROOMS.get(env.ROOMS.idFromName(roomId));
      const cookie = request.headers.get('Cookie') ?? '';
      const csrf = request.headers.get('X-CSRF') ?? '';

      if (!action && method === 'GET') {
        const doRes = await stub.fetch('https://internal/internal/state', {
          method: 'GET',
          headers: { Cookie: cookie },
        });
        return withHeaders(doRes);
      }

      if (!action && method === 'DELETE') {
        if (!isExactOrigin(request, config.APP_ORIGIN)) {
          return errorResponse('FORBIDDEN', 403, false);
        }
        const doRes = await stub.fetch('https://internal/internal/delete', {
          method: 'DELETE',
          headers: { Cookie: cookie, 'X-CSRF': csrf },
        });
        return withHeaders(doRes);
      }

      if (action === 'redeem' && method === 'POST') {
        if (!isExactOrigin(request, config.APP_ORIGIN)) {
          return errorResponse('FORBIDDEN', 403, false);
        }
        const limit = joinLimiter.consume(rateLimitKey(request, `redeem:${roomId}`));
        if (!limit.allowed) {
          return errorResponse('RATE_LIMITED', 429, true, { 'Retry-After': String(limit.retryAfterSec) });
        }
        const bodyText = await request.text();
        const doRes = await stub.fetch('https://internal/internal/redeem', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Secure-Cookie': String(secureCookie),
          },
          body: bodyText,
        });
        return withHeaders(doRes);
      }

      if (action === 'decision' && method === 'POST') {
        if (!isExactOrigin(request, config.APP_ORIGIN)) {
          return errorResponse('FORBIDDEN', 403, false);
        }
        const bodyText = await request.text();
        const doRes = await stub.fetch('https://internal/internal/decision', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: cookie,
            'X-CSRF': csrf,
          },
          body: bodyText,
        });
        return withHeaders(doRes);
      }

      if (action === 'invite' && method === 'POST') {
        if (!isExactOrigin(request, config.APP_ORIGIN)) {
          return errorResponse('FORBIDDEN', 403, false);
        }
        const doRes = await stub.fetch('https://internal/internal/invite', {
          method: 'POST',
          headers: {
            Cookie: cookie,
            'X-CSRF': csrf,
            'X-Invite-TTL-Sec': String(config.INVITE_TTL_SEC),
          },
        });
        return withHeaders(doRes);
      }

      if (action === 'turn' && method === 'POST') {
        if (!isExactOrigin(request, config.APP_ORIGIN)) {
          return errorResponse('FORBIDDEN', 403, false);
        }
        const stateRes = await stub.fetch('https://internal/internal/state', {
          method: 'GET',
          headers: { Cookie: cookie },
        });
        if (!stateRes.ok) {
          return withHeaders(stateRes);
        }
        const stateData = (await stateRes.json()) as { role: string; csrf: string };
        if (stateData.role === 'pending' || !constantTimeEqual(csrf, stateData.csrf)) {
          return errorResponse('FORBIDDEN', 403, false);
        }
        if (!env.TURN_ISSUER_URL || !env.TURN_API_TOKEN) {
          return errorResponse('DEPENDENCY_UNAVAILABLE', 503, false);
        }
        // Authorized TURN issuer integration lands once relay provider is selected (ticket A5/M1 network-ready).
        return errorResponse('DEPENDENCY_UNAVAILABLE', 503, false);
      }

      if (action === 'socket' && method === 'GET') {
        if (!isExactOrigin(request, config.APP_ORIGIN)) {
          return errorResponse('FORBIDDEN', 403, false);
        }
        const upgradeHeaders = new Headers(request.headers);
        return stub.fetch(
          new Request('https://internal/internal/socket', {
            method: 'GET',
            headers: upgradeHeaders,
          }),
        );
      }
    }

    return errorResponse('NOT_FOUND', 404, false);
  }

  if (env.ASSETS) {
    const assetRes = await env.ASSETS.fetch(request);
    const contentType = assetRes.headers.get('content-type') ?? '';
    if (contentType.includes('text/html') || /^\/assets\/trackingWorker-[\w-]+\.js$/.test(path)) {
      return withHeaders(assetRes);
    }
    const headers = new Headers(assetRes.headers);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Referrer-Policy', 'no-referrer');
    return new Response(assetRes.body, {
      status: assetRes.status,
      statusText: assetRes.statusText,
      headers,
    });
  }

  return errorResponse('NOT_FOUND', 404, false);
}

export default {
  async fetch(request: Request, env: SignalEnv): Promise<Response> {
    return handleRequest(request, env);
  },
} satisfies ExportedHandler<SignalEnv>;
