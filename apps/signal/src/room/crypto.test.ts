import { describe, expect, it } from 'vitest';
import {
  buildRoomCookie,
  constantTimeEqual,
  generatePairingPhrase,
  parseCookieValue,
  randomBase64Url,
  randomHex,
  roomCookieName,
  sha256Hex,
} from './crypto.js';

describe('room crypto and cookie helpers', () => {
  it('generates valid lengths and formats', async () => {
    expect(randomHex(16)).toMatch(/^[0-9a-f]{32}$/);
    expect(randomBase64Url(32)).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(generatePairingPhrase()).toMatch(/^[a-z]+-[a-z]+-[a-z]+$/);
    const hash = await sha256Hex('handover');
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('compares strings in constant time', () => {
    expect(constantTimeEqual('abc123', 'abc123')).toBe(true);
    expect(constantTimeEqual('abc123', 'abc124')).toBe(false);
    expect(constantTimeEqual('abc', 'abcd')).toBe(false);
  });

  it('builds and parses host-only room-scoped cookies', () => {
    const roomId = '0123456789abcdef0123456789abcdef';
    const cookie = buildRoomCookie({
      roomId,
      token: 'secretToken',
      maxAgeSeconds: 3600,
      secure: true,
    });
    expect(cookie).toContain(`${roomCookieName(roomId)}=secretToken`);
    expect(cookie).toContain(`Path=/api/v1/rooms/${roomId}`);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Secure');

    expect(parseCookieValue(`other=1; ${roomCookieName(roomId)}=secretToken`, roomCookieName(roomId))).toBe(
      'secretToken',
    );
    expect(parseCookieValue('other=1', roomCookieName(roomId))).toBeNull();
  });
});
