/**
 * Default rate-limit parameters from docs/spec/11-trust.md.
 * Enforcement lands with room endpoints in ticket A4.
 */
export const DEFAULT_RATE_LIMITS = {
  createPerMinute: 5,
  joinAttemptsPerMinute: 10,
  signalingBurst: 100,
  signalingRefillPerSecond: 30,
  maxSignalingFrameBytes: 64 * 1024,
} as const;
