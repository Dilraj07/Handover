/// <reference lib="webworker" />
import { FrameHistory, HISTORY_LONG_EDGE, type FrameProvenance } from './frameHistory.js';
import { OpenCvPlanarTracker } from './opencvTracker.js';
import { computeTrackSize } from './trackerCore.js';
import type { TrackerWorkerRequest, TrackerWorkerResponse } from './trackingProtocol.js';

declare const self: DedicatedWorkerGlobalScope;

let tracker: OpenCvPlanarTracker | null = null;
let scratchCanvas: OffscreenCanvas | null = null;
let scratchCtx: OffscreenCanvasRenderingContext2D | null = null;
const history = new FrameHistory();
let historyExpiryTimer: ReturnType<typeof setTimeout> | undefined;

function post(msg: TrackerWorkerResponse): void {
  self.postMessage(msg);
}

function getRgbaFromBitmap(bitmap: ImageBitmap, longEdge: number): {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
} {
  const target = computeTrackSize({ width: bitmap.width, height: bitmap.height }, longEdge);
  if (!target) {
    throw new Error('Invalid ImageBitmap dimensions');
  }
  if (!scratchCanvas || scratchCanvas.width !== target.width || scratchCanvas.height !== target.height) {
    scratchCanvas = new OffscreenCanvas(target.width, target.height);
    scratchCtx = scratchCanvas.getContext('2d', { willReadFrequently: true });
  }
  if (!scratchCtx) {
    throw new Error('OffscreenCanvas 2D context unavailable');
  }
  scratchCtx.drawImage(bitmap, 0, 0, target.width, target.height);
  const img = scratchCtx.getImageData(0, 0, target.width, target.height);
  return { rgba: img.data, width: target.width, height: target.height };
}

function historyNow(): number {
  return performance.timeOrigin + performance.now();
}

function scheduleHistoryExpiry(): void {
  clearTimeout(historyExpiryTimer);
  historyExpiryTimer = undefined;
  const expiresAt = history.expiresAt;
  if (expiresAt === null) return;
  historyExpiryTimer = setTimeout(() => {
    history.expire(historyNow());
    scheduleHistoryExpiry();
  }, Math.max(1, Math.ceil(expiresAt - historyNow()) + 1));
}

function postHistoryState(historyId: number, accepted: boolean, detail: { completedFrameId?: number; cleared?: true } = {}): void {
  const frames = history.recent(historyId, historyNow());
  post({
    type: 'history.state', historyId, accepted, frameCount: frames.length,
    retainedBytes: history.currentScope?.historyId === historyId ? history.retainedBytes : 0,
    latestFrameId: frames.at(-1)?.frameId ?? null,
    ...detail,
  });
  scheduleHistoryExpiry();
}

function storeHistoryFrame(bitmap: ImageBitmap, frame: FrameProvenance): boolean {
  const scope = history.currentScope;
  if (scope?.historyId !== frame.historyId) return false;
  if (bitmap.width !== scope.width || bitmap.height !== scope.height) {
    history.clear(frame.historyId);
    return false;
  }
  const now = historyNow();
  if (!history.mayCapture(frame, now)) return false;

  let rgba: Uint8ClampedArray | undefined;
  try {
    const image = getRgbaFromBitmap(bitmap, HISTORY_LONG_EDGE);
    rgba = image.rgba;
    const { width, height } = image;
    const pixels = new Uint8Array(width * height);
    for (let i = 0, offset = 0; i < pixels.length; i++, offset += 4) {
      pixels[i] = (77 * (rgba[offset] ?? 0) + 150 * (rgba[offset + 1] ?? 0) + 29 * (rgba[offset + 2] ?? 0)) >> 8;
    }
    const { historyId, frameId, capturedAt, mediaTime } = frame;
    return history.append({ historyId, frameId, capturedAt, ...(mediaTime === undefined ? {} : { mediaTime }), width, height, pixels }, historyNow());
  } finally {
    if (rgba) rgba.fill(0);
    if (scratchCanvas) scratchCtx?.clearRect(0, 0, scratchCanvas.width, scratchCanvas.height);
  }
}

/**
 * Loads self-hosted OpenCV.js cleanly, handling Emscripten's thenable quirk
 * where resolving `instance` directly into a native Promise hangs infinitely.
 */
