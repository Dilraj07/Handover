import { describe, expect, it } from 'vitest';
import { TokenBucketLimiter } from './index.js';

describe('TokenBucketLimiter', () => {
  it('enforces capacity and refills over time', () => {
    const limiter = new TokenBucketLimiter(2, 1); // 2 burst, 1/sec refill
    expect(limiter.consume('k', 1000)).toEqual({ allowed: true, retryAfterSec: 0 });
    expect(limiter.consume('k', 1000)).toEqual({ allowed: true, retryAfterSec: 0 });

    const blocked = limiter.consume('k', 1000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBe(1);

    expect(limiter.consume('k', 2000)).toEqual({ allowed: true, retryAfterSec: 0 });
  });

  it('bounds memory by evicting oldest buckets', () => {
    const limiter = new TokenBucketLimiter(1, 0.1, 2);
    expect(limiter.consume('a', 0).allowed).toBe(true);
    expect(limiter.consume('b', 0).allowed).toBe(true);
    expect(limiter.consume('c', 0).allowed).toBe(true);
    // 'a' was evicted, so it gets a fresh bucket
    expect(limiter.consume('a', 0).allowed).toBe(true);
  });
});
