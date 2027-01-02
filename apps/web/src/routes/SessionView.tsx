import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_CHUNK_BYTES,
  MULTIPLE_MARKS_FEATURE,
  decodeControlMessage,
  type GuidanceMark,
  type ControlMessageKind,
  type Corners,
} from '@handover/contracts';
import type { HandoverSessionState } from '@handover/session';
import { extractAndClearInviteFragment } from '../rtc/invite.js';
import { SessionController } from '../rtc/sessionController.js';
import { computeCanvasBackingSize } from '@handover/geometry';
import { TrackingClient } from '../cv/trackingClient.js';
import type { WatchdogSnapshot } from '../cv/trackerCore.js';
import { ArrowCanvasEditor, CornerSelector } from '../draw/CornerEditor.js';
import { drawProjectedArrowOverlay, drawProjectedMark, shiftProjection } from '../draw/renderer.js';
import {
  applyDrawClear,
  applyDrawPut,
  applyLocalClear,
  applyMarksChange,
  createInitialGuideState,
  markReferenceReady,
  setActiveReference,
  type GuideState,
} from '../draw/guideReducer.js';
import {
  ReferenceTransferReceiver,
  ReferenceTransferSender,
  sha256HexBytes,
} from '../draw/referenceTransfer.js';
import { PixelCameraIcon, PixelCheckIcon, PixelLockIcon, PixelWarningIcon } from '../components/PixelIcons.js';

interface FrozenImage {
  readonly refId: string;
  readonly url: string;
  readonly width: number;
  readonly height: number;
  readonly corners: Corners;
}

interface SessionWorkspaceProps {
  onClose(): void;
}

const SURFACE_TRACKING_TEXT: Record<GuideState['tracking'], string> = {
  acquiring: 'Finding the reference surface…',
  locked: 'Surface tracking locked.',
  lost: 'Surface tracking lost.',
  paused: 'Surface tracking paused.',
  unavailable: 'Live tracking unavailable. The frozen still is available for guidance.',
};

/**
 * Calm, static, accessibility-first operational workspace (Home -> Waiting -> Learner / Helper -> End).
 * Deliberately free of marquees, morphing text, or distracting motion per docs/spec/08-client.md.
 */
