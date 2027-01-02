import type { Corners } from '@handover/contracts';
import type { TrackingStatus } from '@handover/session';
import {
  TRACKER_CONFIG,
  TrackingWatchdog,
  type WatchdogSnapshot,
} from './trackerCore.js';
import type { TrackerWorkerRequest, TrackerWorkerResponse } from './trackingProtocol.js';

export interface TrackingClientCallbacks {
  onSnapshot(snapshot: WatchdogSnapshot): void;
  onStatus?(status: TrackingStatus, reason?: string | null): void;
  onRefRejected?(reason: string): void;
  onUnavailable?(reason: string): void;
}

interface TrackingReference {
  epoch: number;
  refId: string;
  blob: Blob;
  widthR: number;
  heightR: number;
  corners: Corners;
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/**
 * Main-thread coordinator for the OpenCV.js tracking Web Worker (docs/spec/07-tracking.md).
 * Guarantees:
 *   - at most 1 ImageBitmap in flight (busy frames skipped, zero queue backlog)
 *   - 180 ms freshness watchdog clears guidance on stall, tab hide, or generation bump
 *   - clean stop of rVFC/rAF, timers, listeners, and worker handles on pause/dispose
 */
export class TrackingClient {
  private readonly callbacks: TrackingClientCallbacks;
  private readonly watchdog = new TrackingWatchdog();
  private readonly scriptUrl: string;

  private worker: Worker | null = null;
  private pendingReference: TrackingReference | null = null;
  private referenceReady = false;
  private tip: readonly [number, number] | null = null;
  private markTargets: readonly (readonly [number, number])[] = [];
  private ready = false;
  private unavailable = false;
  private inFlight = false;
  private frameSeq = 1;
  private activeEpoch = 0;
  private activeRefId: string | null = null;
  private video: HTMLVideoElement | null = null;
  private running = false;
  private rvfcHandle: number | null = null;
  private rafHandle: number | null = null;
  private lastVideoTime = -1;
  private watchdogTimer: number | null = null;
  private visibilityListener: (() => void) | null = null;

  constructor(callbacks: TrackingClientCallbacks, scriptUrl = '/cv/opencv.js') {
    this.callbacks = callbacks;
    this.scriptUrl = scriptUrl;
  }

  get isReady(): boolean {
    return this.ready && !this.unavailable;
  }

  get snapshot(): WatchdogSnapshot {
    return this.watchdog.snapshot(nowMs());
  }

  startWorker(): void {
    if (this.worker || this.unavailable) return;
    if (typeof Worker === 'undefined' || typeof createImageBitmap !== 'function') {
      this.unavailable = true;
      this.callbacks.onUnavailable?.('Web Workers or ImageBitmap unavailable in this browser.');
      this.callbacks.onStatus?.('unavailable');
      return;
    }

    try {
      const worker = new Worker(new URL('./trackingWorker.ts', import.meta.url));
      this.worker = worker;
      worker.onmessage = (event: MessageEvent<TrackerWorkerResponse>) => {
        this.handleWorkerMessage(event.data);
      };
      worker.onerror = () => {
        this.markUnavailable('Tracking worker failed to start; still-only guidance available.');
      };
      const initMsg: TrackerWorkerRequest = { type: 'init', scriptUrl: this.scriptUrl };
      worker.postMessage(initMsg);
    } catch {
      this.markUnavailable('Unable to create tracking worker; still-only guidance available.');
    }
  }

  private markUnavailable(reason: string): void {
    this.unavailable = true;
    this.ready = false;
    this.inFlight = false;
    this.stopLoop();
    this.worker?.terminate();
    this.worker = null;
    this.pendingReference = null;
    this.watchdog.configure({ epoch: this.activeEpoch, refId: this.activeRefId, status: 'unavailable' });
    this.callbacks.onUnavailable?.(reason);
    this.callbacks.onSnapshot(this.watchdog.snapshot(nowMs()));
    this.callbacks.onStatus?.('unavailable', reason);
  }

