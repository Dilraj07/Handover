export interface BrowserCapabilities {
  readonly secureContext: boolean;
  readonly mediaDevices: boolean;
  readonly webRtc: boolean;
  readonly webAssembly: boolean;
  readonly worker: boolean;
}

/**
 * Passive capability probe — never requests camera or microphone permission.
 */
export function detectCapabilities(target: {
  isSecureContext?: boolean;
  navigator?: { mediaDevices?: { getUserMedia?: unknown } };
  RTCPeerConnection?: unknown;
  WebAssembly?: unknown;
  Worker?: unknown;
}): BrowserCapabilities {
  return {
    secureContext: Boolean(target.isSecureContext),
    mediaDevices: typeof target.navigator?.mediaDevices?.getUserMedia === 'function',
    webRtc: typeof target.RTCPeerConnection === 'function',
    webAssembly: typeof target.WebAssembly === 'object' && target.WebAssembly !== null,
    worker: typeof target.Worker === 'function',
  };
}