export function SessionWorkspace({ onClose }: SessionWorkspaceProps) {
  const controllerRef = useRef<SessionController | null>(null);
  const receiverRef = useRef(new ReferenceTransferReceiver());
  const senderRef = useRef<ReferenceTransferSender | null>(null);
  const trackerRef = useRef<TrackingClient | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const remoteVideoCleanupRef = useRef<(() => void) | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoStageRef = useRef<HTMLDivElement | null>(null);
  const seqRef = useRef(1);

  const [session, setSession] = useState<HandoverSessionState | null>(null);
  const [guide, setGuide] = useState<GuideState>(() => createInitialGuideState(0));
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [pendingJoin, setPendingJoin] = useState<{ roomId: string; inviteSecret: string } | null>(() => {
    if (typeof window === 'undefined') return null;
    return extractAndClearInviteFragment(window.location);
  });
  const [frozen, setFrozen] = useState<FrozenImage | null>(null);
  const [stagedBlob, setStagedBlob] = useState<{ url: string; bytes: Uint8Array; width: number; height: number } | null>(null);
  const [selectedCorners, setSelectedCorners] = useState<Corners | null>(null);
  const [sendingStill, setSendingStill] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [stillRequested, setStillRequested] = useState(false);
  const [errorNote, setErrorNote] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [trackingSnap, setTrackingSnap] = useState<WatchdogSnapshot | null>(null);
  const [trackingMsg, setTrackingMsg] = useState<string | null>(null);
  const [remoteVideoMuted, setRemoteVideoMuted] = useState(true);
  const [tapToHear, setTapToHear] = useState(false);
  const [multipleMarks, setMultipleMarks] = useState(false);

  const guideRef = useRef(guide);
  const sessionRef = useRef(session);
  const frozenRef = useRef(frozen);
  const multipleMarksRef = useRef(false);

  useEffect(() => {
    guideRef.current = guide;
    if (sessionRef.current?.room.role === 'learner') {
      trackerRef.current?.setTip(guide.arrow ? guide.arrow.tip : null);
      trackerRef.current?.setMarkTargets(guide.marks.map((mark) => mark.tip));
    }
  }, [guide]);

  useEffect(() => {
    frozenRef.current = frozen;
  }, [frozen]);

  const drawLiveOverlay = useCallback((snap: WatchdogSnapshot | null) => {
    const canvas = overlayCanvasRef.current;
    const video = videoRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const cssSize = { width: rect.width, height: rect.height };
    const backing = computeCanvasBackingSize(cssSize, window.devicePixelRatio || 1);
    if (!backing) return;

    if (canvas.width !== backing.backingWidth || canvas.height !== backing.backingHeight) {
      canvas.width = backing.backingWidth;
      canvas.height = backing.backingHeight;
    }
    ctx.setTransform(backing.actualScaleX, 0, 0, backing.actualScaleY, 0, 0);
    ctx.clearRect(0, 0, cssSize.width, cssSize.height);

    const role = sessionRef.current?.room.role;
    const { arrow, marks } = guideRef.current;
    const activeRef = frozenRef.current;
    if (
      role !== 'learner' ||
      !sessionRef.current?.peer.channelOpen ||
      sessionRef.current.peer.connectionState !== 'connected' ||
      document.hidden ||
      !snap ||
      snap.status !== 'locked' ||
      !snap.lastMatrix ||
      !snap.lastTrackSize ||
      !activeRef ||
      !video ||
      video.videoWidth === 0 ||
      video.videoHeight === 0
    ) {
      return;
    }

    const projection = {
      refSize: { width: activeRef.width, height: activeRef.height },
      trackSize: snap.lastTrackSize,
      videoSize: { width: video.videoWidth, height: video.videoHeight },
      viewportSize: cssSize,
      refToTrack: snap.lastMatrix,
    };
    if (arrow && snap.tipSupported) {
      drawProjectedArrowOverlay(ctx, { ...projection, arrow, refToTrack: shiftProjection(projection.refToTrack, snap.tipOffset) });
    }
    marks.forEach((mark, index) => {
      if (snap.supportedMarks[index]) {
        drawProjectedMark(ctx, mark, index + 1, { ...projection, refToTrack: shiftProjection(projection.refToTrack, snap.markOffsets[index]) });
      }
    });
  }, []);

  const ensureTracker = useCallback((refId: string) => {
    if (trackerRef.current) return trackerRef.current;
    const client = new TrackingClient({
      onSnapshot: (snap) => {
        if (trackerRef.current !== client || guideRef.current.refId !== refId) return;
        setTrackingSnap(snap);
        drawLiveOverlay(snap);
        setGuide((prev) => prev.refId !== refId || prev.tracking === snap.status
          ? prev
          : { ...prev, tracking: snap.status });
      },
      onRefRejected: (reason) => {
        setTrackingMsg(`Surface rejected (${reason}). Move closer or pick a more textured panel.`);
      },
      onUnavailable: (reason) => {
        setTrackingMsg(`Still-only guidance active: ${reason}`);
      },
    });
    trackerRef.current = client;
    client.startWorker();
    return client;
  }, [drawLiveOverlay]);

  const sendControl = useCallback((kind: ControlMessageKind, body: unknown) => {
    const peer = controllerRef.current?.currentPeer;
    const epoch = sessionRef.current?.room.epoch ?? 0;
    if (!peer?.dataChannelOpen) return;
    const seq = seqRef.current++;
    peer.sendControl(JSON.stringify({ v: 1, kind, epoch, seq, body }));
  }, []);

  const { refId: trackingRefId, refReady, tracking } = guide;
  const learnerTrackingChannelOpen = session?.room.role === 'learner' && session.peer.channelOpen;
  useEffect(() => {
    const current = guideRef.current;
    if (!learnerTrackingChannelOpen || !trackingRefId || !refReady || current.refId !== trackingRefId ||
      current.epoch !== sessionRef.current?.room.epoch) return;
    try {
      sendControl('status', { refId: trackingRefId, rev: current.rev, tracking, reason: SURFACE_TRACKING_TEXT[tracking] });
    } catch {
      // The channel can close during a tracking transition.
    }
  }, [learnerTrackingChannelOpen, trackingRefId, refReady, tracking, sendControl]);

  const publishMarks = useCallback((next: GuideState) => {
    if (!next.refId) return;
    const base = { refId: next.refId, rev: next.rev, tracking: next.tracking, lastActionId: next.lastActionId };
    if (multipleMarksRef.current) sendControl('marks.state', { ...base, marks: next.marks });
    else sendControl('state', { ...base, arrow: next.arrow });
  }, [sendControl]);

  const discardReference = useCallback((epoch: number) => {
    const empty = createInitialGuideState(epoch);
    guideRef.current = empty;
    setGuide(empty);
    setFrozen((previous) => {
      if (previous) URL.revokeObjectURL(previous.url);
      return null;
    });
  }, []);

  const ensureController = useCallback(() => {
    if (controllerRef.current) return controllerRef.current;
    const ctrl = new SessionController({
      enableGuidanceV2: import.meta.env.VITE_ENABLE_GUIDANCE_V2 === 'true',
      onState: (next) => {
        const hadChannel = sessionRef.current?.peer.channelOpen;
        const previousEpoch = sessionRef.current?.room.epoch;
        const justPaused = next.media.paused && !sessionRef.current?.media.paused;
        sessionRef.current = next;
        setSession(next);
        if (!next.peer.channelOpen && hadChannel) {
          setStillRequested(false);
          multipleMarksRef.current = false;
          setMultipleMarks(false);
          setGuide((prev) => ({ ...prev, pendingAckActionId: null, pendingAckSinceMs: null }));
          drawLiveOverlay(null);
        } else if (next.peer.channelOpen && !hadChannel && (next.room.role === 'learner' || next.room.role === 'helper')) {
          sendControl('hello', { role: next.room.role, maxChunk: DEFAULT_CHUNK_BYTES, features: [MULTIPLE_MARKS_FEATURE] });
        }
        if (previousEpoch !== undefined && previousEpoch !== next.room.epoch && guideRef.current.refId) {
          trackerRef.current?.dispose();
          trackerRef.current = null;
          senderRef.current?.cancel();
          receiverRef.current.cancel();
          discardReference(next.room.epoch);
          setTrackingSnap(null);
          drawLiveOverlay(null);
        }
        if (justPaused && next.room.state !== 'ENDED') {
          const refId = guideRef.current.refId;
          trackerRef.current?.dispose();
          trackerRef.current = null;
          senderRef.current?.cancel();
          senderRef.current = null;
          setSendingStill(false);
          drawLiveOverlay(null);
          setTrackingSnap(null);
          setTrackingMsg(null);
          discardReference(next.room.epoch);
          setStagedBlob((previous) => {
            if (previous) URL.revokeObjectURL(previous.url);
            return null;
          });
          setSelectedCorners(null);
          setStatusNote(null);
          if (refId) sendControl('ref.cancel', { refId, reason: 'Learner camera paused' });
          return;
        }
        setGuide((prev) => ({ ...prev, epoch: next.room.epoch }));
      },
      onRemoteTrack: (ev) => {
        if (ev.track.kind === 'audio' && audioRef.current) {
          audioRef.current.srcObject = new MediaStream([ev.track]);
          void audioRef.current.play().then(() => setTapToHear(false), () => setTapToHear(true));
        }
        if (ev.track.kind === 'video' && videoRef.current) {
          const track = ev.track;
          remoteVideoCleanupRef.current?.();
          const updateVideo = () => setRemoteVideoMuted(track.muted || track.readyState === 'ended');
          track.addEventListener('mute', updateVideo);
          track.addEventListener('unmute', updateVideo);
          track.addEventListener('ended', updateVideo);
          remoteVideoCleanupRef.current = () => {
            track.removeEventListener('mute', updateVideo);
            track.removeEventListener('unmute', updateVideo);
            track.removeEventListener('ended', updateVideo);
          };
          updateVideo();
          const stream = ev.streams?.[0] ?? new MediaStream([track]);
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      },
      onControlMessage: (raw) => {
        const decoded = decodeControlMessage(raw);
        if (!decoded.ok) return;
        const msg = decoded.value;
        const role = sessionRef.current?.room.role;

        if (msg.epoch !== sessionRef.current?.room.epoch) return;
        if (msg.kind === 'hello' && (role === 'learner' || role === 'helper') && msg.body.role !== role) {
          const supportsMarks = msg.body.features.includes(MULTIPLE_MARKS_FEATURE);
          multipleMarksRef.current = supportsMarks;
          setMultipleMarks(supportsMarks);
        } else if (msg.kind === 'ref.request' && role === 'learner') {
          setStillRequested(true);
        } else if (msg.kind === 'ref.begin' && role === 'helper') {
          receiverRef.current.cancel();
          receiverRef.current.begin(msg.body);
          const next = setActiveReference(guideRef.current, {
            epoch: msg.epoch,
            refId: msg.body.refId,
            corners: msg.body.corners,
            ready: false,
          });
          guideRef.current = next;
          setGuide(next);
          setStatusNote('Receiving reference still…');
        } else if (msg.kind === 'ref.cancel' && role === 'helper') {
          if (msg.epoch === sessionRef.current?.room.epoch && msg.body.refId === guideRef.current.refId) {
            receiverRef.current.cancel();
            discardReference(msg.epoch);
            setStatusNote('Reference cleared. Wait for the learner to capture a fresh still.');
          }
        } else if (msg.kind === 'ref.end' && role === 'helper') {
          if (msg.body.refId !== guideRef.current.refId) return;
          void receiverRef.current.finalize().then((res) => {
            if (msg.body.refId !== guideRef.current.refId) return;
            if (!res.ok) {
              setErrorNote(`Reference rejected (${res.reason}). Ask learner to recapture.`);
              return;
            }
            const copy = new Uint8Array(res.bytes.byteLength);
            copy.set(res.bytes);
            const url = URL.createObjectURL(new Blob([copy], { type: res.meta.mime }));
            setFrozen((prev) => {
              if (prev) URL.revokeObjectURL(prev.url);
              return {
                refId: res.meta.refId,
                url,
                width: res.meta.width,
                height: res.meta.height,
                corners: res.meta.corners,
              };
            });
            setGuide((prev) => markReferenceReady(prev, res.meta.refId));
            sendControl('hello', { role: 'helper', maxChunk: DEFAULT_CHUNK_BYTES, features: [MULTIPLE_MARKS_FEATURE] });
            sendControl('ref.ready', { refId: res.meta.refId, sha256: res.meta.sha256 });
            setStatusNote('Reference locked. Drag from a clear area to the target.');
          });
        } else if (msg.kind === 'ref.ready' && role === 'learner') {
          if (msg.body.refId !== guideRef.current.refId) return;
          setGuide((prev) => ({ ...markReferenceReady(prev, msg.body.refId), tracking: prev.tracking }));
          setStillRequested(false);
          setStatusNote('Helper received the exact reference still.');
        } else if (msg.kind === 'draw.put' && role === 'learner') {
          const out = applyDrawPut(guideRef.current, {
            sender: 'helper',
            epoch: msg.epoch,
            refId: msg.body.refId,
            actionId: msg.body.actionId,
            baseRev: msg.body.baseRev,
            arrow: { tail: msg.body.tail, tip: msg.body.tip },
          });
          if (out.ok) {
            guideRef.current = out.state;
            setGuide(out.state);
            sendControl('state', out.snapshot);
          } else {
            sendControl('nack', {
              reason: out.reason,
              offendingSeq: msg.seq,
              ...(out.currentRev !== undefined ? { currentRev: out.currentRev } : {}),
            });
          }
        } else if ((msg.kind === 'draw.clear' || msg.kind === 'marks.add' || msg.kind === 'marks.undo') && role === 'learner') {
          if (msg.kind !== 'draw.clear' && !multipleMarksRef.current) return;
          const action = {
            sender: 'helper' as const,
            epoch: msg.epoch,
            refId: msg.body.refId,
            actionId: msg.body.actionId,
            baseRev: msg.body.baseRev,
          };
          const out = msg.kind === 'draw.clear'
            ? applyDrawClear(guideRef.current, action)
            : applyMarksChange(guideRef.current, action, msg.kind === 'marks.add' ? msg.body.mark : null);
          if (out.ok) {
            if (!out.duplicate) drawLiveOverlay(null);
            trackerRef.current?.setMarkTargets(out.state.marks.map((mark) => mark.tip));
            guideRef.current = out.state;
            setGuide(out.state);
            publishMarks(out.state);
          } else {
            sendControl('nack', { reason: out.reason, offendingSeq: msg.seq });
            publishMarks(out.state);
          }
        } else if (msg.kind === 'status' && role === 'helper') {
          setGuide((prev) => prev.refReady && prev.refId === msg.body.refId && prev.rev === msg.body.rev &&
            prev.tracking !== msg.body.tracking ? { ...prev, tracking: msg.body.tracking } : prev);
        } else if ((msg.kind === 'state' || msg.kind === 'marks.state') && role === 'helper') {
          if (msg.body.refId !== guideRef.current.refId || msg.body.rev < guideRef.current.rev) return;
          setGuide((prev) => ({
            ...prev,
            rev: msg.body.rev,
            arrow: msg.kind === 'state' ? msg.body.arrow : null,
            marks: msg.kind === 'marks.state' ? msg.body.marks : [],
            tracking: msg.body.tracking,
            lastActionId: msg.body.lastActionId,
            pendingAckActionId: null,
            pendingAckSinceMs: null,
          }));
          setStatusNote(`Delivered (rev ${msg.body.rev}).`);
        } else if (msg.kind === 'sync' && role === 'learner' && msg.body.refId === guideRef.current.refId) {
          publishMarks(guideRef.current);
        } else if (msg.kind === 'nack') {
          setGuide((prev) => ({ ...prev, pendingAckActionId: null, pendingAckSinceMs: null }));
          setErrorNote(`Action rejected by learner (${msg.body.reason}).`);
        }
      },
      onBinaryMessage: (buf) => {
        if (sessionRef.current?.room.role === 'helper') {
          const res = receiverRef.current.acceptChunk(buf);
          if (!res.ok) {
            receiverRef.current.cancel();
            setErrorNote(`Rejected invalid reference chunk (${res.reason}).`);
          }
        }
      },
    });
    controllerRef.current = ctrl;
    return ctrl;
  }, [discardReference, drawLiveOverlay, publishMarks, sendControl]);

  useEffect(() => {
    if (!guide.pendingAckActionId || !guide.refId) return;
    const timer = window.setTimeout(() => {
      if (guideRef.current.pendingAckActionId !== guide.pendingAckActionId) return;
      sendControl('sync', { refId: guide.refId, knownRev: guide.rev });
      setGuide((prev) => ({ ...prev, pendingAckActionId: null, pendingAckSinceMs: null }));
      setStatusNote('Waiting for an updated copy of the marks.');
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [guide.pendingAckActionId, guide.refId, guide.rev, sendControl]);

  // Redraw / invalidate geometry generation whenever container or video layout changes.
  useEffect(() => {
    const stage = videoStageRef.current;
    if (!stage || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      trackerRef.current?.bumpGeneration('viewport resized');
      drawLiveOverlay(null);
    });
    ro.observe(stage);
    return () => ro.disconnect();
  }, [drawLiveOverlay]);

  // Immediately strip any /join/{roomId}#token URL fragment from history and clean up on unmount.
  useEffect(() => {
    if (window.location.hash && /^\/join\/[^/]+$/.test(window.location.pathname)) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
    const receiver = receiverRef.current;
    return () => {
      remoteVideoCleanupRef.current?.();
      trackerRef.current?.dispose();
      trackerRef.current = null;
      senderRef.current?.cancel();
      receiver.cancel();
      void controllerRef.current?.endSession(false);
    };
  }, []);

  const showLocalCamera = async (ctrl: SessionController) => {
    const track = await ctrl.enableCamera();
    if (!track || ctrl.captureSource.currentVideoTrack !== track) return false;
    const video = videoRef.current;
    if (video) {
      ctrl.captureSource.attachPreviewElement(video);
      video.srcObject = new MediaStream([track]);
      void video.play().catch(() => {});
    }
    return true;
  };

  const startAsLearner = async () => {
    setErrorNote(null);
    const ctrl = ensureController();
    try {
      if (!(await showLocalCamera(ctrl)) || !ctrl.captureSource.currentVideoTrack) return;
      const created = await ctrl.startAsLearner();
      setInviteUrl(`${window.location.origin}/join/${created.roomId}#${created.inviteSecret}`);
      setStatusNote('Share this single-use invite link with your helper.');
    } catch (err) {
      if (ctrl.captureSource.currentVideoTrack) await ctrl.pauseCamera();
      setErrorNote(err instanceof Error ? err.message : 'Unable to start room.');
    }
  };

  const resumeCamera = async () => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    setErrorNote(null);
    try {
      if (await showLocalCamera(ctrl)) setStatusNote('Camera resumed. Capture a fresh still to restore guidance.');
    } catch (err) {
      setErrorNote(err instanceof Error ? err.message : 'Unable to resume camera.');
    }
  };

  const confirmJoin = async () => {
    if (!pendingJoin) return;
    setErrorNote(null);
    try {
      const ctrl = ensureController();
      await ctrl.joinAsHelper(pendingJoin.roomId, pendingJoin.inviteSecret);
      setPendingJoin(null);
    } catch (err) {
      setErrorNote(err instanceof Error ? err.message : 'Unable to redeem invite link.');
    }
  };

  const decidePending = async (approve: boolean) => {
    const pendingId = session?.room.pendingId;
    if (!pendingId) return;
    try {
      await controllerRef.current?.decidePending(pendingId, approve);
      setStatusNote(approve ? 'Helper admitted. Connecting peer link…' : 'Request rejected.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Decision failed.';
      if (msg.includes('403')) {
        setErrorNote(
          'Approval denied (403). If you opened the invite link in the same browser profile, it replaced your learner cookie — open the link in an Incognito window or another browser and retry.',
        );
      } else {
        setErrorNote(msg);
      }
    }
  };

  const captureStill = async () => {
    const ctrl = controllerRef.current;
    if (!ctrl?.captureSource.currentVideoTrack || senderRef.current) return;
    const generation = ctrl.captureSource.referenceGeneration;
    setErrorNote(null);
    try {
      const { blob, width, height } = await ctrl.captureSource.captureStill();
      const bytes = new Uint8Array(await blob.arrayBuffer());
      if (ctrl.captureSource.referenceGeneration !== generation) return;
      const url = URL.createObjectURL(blob);
      setStagedBlob((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return { url, bytes, width, height };
      });
      setStillRequested(false);
      setSelectedCorners(null);
      setStatusNote('Select 4 panel corners clockwise starting at Top-Left.');
    } catch (err) {
      setErrorNote(err instanceof Error ? err.message : 'Failed to capture reference frame.');
    }
  };

  const sendReference = async () => {
    const ctrl = controllerRef.current;
    if (!ctrl?.captureSource.currentVideoTrack || senderRef.current) return;
    const generation = ctrl.captureSource.referenceGeneration;
    const peer = ctrl.currentPeer;
    if (!stagedBlob || !selectedCorners || !peer?.dataChannelOpen) {
      setErrorNote('Ensure 4 valid corners are selected and peer channel is open.');
      return;
    }
    const sender = new ReferenceTransferSender();
    senderRef.current = sender;
    setSendingStill(true);
    setErrorNote(null);
    setStatusNote('Sending the still to your helper…');
    const refId = crypto.randomUUID();
    const chunkSize = DEFAULT_CHUNK_BYTES;
    const parts = Math.ceil(stagedBlob.bytes.byteLength / chunkSize);
    const epoch = session?.room.epoch ?? 0;

    try {
      const sha256 = await sha256HexBytes(stagedBlob.bytes);
      if (ctrl.captureSource.referenceGeneration !== generation) return;
      if (ctrl.currentPeer !== peer) throw new Error('Peer changed');
      const next = setActiveReference(guideRef.current, { epoch, refId, corners: selectedCorners, ready: false });
      guideRef.current = next;
      setGuide(next);
      trackerRef.current?.dispose();
      trackerRef.current = null;
      drawLiveOverlay(null);
      setTrackingSnap(null);
      setTrackingMsg(null);
      sendControl('hello', { role: 'learner', maxChunk: DEFAULT_CHUNK_BYTES, features: [MULTIPLE_MARKS_FEATURE] });
      const res = await sender.sendAll({
        refId,
        bytes: stagedBlob.bytes,
        chunkSize,
        beginJson: JSON.stringify({
          v: 1,
          kind: 'ref.begin',
          epoch,
          seq: seqRef.current++,
          body: {
            refId,
            width: stagedBlob.width,
            height: stagedBlob.height,
            mime: 'image/jpeg',
            bytes: stagedBlob.bytes.byteLength,
            chunkSize,
            parts,
            sha256,
            corners: selectedCorners,
          },
        }),
        endJson: JSON.stringify({
          v: 1,
          kind: 'ref.end',
          epoch,
          seq: seqRef.current++,
          body: { refId },
        }),
        channel: {
          get bufferedAmount() { return peer.bufferedAmount; },
          sendControl: (j) => peer.sendControl(j),
          sendBinary: (b) => peer.sendBinary(b),
        },
      });
      if (ctrl.captureSource.referenceGeneration !== generation) return;
      if (!res.ok || ctrl.currentPeer !== peer) throw new Error('Still transfer interrupted');

      setFrozen((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return { refId, url: stagedBlob.url, width: stagedBlob.width, height: stagedBlob.height, corners: selectedCorners };
      });
      setStagedBlob(null);
      setStatusNote('Still sent. Waiting for the helper to confirm receipt…');
      const tracker = ensureTracker(refId);
      if (videoRef.current) tracker.attachVideo(videoRef.current);
      const refBytesCopy = new Uint8Array(stagedBlob.bytes);
      void tracker.setReference({
        epoch,
        refId,
        blob: new Blob([refBytesCopy], { type: 'image/jpeg' }),
        widthR: stagedBlob.width,
        heightR: stagedBlob.height,
        corners: selectedCorners,
      });
    } catch {
      if (ctrl.captureSource.referenceGeneration !== generation) return;
      if (guideRef.current.refId === refId) {
        discardReference(sessionRef.current?.room.epoch ?? epoch);
        try {
          if (ctrl.currentPeer === peer) sendControl('ref.cancel', { refId, reason: 'Still transfer interrupted' });
        } catch {
          // The channel can close during the cancellation attempt.
        }
      }
      setStatusNote(null);
      setErrorNote('The still could not reach your helper. Once connected, try sending it again.');
    } finally {
      if (senderRef.current === sender) {
        senderRef.current = null;
        setSendingStill(false);
      }
    }
  };

  const sendMarkAction = (operation: 'add' | 'undo' | 'clear', mark?: GuidanceMark) => {
    const current = guideRef.current;
    if (!frozen || !current.refReady || current.pendingAckActionId) return;
    const actionId = crypto.randomUUID();
    const base = { refId: frozen.refId, actionId, baseRev: current.rev };
    if (operation === 'add' && mark) {
      if (multipleMarksRef.current) sendControl('marks.add', { ...base, mark });
      else if (mark.kind === 'arrow') sendControl('draw.put', { ...base, tail: mark.tail, tip: mark.tip });
    } else if (operation === 'clear') sendControl('draw.clear', base);
    else if (operation === 'undo' && multipleMarksRef.current) sendControl('marks.undo', base);
    const next = { ...current, pendingAckActionId: actionId, pendingAckSinceMs: Date.now() };
    guideRef.current = next;
    setGuide(next);
    setErrorNote(null);
    setStatusNote('Waiting for the learner to confirm the change…');
  };

  const clearArrow = () => {
    if (session?.room.role === 'learner') {
      const next = applyLocalClear(guideRef.current);
      guideRef.current = next;
      drawLiveOverlay(null);
      setGuide(next);
      publishMarks(next);
      return;
    }
    sendMarkAction('clear');
  };

  const requestStill = () => {
    if (!controllerRef.current?.currentPeer?.dataChannelOpen) return;
    setErrorNote(null);
    try {
      sendControl('ref.request', { reason: guideRef.current.refReady ? 'changed' : 'initial' });
      setStatusNote('Still requested. The learner will choose when to capture and send it.');
    } catch {
      setErrorNote('The request could not be sent. Try again when connected.');
    }
  };

  const endAndClose = async () => {
    trackerRef.current?.dispose();
    trackerRef.current = null;
    senderRef.current?.cancel();
    receiverRef.current.cancel();
    await controllerRef.current?.endSession(true);
    controllerRef.current = null;
    if (frozen) URL.revokeObjectURL(frozen.url);
    if (stagedBlob) URL.revokeObjectURL(stagedBlob.url);
    setFrozen(null);
    setStagedBlob(null);
    setTrackingSnap(null);
    setTrackingMsg(null);
    onClose();
  };

  const copyInvite = async () => {
    if (!inviteUrl) return;
    await navigator.clipboard?.writeText(inviteUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const role = session?.room.role ?? null;
  const roomState = session?.room.state ?? 'NEW';
  const cameraPaused = session?.media.paused === true;
  const cameraRequesting = session?.media.video === 'requesting';
  const microphoneOn = session?.media.audio === 'active';
  const editingStill = (role === 'learner' && !!stagedBlob) || (role === 'helper' && !!frozen);
  const visibleStatusNote = role === 'learner' && stillRequested ? 'The helper requested a fresh still.' : statusNote;

  return (
    <section className="workspace" aria-label="Active Handover session">
      <div className="workspace-bar">
        <div className="workspace-title">
          <PixelLockIcon size={16} />
          <strong>Session Workspace</strong>
          <span className="workspace-pill">{role ? `${role} · ${roomState}` : 'Ready'}</span>
        </div>
        <button type="button" className="btn-end" onClick={() => void endAndClose()}>
          End help
        </button>
      </div>

      {errorNote && (
        <p className="workspace-alert workspace-alert--err" role="alert">
          <PixelWarningIcon size={16} /> {errorNote}
        </p>
      )}
      {visibleStatusNote && (
        <p className="workspace-alert" aria-live="polite">
          <PixelCheckIcon size={16} /> {visibleStatusNote}
        </p>
      )}
      {role === 'pending' && <p className="workspace-alert" role="status">Waiting for learner approval. Compare your pairing phrases.</p>}

      {roomState === 'NEW' && !pendingJoin && (
        <div className="workspace-card">
          <h2>Start a live visual guidance session</h2>
          <p>
            No outbound camera or audio leaves your device until you explicitly approve a helper.
            The camera stays on when you switch tabs or windows. Use Pause camera or End help to stop it.
            Nothing is recorded in M1. Direct peer-to-peer video may share network addresses when no relay is configured.
          </p>
          <p className="workspace-scope-note">
            Supported scope: flat, textured panels under even light. Not for medical, electrical,
            vehicle, or emergency guidance.
          </p>
          <button type="button" className="btn btn-primary" disabled={cameraRequesting || session?.media.video === 'active'} onClick={() => void startAsLearner()}>
            <PixelCameraIcon size={16} />
            <span>Enable camera &amp; create room</span>
          </button>
        </div>
      )}

      {pendingJoin && roomState === 'NEW' && (
        <div className="workspace-card">
          <h2>Join requested session</h2>
          <p>
            Invite token was read into memory and stripped from the address bar. Click Join to
            request admission.
          </p>
          <button type="button" className="btn btn-accent" onClick={() => void confirmJoin()}>
            Join as helper
          </button>
        </div>
      )}

      {role === 'learner' && inviteUrl && roomState === 'WAITING' && (
        <div className="workspace-card">
          <h2>Waiting for helper</h2>
          <div className="invite-row">
            <input type="text" readOnly value={inviteUrl} aria-label="Single-use invite link" />
            <button type="button" className="btn-tool" onClick={() => void copyInvite()}>
              {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
          <p className="workspace-scope-note" style={{ marginTop: '0.75rem', marginBottom: 0 }}>
            Testing on this PC? Open this link in an <strong>Incognito window</strong> or a second
            browser so both roles keep separate session cookies.
          </p>
        </div>
      )}

      {session?.room.pendingPhrase && (
        <div className="workspace-card pairing-card">
          <p className="pairing-kicker">Compare pairing phrase over your trusted channel</p>
          <p className="pairing-phrase">{session.room.pendingPhrase}</p>
          {role === 'learner' && session.room.pendingId && (
            <div className="tool-buttons">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void decidePending(true)}
              >
                Approve helper
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => void decidePending(false)}
              >
                Reject
              </button>
            </div>
          )}
        </div>
      )}

      <audio ref={audioRef} autoPlay aria-label="Remote voice" />
      {(role === 'learner' || roomState === 'APPROVED') && roomState !== 'ENDED' && <div className="tool-buttons workspace-controls">
        {role === 'learner' && (cameraPaused ? (
          <button type="button" className="btn-tool" disabled={cameraRequesting} onClick={() => void resumeCamera()}>Resume camera</button>
        ) : (
          <button type="button" className="btn-tool" onClick={() => void controllerRef.current?.pauseCamera()}>Pause camera</button>
        ))}
        {role === 'learner' && !cameraPaused && session?.peer.channelOpen && !stagedBlob && (
          <button type="button" className="btn btn-accent" onClick={() => void captureStill()}>Capture sharp still</button>
        )}
        {role === 'learner' && stagedBlob && (
          <button type="button" className="btn btn-primary" disabled={!selectedCorners || sendingStill || !session?.peer.channelOpen} onClick={() => void sendReference()}>
            {sendingStill ? 'Sending still…' : 'Confirm & send still'}
          </button>
        )}
        {role === 'learner' && (guide.arrow || guide.marks.length > 0) && (
          <button type="button" className="btn-tool" onClick={clearArrow}>Clear {multipleMarks ? 'all marks' : 'arrow'}</button>
        )}
        {role === 'helper' && roomState === 'APPROVED' && (
          <button type="button" className="btn-tool" disabled={!session?.peer.channelOpen} onClick={requestStill}>Request fresh still</button>
        )}
        {roomState === 'APPROVED' && <>
          <button type="button" className="btn-tool" disabled={!session?.peer.channelOpen || session?.media.audio === 'requesting'} onClick={() => {
            setErrorNote(null);
            const ctrl = controllerRef.current;
            if (microphoneOn) void ctrl?.disableMicrophone();
            else void ctrl?.enableMicrophone().catch((error: unknown) => setErrorNote(error instanceof Error ? error.message : 'Microphone could not start.'));
          }}>{microphoneOn ? 'Mute microphone' : 'Enable microphone'}</button>
          {tapToHear && <button type="button" className="btn-tool" onClick={() => {
            void audioRef.current?.play().then(() => setTapToHear(false), () => setTapToHear(true));
          }}>Play remote audio</button>}
        </>}
      </div>}

      <div className={`workspace-media-grid${editingStill ? ' workspace-media-grid--editing' : ''}`}>
        <div className="workspace-video-wrap" hidden={roomState === 'NEW' || roomState === 'ENDED'}>
          <div ref={videoStageRef} className="workspace-video-stage" hidden={cameraPaused || (role === 'helper' && remoteVideoMuted)}>
            <video
              ref={videoRef}
              className="workspace-video"
              autoPlay
              muted
              playsInline
              aria-label={role === 'learner' ? 'Local rear camera preview' : 'Live video from learner'}
            />
            {editingStill && <span className="workspace-live-label">Live preview</span>}
            {role === 'learner' && (
              <canvas
                ref={overlayCanvasRef}
                className="tracking-canvas"
                aria-hidden="true"
              />
            )}
          </div>
          {role === 'learner' && cameraPaused && <p role="status">Camera paused. Select Resume camera to start video again.</p>}
          {role === 'helper' && remoteVideoMuted && <p role="status">
            {session?.peer.channelOpen ? 'Waiting for the learner’s camera. They may need to select Resume camera.' : 'Helper approved. Connecting to the learner…'}
          </p>}
          {role === 'helper' && session?.peer.channelOpen && guide.refReady && frozen?.refId === guide.refId && (
            <p className="tool-status" role="status">{SURFACE_TRACKING_TEXT[guide.tracking]}</p>
          )}
          {role === 'learner' && trackingMsg && (
            <p className="tool-status" style={{ margin: '0.55rem 0 0' }} aria-live="polite">
              {trackingMsg}
            </p>
          )}
          {role === 'learner' && frozen && (guide.arrow || guide.marks.length > 0) && trackingSnap && (
            trackingSnap.status !== 'locked' || (guide.arrow && !trackingSnap.tipSupported) ||
            guide.marks.some((_, index) => !trackingSnap.supportedMarks[index])
          ) && (
            <p className="tool-status" style={{ margin: '0.45rem 0 0' }} aria-live="polite">
              {trackingSnap.status === 'locked'
                ? 'A mark is hidden because its target changed or is out of view.'
                : 'Tracking paused. Bring the flat surface back into view.'}
            </p>
          )}
        </div>

        {role === 'learner' && stagedBlob && (
          <div className="workspace-card workspace-editor">
            <h2>Confirm panel corners</h2>
            <p className="workspace-scope-note">Select four corners of a flat surface the camera can recognize. For a moving target, point at a distinctive detail on the object itself.</p>
            <CornerSelector
              key={stagedBlob.url}
              imageUrl={stagedBlob.url}
              width={stagedBlob.width}
              height={stagedBlob.height}
              corners={selectedCorners}
              onChange={setSelectedCorners}
            />
            {!session?.peer.channelOpen && <p role="status">Waiting for the helper connection to send this still.</p>}
          </div>
        )}

        {role === 'helper' && frozen && (
          <div className="workspace-card workspace-editor">
            <h2>Mark target on frozen still (rev {guide.rev})</h2>
            <ArrowCanvasEditor
              imageUrl={frozen.url}
              width={frozen.width}
              height={frozen.height}
              corners={frozen.corners}
              arrow={guide.arrow}
              marks={guide.marks}
              multiple={multipleMarks}
              disabled={!guide.refReady || !session?.peer.channelOpen || !!guide.pendingAckActionId}
              onCommit={(mark) => sendMarkAction('add', mark)}
              onClear={clearArrow}
              onUndo={() => sendMarkAction('undo')}
            />
          </div>
        )}
      </div>
    </section>
  );
}
