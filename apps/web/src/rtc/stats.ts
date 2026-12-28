export interface RtcInboundSample {
  readonly timestampMs: number;
  readonly bytesReceived: number;
  readonly framesDecoded: number;
  readonly packetsLost: number;
  readonly packetsReceived: number;
}

export interface RtcQualityDelta {
  readonly elapsedSec: number;
  readonly bitrateBps: number;
  readonly fps: number;
  readonly packetLossRatio: number | null;
}

/**
 * Computes safe stats deltas between consecutive getStats samples.
 * Guards counter resets, paused streams, and zero denominators.
 * Never stores or logs IP addresses, SDP, or TURN credentials.
 */
export function computeRtcQualityDelta(
  prev: RtcInboundSample,
  curr: RtcInboundSample,
): RtcQualityDelta | null {
  const dtMs = curr.timestampMs - prev.timestampMs;
  if (!Number.isFinite(dtMs) || dtMs <= 0) {
    return null;
  }
  // Guard counter resets (e.g., track restart or browser reset).
  if (
    curr.bytesReceived < prev.bytesReceived ||
    curr.framesDecoded < prev.framesDecoded ||
    curr.packetsLost < prev.packetsLost ||
    curr.packetsReceived < prev.packetsReceived
  ) {
    return null;
  }

  const elapsedSec = dtMs / 1000;
  const dBytes = curr.bytesReceived - prev.bytesReceived;
  const dFrames = curr.framesDecoded - prev.framesDecoded;
  const dLost = curr.packetsLost - prev.packetsLost;
  const dRecv = curr.packetsReceived - prev.packetsReceived;
  const totalPackets = dLost + dRecv;

  return {
    elapsedSec,
    bitrateBps: (dBytes * 8) / elapsedSec,
    fps: dFrames / elapsedSec,
    packetLossRatio: totalPackets > 0 ? dLost / totalPackets : null,
  };
}
