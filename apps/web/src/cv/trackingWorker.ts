/// <reference lib="webworker" />
import { OpenCvPlanarTracker } from './opencvTracker.js';
import { computeTrackSize } from './trackerCore.js';
import type { TrackerWorkerRequest, TrackerWorkerResponse } from './trackingProtocol.js';

declare const self: DedicatedWorkerGlobalScope;

let tracker: OpenCvPlanarTracker | null = null;
let scratchCanvas: OffscreenCanvas | null = null;
let scratchCtx: OffscreenCanvasRenderingContext2D | null = null;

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

/**
 * Loads self-hosted OpenCV.js cleanly, handling Emscripten's thenable quirk
 * where resolving `instance` directly into a native Promise hangs infinitely.
 */
async function loadOpenCvSameOrigin(scriptUrl: string): Promise<unknown> {
  const resolved = new URL(scriptUrl, self.location.href);
  if (resolved.origin !== self.location.origin) {
    throw new Error('Refusing cross-origin OpenCV.js script');
  }
  const resp = await fetch(resolved.href, { credentials: 'same-origin' });
  if (!resp.ok) {
    throw new Error(`OpenCV.js unavailable (HTTP ${resp.status})`);
  }
  // Load via importScripts for classic worker or module-safe global evaluation check.
  if (typeof self.importScripts === 'function') {
    self.importScripts(resolved.href);
  } else {
    throw new Error('Classic worker importScripts unavailable for OpenCV.js');
  }

  const globalCv = (self as unknown as { cv?: unknown }).cv;
  if (!globalCv) {
    throw new Error('OpenCV.js did not expose global cv');
  }
  if (typeof (globalCv as { Mat?: unknown }).Mat === 'function') {
    return globalCv;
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
  return readyCv;
}

self.onmessage = (event: MessageEvent<TrackerWorkerRequest>) => {
  const msg = event.data;
  if (!msg) return;

  if (msg.type === 'init') {
    void loadOpenCvSameOrigin(msg.scriptUrl)
      .then((cv) => {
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
      });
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
    tracker?.dispose();
    tracker = null;
    scratchCanvas = null;
    scratchCtx = null;
    self.close();
  }
};
