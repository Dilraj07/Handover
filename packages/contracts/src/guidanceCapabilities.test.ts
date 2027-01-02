import { expect, it } from 'vitest';
import { decodeGuidanceV2Hello, type GuidanceV2Hello } from './guidanceCapabilities.js';
import { decodeControlMessage, MAX_CONTROL_JSON_BYTES } from './protocol.js';

it('keeps the v2 hello separate from legacy control and bounds its decoder', () => {
  const hello: GuidanceV2Hello = {
    v: 2, epoch: 7, seq: 1, kind: 'hello',
    body: { role: 'learner', capabilities: [], maxChunk: 8192, buildMajor: 2 },
  };
  const raw = JSON.stringify(hello);
  expect(decodeGuidanceV2Hello(raw)).toEqual(hello);
  expect(decodeControlMessage(raw).ok).toBe(false);
  expect(decodeGuidanceV2Hello(raw.padEnd(MAX_CONTROL_JSON_BYTES + 1, ' '))).toBeNull();
  expect(decodeGuidanceV2Hello(JSON.stringify({ ...hello, seq: 2 }))).toBeNull();
  expect(decodeGuidanceV2Hello(JSON.stringify({ ...hello, body: { ...hello.body, role: 'pending' } }))).toBeNull();
  expect(decodeGuidanceV2Hello(JSON.stringify({ ...hello, body: { ...hello.body, unexpected: true } }))).toBeNull();
});
