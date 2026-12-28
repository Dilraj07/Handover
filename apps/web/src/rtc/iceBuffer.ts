export interface BufferedIceCandidate {
  readonly negotiationId: string;
  readonly candidate: RTCIceCandidateInit | null;
  readonly enqueuedAtMs: number;
}

export const MAX_BUFFERED_ICE_CANDIDATES = 128;
export const MAX_BUFFERED_ICE_AGE_MS = 10_000;

/**
 * Bounded per-negotiation ICE candidate buffer (docs/spec/05-media.md).
 * Caps entries at 128 and age at 10 seconds to prevent unbounded growth during glare or stalls.
 */
export class BoundedIceBuffer {
  private entries: BufferedIceCandidate[] = [];

  constructor(
    private readonly maxEntries = MAX_BUFFERED_ICE_CANDIDATES,
    private readonly maxAgeMs = MAX_BUFFERED_ICE_AGE_MS,
  ) {}

  get size(): number {
    return this.entries.length;
  }

  pruneExpired(nowMs = Date.now()): void {
    this.entries = this.entries.filter((entry) => nowMs - entry.enqueuedAtMs <= this.maxAgeMs);
  }

  push(
    negotiationId: string,
    candidate: RTCIceCandidateInit | null,
    nowMs = Date.now(),
  ): { ok: true } | { ok: false; reason: 'OVERFLOW' } {
    this.pruneExpired(nowMs);
    if (this.entries.length >= this.maxEntries) {
      return { ok: false, reason: 'OVERFLOW' };
    }
    this.entries.push({ negotiationId, candidate, enqueuedAtMs: nowMs });
    return { ok: true };
  }

  drain(negotiationId: string, nowMs = Date.now()): Array<RTCIceCandidateInit | null> {
    this.pruneExpired(nowMs);
    const matching: Array<RTCIceCandidateInit | null> = [];
    const remaining: BufferedIceCandidate[] = [];
    for (const entry of this.entries) {
      if (entry.negotiationId === negotiationId) {
        matching.push(entry.candidate);
      } else {
        remaining.push(entry);
      }
    }
    this.entries = remaining;
    return matching;
  }

  clear(): void {
    this.entries = [];
  }
}
