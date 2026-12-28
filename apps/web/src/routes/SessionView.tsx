import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_CHUNK_BYTES,
  decodeControlMessage,
  type Arrow,
  type Corners,
} from '@handover/contracts';
import type { HandoverSessionState } from '@handover/session';
import { extractAndClearInviteFragment } from '../rtc/invite.js';
import { SessionController } from '../rtc/sessionController.js';
import { computeCanvasBackingSize } from '@handover/geometry';
import { TrackingClient } from '../cv/trackingClient.js';
import type { WatchdogSnapshot } from '../cv/trackerCore.js';
import { ArrowCanvasEditor, CornerSelector } from '../draw/CornerEditor.js';
import { drawProjectedArrowOverlay } from '../draw/renderer.js';
import {
  applyDrawClear,
  applyDrawPut,
  applyLocalClear,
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
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorNote, setErrorNote] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [trackingSnap, setTrackingSnap] = useState<WatchdogSnapshot | null>(null);
  const [trackingMsg, setTrackingMsg] = useState<string | null>(null);

  const guideRef = useRef(guide);
  const sessionRef = useRef(session);
  const frozenRef = useRef(frozen);

  useEffect(() => {
    guideRef.current = guide;
    if (sessionRef.current?.room.role === 'learner') {
      trackerRef.current?.setTip(guide.arrow ? guide.arrow.tip : null);
    }
  }, [guide]);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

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
    const activeArrow = guideRef.current.arrow;
    const activeRef = frozenRef.current;
    if (
      role !== 'learner' ||
      !snap ||
      snap.status !== 'locked' ||
      !snap.tipSupported ||
      !snap.lastMatrix ||
      !snap.lastTrackSize ||
      !activeArrow ||
      !activeRef ||
      !video ||
      video.videoWidth === 0 ||
      video.videoHeight === 0
    ) {
      return;
    }

    drawProjectedArrowOverlay(ctx, {
      arrow: activeArrow,
      refSize: { width: activeRef.width, height: activeRef.height },
      trackSize: snap.lastTrackSize,
      videoSize: { width: video.videoWidth, height: video.videoHeight },
      viewportSize: cssSize,
      refToTrack: snap.lastMatrix,
    });
  }, []);

  const ensureTracker = useCallback(() => {
    if (trackerRef.current) return trackerRef.current;
    const client = new TrackingClient({
      onSnapshot: (snap) => {
        setTrackingSnap(snap);
        drawLiveOverlay(snap);
      },
      onStatus: (status) => {
        setGuide((prev) => (prev.tracking === status ? prev : { ...prev, tracking: status }));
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

  const sendControl = useCallback((kind: string, body: unknown) => {
    const peer = controllerRef.current?.currentPeer;
    const epoch = sessionRef.current?.room.epoch ?? 0;
    if (!peer?.dataChannelOpen) return;
    const seq = seqRef.current++;
    peer.sendControl(JSON.stringify({ v: 1, kind, epoch, seq, body }));
  }, []);

  const ensureController = useCallback(() => {
    if (controllerRef.current) return controllerRef.current;
    const ctrl = new SessionController({
      onState: (next) => {
        setSession(next);
        setGuide((prev) => ({ ...prev, epoch: next.room.epoch }));
      },
      onRemoteTrack: (ev) => {
        if (ev.track.kind === 'video' && videoRef.current) {
          const stream = ev.streams?.[0] ?? new MediaStream([ev.track]);
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      },
      onControlMessage: (raw) => {
        const decoded = decodeControlMessage(raw);
        if (!decoded.ok) return;
        const msg = decoded.value;
        const role = sessionRef.current?.room.role;

        if (msg.kind === 'ref.begin' && role === 'helper') {
          receiverRef.current.cancel();
          receiverRef.current.begin(msg.body);
          setGuide((prev) =>
            setActiveReference(prev, {
              epoch: msg.epoch,
              refId: msg.body.refId,
              corners: msg.body.corners,
              ready: false,
            }),
          );
          setStatusNote('Receiving reference still…');
        } else if (msg.kind === 'ref.end' && role === 'helper') {
          void receiverRef.current.finalize().then((res) => {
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
            sendControl('ref.ready', { refId: res.meta.refId, sha256: res.meta.sha256 });
            setStatusNote('Reference locked. Drag from a clear area to the target.');
          });
        } else if (msg.kind === 'ref.ready' && role === 'learner') {
          setGuide((prev) => markReferenceReady(prev, msg.body.refId));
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
            setGuide(out.state);
            sendControl('state', out.snapshot);
          } else {
            sendControl('nack', {
              reason: out.reason,
              offendingSeq: msg.seq,
              ...(out.currentRev !== undefined ? { currentRev: out.currentRev } : {}),
            });
          }
        } else if (msg.kind === 'draw.clear' && role === 'learner') {
          const out = applyDrawClear(guideRef.current, {
            sender: 'helper',
            epoch: msg.epoch,
            refId: msg.body.refId,
            actionId: msg.body.actionId,
            baseRev: msg.body.baseRev,
          });
          if (out.ok) {
            setGuide(out.state);
            sendControl('state', out.snapshot);
          }
        } else if (msg.kind === 'state' && role === 'helper') {
          setGuide((prev) => ({
            ...prev,
            rev: msg.body.rev,
            arrow: msg.body.arrow,
            tracking: msg.body.tracking,
            lastActionId: msg.body.lastActionId,
            pendingAckActionId: null,
            pendingAckSinceMs: null,
          }));
          setStatusNote(`Delivered (rev ${msg.body.rev}).`);
        } else if (msg.kind === 'nack') {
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
  }, [sendControl]);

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
      trackerRef.current?.dispose();
      trackerRef.current = null;
      senderRef.current?.cancel();
      receiver.cancel();
      void controllerRef.current?.endSession(false);
    };
  }, []);

  const startAsLearner = async () => {
    setErrorNote(null);
    try {
      const ctrl = ensureController();
      const cam = await ctrl.captureSource.requestVideo();
      if (!cam.ok) {
        setErrorNote(cam.error.userMessage);
        return;
      }
      if (videoRef.current) {
        ctrl.captureSource.attachPreviewElement(videoRef.current);
        videoRef.current.srcObject = new MediaStream([cam.track]);
        await videoRef.current.play().catch(() => {});
      }
      const created = await ctrl.startAsLearner();
      setInviteUrl(`${window.location.origin}/join/${created.roomId}#${created.inviteSecret}`);
      setStatusNote('Share this single-use invite link with your helper.');
    } catch (err) {
      setErrorNote(err instanceof Error ? err.message : 'Unable to start room.');
    }
  };

  const confirmJoin = async () => {
    if (!pendingJoin) return;
    setErrorNote(null);
    try {
      const ctrl = ensureController();
      await ctrl.joinAsHelper(pendingJoin.roomId, pendingJoin.inviteSecret);
      setPendingJoin(null);
      setStatusNote('Waiting for learner approval. Compare your pairing phrases.');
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
    if (!ctrl) return;
    setErrorNote(null);
    try {
      const blob = await ctrl.captureSource.captureStill();
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const dims = ctrl.captureSource.getDimensions() ?? { width: 1280, height: 720 };
      const url = URL.createObjectURL(blob);
      setStagedBlob((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return { url, bytes, width: dims.width, height: dims.height };
      });
      setSelectedCorners(null);
      setStatusNote('Select 4 panel corners clockwise starting at Top-Left.');
    } catch (err) {
      setErrorNote(err instanceof Error ? err.message : 'Failed to capture reference frame.');
    }
  };

  const sendReference = async () => {
    const peer = controllerRef.current?.currentPeer;
    if (!stagedBlob || !selectedCorners || !peer?.dataChannelOpen) {
      setErrorNote('Ensure 4 valid corners are selected and peer channel is open.');
      return;
    }
    const refId = crypto.randomUUID();
    const refBytesCopy = new Uint8Array(stagedBlob.bytes.byteLength);
    refBytesCopy.set(stagedBlob.bytes);
    const refBlobForTracker = new Blob([refBytesCopy], { type: 'image/jpeg' });
    const sha256 = await sha256HexBytes(stagedBlob.bytes);
    const chunkSize = DEFAULT_CHUNK_BYTES;
    const parts = Math.ceil(stagedBlob.bytes.byteLength / chunkSize);
    const epoch = session?.room.epoch ?? 0;

    setTrackingMsg(null);
    const tracker = ensureTracker();
    if (videoRef.current) {
      tracker.attachVideo(videoRef.current);
    }
    void tracker.setReference({
      epoch,
      refId,
      blob: refBlobForTracker,
      widthR: stagedBlob.width,
      heightR: stagedBlob.height,
      corners: selectedCorners,
    });

    setGuide((prev) =>
      setActiveReference(prev, { epoch, refId, corners: selectedCorners, ready: false }),
    );
    setFrozen((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return {
        refId,
        url: stagedBlob.url,
        width: stagedBlob.width,
        height: stagedBlob.height,
        corners: selectedCorners,
      };
    });
    setStagedBlob(null);

    const sender = new ReferenceTransferSender();
    senderRef.current = sender;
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
        bufferedAmount: 0,
        sendControl: (j) => peer.sendControl(j),
        sendBinary: (b) => peer.sendBinary(b),
      },
    });
    if (!res.ok) {
      setErrorNote(`Reference transfer stopped (${res.reason}).`);
      return;
    }
    setStatusNote(`Sent ${res.partsSent} HVR1 chunks. Waiting for SHA-256 confirmation…`);
  };

  const commitHelperArrow = (arrow: Arrow) => {
    if (!frozen || !guide.refReady) return;
    const actionId = crypto.randomUUID();
    sendControl('draw.put', {
      refId: frozen.refId,
      actionId,
      baseRev: guide.rev,
      tail: arrow.tail,
      tip: arrow.tip,
    });
    setGuide((prev) => ({
      ...prev,
      arrow,
      pendingAckActionId: actionId,
      pendingAckSinceMs: Date.now(),
    }));
    setStatusNote('Arrow sent — awaiting learner acknowledgement.');
  };

  const clearArrow = () => {
    if (session?.room.role === 'learner') {
      const next = applyLocalClear(guide);
      setGuide(next);
      if (next.refId) {
        sendControl('state', {
          refId: next.refId,
          rev: next.rev,
          arrow: null,
          tracking: next.tracking,
          lastActionId: null,
        });
      }
      return;
    }
    if (!frozen) return;
    sendControl('draw.clear', {
      refId: frozen.refId,
      actionId: crypto.randomUUID(),
      baseRev: guide.rev,
    });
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
      {statusNote && (
        <p className="workspace-alert" aria-live="polite">
          <PixelCheckIcon size={16} /> {statusNote}
        </p>
      )}

      {!session && !pendingJoin && (
        <div className="workspace-card">
          <h2>Start a live visual guidance session</h2>
          <p>
            No outbound camera or audio leaves your device until you explicitly approve a helper.
            Nothing is recorded in M1. Direct peer-to-peer video may share network addresses when
            no relay is configured.
          </p>
          <p className="workspace-scope-note">
            Supported scope: flat, textured panels under even light. Not for medical, electrical,
            vehicle, or emergency guidance.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => void startAsLearner()}>
            <PixelCameraIcon size={16} />
            <span>Enable camera &amp; create room</span>
          </button>
        </div>
      )}

      {pendingJoin && !session && (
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

      <div className="workspace-video-wrap" hidden={roomState === 'NEW' || roomState === 'ENDED'}>
        <div ref={videoStageRef} className="workspace-video-stage">
          <video
            ref={videoRef}
            className="workspace-video"
            autoPlay
            muted
            playsInline
            aria-label={role === 'learner' ? 'Local rear camera preview' : 'Live video from learner'}
          />
          {role === 'learner' && (
            <canvas
              ref={overlayCanvasRef}
              className="tracking-canvas"
              aria-hidden="true"
            />
          )}
        </div>
        {role === 'learner' && trackingMsg && (
          <p className="tool-status" style={{ margin: '0.55rem 0 0' }} aria-live="polite">
            {trackingMsg}
          </p>
        )}
        {role === 'learner' && frozen && guide.arrow && trackingSnap && (trackingSnap.status !== 'locked' || !trackingSnap.tipSupported) && (
          <p className="tool-status" style={{ margin: '0.45rem 0 0' }} aria-live="polite">
            {trackingSnap.status === 'locked' && !trackingSnap.tipSupported
              ? 'Target area obscured — arrow hidden until clear.'
              : 'Alignment uncertain — arrow hidden.'}
          </p>
        )}
        {role === 'learner' && session?.peer.channelOpen && !stagedBlob && (
          <div className="tool-buttons" style={{ marginTop: '0.75rem' }}>
            <button type="button" className="btn btn-accent" onClick={() => void captureStill()}>
              Capture sharp still
            </button>
            {guide.arrow && (
              <button type="button" className="btn-tool" onClick={clearArrow}>
                Clear arrow (rev {guide.rev})
              </button>
            )}
          </div>
        )}
      </div>

      {role === 'learner' && stagedBlob && (
        <div className="workspace-card">
          <h2>Confirm panel corners</h2>
          <CornerSelector
            imageUrl={stagedBlob.url}
            width={stagedBlob.width}
            height={stagedBlob.height}
            corners={selectedCorners}
            onChange={setSelectedCorners}
          />
          <button
            type="button"
            className="btn btn-primary"
            style={{ marginTop: '0.85rem' }}
            disabled={!selectedCorners}
            onClick={() => void sendReference()}
          >
            Confirm &amp; send still
          </button>
        </div>
      )}

      {role === 'helper' && frozen && (
        <div className="workspace-card">
          <h2>Mark target on frozen still (rev {guide.rev})</h2>
          <ArrowCanvasEditor
            imageUrl={frozen.url}
            width={frozen.width}
            height={frozen.height}
            corners={frozen.corners}
            arrow={guide.arrow}
            disabled={!guide.refReady}
            onCommit={commitHelperArrow}
            onClear={clearArrow}
          />
        </div>
      )}
    </section>
  );
}
