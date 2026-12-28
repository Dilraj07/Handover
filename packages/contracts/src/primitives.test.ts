import { describe, expect, it } from 'vitest';
import {
  ArrowSchema,
  CornersSchema,
  InviteSecretSchema,
  RoomIdSchema,
  Sha256HexSchema,
  UuidSchema,
} from './primitives.js';

describe('contract primitives', () => {
  it('validates room IDs, UUIDs, digests, and invite secrets', () => {
    expect(RoomIdSchema.safeParse('a'.repeat(32)).success).toBe(true);
    expect(RoomIdSchema.safeParse('A'.repeat(32)).success).toBe(false);
    expect(RoomIdSchema.safeParse('abc').success).toBe(false);

    expect(UuidSchema.safeParse('d2ceac9a-468f-4d1c-a2da-729bce7ae7f6').success).toBe(true);
    expect(UuidSchema.safeParse('D2CEAC9A-468F-4D1C-A2DA-729BCE7AE7F6').success).toBe(false);

    expect(Sha256HexSchema.safeParse('0'.repeat(64)).success).toBe(true);
    expect(Sha256HexSchema.safeParse('0'.repeat(63)).success).toBe(false);

    expect(InviteSecretSchema.safeParse('A'.repeat(43)).success).toBe(true);
    expect(InviteSecretSchema.safeParse('A'.repeat(42) + '=').success).toBe(false);
  });

  it('accepts clockwise convex corners and rejects invalid quads', () => {
    // Valid TL -> TR -> BR -> BL in image space (+y down)
    expect(
      CornersSchema.safeParse([
        [0.1, 0.1],
        [0.9, 0.15],
        [0.85, 0.85],
        [0.15, 0.8],
      ]).success,
    ).toBe(true);

    // Counter-clockwise rejected
    expect(
      CornersSchema.safeParse([
        [0.1, 0.1],
        [0.15, 0.8],
        [0.85, 0.85],
        [0.9, 0.15],
      ]).success,
    ).toBe(false);

    // Self-crossing bowtie rejected
    expect(
      CornersSchema.safeParse([
        [0.1, 0.1],
        [0.9, 0.9],
        [0.9, 0.1],
        [0.1, 0.9],
      ]).success,
    ).toBe(false);

    // Collinear / degenerate rejected
    expect(
      CornersSchema.safeParse([
        [0.1, 0.1],
        [0.2, 0.1],
        [0.3, 0.1],
        [0.4, 0.1],
      ]).success,
    ).toBe(false);

    // Tiny region rejected
    expect(
      CornersSchema.safeParse([
        [0.5, 0.5],
        [0.501, 0.5],
        [0.501, 0.501],
        [0.5, 0.501],
      ]).success,
    ).toBe(false);
  });

  it('rejects zero-length, non-finite, and out-of-range arrows', () => {
    expect(ArrowSchema.safeParse({ tail: [0.2, 0.2], tip: [0.5, 0.6] }).success).toBe(true);
    expect(ArrowSchema.safeParse({ tail: [0.2, 0.2], tip: [0.2, 0.2] }).success).toBe(false);
    expect(ArrowSchema.safeParse({ tail: [0.2, Number.NaN], tip: [0.5, 0.6] }).success).toBe(false);
    expect(ArrowSchema.safeParse({ tail: [-0.01, 0.2], tip: [0.5, 0.6] }).success).toBe(false);
    expect(ArrowSchema.safeParse({ tail: [0.2, 0.2], tip: [1.01, 0.6] }).success).toBe(false);
  });
});
