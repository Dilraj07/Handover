import { z } from 'zod';
import { ActiveRoleSchema, EpochSchema, parseBoundedJson } from './primitives.js';
import { MAX_CONTROL_JSON_BYTES, MAX_NEGOTIATED_CHUNK_BYTES } from './protocol.js';

export const GUIDANCE_FEATURES = ['liveSelection', 'objectTracking', 'actions'] as const;
const GuidanceVersionSchema = z.union([z.literal(1), z.literal(2)]);
const GuidanceFeaturesSchema = z.array(z.enum(GUIDANCE_FEATURES)).max(GUIDANCE_FEATURES.length)
  .refine((features) => new Set(features).size === features.length, 'Duplicate guidance feature');

export const GuidanceOfferSchema = z.object({
  epoch: EpochSchema,
  supportedGuidanceVersions: z.array(GuidanceVersionSchema).min(1).max(2)
    .refine((versions) => versions.includes(1) && new Set(versions).size === versions.length, 'Expected unique versions with v1 fallback'),
  features: GuidanceFeaturesSchema,
}).strict();

export const GuidanceCapabilitiesSchema = z.object({
  epoch: EpochSchema,
  commonGuidanceVersion: GuidanceVersionSchema,
  commonFeatures: GuidanceFeaturesSchema,
}).strict();

export type GuidanceOffer = z.infer<typeof GuidanceOfferSchema>;
export type GuidanceCapabilities = z.infer<typeof GuidanceCapabilitiesSchema>;

export const GuidanceV2HelloSchema = z.object({
  v: z.literal(2),
  epoch: EpochSchema,
  seq: z.literal(1),
  kind: z.literal('hello'),
  body: z.object({
    role: ActiveRoleSchema,
    capabilities: GuidanceFeaturesSchema,
    maxChunk: z.number().int().min(1).max(MAX_NEGOTIATED_CHUNK_BYTES),
    buildMajor: z.literal(2),
  }).strict(),
}).strict();

export type GuidanceV2Hello = z.infer<typeof GuidanceV2HelloSchema>;

export function decodeGuidanceV2Hello(raw: string): GuidanceV2Hello | null {
  const decoded = parseBoundedJson(raw, MAX_CONTROL_JSON_BYTES);
  if (!decoded.ok) return null;
  const hello = GuidanceV2HelloSchema.safeParse(decoded.value);
  return hello.success ? hello.data : null;
}

export function negotiateGuidanceCapabilities(
  epoch: number,
  local: GuidanceOffer | undefined,
  remote: GuidanceOffer | undefined,
  allowed: readonly string[],
): GuidanceCapabilities {
  if (local?.epoch !== epoch || remote?.epoch !== epoch ||
    !local.supportedGuidanceVersions.includes(2) || !remote.supportedGuidanceVersions.includes(2)) {
    return { epoch, commonGuidanceVersion: 1, commonFeatures: [] };
  }

  const commonFeatures: GuidanceCapabilities['commonFeatures'] = [];
  for (const feature of GUIDANCE_FEATURES) {
    if (!allowed.includes(feature) || !local.features.includes(feature) || !remote.features.includes(feature)) break;
    commonFeatures.push(feature);
  }
  return { epoch, commonGuidanceVersion: 2, commonFeatures };
}
