import type { CaptureSource, CapturedStill } from '@handover/contracts';

export type MediaErrorCode =
  | 'CANCELLED'
  | 'PERMISSION_DENIED'
  | 'NO_DEVICE'
  | 'DEVICE_BUSY'
  | 'OVERCONSTRAINED'
  | 'SECURE_CONTEXT_REQUIRED'
  | 'UNKNOWN';

export interface MediaErrorInfo {
  readonly code: MediaErrorCode;
  readonly userMessage: string;
  readonly retryable: boolean;
}

type CaptureResult = { ok: true; track: MediaStreamTrack } | { ok: false; error: MediaErrorInfo };

const CANCELLED_CAPTURE = {
  ok: false,
  error: { code: 'CANCELLED', userMessage: 'Capture was stopped.', retryable: true },
} as const satisfies CaptureResult;

export const REAR_VIDEO_CONSTRAINTS: MediaTrackConstraints = {
  facingMode: { ideal: 'environment' },
  width: { ideal: 1280 },
  height: { ideal: 720 },
  frameRate: { ideal: 24, max: 30 },
};

export const RELAXED_VIDEO_CONSTRAINTS: MediaTrackConstraints = {
  facingMode: { ideal: 'environment' },
};

export function mapMediaError(err: unknown): MediaErrorInfo {
  const name = err instanceof Error ? err.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return {
        code: 'PERMISSION_DENIED',
        userMessage: 'Permission denied. Enable camera or microphone access in your browser site settings and try again.',
        retryable: true,
      };
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return {
        code: 'NO_DEVICE',
        userMessage: 'No compatible camera or microphone was found on this device.',
        retryable: false,
      };
    case 'NotReadableError':
    case 'TrackStartError':
      return {
        code: 'DEVICE_BUSY',
        userMessage: 'Camera or microphone is busy in another app or tab. Close it and try again.',
        retryable: true,
      };
    case 'OverconstrainedError':
      return {
        code: 'OVERCONSTRAINED',
        userMessage: 'Requested camera resolution is unavailable. Retrying with relaxed settings.',
        retryable: true,
      };
    case 'SecurityError':
      return {
        code: 'SECURE_CONTEXT_REQUIRED',
        userMessage: 'Camera access requires a trusted HTTPS origin (or localhost).',
        retryable: false,
      };
    default:
      return {
        code: 'UNKNOWN',
        userMessage: 'Could not start camera or microphone. Check device permissions and try again.',
        retryable: true,
      };
  }
}

export interface MediaDevicesLike {
  getUserMedia(constraints: MediaStreamConstraints): Promise<MediaStream>;
}

/**
 * Hardware capture controller owning rear camera and optional microphone tracks.
 * - Never mirrors rear-camera frames.
 * - Never silently falls back to a front camera.
 * - Audio failure never discards permitted video.
 * - Idempotent stop/cleanup works even when signaling is offline.
 */
export class BrowserCaptureSource implements CaptureSource {
  private videoTrack: MediaStreamTrack | null = null;
  private audioTrack: MediaStreamTrack | null = null;
  private videoElement: HTMLVideoElement | null = null;
  private videoRequestId = 0;
  private audioRequestId = 0;
  private _referenceGeneration = 0;

  constructor(
    private readonly mediaDevices: MediaDevicesLike | undefined = typeof navigator !== 'undefined'
      ? navigator.mediaDevices
      : undefined,
  ) {}

  get referenceGeneration(): number {
    return this._referenceGeneration;
  }

  get currentVideoTrack(): MediaStreamTrack | null {
    return this.videoTrack;
  }

  get currentAudioTrack(): MediaStreamTrack | null {
    return this.audioTrack;
  }

  attachPreviewElement(video: HTMLVideoElement | null): void {
    this.videoElement = video;
  }

  async start(): Promise<void> {
    const res = await this.requestVideo();
    if (!res.ok) {
      throw new Error(res.error.userMessage);
    }
  }

