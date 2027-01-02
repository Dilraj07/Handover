import { computeTrackSize } from './trackerCore.js';

export const HISTORY_LONG_EDGE = 480;
const HISTORY_MAX_FRAMES = 30;
const HISTORY_MAX_AGE_MS = 2_000;
const HISTORY_MAX_BYTES = 10 * 1024 * 1024;
export const HISTORY_FRAME_INTERVAL_MS = 1000 / 15;

export interface FrameHistoryScope {
  readonly historyId: number;
  readonly epoch: number;
  readonly sourceId: string;
  readonly generation: number;
  readonly geometryRev: number;
  readonly width: number;
  readonly height: number;
}

export interface FrameProvenance {
  readonly historyId: number;
  readonly frameId: number;
  readonly capturedAt: number;
  readonly mediaTime?: number;
}

export interface HistoryFrame extends FrameProvenance {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8Array;
}

/** Owns grayscale buffers. Readers borrow them until expiration or reset. */
export class FrameHistory {
  private scope: FrameHistoryScope | null = null;
  private latestHistoryId = 0;
  private lastFrameId = 0;
  private lastCapturedAt = -Infinity;
  private frames: HistoryFrame[] = [];
  private bytes = 0;

  get currentScope(): FrameHistoryScope | null {
    return this.scope;
  }

  get expiresAt(): number | null {
    const oldest = this.frames[0];
    return oldest ? oldest.capturedAt + HISTORY_MAX_AGE_MS : null;
  }

  get retainedBytes(): number {
    return this.bytes;
  }

  start(scope: FrameHistoryScope): boolean {
    if (!Number.isSafeInteger(scope.historyId) || scope.historyId <= this.latestHistoryId ||
      ![scope.epoch, scope.generation, scope.geometryRev].every((id) => Number.isSafeInteger(id) && id >= 0) ||
      !scope.sourceId || scope.sourceId.length > 128 ||
      ![scope.width, scope.height].every((size) => Number.isSafeInteger(size) && size > 0)) return false;

    this.clear(scope.historyId);
    this.scope = { ...scope };
    this.lastFrameId = 0;
    this.lastCapturedAt = -Infinity;
    return true;
  }

  clear(historyId: number): boolean {
    if (!Number.isSafeInteger(historyId) || historyId < this.latestHistoryId) return false;
    this.latestHistoryId = historyId;
    this.scope = null;
    for (const frame of this.frames) frame.pixels.fill(0);
    this.frames = [];
    this.bytes = 0;
    return true;
  }

  mayCapture(frame: FrameProvenance, now: number): boolean {
    return this.scope?.historyId === frame.historyId &&
      Number.isSafeInteger(frame.frameId) && frame.frameId > this.lastFrameId &&
      Number.isFinite(now) && Number.isFinite(frame.capturedAt) && frame.capturedAt >= 0 &&
      frame.capturedAt <= now && now - frame.capturedAt <= HISTORY_MAX_AGE_MS &&
      // Allow sub-microsecond rounding error at the sampling boundary.
      frame.capturedAt - this.lastCapturedAt >= HISTORY_FRAME_INTERVAL_MS - 0.001 &&
      (frame.mediaTime === undefined || (Number.isFinite(frame.mediaTime) && frame.mediaTime >= 0));
  }

  append(frame: HistoryFrame, now: number): boolean {
    const size = this.scope && computeTrackSize(this.scope, HISTORY_LONG_EDGE);
    if (!size || !this.mayCapture(frame, now) || frame.width !== size.width || frame.height !== size.height ||
      frame.pixels.byteLength !== size.width * size.height) {
      frame.pixels.fill(0);
      return false;
    }

    this.expire(now);
    while (this.frames.length >= HISTORY_MAX_FRAMES || this.bytes + frame.pixels.byteLength > HISTORY_MAX_BYTES) {
      this.evictOldest();
    }
    this.frames.push(frame);
    this.bytes += frame.pixels.byteLength;
    this.lastFrameId = frame.frameId;
    this.lastCapturedAt = frame.capturedAt;
    return true;
  }

  expire(now: number): void {
    while (this.expiresAt !== null && this.expiresAt < now) this.evictOldest();
  }

  recent(historyId: number, now: number): readonly HistoryFrame[] {
    this.expire(now);
    return this.scope?.historyId === historyId ? this.frames.slice() : [];
  }

  private evictOldest(): void {
    const frame = this.frames.shift();
    if (!frame) return;
    this.bytes -= frame.pixels.byteLength;
    frame.pixels.fill(0);
  }
}