async function loadOpenCvSameOrigin(scriptUrl: string): Promise<{ cv: unknown }> {
  const resolved = new URL(scriptUrl, self.location.href);
  if (resolved.origin !== self.location.origin) {
    throw new Error('Refusing cross-origin OpenCV.js script');
  }
  try {
    self.importScripts(resolved.href);
  } catch {
    throw new Error('The local vision engine could not be loaded.');
  }

  const globalCv = (self as unknown as { cv?: unknown }).cv;
  if (!globalCv) {
    throw new Error('OpenCV.js did not expose global cv');
  }
  if (typeof (globalCv as { Mat?: unknown }).Mat === 'function') {
    return { cv: globalCv };
  }

  let readyCv: unknown = null;
  if (typeof (globalCv as { then?: unknown }).then === 'function') {
    await new Promise<void>((resolve, reject) => {
      const timer = self.setTimeout(() => reject(new Error('OpenCV.js initialization timed out')), 15_000);
      (globalCv as { then: (onFulfilled: (instance: unknown) => void) => void }).then((instance) => {
        self.clearTimeout(timer);
        readyCv = instance;
        resolve();
      });
    });
  }
  if (!readyCv || typeof (readyCv as { Mat?: unknown }).Mat !== 'function') {
    throw new Error('OpenCV.js Mat constructor unavailable after init');
  }
  return { cv: readyCv };
}

self.onmessage = (event: MessageEvent<TrackerWorkerRequest>) => {
  const msg = event.data;
  if (!msg) return;

  if (msg.type === 'history.start') {
    postHistoryState(msg.scope.historyId, history.start(msg.scope));
    return;
  }
  if (msg.type === 'history.clear') {
    postHistoryState(msg.historyId, history.clear(msg.historyId), { cleared: true });
    return;
  }
  if (msg.type === 'history.status') {
    postHistoryState(msg.historyId, history.currentScope?.historyId === msg.historyId);
    return;
  }
  if (msg.type === 'history.frame') {
    let accepted = false;
    try {
      accepted = storeHistoryFrame(msg.bitmap, msg);
    } catch {
      history.clear(msg.historyId);
    } finally {
      msg.bitmap.close();
    }
    postHistoryState(msg.historyId, accepted, { completedFrameId: msg.frameId });
    return;
  }

  if (msg.type === 'init') {
    void loadOpenCvSameOrigin(msg.scriptUrl)
      .then(({ cv }) => {
        tracker?.dispose();
        tracker = new OpenCvPlanarTracker(cv);
        post({ type: 'ready' });
      })
      .catch((err) => {
        post({
          type: 'error',
          message: err instanceof Error ? err.message : 'OpenCV initialization failed',
        });
      });
    return;
  }

  if (msg.type === 'reference') {
    try {
      if (!tracker) {
        post({ type: 'error', message: 'Tracker not initialized' });
        return;
      }
      const { rgba, width, height } = getRgbaFromBitmap(msg.bitmap, 640);
      const info = tracker.initReference({
        rgba,
        width,
        height,
        refWidthR: msg.refWidthR,
        refHeightR: msg.refHeightR,
        cornersNormalized: msg.cornersNormalized,
      });
      if (info.ok) {
        post({ type: 'ref_ready', refId: msg.refId, info });
      } else {
        post({ type: 'ref_rejected', refId: msg.refId, info });
      }
    } catch (err) {
      post({
        type: 'error',
        message: err instanceof Error ? err.message : 'Reference initialization failed',
      });
    } finally {
      msg.bitmap.close();
    }
    return;
  }

  if (msg.type === 'frame') {
    try {
      if (!tracker) return;
      const { rgba, width, height } = getRgbaFromBitmap(msg.bitmap, 640);
      const result = tracker.processFrame(rgba, width, height, {
        frameId: msg.frameId,
        epoch: msg.epoch,
        refId: msg.refId,
        generation: msg.generation,
        capturedAt: msg.capturedAt,
      }, msg.markTargets);
      post({ type: 'frame_result', result });
    } catch (err) {
      post({
        type: 'error',
        message: err instanceof Error ? err.message : 'Frame tracking error',
      });
    } finally {
      msg.bitmap.close();
    }
    return;
  }

  if (msg.type === 'tip') {
    tracker?.setTipNormalized(msg.tip);
    return;
  }

  if (msg.type === 'clear') {
    tracker?.clearReference();
    return;
  }

  if (msg.type === 'dispose') {
    history.clear(history.currentScope?.historyId ?? 0);
    clearTimeout(historyExpiryTimer);
    tracker?.dispose();
    tracker = null;
    scratchCanvas = null;
    scratchCtx = null;
    self.close();
  }
};
