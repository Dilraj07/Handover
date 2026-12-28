import { useEffect, useState } from 'react';
import {
  HealthzResponseSchema,
  ReadyzResponseSchema,
  type HealthzResponse,
  type ReadyzResponse,
} from '@handover/contracts';
import { detectCapabilities } from './capabilities.js';
import { FlowWave, HandoverLogo } from './components/BrandLogo.js';
import { CyclingTypewriter, KineticWord } from './components/KineticText.js';
import { PixelArrowIcon, PixelCameraIcon, PixelShieldIcon } from './components/PixelIcons.js';
import { SessionWorkspace } from './routes/SessionView.js';

type FlowStepIndex = 0 | 1 | 2 | 3;

const HERO_PHRASES: readonly string[] = [
  'REAL-TIME SPATIAL GUIDANCE',
  'ZERO CLOUD AI PROCESSING',
  'ANCHORED ON YOUR DEVICE',
  'HIDE INSTANTLY ON LOSS',
];

const FLOW_ART: readonly { src: string; num: string; label: string; tone: string }[] = [
  { src: '/images/art/art-handoff.png', num: '01', label: 'Admit & pair', tone: 'coral' },
  { src: '/images/art/art-frame.png', num: '02', label: 'Freeze the frame', tone: 'paper' },
  { src: '/images/art/art-point.png', num: '03', label: 'Mark & acknowledge', tone: 'teal' },
  { src: '/images/art/art-loop.png', num: '04', label: 'Track or hide', tone: 'dark' },
];

