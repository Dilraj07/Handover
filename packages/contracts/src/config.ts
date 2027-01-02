import { z } from 'zod';

export const EnvironmentSchema = z.enum(['local', 'staging', 'production']);
export type Environment = z.infer<typeof EnvironmentSchema>;

const FeatureSwitchSchema = z.enum(['true', 'false']).default('false').transform((value) => value === 'true');

export const AppConfigSchema = z
  .object({
    APP_ORIGIN: z
      .string()
      .url()
      .refine((value) => {
        const parsed = new URL(value);
        return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && parsed.pathname === '/' && !parsed.search && !parsed.hash;
      }, 'APP_ORIGIN must be an origin without path, query, or fragment'),
    ENVIRONMENT: EnvironmentSchema,
    PROTOCOL_VERSION: z.coerce.number().int().positive().max(100),
    INVITE_TTL_SEC: z.coerce.number().int().min(60).max(3600).default(600),
    ROOM_TTL_SEC: z.coerce.number().int().min(300).max(14400).default(3600),
    MAX_REF_BYTES: z.coerce.number().int().min(65536).max(5_242_880).default(1_048_576),
    ENABLE_LIBRARY: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
    ENABLE_GUIDANCE_V2: FeatureSwitchSchema,
    ENABLE_LIVE_SELECTION: FeatureSwitchSchema,
    ENABLE_OBJECT_TRACKING: FeatureSwitchSchema,
    ENABLE_GUIDANCE_ACTIONS: FeatureSwitchSchema,
  })
  .strict()
  .superRefine((cfg, ctx) => {
    if (cfg.ENVIRONMENT !== 'local' && !cfg.APP_ORIGIN.startsWith('https://')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['APP_ORIGIN'],
        message: 'APP_ORIGIN must use https:// outside local environment',
      });
    }
    if (cfg.INVITE_TTL_SEC > cfg.ROOM_TTL_SEC) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['INVITE_TTL_SEC'],
        message: 'INVITE_TTL_SEC cannot exceed ROOM_TTL_SEC',
      });
    }
  });

export type AppConfigInput = z.input<typeof AppConfigSchema>;
export type AppConfig = z.output<typeof AppConfigSchema>;

export function parseAppConfig(raw: Record<string, unknown>): AppConfig {
  return AppConfigSchema.parse({
    APP_ORIGIN: raw['APP_ORIGIN'],
    ENVIRONMENT: raw['ENVIRONMENT'],
    PROTOCOL_VERSION: raw['PROTOCOL_VERSION'],
    INVITE_TTL_SEC: raw['INVITE_TTL_SEC'],
    ROOM_TTL_SEC: raw['ROOM_TTL_SEC'],
    MAX_REF_BYTES: raw['MAX_REF_BYTES'],
    ENABLE_LIBRARY: raw['ENABLE_LIBRARY'],
    ENABLE_GUIDANCE_V2: raw['ENABLE_GUIDANCE_V2'],
    ENABLE_LIVE_SELECTION: raw['ENABLE_LIVE_SELECTION'],
    ENABLE_OBJECT_TRACKING: raw['ENABLE_OBJECT_TRACKING'],
    ENABLE_GUIDANCE_ACTIONS: raw['ENABLE_GUIDANCE_ACTIONS'],
  });
}
