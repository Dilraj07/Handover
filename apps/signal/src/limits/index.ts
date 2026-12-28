/**
 * Default rate-limit parameters from docs/spec/11-trust.md.
 */
export const DEFAULT_RATE_LIMITS = {
  createPerMinute: 5,
  joinAttemptsPerMinute: 10,
  turnPerMinute: 10,
  signalingBurst: 100,
  signalingRefillPerSecond: 30,
  maxSignalingFrameBytes: 64 * 1024,
  gracePeriodMs: 30_000,
  warningWindowMs: 5 * 60_000,
} as const;

interface Bucket {
  tokens: number;
  lastRefillMs: number;
}

/**
 * Bounded per-isolate token bucket limiter (coarse edge guard — never stores long-term IP logs).
 */
export class TokenBucketLimiter {
  private readonly buckets = new Map<string, Bucket>();

  constructor(
    private readonly capacity: number,
    private readonly refillPerSecond: number,
    private readonly maxBuckets = 10_000,
  ) {}

  consume(key: string, nowMs = Date.now()): { allowed: boolean; retryAfterSec: number } {
    let bucket = this.buckets.get(key);
    if (!bucket) {
      if (this.buckets.size >= this.maxBuckets) {
        const oldestKey = this.buckets.keys().next().value;
        if (oldestKey !== undefined) {
          this.buckets.delete(oldestKey);
        }
      }
      bucket = { tokens: this.capacity, lastRefillMs: nowMs };
      this.buckets.set(key, bucket);
    }

    const elapsedSec = Math.max(0, (nowMs - bucket.lastRefillMs) / 1000);
    bucket.tokens = Math.min(this.capacity, bucket.tokens + elapsedSec * this.refillPerSecond);
    bucket.lastRefillMs = nowMs;

    if (bucket.tokens >= 1) {
      bucket.tokens -= 1;
      return { allowed: true, retryAfterSec: 0 };
    }

    const deficit = 1 - bucket.tokens;
    const retryAfterSec = Math.max(1, Math.ceil(deficit / this.refillPerSecond));
    return { allowed: false, retryAfterSec };
  }
}
