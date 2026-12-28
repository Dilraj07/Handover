import { useEffect, useState } from 'react';
import {
  HealthzResponseSchema,
  ReadyzResponseSchema,
  type HealthzResponse,
  type ReadyzResponse,
} from '@handover/contracts';
import { detectCapabilities } from './capabilities.js';
import { KineticWord, Marquee, Typewriter } from './components/KineticText.js';
import {
  PixelArrowIcon,
  PixelCameraIcon,
  PixelCheckIcon,
  PixelLockIcon,
  PixelShieldIcon,
  PixelSignalIcon,
  PixelTargetIcon,
  PixelWarningIcon,
} from './components/PixelIcons.js';
import { SessionWorkspace } from './routes/SessionView.js';

type ServiceState =
  | { kind: 'loading' }
  | { kind: 'ok'; health: HealthzResponse; ready: ReadyzResponse }
  | { kind: 'error'; message: string };

export function App() {
  const [service, setService] = useState<ServiceState>({ kind: 'loading' });
  const [mode, setMode] = useState<'home' | 'session'>(() => {
    if (typeof window !== 'undefined' && /^\/join\/[^/]+$/.test(window.location.pathname)) {
      return 'session';
    }
    return 'home';
  });
  const capabilities = detectCapabilities(globalThis);

  useEffect(() => {
    const controller = new AbortController();

    async function probe(): Promise<void> {
      try {
        const [healthRes, readyRes] = await Promise.all([
          fetch('/healthz', { signal: controller.signal }),
          fetch('/readyz', { signal: controller.signal }),
        ]);

        const healthJson: unknown = await healthRes.json();
        const readyJson: unknown = await readyRes.json();

        const health = HealthzResponseSchema.parse(healthJson);
        const ready = ReadyzResponseSchema.parse(readyJson);
        setService({ kind: 'ok', health, ready });
      } catch (err) {
        if (controller.signal.aborted) return;
        setService({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Unable to reach signaling service',
        });
      }
    }

    void probe();
    return () => controller.abort();
  }, []);

  const serviceStatusText =
    service.kind === 'loading'
      ? 'Probing…'
      : service.kind === 'ok'
        ? service.ready.status.toUpperCase()
        : 'OFFLINE';

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <a
            className="brand"
            href="#top"
            onClick={() => setMode('home')}
          >
            <span className="brand-mark">
              <PixelTargetIcon size={16} />
            </span>
            <span>Handover</span>
          </a>

          {mode === 'home' && (
            <nav className="nav-links" aria-label="Primary">
              <a href="#diagnostics">Diagnostics</a>
              <a href="#pipeline">Architecture</a>
              <a href="#privacy">Privacy</a>
            </nav>
          )}

          <button
            type="button"
            className="badge-mono"
            style={{ cursor: 'pointer' }}
            onClick={() => setMode((m) => (m === 'home' ? 'session' : 'home'))}
          >
            {mode === 'home' ? 'START HELP' : 'BACK TO OVERVIEW'}
          </button>
        </div>
      </header>

      {mode === 'session' ? (
        <main id="top">
          <SessionWorkspace onClose={() => setMode('home')} />
        </main>
      ) : (
        <main id="top">
          <section className="hero" aria-labelledby="hero-heading">
            <img
              className="hero-media"
              src="/images/hero-panel.jpg"
              alt="Minimal matte dark control panel with subtle coral and teal registration corner brackets"
            />
            <div className="hero-scrim" aria-hidden="true" />

            <div className="hero-content">
              <div>
                <p className="eyebrow">
                  <PixelArrowIcon size={14} />
                  <Typewriter text="ANCHORED VISUAL GUIDANCE · V1" />
                </p>

                <h1 id="hero-heading" className="hero-title">
                  <KineticWord text="Point once." />
                  <br />
                  <KineticWord text="Stay locked." gradient />
                </h1>

                <p className="hero-lead">
                  A learner frames a printed control panel on a phone. A remote helper marks a
                  numbered still. On-device computer vision keeps the arrow anchored over live video
                  — and hides it instantly when alignment is lost.
                </p>

                <div className="hero-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setMode('session')}
                  >
                    <PixelCameraIcon size={16} />
                    <span>Start help session</span>
                  </button>
                  <a className="btn btn-outline" href="#pipeline">
                    <PixelTargetIcon size={16} />
                    <span>How anchoring works</span>
                  </a>
                </div>
              </div>

              <aside className="hero-status-card" aria-label="Live signaling snapshot">
                <p className="hero-status-kicker">Signaling Authority</p>
                <p className="hero-status-title">
                  {service.kind === 'ok'
                    ? `Protocol v${service.health.protocolVersion}`
                    : service.kind === 'loading'
                      ? 'Connecting…'
                      : 'Unreachable'}
                </p>
                <p style={{ margin: 0, fontSize: '0.88rem', color: '#3f3f46' }}>
                  {service.kind === 'ok'
                    ? `Env: ${service.health.environment} · Rooms: ${service.ready.checks.roomsBinding}`
                    : 'Checking /healthz and /readyz on this origin.'}
                </p>
                <div className="hero-status-metric">
                  <span>
                    <span
                      className={
                        service.kind === 'ok' && service.ready.status === 'ready'
                          ? 'dot-live'
                          : 'dot-err'
                      }
                      aria-hidden="true"
                    />{' '}
                    {serviceStatusText}
                  </span>
                  <span>
                    {service.kind === 'ok' ? `TURN: ${service.ready.checks.turn}` : 'NO STREAM'}
                  </span>
                </div>
              </aside>
            </div>
          </section>

          <Marquee
            ariaLabel="Handover principles"
            text="ANCHOR · TRACK · POINT · HIDE ON LOSS · ZERO CLOUD AI · "
          />

          <section className="notice-band" aria-label="Build status">
            <div className="notice-inner">
              <PixelWarningIcon size={18} />
              <p style={{ margin: 0 }}>
                <strong>Active build (A0–A6):</strong> Contracts, SQLite room authority, OpenCV
                WASM probe, WebRTC signaling E2E, <code>HVR1</code> still transfer, and revisioned
                arrow drawing are wired. Opening the live session switches to a{' '}
                <strong>static, calm workspace</strong> for accessibility. No sample sessions are
                included.
              </p>
            </div>
          </section>

          <section id="diagnostics" className="section" aria-labelledby="diag-heading">
            <div className="section-header">
              <h2 id="diag-heading" className="section-title">
                <KineticWord text="Live system" />{' '}
                <KineticWord text="checks." gradient />
              </h2>
              <p className="section-note">
                Passive read-only feature detection and same-origin Worker probes. Camera and
                microphone permissions are never requested automatically.
              </p>
            </div>

            <div className="grid-2">
              <article className="card" aria-labelledby="caps-heading">
                <h3 id="caps-heading">
                  <PixelCameraIcon size={18} />
                  <span>Browser capabilities</span>
                </h3>
                <dl className="dl-list">
                  <dt>Secure context</dt>
                  <dd className={capabilities.secureContext ? 'status-ok' : 'status-err'}>
                    {capabilities.secureContext
                      ? 'Available'
                      : 'Missing (HTTPS or localhost required)'}
                  </dd>
                  <dt>Camera API</dt>
                  <dd className={capabilities.mediaDevices ? 'status-ok' : 'status-err'}>
                    {capabilities.mediaDevices ? 'Available (not requested)' : 'Unavailable'}
                  </dd>
                  <dt>WebRTC</dt>
                  <dd className={capabilities.webRtc ? 'status-ok' : 'status-err'}>
                    {capabilities.webRtc ? 'Available' : 'Unavailable'}
                  </dd>
                  <dt>WebAssembly</dt>
                  <dd className={capabilities.webAssembly ? 'status-ok' : 'status-err'}>
                    {capabilities.webAssembly ? 'Available' : 'Unavailable'}
                  </dd>
                  <dt>Web Workers</dt>
                  <dd className={capabilities.worker ? 'status-ok' : 'status-err'}>
                    {capabilities.worker ? 'Available' : 'Unavailable'}
                  </dd>
                </dl>
              </article>

              <article className="card" aria-labelledby="service-heading">
                <h3 id="service-heading">
                  <PixelSignalIcon size={18} />
                  <span>Signaling service status</span>
                </h3>
                {service.kind === 'loading' && (
                  <p style={{ margin: '1rem 0 0', color: 'var(--kt-muted)' }}>
                    Checking /healthz and /readyz…
                  </p>
                )}
                {service.kind === 'error' && (
                  <p className="status-err" role="alert" style={{ margin: '1rem 0 0' }}>
                    Unreachable: {service.message}
                  </p>
                )}
                {service.kind === 'ok' && (
                  <dl className="dl-list">
                    <dt>Process</dt>
                    <dd className="status-ok">
                      {service.health.status} ({service.health.environment}, v
                      {service.health.protocolVersion})
                    </dd>
                    <dt>Readiness</dt>
                    <dd className={service.ready.status === 'ready' ? 'status-ok' : 'status-err'}>
                      {service.ready.status}
                    </dd>
                    <dt>Rooms binding</dt>
                    <dd>{service.ready.checks.roomsBinding}</dd>
                    <dt>TURN relay</dt>
                    <dd>{service.ready.checks.turn}</dd>
                    <dt>Tutorial library</dt>
                    <dd>{service.ready.checks.library}</dd>
                  </dl>
                )}
              </article>
            </div>

            <div className="feature-cards">
              <div className="feature-art-card">
                <img
                  className="feature-art-bg"
                  src="/images/ribbon-anchor.jpg"
                  alt="Abstract folded coral-to-teal luminous light ribbons on a pure black background"
                />
                <div className="feature-art-scrim" aria-hidden="true" />
                <div className="feature-art-copy">
                  <h3 className="feature-art-title">{'{}'} Open Live Session</h3>
                  <p className="feature-art-text">
                    Create a single-use room, compare a three-word pairing phrase, capture a sharp
                    reference still, and place revisioned guidance arrows over WebRTC.
                  </p>
                </div>
                <div className="feature-art-footer">
                  <button
                    type="button"
                    className="btn btn-accent"
                    onClick={() => setMode('session')}
                  >
                    <span>Launch workspace</span>
                    <PixelArrowIcon size={16} />
                  </button>
                </div>
              </div>

              <div className="feature-art-card" style={{ background: '#161618' }}>
                <div className="feature-art-copy">
                  <h3 className="feature-art-title">&lt;&gt; On-Device Vision</h3>
                  <p className="feature-art-text">
                    Verified OpenCV.js 4.10.0 WASM worker probe: 8/8 exports, ORB + RANSAC
                    homography, pyramidal LK flow, and explicit Emscripten memory cleanup.
                  </p>
                </div>
                <div className="feature-art-footer">
                  <a className="btn btn-outline" href="#pipeline" aria-label="View architecture">
                    <PixelArrowIcon size={16} />
                  </a>
                </div>
              </div>
            </div>
          </section>

          <section id="pipeline" className="section pipeline" aria-labelledby="pipe-heading">
            <div className="section-header">
              <h2 id="pipe-heading" className="section-title">
                <KineticWord text="Four strict" />{' '}
                <KineticWord text="boundaries." gradient />
              </h2>
              <p className="section-note">
                Video shows what is happening. An immutable still defines coordinates. Local vision
                tracks the plane. Cloud signaling never touches pixels.
              </p>
            </div>

            <div className="band-grid">
              <div className="steps-stack">
                <div className="step-band step-band--coral">
                  <div>
                    <div className="step-num">01</div>
                    <div className="step-label">ADMIT &amp; PAIR</div>
                  </div>
                  <div className="step-meta">
                    Durable Object
                    <br />
                    Single-use invite
                  </div>
                </div>

                <div className="step-band step-band--paper">
                  <div>
                    <div className="step-num">02</div>
                    <div className="step-label">CAPTURE STILL</div>
                  </div>
                  <div className="step-meta">
                    HVR1 chunks
                    <br />
                    SHA-256 verified
                  </div>
                </div>

                <div className="step-band step-band--teal">
                  <div>
                    <div className="step-num">03</div>
                    <div className="step-label">MARK &amp; SYNC</div>
                  </div>
                  <div className="step-meta">
                    guidance.v1
                    <br />
                    Revisioned ack
                  </div>
                </div>

                <div className="step-band step-band--dark">
                  <div>
                    <div className="step-num">04</div>
                    <div className="step-label">TRACK OR HIDE</div>
                  </div>
                  <div className="step-meta">
                    OpenCV WASM
                    <br />
                    180 ms watchdog
                  </div>
                </div>
              </div>

              <figure className="diagram-frame" style={{ margin: 0, background: '#0a0a0c' }}>
                <img
                  src="/images/sculpture-hand.jpg"
                  alt="Classical white marble hand with coral and teal rim lighting pointing toward a single glowing anchor point on pure black"
                />
                <figcaption className="diagram-caption">
                  <PixelCheckIcon size={13} /> One gesture, one exact coordinate frame. Doubtful or
                  lost alignment hides the arrow immediately.
                </figcaption>
              </figure>
            </div>
          </section>

          <section id="privacy" className="paper-section" aria-labelledby="privacy-heading">
            <div className="paper-inner">
              <div className="stats-strip">
                <div>
                  <p className="stat-kicker">Reference Max</p>
                  <p className="stat-value">1280 px</p>
                </div>
                <div>
                  <p className="stat-kicker">Payload Cap</p>
                  <p className="stat-value">1 MiB</p>
                </div>
                <div>
                  <p className="stat-kicker">Watchdog</p>
                  <p className="stat-value">180 ms</p>
                </div>
                <div>
                  <p className="stat-kicker">Default Recording</p>
                  <p className="stat-value">0 s</p>
                </div>
              </div>

              <h2 id="privacy-heading" className="section-title" style={{ marginBottom: '1rem' }}>
                <PixelShieldIcon size={28} /> Privacy defaults
              </h2>
              <p className="privacy-copy">
                Camera and microphone permissions are never requested until you explicitly start or
                join a session. Nothing is recorded by default, and live video never passes through
                the signaling service. Room membership credentials live in host-only HTTP-only
                cookies and expire automatically.
              </p>
            </div>
          </section>
        </main>
      )}

      <footer className="footer">
        <div className="footer-inner">
          <span>
            <PixelLockIcon size={13} /> HANDOVER · PROTOCOL V1 · NO EXTERNAL CDN
          </span>
          <span>REDUCED MOTION &amp; WCAG AA RESPECTED</span>
        </div>
      </footer>
    </>
  );
}