  private handleWorkerMessage(msg: TrackerWorkerResponse): void {
    if (msg.type === 'ready') {
      this.ready = true;
      const reference = this.pendingReference;
      this.pendingReference = null;
      if (reference) void this.setReference(reference);
      return;
    }
    if (msg.type === 'error') {
      this.inFlight = false;
      if (!this.ready) {
        this.markUnavailable(msg.message);
      } else {
        this.watchdog.bumpGeneration('lost');
        this.callbacks.onSnapshot(this.watchdog.snapshot(nowMs()));
        this.callbacks.onStatus?.('lost', msg.message);
      }
      return;
    }
    if (msg.type === 'ref_rejected') {
      if (msg.refId === this.activeRefId) {
        this.referenceReady = false;
        this.watchdog.configure({ epoch: this.activeEpoch, refId: null, status: 'unavailable' });
        this.callbacks.onRefRejected?.(msg.info.reason ?? 'INSUFFICIENT_TEXTURE');
        this.callbacks.onSnapshot(this.watchdog.snapshot(nowMs()));
        this.callbacks.onStatus?.('unavailable', msg.info.reason);
      }
      return;
    }
    if (msg.type === 'ref_ready') {
      if (msg.refId === this.activeRefId) {
        this.worker?.postMessage({ type: 'tip', tip: this.tip } satisfies TrackerWorkerRequest);
        this.referenceReady = true;
        this.watchdog.configure({ epoch: this.activeEpoch, refId: msg.refId, status: 'acquiring' });
        this.callbacks.onSnapshot(this.watchdog.snapshot(nowMs()));
        this.callbacks.onStatus?.('acquiring');
      }
      return;
    }
    if (msg.type === 'frame_result') {
      this.inFlight = false;
      const { snapshot } = this.watchdog.acceptResult(msg.result, nowMs());
      this.callbacks.onSnapshot(snapshot);
      this.callbacks.onStatus?.(snapshot.status, snapshot.reason?.detail ?? null);
    }
  }

  async setReference(input: TrackingReference): Promise<void> {
    this.activeEpoch = input.epoch;
    this.activeRefId = input.refId;
    this.referenceReady = false;
    this.watchdog.configure({ epoch: input.epoch, refId: input.refId, status: this.ready ? 'acquiring' : 'unavailable' });
    this.callbacks.onSnapshot(this.watchdog.snapshot(nowMs()));

    const worker = this.worker;
    if (!worker) return;
    if (!this.ready) {
      this.pendingReference = input;
      return;
    }

    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(input.blob);
      if (this.worker !== worker || this.activeRefId !== input.refId) return;
      const req: TrackerWorkerRequest = {
        type: 'reference',
        refId: input.refId,
        bitmap,
        refWidthR: input.widthR,
        refHeightR: input.heightR,
        cornersNormalized: input.corners,
      };
      worker.postMessage(req, [bitmap]);
      bitmap = null;
    } catch {
      if (this.worker === worker && this.activeRefId === input.refId) {
        this.markUnavailable('The frozen image could not be prepared for live tracking.');
      }
    } finally {
      bitmap?.close();
    }
  }

  setTip(tip: readonly [number, number] | null): void {
    if (this.tip?.[0] === tip?.[0] && this.tip?.[1] === tip?.[1]) return;
    this.tip = tip;
    if (!this.worker || !this.referenceReady) return;
    const req: TrackerWorkerRequest = { type: 'tip', tip };
    this.worker.postMessage(req);
    this.bumpGeneration('Arrow tip changed');
  }

  setMarkTargets(targets: readonly (readonly [number, number])[]): void {
    if (targets.length === this.markTargets.length && targets.every(([u, v], i) => {
      const current = this.markTargets[i];
      return current?.[0] === u && current[1] === v;
    })) return;
    this.markTargets = targets;
    if (this.referenceReady) this.bumpGeneration('Marks changed');
  }

  bumpGeneration(reason = 'geometry changed'): void {
    this.watchdog.bumpGeneration(this.activeRefId && this.ready ? 'acquiring' : 'unavailable');
    this.callbacks.onSnapshot(this.watchdog.snapshot(nowMs()));
    this.callbacks.onStatus?.(this.watchdog.snapshot().status, reason);
  }

  attachVideo(video: HTMLVideoElement | null): void {
    this.stopLoop();
    this.video = video;
    this.lastVideoTime = -1;
    if (!this.video) return;
    this.startLoop();
  }

