import { HISTORY_FRAME_INTERVAL_MS, type FrameHistoryScope } from './frameHistory.js';
import type { TrackerWorkerRequest, TrackerWorkerResponse } from './trackingProtocol.js';

type HistoryState = Extract<TrackerWorkerResponse, { type: 'history.state' }>;
type CameraSource = Pick<FrameHistoryScope, 'epoch' | 'sourceId' | 'generation'> & { readonly track: MediaStreamTrack };

/** Starts only on explicit opt-in. Owns one worker and at most one bitmap in flight. */
export class FrameHistorySampler {
  private stopCurrent: (() => void) | null = null;
  private runId = 0;

  constructor(private readonly onState: (state: HistoryState) => void) {}

  start(video: HTMLVideoElement, source: CameraSource): boolean {
    this.stop();
    const { track, epoch, sourceId, generation } = source;
    const stream = video.srcObject;
    if (!(stream instanceof MediaStream) || !stream.getVideoTracks().includes(track) ||
      track.readyState !== 'live' || !track.enabled || track.muted || video.paused || document.hidden) return false;

    let worker: Worker;
    try {
      worker = new Worker(new URL('./trackingWorker.ts', import.meta.url));
    } catch {
      return false;
    }

    const runId = ++this.runId;
    const events = new AbortController();
    let active = true;
    let historyId = 0;
    let scope: FrameHistoryScope | null = null;
    let frameId = 0;
    let pending: { id: number; startedAt: number } | null = null;
    let lastCaptureAt = -Infinity;
    let lastVideoTime = -1;
    let videoCallback = 0;
    let animationCallback = 0;

    const send = (message: TrackerWorkerRequest, transfer: Transferable[] = []) => worker.postMessage(message, transfer);

    const stop = () => {
      if (!active) return;
      active = false;
      this.stopCurrent = null;
      events.abort();
      clearInterval(liveness);
      if (videoCallback) video.cancelVideoFrameCallback(videoCallback);
      if (animationCallback) cancelAnimationFrame(animationCallback);

      if (historyId === 0) {
        worker.terminate();
        return;
      }
      const terminate = () => {
        clearTimeout(deadline);
        worker.terminate();
      };
      const deadline = setTimeout(terminate, 250);
      worker.onerror = terminate;
      worker.onmessage = ({ data }: MessageEvent<TrackerWorkerResponse>) => {
        if (data.type !== 'history.state' || data.historyId !== historyId || !data.accepted ||
          !data.cleared || data.retainedBytes !== 0) return;
        terminate();
        if (this.runId === runId) this.onState(data);
      };
      try {
        send({ type: 'history.clear', historyId });
      } catch {
        terminate();
      }
    };

    const isLive = () => !document.hidden && !video.paused && video.srcObject === stream &&
      stream.getVideoTracks().includes(track) && track.readyState === 'live' && track.enabled && !track.muted;
    const liveness = setInterval(() => {
      if (!isLive() || (pending && performance.now() - pending.startedAt > 500)) stop();
    }, 100);

    const capture = async (now: number, mediaTime: number) => {
      if (!isLive()) return stop();
      const { videoWidth: width, videoHeight: height } = video;
      if (scope && (scope.width !== width || scope.height !== height)) {
        send({ type: 'history.clear', historyId: scope.historyId });
        scope = null;
      }
      if (pending || video.readyState < 2 || !width || !height || now - lastCaptureAt < HISTORY_FRAME_INTERVAL_MS - 0.001) return;
      if (!scope) {
        scope = { historyId: ++historyId, epoch, sourceId, generation, geometryRev: historyId, width, height };
        send({ type: 'history.start', scope });
      }

      const frameScope = scope;
      const id = ++frameId;
      pending = { id, startedAt: now };
      lastCaptureAt = now;
      let bitmap: ImageBitmap | null = null;
      try {
        bitmap = await createImageBitmap(video);
        if (!active || !isLive() || scope !== frameScope || video.videoWidth !== width || video.videoHeight !== height) {
          pending = null;
          if (active && !isLive()) stop();
          return;
        }
        send({
          type: 'history.frame', historyId: frameScope.historyId, frameId: id, bitmap,
          capturedAt: performance.timeOrigin + now, mediaTime,
        }, [bitmap]);
        bitmap = null;
      } catch {
        stop();
      } finally {
        bitmap?.close();
      }
    };

    const schedule = () => {
      if (!active) return;
      if (typeof video.requestVideoFrameCallback === 'function') {
        videoCallback = video.requestVideoFrameCallback((now, metadata) => {
          videoCallback = 0;
          void capture(now, metadata.mediaTime).catch(stop);
          schedule();
        });
      } else {
        animationCallback = requestAnimationFrame((now) => {
          animationCallback = 0;
          if (video.currentTime !== lastVideoTime) {
            lastVideoTime = video.currentTime;
            void capture(now, lastVideoTime).catch(stop);
          }
          schedule();
        });
      }
    };

    worker.onerror = stop;
    worker.onmessage = ({ data }: MessageEvent<TrackerWorkerResponse>) => {
      if (!active || data.type !== 'history.state') return;
      if (pending && data.completedFrameId === pending.id) pending = null;
      if (data.historyId === scope?.historyId) this.onState(data);
    };
    for (const type of ['pause', 'emptied', 'error']) video.addEventListener(type, stop, { signal: events.signal });
    for (const type of ['ended', 'mute']) track.addEventListener(type, stop, { signal: events.signal });
    window.addEventListener('pagehide', stop, { signal: events.signal });
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); }, { signal: events.signal });
    this.stopCurrent = stop;
    schedule();
    return true;
  }

  stop(): void {
    this.stopCurrent?.();
  }
}
