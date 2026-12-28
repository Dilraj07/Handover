import { describe, expect, it } from 'vitest';
import { ErrorEnvelopeSchema, HealthzResponseSchema, ReadyzResponseSchema } from './health.js';

describe('health and error contracts', () => {
  it('validates healthz payload and rejects extra fields', () => {
    expect(
      HealthzResponseSchema.safeParse({
        status: 'ok',
        service: 'handover-signal',
        protocolVersion: 1,
        environment: 'local',
      }).success,
    ).toBe(true);

    expect(
      HealthzResponseSchema.safeParse({
        status: 'ok',
        service: 'handover-signal',
        protocolVersion: 1,
        environment: 'local',
        secret: 'nope',
      }).success,
    ).toBe(false);
  });

  it('validates readyz payload', () => {
    expect(
      ReadyzResponseSchema.safeParse({
        status: 'ready',
        service: 'handover-signal',
        checks: {
          config: 'ok',
          roomsBinding: 'ok',
          turn: 'unconfigured',
          library: 'disabled',
        },
      }).success,
    ).toBe(true);
  });

  it('validates error envelope', () => {
    expect(
      ErrorEnvelopeSchema.safeParse({
        error: {
          code: 'NOT_FOUND',
          retryable: false,
          requestId: 'req-123',
        },
      }).success,
    ).toBe(true);
  });
});
