import { describe, expect, it } from 'vitest';
import { detectCapabilities } from './capabilities.js';

describe('detectCapabilities', () => {
  it('reports all supported when secure context and APIs exist', () => {
    const caps = detectCapabilities({
      isSecureContext: true,
      navigator: { mediaDevices: { getUserMedia: () => undefined } },
      RTCPeerConnection: function Peer() {},
      WebAssembly: {},
      Worker: function W() {},
    });

    expect(caps).toEqual({
      secureContext: true,
      mediaDevices: true,
      webRtc: true,
      webAssembly: true,
      worker: true,
    });
  });

  it('reports missing HTTPS and camera APIs cleanly without throwing', () => {
    expect(detectCapabilities({ isSecureContext: false })).toEqual({
      secureContext: false,
      mediaDevices: false,
      webRtc: false,
      webAssembly: false,
      worker: false,
    });
  });
});
