import { describe, expect, it } from 'vitest';
import { computeRtcQualityDelta } from './stats.js';

describe('computeRtcQualityDelta', () => {
  it('computes bitrate, fps, and packet loss ratio safely', () => {
    const delta = computeRtcQualityDelta(
      { timestampMs: 1000, bytesReceived: 10_000, framesDecoded: 10, packetsLost: 1, packetsReceived: 99 },
      { timestampMs: 6000, bytesReceived: 60_000, framesDecoded: 110, packetsLost: 3, packetsReceived: 197 },
    );
    expect(delta).not.toBeNull();
    expect(delta?.elapsedSec).toBeCloseTo(5, 6);
    expect(delta?.bitrateBps).toBeCloseTo(80_000, 6);
    expect(delta?.fps).toBeCloseTo(20, 6);
    expect(delta?.packetLossRatio).toBeCloseTo(0.02, 6);
  });

  it('guards counter resets and zero denominators', () => {
    // Counter reset
    expect(
      computeRtcQualityDelta(
        { timestampMs: 1000, bytesReceived: 5000, framesDecoded: 10, packetsLost: 0, packetsReceived: 10 },
        { timestampMs: 2000, bytesReceived: 100, framesDecoded: 1, packetsLost: 0, packetsReceived: 1 },
      ),
    ).toBeNull();

    // Zero packets -> packetLossRatio is null, not NaN
    const zeroPkt = computeRtcQualityDelta(
      { timestampMs: 1000, bytesReceived: 100, framesDecoded: 5, packetsLost: 0, packetsReceived: 10 },
      { timestampMs: 2000, bytesReceived: 100, framesDecoded: 5, packetsLost: 0, packetsReceived: 10 },
    );
    expect(zeroPkt?.packetLossRatio).toBeNull();
  });
});