  private startLoop(): void {
    if (this.running || !this.video) return;
    this.running = true;

    if (!this.visibilityListener && typeof document !== 'undefined') {
      this.visibilityListener = () => {
        if (document.hidden) {
          this.watchdog.pause();
          this.callbacks.onSnapshot(this.watchdog.snapshot(nowMs()));
          this.callbacks.onStatus?.('paused', 'Tab hidden');
        } else if (this.activeRefId && this.ready) {
          this.bumpGeneration('Tab restored');
        }
      };
      document.addEventListener('visibilitychange', this.visibilityListener);
    }

    // 180 ms watchdog ticker ensures stale overlays hide promptly even if worker hangs.
    this.watchdogTimer = window.setInterval(() => {
      const snap = this.watchdog.tick(nowMs());
      this.callbacks.onSnapshot(snap);
    }, Math.floor(TRACKER_CONFIG.staleWatchdogMs / 2));

    this.scheduleNextFrame();
  }

  private scheduleNextFrame(): void {
    if (!this.running || !this.video) return;
    if (typeof this.video.requestVideoFrameCallback === 'function') {
      this.rvfcHandle = this.video.requestVideoFrameCallback(() => {
        this.rvfcHandle = null;
        void this.onVideoFrame();
        this.scheduleNextFrame();
      });
    } else {
      this.rafHandle = window.requestAnimationFrame(() => {
        this.rafHandle = null;
        if (this.video && this.video.currentTime !== this.lastVideoTime) {
          this.lastVideoTime = this.video.currentTime;
          void this.onVideoFrame();
        }
        this.scheduleNextFrame();
      });
    }
  }

  private async onVideoFrame(): Promise<void> {
    if (
      !this.running ||
      !this.ready ||
      !this.referenceReady ||
      !this.worker ||
      !this.video ||
      !this.activeRefId ||
      this.inFlight ||
      (typeof document !== 'undefined' && document.hidden) ||
      this.video.readyState < 2 ||
      this.video.videoWidth === 0 ||
      this.video.videoHeight === 0
    ) {
      return;
    }

    this.inFlight = true;
    const capturedAt = nowMs();
    const generation = this.watchdog.currentGeneration;
    const frameId = this.frameSeq++;
    const refId = this.activeRefId;
    const epoch = this.activeEpoch;

    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(this.video);
      if (!this.running || !this.worker || this.watchdog.currentGeneration !== generation) {
        bitmap.close();
        bitmap = null;
        this.inFlight = false;
        return;
      }
      const req: TrackerWorkerRequest = {
        type: 'frame',
        bitmap,
        frameId,
        epoch,
        refId,
        generation,
        capturedAt,
        markTargets: this.markTargets,
      };
      this.worker.postMessage(req, [bitmap]);
      bitmap = null;
    } catch {
      bitmap?.close();
      this.inFlight = false;
    }
  }

  stopLoop(): void {
    this.running = false;
    if (this.rvfcHandle !== null && this.video?.cancelVideoFrameCallback) {
      this.video.cancelVideoFrameCallback(this.rvfcHandle);
    }
    this.rvfcHandle = null;
    if (this.rafHandle !== null) {
      window.cancelAnimationFrame(this.rafHandle);
    }
    this.rafHandle = null;
    if (this.watchdogTimer !== null) {
      window.clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
    if (this.visibilityListener && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityListener);
      this.visibilityListener = null;
    }
  }

  clearReference(): void {
    this.activeRefId = null;
    this.pendingReference = null;
    this.referenceReady = false;
    this.tip = null;
    this.markTargets = [];
    this.watchdog.configure({ epoch: this.activeEpoch, refId: null, status: 'unavailable' });
    this.callbacks.onSnapshot(this.watchdog.snapshot(nowMs()));
    if (this.worker && this.ready) {
      this.worker.postMessage({ type: 'clear' } satisfies TrackerWorkerRequest);
    }
  }

  dispose(): void {
    this.stopLoop();
    this.activeRefId = null;
    this.pendingReference = null;
    this.referenceReady = false;
    this.tip = null;
    this.markTargets = [];
    this.inFlight = false;
    if (this.worker) {
      try {
        this.worker.postMessage({ type: 'dispose' } satisfies TrackerWorkerRequest);
      } catch {
        // Worker may already be terminating.
      }
      this.worker.terminate();
      this.worker = null;
    }
    this.ready = false;
  }
}
