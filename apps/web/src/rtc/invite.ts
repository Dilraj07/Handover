import { InviteSecretSchema, RoomIdSchema } from '@handover/contracts';

export interface ParsedJoinLink {
  readonly roomId: string;
  readonly inviteSecret: string;
}

/**
 * Reads `/join/{roomId}#token` once into memory and immediately strips the fragment
 * from browser history so the invite secret never leaks in referrers or screenshots.
 */
export function extractAndClearInviteFragment(
  locationLike: { pathname: string; hash: string; search: string },
  replaceState?: (path: string) => void,
): ParsedJoinLink | null {
  const match = /^\/join\/([^/]+)$/.exec(locationLike.pathname);
  if (!match) return null;
  const roomId = match[1] as string;
  const rawToken = locationLike.hash.startsWith('#') ? locationLike.hash.slice(1) : locationLike.hash;

  // Always strip the URL fragment immediately even if invalid.
  if (locationLike.hash && replaceState) {
    replaceState(`${locationLike.pathname}${locationLike.search}`);
  }

  if (!RoomIdSchema.safeParse(roomId).success) return null;
  if (!InviteSecretSchema.safeParse(rawToken).success) return null;
  return { roomId, inviteSecret: rawToken };
}
