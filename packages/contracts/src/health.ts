import { z } from 'zod';

export const HealthzResponseSchema = z
  .object({
    status: z.literal('ok'),
    service: z.literal('handover-signal'),
    protocolVersion: z.number().int().positive(),
    environment: z.enum(['local', 'staging', 'production']),
  })
  .strict();

export type HealthzResponse = z.infer<typeof HealthzResponseSchema>;

export const ReadyzResponseSchema = z
  .object({
    status: z.enum(['ready', 'degraded']),
    service: z.literal('handover-signal'),
    checks: z
      .object({
        config: z.enum(['ok', 'error']),
        roomsBinding: z.enum(['ok', 'error']),
        turn: z.enum(['configured', 'unconfigured']),
        library: z.enum(['enabled', 'disabled']),
      })
      .strict(),
  })
  .strict();

export type ReadyzResponse = z.infer<typeof ReadyzResponseSchema>;

export const ErrorCodeSchema = z.enum([
  'BAD_REQUEST',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'EXPIRED',
  'PAYLOAD_TOO_LARGE',
  'RATE_LIMITED',
  'DEPENDENCY_UNAVAILABLE',
  'INTERNAL_ERROR',
]);

export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const ErrorEnvelopeSchema = z
  .object({
    error: z
      .object({
        code: ErrorCodeSchema,
        retryable: z.boolean(),
        requestId: z.string().min(1).max(128),
      })
      .strict(),
  })
  .strict();

export type ErrorEnvelope = z.infer<typeof ErrorEnvelopeSchema>;
