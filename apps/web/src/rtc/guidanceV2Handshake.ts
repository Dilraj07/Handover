import {
  DEFAULT_CHUNK_BYTES,
  decodeGuidanceV2Hello,
  type ActiveRole,
  type GuidanceCapabilities,
  type GuidanceV2Hello,
} from '@handover/contracts';

export const GUIDANCE_V2_CHANNEL_LABEL = 'guidance.v2';

export function bindGuidanceV2Handshake(
  channel: RTCDataChannel,
  role: ActiveRole,
  agreement: Promise<GuidanceCapabilities | null>,
  onReadyChange: (ready: boolean) => void,
): () => void {
  let closed = false;
  let sent = false;
  let sawMessage = false;
  let verified = false;

  function close(): void {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    channel.onopen = null;
    channel.onmessage = null;
    channel.onclose = null;
    channel.onerror = null;
    channel.close();
    onReadyChange(false);
  }

  const timer = setTimeout(close, 2_500);

  function markReady(): void {
    if (!sent || !verified) return;
    clearTimeout(timer);
    onReadyChange(true);
  }

  async function sendHello(): Promise<void> {
    const common = await agreement;
    if (closed || sent) return;
    if (!common || channel.readyState !== 'open') return close();
    const hello: GuidanceV2Hello = {
      v: 2,
      epoch: common.epoch,
      seq: 1,
      kind: 'hello',
      body: { role, capabilities: common.commonFeatures, maxChunk: DEFAULT_CHUNK_BYTES, buildMajor: 2 },
    };
    try {
      channel.send(JSON.stringify(hello));
      sent = true;
      markReady();
    } catch {
      close();
    }
  }

  channel.onopen = () => { void sendHello(); };
  channel.onclose = close;
  channel.onerror = close;
  channel.onmessage = async (event) => {
    if (closed) return;
    if (sawMessage || typeof event.data !== 'string') return close();
    sawMessage = true;

    const hello = decodeGuidanceV2Hello(event.data);
    if (!hello || hello.body.role === role) return close();
    const common = await agreement;
    if (closed) return;
    if (!common || hello.epoch !== common.epoch || hello.body.capabilities.length !== common.commonFeatures.length ||
      !common.commonFeatures.every((feature) => hello.body.capabilities.includes(feature))) return close();
    verified = true;
    markReady();
  };

  if (channel.readyState === 'open') void sendHello();
  return close;
}