  async requestVideo(): Promise<CaptureResult> {
    const mediaDevices = this.mediaDevices;
    if (!mediaDevices) {
      return { ok: false, error: mapMediaError(Object.assign(new Error('insecure'), { name: 'SecurityError' })) };
    }

    const requestId = ++this.videoRequestId;
    let stream: MediaStream;
    try {
      stream = await mediaDevices.getUserMedia({
        video: REAR_VIDEO_CONSTRAINTS,
        audio: false,
      }).catch((err: unknown) => {
        if (requestId !== this.videoRequestId || mapMediaError(err).code !== 'OVERCONSTRAINED') {
          throw err;
        }
        return mediaDevices.getUserMedia({ video: RELAXED_VIDEO_CONSTRAINTS, audio: false });
      });
    } catch (err) {
      return requestId !== this.videoRequestId ? CANCELLED_CAPTURE : { ok: false, error: mapMediaError(err) };
    }

    if (requestId !== this.videoRequestId) {
      for (const track of stream.getTracks()) track.stop();
      return CANCELLED_CAPTURE;
    }

    const track = stream.getVideoTracks()[0];
    if (!track) {
      for (const t of stream.getTracks()) t.stop();
      return { ok: false, error: mapMediaError(Object.assign(new Error('no video'), { name: 'NotFoundError' })) };
    }

    // Stop previous track cleanly and bump generation so stale CV results are discarded.
    if (this.videoTrack && this.videoTrack !== track) {
      this.videoTrack.stop();
    }
    this.videoTrack = track;
    this._referenceGeneration += 1;
    return { ok: true, track };
  }

  async requestAudio(): Promise<CaptureResult> {
    if (!this.mediaDevices) {
      return { ok: false, error: mapMediaError(Object.assign(new Error('insecure'), { name: 'SecurityError' })) };
    }

    const requestId = ++this.audioRequestId;
    try {
      const stream = await this.mediaDevices.getUserMedia({
        video: false,
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      if (requestId !== this.audioRequestId) {
        for (const track of stream.getTracks()) track.stop();
        return CANCELLED_CAPTURE;
      }
      const track = stream.getAudioTracks()[0];
      if (!track) {
        for (const t of stream.getTracks()) t.stop();
        return { ok: false, error: mapMediaError(Object.assign(new Error('no audio'), { name: 'NotFoundError' })) };
      }
      if (this.audioTrack && this.audioTrack !== track) {
        this.audioTrack.stop();
      }
      this.audioTrack = track;
      return { ok: true, track };
    } catch (err) {
      // Do NOT touch this.videoTrack — failed audio must never discard permitted video.
      return requestId !== this.audioRequestId ? CANCELLED_CAPTURE : { ok: false, error: mapMediaError(err) };
    }
  }

  stopVideo(): void {
    this.videoRequestId += 1;
    if (this.videoTrack) {
      this.videoTrack.stop();
      this.videoTrack = null;
      this._referenceGeneration += 1;
    }
    if (this.videoElement) this.videoElement.srcObject = null;
  }

  stopAudio(): void {
    this.audioRequestId += 1;
    if (this.audioTrack) {
      this.audioTrack.stop();
      this.audioTrack = null;
    }
  }

  getDimensions(): { width: number; height: number } | null {
    const v = this.videoElement;
    if (v && v.videoWidth > 0 && v.videoHeight > 0) {
      return { width: v.videoWidth, height: v.videoHeight };
    }
    const settings = this.videoTrack?.getSettings();
    if (settings?.width && settings.height && settings.width > 0 && settings.height > 0) {
      return { width: settings.width, height: settings.height };
    }
    return null;
  }

  async captureStill(maxLongEdge = 1280, maxBytes = 1_048_576): Promise<CapturedStill> {
    const video = this.videoElement;
    if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) {
      throw new Error('No decoded video frame available for reference capture.');
    }

    const srcW = video.videoWidth;
    const srcH = video.videoHeight;
    let scale = Math.min(1, maxLongEdge / Math.max(srcW, srcH));

    // Downscale progressively until encoded JPEG fits within maxBytes (canvas re-encode strips EXIF).
    for (let attempt = 0; attempt < 5; attempt++) {
      const w = Math.max(1, Math.round(srcW * scale));
      const h = Math.max(1, Math.round(srcH * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Unable to initialize 2D canvas context for capture.');
      }
      ctx.drawImage(video, 0, 0, w, h);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.85),
      );
      if (blob && blob.size <= maxBytes) {
        return { blob, width: w, height: h };
      }
      scale *= 0.8;
    }

    throw new Error('Captured reference image exceeds maximum allowed size (1 MiB).');
  }

  async stop(): Promise<void> {
    this.cleanup();
  }

  cleanup(): void {
    this.stopVideo();
    this.stopAudio();
  }
}
