import { describe, expect, it, vi } from 'vitest';
import {
  BrowserCaptureSource,
  REAR_VIDEO_CONSTRAINTS,
  RELAXED_VIDEO_CONSTRAINTS,
  mapMediaError,
  type MediaDevicesLike,
} from './capture.js';

function fakeTrack(kind: 'video' | 'audio') {
  return {
    kind,
    stop: vi.fn(),
    getSettings: () => (kind === 'video' ? { width: 1280, height: 720 } : {}),
  } as unknown as MediaStreamTrack;
}

function fakeStream(tracks: MediaStreamTrack[]): MediaStream {
  return {
    getVideoTracks: () => tracks.filter((t) => t.kind === 'video'),
    getAudioTracks: () => tracks.filter((t) => t.kind === 'audio'),
    getTracks: () => tracks,
  } as unknown as MediaStream;
}

describe('media error mapping', () => {
  it('maps standard getUserMedia errors cleanly', () => {
    expect(mapMediaError(Object.assign(new Error(), { name: 'NotAllowedError' })).code).toBe('PERMISSION_DENIED');
    expect(mapMediaError(Object.assign(new Error(), { name: 'NotFoundError' })).code).toBe('NO_DEVICE');
    expect(mapMediaError(Object.assign(new Error(), { name: 'NotReadableError' })).code).toBe('DEVICE_BUSY');
    expect(mapMediaError(Object.assign(new Error(), { name: 'OverconstrainedError' })).code).toBe('OVERCONSTRAINED');
    expect(mapMediaError(Object.assign(new Error(), { name: 'SecurityError' })).code).toBe('SECURE_CONTEXT_REQUIRED');
  });
});

describe('BrowserCaptureSource', () => {
  it.each(['video', 'audio'] as const)('stops a %s track granted after cleanup and allows a fresh request', async (kind) => {
    const lateTrack = fakeTrack(kind);
    const freshTrack = fakeTrack(kind);
    let grant!: (stream: MediaStream) => void;
    const getUserMedia = vi.fn<MediaDevicesLike['getUserMedia']>()
      .mockImplementationOnce(() => new Promise((resolve) => { grant = resolve; }))
      .mockResolvedValueOnce(fakeStream([freshTrack]));
    const source = new BrowserCaptureSource({ getUserMedia });
    const request = () => kind === 'video' ? source.requestVideo() : source.requestAudio();

    const pending = request();
    source.cleanup();
    const fresh = await request();
    grant(fakeStream([lateTrack]));

    expect(await pending).toMatchObject({ ok: false, error: { code: 'CANCELLED' } });
    expect(lateTrack.stop).toHaveBeenCalledOnce();
    expect(fresh).toEqual({ ok: true, track: freshTrack });
    expect(freshTrack.stop).not.toHaveBeenCalled();
    expect(kind === 'video' ? source.currentVideoTrack : source.currentAudioTrack).toBe(freshTrack);
  });

  it('skips the relaxed camera retry if the initial request is stopped before it rejects', async () => {
    let rejectPermission!: (error: Error) => void;
    const getUserMedia = vi.fn<MediaDevicesLike['getUserMedia']>()
      .mockImplementationOnce(() => new Promise((_, reject) => { rejectPermission = reject; }))
      .mockResolvedValueOnce(fakeStream([fakeTrack('video')]));
    const source = new BrowserCaptureSource({ getUserMedia });

    const pending = source.requestVideo();
    source.stopVideo();
    rejectPermission(Object.assign(new Error('too strict'), { name: 'OverconstrainedError' }));

    expect(await pending).toMatchObject({ ok: false, error: { code: 'CANCELLED' } });
    expect(getUserMedia).toHaveBeenCalledOnce();
  });

  it('retries with relaxed rear-camera constraints on OverconstrainedError', async () => {
    const videoTrack = fakeTrack('video');
    const getUserMedia = vi
      .fn<MediaDevicesLike['getUserMedia']>()
      .mockRejectedValueOnce(Object.assign(new Error('too strict'), { name: 'OverconstrainedError' }))
      .mockResolvedValueOnce(fakeStream([videoTrack]));

    const src = new BrowserCaptureSource({ getUserMedia });
    const res = await src.requestVideo();

    expect(res.ok).toBe(true);
    expect(getUserMedia).toHaveBeenNthCalledWith(1, { video: REAR_VIDEO_CONSTRAINTS, audio: false });
    expect(getUserMedia).toHaveBeenNthCalledWith(2, { video: RELAXED_VIDEO_CONSTRAINTS, audio: false });
    expect(src.referenceGeneration).toBe(1);
    expect(src.getDimensions()).toEqual({ width: 1280, height: 720 });
  });

  it('preserves permitted video when audio request is denied (M01)', async () => {
    const videoTrack = fakeTrack('video');
    const getUserMedia = vi
      .fn<MediaDevicesLike['getUserMedia']>()
      .mockResolvedValueOnce(fakeStream([videoTrack]))
      .mockRejectedValueOnce(Object.assign(new Error('mic denied'), { name: 'NotAllowedError' }));

    const src = new BrowserCaptureSource({ getUserMedia });
    const vidRes = await src.requestVideo();
    expect(vidRes.ok).toBe(true);

    const audRes = await src.requestAudio();
    expect(audRes.ok).toBe(false);
    if (!audRes.ok) {
      expect(audRes.error.code).toBe('PERMISSION_DENIED');
    }

    expect(src.currentVideoTrack).toBe(videoTrack);
    expect(videoTrack.stop).not.toHaveBeenCalled();

    src.cleanup();
    expect(videoTrack.stop).toHaveBeenCalledTimes(1);
    expect(src.currentVideoTrack).toBeNull();
    // Idempotent second cleanup
    src.cleanup();
    expect(videoTrack.stop).toHaveBeenCalledTimes(1);
  });
});
