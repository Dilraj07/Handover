/**
 * @handover/session
 * Shared room lifecycle names from docs/spec/04-rooms.md.
 * Full state machines and reducers land in A4/A6.
 */

export const ROOM_STATES = [
  'NEW',
  'WAITING',
  'PENDING',
  'APPROVED',
  'CONNECTING',
  'LIVE',
  'ENDED',
] as const;

export type RoomState = (typeof ROOM_STATES)[number];

export const TRACKING_STATUSES = [
  'acquiring',
  'locked',
  'lost',
  'paused',
  'unavailable',
] as const;

export type TrackingStatus = (typeof TRACKING_STATUSES)[number];
