import {
  ErrorEnvelopeSchema,
  HealthzResponseSchema,
  ReadyzResponseSchema,
  parseAppConfig,
  type ErrorCode,
} from '@handover/contracts';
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
  TURN_ISSUER_URL?: string;
  TURN_API_TOKEN?: string;
}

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

function jsonResponse(body: unknown, status = 200): Response {
  return withHeaders(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    }),
  );
}

function errorResponse(code: ErrorCode, status: number, retryable: boolean): Response {
  const requestId = crypto.randomUUID();
  const payload = ErrorEnvelopeSchema.parse({
    error: { code, retryable, requestId },
  });
  return jsonResponse(payload, status);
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
    });
  } catch {
    return null;
  }
}

export async function handleRequest(request: Request, env: SignalEnv): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;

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
    return errorResponse('NOT_FOUND', 404, false);
  }

  if (env.ASSETS) {
    const assetRes = await env.ASSETS.fetch(request);
    // Keep immutable caching for hashed JS/CSS/WASM assets, no-store on HTML.
    const contentType = assetRes.headers.get('content-type') ?? '';
    if (contentType.includes('text/html')) {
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
