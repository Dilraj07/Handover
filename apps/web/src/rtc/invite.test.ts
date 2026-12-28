import { describe, expect, it, vi } from 'vitest';
import { extractAndClearInviteFragment } from './invite.js';

describe('extractAndClearInviteFragment', () => {
  const validRoomId = '0123456789abcdef0123456789abcdef';
  const validSecret = 'A'.repeat(43);

  it('reads valid roomId + inviteSecret from hash and immediately wipes history', () => {
    const replaceState = vi.fn();
    const parsed = extractAndClearInviteFragment(
      { pathname: `/join/${validRoomId}`, hash: `#${validSecret}`, search: '' },
      replaceState,
    );
    expect(parsed).toEqual({ roomId: validRoomId, inviteSecret: validSecret });
    expect(replaceState).toHaveBeenCalledWith(`/join/${validRoomId}`);
  });

  it('wipes invalid hash fragments and returns null', () => {
    const replaceState = vi.fn();
    const parsed = extractAndClearInviteFragment(
      { pathname: `/join/${validRoomId}`, hash: '#bad-token', search: '' },
      replaceState,
    );
    expect(parsed).toBeNull();
    expect(replaceState).toHaveBeenCalledWith(`/join/${validRoomId}`);
  });

  it('ignores non-join paths', () => {
    const replaceState = vi.fn();
    expect(
      extractAndClearInviteFragment({ pathname: '/', hash: `#${validSecret}`, search: '' }, replaceState),
    ).toBeNull();
    expect(replaceState).not.toHaveBeenCalled();
  });
});
