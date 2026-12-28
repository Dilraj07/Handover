import { describe, expect, it } from 'vitest';
import { AppConfigSchema, parseAppConfig } from './config.js';

describe('AppConfigSchema', () => {
  it('accepts valid local configuration', () => {
    const cfg = parseAppConfig({
      APP_ORIGIN: 'http://127.0.0.1:8787',
      ENVIRONMENT: 'local',
      PROTOCOL_VERSION: '1',
      INVITE_TTL_SEC: '600',
      ROOM_TTL_SEC: '3600',
      MAX_REF_BYTES: '1048576',
      ENABLE_LIBRARY: 'false',
    });

    expect(cfg.APP_ORIGIN).toBe('http://127.0.0.1:8787');
    expect(cfg.ENVIRONMENT).toBe('local');
    expect(cfg.PROTOCOL_VERSION).toBe(1);
    expect(cfg.ENABLE_LIBRARY).toBe(false);
  });

  it('rejects plain http outside local environment', () => {
    const result = AppConfigSchema.safeParse({
      APP_ORIGIN: 'http://example.workers.dev',
      ENVIRONMENT: 'staging',
      PROTOCOL_VERSION: '1',
    });

    expect(result.success).toBe(false);
  });

  it('rejects APP_ORIGIN with path or query string', () => {
    expect(
      AppConfigSchema.safeParse({
        APP_ORIGIN: 'https://example.workers.dev/app',
        ENVIRONMENT: 'production',
        PROTOCOL_VERSION: '1',
      }).success,
    ).toBe(false);

    expect(
      AppConfigSchema.safeParse({
        APP_ORIGIN: 'https://example.workers.dev/?x=1',
        ENVIRONMENT: 'production',
        PROTOCOL_VERSION: '1',
      }).success,
    ).toBe(false);
  });

  it('rejects unknown properties', () => {
    const result = AppConfigSchema.safeParse({
      APP_ORIGIN: 'http://127.0.0.1:8787',
      ENVIRONMENT: 'local',
      PROTOCOL_VERSION: '1',
      TURN_SECRET: 'should-not-be-here',
    });

    expect(result.success).toBe(false);
  });

  it('rejects INVITE_TTL_SEC greater than ROOM_TTL_SEC', () => {
    const result = AppConfigSchema.safeParse({
      APP_ORIGIN: 'http://127.0.0.1:8787',
      ENVIRONMENT: 'local',
      PROTOCOL_VERSION: '1',
      INVITE_TTL_SEC: '4000',
      ROOM_TTL_SEC: '3600',
    });

    expect(result.success).toBe(false);
  });
});
