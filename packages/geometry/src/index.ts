/**
 * @handover/geometry
 * Placeholder foundation for ticket A0.
 * Full contain-viewport transforms, homography projection, and C01 oracle tests land in A1/A6.
 */

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export interface Size2D {
  readonly width: number;
  readonly height: number;
}

export const GEOMETRY_MODULE_VERSION = 1;