const FLOW_CAPTIONS: readonly string[] = [
  '01 / 04 · Single-use invite and three-word phrase establish an encrypted peer link.',
  '02 / 04 · One sharp reference still is chunked (HVR1) and SHA-256 verified.',
  '03 / 04 · Helper marks the frozen still; learner commits the revisioned arrow.',
  '04 / 04 · Arrow tracks the registered plane — and hides immediately on loss.',
];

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
  const [activeStep, setActiveStep] = useState<FlowStepIndex>(0);
  const [flowPaused, setFlowPaused] = useState(false);
  const capabilities = detectCapabilities(globalThis);

  // Gently auto-advance the 4-stage flow preview unless paused or reduced motion is requested.
  useEffect(() => {
    if (mode !== 'home' || flowPaused) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => {
      setActiveStep((s) => (((s + 1) % 4) as FlowStepIndex));
    }, 4200);
    return () => window.clearInterval(id);
  }, [flowPaused, mode]);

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

  const capItems = [
    { label: 'HTTPS', ok: capabilities.secureContext },
    { label: 'Camera', ok: capabilities.mediaDevices },
    { label: 'WebRTC', ok: capabilities.webRtc },
    { label: 'WASM', ok: capabilities.webAssembly },
    { label: 'Workers', ok: capabilities.worker },
  ];
  // Keep live service probe active in background so /readyz health check stays wired.
  void service;

  return (
    <>
      <header className="topbar">
        <div className="topbar-pill">
          <a className="brand" href="#top" onClick={() => setMode('home')}>
            <HandoverLogo size={26} />
            <span>Handover</span>
          </a>

          {mode === 'home' && (
            <nav className="nav-links" aria-label="Primary">
              <a href="#experience">Overview</a>
              <a href="#how">How it works</a>
              <a href="#privacy">Privacy</a>
            </nav>
          )}

          <button
            type="button"
            className="nav-cta"
            onClick={() => setMode((m) => (m === 'home' ? 'session' : 'home'))}
          >
            <span>{mode === 'home' ? 'Start session' : 'Back home'}</span>
            <PixelArrowIcon size={14} />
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
            <div className="hero-grid-bg" aria-hidden="true" />
            <div className="hero-aura" aria-hidden="true" />
            <div className="hero-watermark" aria-hidden="true">HANDOVER</div>

            <div className="hero-content">
              <div className="hero-copy">
                <p className="eyebrow">
                  <CyclingTypewriter phrases={HERO_PHRASES} />
                </p>

                <h1 id="hero-heading" className="hero-title">
                  <KineticWord text="Point once." />
                  <br />
                  <KineticWord text="Stay locked." gradient />
                </h1>

                <p className="hero-lead">
                  Frame a printed control panel on your phone. A remote helper marks a numbered
                  still, and on-device vision keeps the arrow anchored over live video — hiding it
                  instantly if alignment ever slips.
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
                  <a className="btn btn-outline" href="#how">
                    <span>See how it flows</span>
                    <PixelArrowIcon size={15} />
                  </a>
                </div>
              </div>

              <div className="hero-art-stage">
                <img
                  className="hero-art-img float-gentle"
                  src="/images/hero-handover.png"
                  alt="Risograph illustration of a teal hand cradling a corner-registered card while a pointing hand locks onto a coral target"
                />
              </div>
            </div>
          </section>

          <div className="marquee marquee--bordered" role="region" aria-label="Handover motion banner" style={{ borderBottom: 'none', paddingBottom: '0.25rem' }}>
            <div className="marquee-track">
              <span>POINT · ANCHOR · TRACK · LOCK · VERIFY · </span>
              <span aria-hidden="true">POINT · ANCHOR · TRACK · LOCK · VERIFY · </span>
            </div>
          </div>
          <div className="marquee" aria-hidden="true" style={{ paddingTop: '0.3rem', paddingBottom: '1.1rem', borderBottom: '1px solid var(--kt-hairline)' }}>
            <div className="marquee-track marquee-track--reverse">
              <span>ZERO CLOUD AI · NO RECORDING · HIDE ON LOSS · OPEN WEBRTC · </span>
              <span>ZERO CLOUD AI · NO RECORDING · HIDE ON LOSS · OPEN WEBRTC · </span>
            </div>
          </div>

          <section id="experience" className="section" aria-labelledby="exp-heading">
            <div className="section-header">
              <div>
                <p className="section-kicker">Built for real hands</p>
                <h2 id="exp-heading" className="section-title">
                  <KineticWord text="Guidance that" />{' '}
                  <KineticWord text="holds still." gradient />
                </h2>
              </div>
              <p className="section-note">
                Live video carries context. A frozen still owns every coordinate. When tracking
                drops, the arrow vanishes rather than pointing somewhere wrong.
              </p>
            </div>

            <div className="feature-cards">
              <article className="feature-art-card">
                <img
                  className="feature-art-bg"
                  src="/images/ribbon-anchor.jpg"
                  alt="Abstract glowing coral-to-teal folded light ribbons flowing over pitch black"
                />
                <div className="feature-art-scrim" aria-hidden="true" />
                <div className="feature-art-copy">
                  <h3 className="feature-art-title">Launch a live session</h3>
                  <p className="feature-art-text">
                    Pair two browsers with a single-use link and three-word phrase, capture a sharp
                    still, and send revisioned guidance arrows over WebRTC.
                  </p>
                </div>
                <div className="feature-art-footer">
                  <button
                    type="button"
                    className="btn btn-accent"
                    onClick={() => setMode('session')}
                  >
                    <span>Open workspace</span>
                    <PixelArrowIcon size={16} />
                  </button>
                </div>
              </article>

              <article className="feature-art-card aura-card">
                <img
                  className="feature-art-bg feature-art-bg--spiral"
                  src="/images/spiral-sculpture.png"
                  alt=""
                  aria-hidden="true"
                />
                <div className="feature-art-scrim feature-art-scrim--spiral" aria-hidden="true" />
                <div className="feature-art-copy">
                  <h3 className="feature-art-title">Runs locally in your browser</h3>
                  <p className="feature-art-text">
                    ORB matching, RANSAC homography, and pyramidal Lucas–Kanade flow run inside a
                    dedicated Web Worker — zero frames ever leave for a cloud AI server.
                  </p>
                </div>
                <div className="feature-art-footer">
                  <a className="btn btn-outline" href="#how" aria-label="Explore how it works">
                    <span>Explore flow</span>
                    <PixelArrowIcon size={16} />
                  </a>
                </div>
              </article>
            </div>

            <div className="caps-strip" aria-label="Browser readiness">
              <span className="caps-label">This browser</span>
              <div className="caps-pills">
                {capItems.map((item) => (
                  <span
                    key={item.label}
                    className={`cap-pill ${item.ok ? '' : 'cap-pill--miss'}`}
                    aria-label={`${item.label}: ${item.ok ? 'supported' : 'unavailable'}`}
                  >
                    {item.label}
                  </span>
                ))}
              </div>
            </div>
          </section>

          <section id="how" className="section section--how" aria-labelledby="how-heading">
            <div className="section-header section-header--centered">
              <p className="section-kicker">Architecture flow</p>
              <h2 id="how-heading" className="section-title">
                <KineticWord text="Four quiet" />{' '}
                <KineticWord text="handshakes." gradient />
              </h2>
              <p className="section-note">
                Every stage has one clear owner so a dropped packet or shaky camera can never leave
                a misleading mark on screen.
              </p>
            </div>

            <div
              className="flow-stack"
              onMouseEnter={() => setFlowPaused(true)}
              onMouseLeave={() => setFlowPaused(false)}
            >
              <div className="flow-art-strip" role="tablist" aria-label="Architecture steps">
                {FLOW_ART.map((item, idx) => {
                  const stepIdx = idx as FlowStepIndex;
                  const isActive = activeStep === stepIdx;
                  return (
                    <button
                      key={item.num}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={`flow-art-tab flow-art-tab--${item.tone} ${isActive ? 'flow-art-tab--active' : ''}`}
                      onClick={() => {
                        setActiveStep(stepIdx);
                        setFlowPaused(true);
                      }}
                    >
                      <span className="flow-art-figure">
                        <img src={item.src} alt="" aria-hidden="true" />
                      </span>
                      <span className="flow-art-label">
                        <span className="flow-art-num">{item.num}</span>
                        <span>{item.label}</span>
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flow-list" role="list">
                {(
                  [
                    ['01', 'Admit & pair', 'Single-use link, host-only cookies, and three-word pairing confirmation.', 'Durable Object', 'coral'],
                    ['02', 'Freeze the frame', 'One upright JPEG transferred in integrity-checked binary chunks.', 'HVR1 · SHA-256', 'paper'],
                    ['03', 'Mark & acknowledge', 'Revisioned arrow actions validated strictly inside the chosen corners.', 'guidance.v1', 'teal'],
                    ['04', 'Track or hide', 'If confidence drops or frames stall, the overlay clears itself immediately.', '180 ms guard', 'dark'],
                  ] as const
                ).map(([num, title, desc, chip, tone], idx) => {
                  const stepIdx = idx as FlowStepIndex;
                  const isActive = activeStep === stepIdx;
                  return (
                    <button
                      key={num}
                      type="button"
                      className={`flow-band flow-band--${tone} ${isActive ? 'flow-band--active' : ''}`}
                      onClick={() => {
                        setActiveStep(stepIdx);
                        setFlowPaused(true);
                      }}
                      onFocus={() => setActiveStep(stepIdx)}
                    >
                      <span className="flow-band-num">{num}</span>
                      <div style={{ textAlign: 'left' }}>
                        <h3 className="flow-band-title">{title}</h3>
                        <p className="flow-band-desc">{desc}</p>
                      </div>
                      <span className="flow-row-end">
                        <span className="flow-band-chip">{chip}</span>
                        <PixelArrowIcon size={16} className="flow-band-arrow" />
                      </span>
                    </button>
                  );
                })}
              </div>

              <p className="flow-stack-caption" aria-live="polite">
                {FLOW_CAPTIONS[activeStep]}
              </p>
            </div>
          </section>

          <FlowWave fill="#000000" />

          <section id="privacy" className="privacy-fullbleed" aria-labelledby="privacy-heading">
            <img
              className="privacy-bg"
              src="/images/sculpture-hand.jpg"
              alt=""
              aria-hidden="true"
            />
            <div className="privacy-bg-scrim" aria-hidden="true" />
            <div className="paper-inner">
              <div className="stats-strip">
                <div>
                  <p className="stat-kicker">Reference max</p>
                  <p className="stat-value">1280 px</p>
                </div>
                <div>
                  <p className="stat-kicker">Payload cap</p>
                  <p className="stat-value">1 MiB</p>
                </div>
                <div>
                  <p className="stat-kicker">Stale cutoff</p>
                  <p className="stat-value">180 ms</p>
                </div>
                <div>
                  <p className="stat-kicker">Recorded</p>
                  <p className="stat-value">0 s</p>
                </div>
              </div>

              <h2
                id="privacy-heading"
                className="section-title"
                style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}
              >
                <PixelShieldIcon size={30} />
                <span>Private by default.</span>
              </h2>
              <p className="privacy-copy">
                One person points. Nothing watches in the background. Camera and microphone access
                wait for your explicit tap, nothing is recorded by default, video stays
                peer-to-peer, and room credentials expire automatically after your session ends.
              </p>
            </div>
          </section>
        </main>
      )}

      <footer className="footer footer-dark">
        <div className="footer-inner">
          <span className="footer-brand">
            <HandoverLogo size={20} />
            <span>Handover</span>
          </span>
          <span>No external CDNs · Reduced motion &amp; WCAG AA respected</span>
        </div>
      </footer>
    </>
  );
}
