import { useEffect, useState } from 'react';

export type FlowStepIndex = 0 | 1 | 2 | 3;

interface ArchitectureFlowVisualProps {
  readonly activeStep: FlowStepIndex;
  onSelectStep(step: FlowStepIndex): void;
}

const STEP_CAPTIONS: readonly string[] = [
  'Single-use invite & pairing phrase establish an encrypted peer link.',
  'One sharp reference still is chunked (HVR1) and SHA-256 verified.',
  'Helper draws on the still; learner commits the revisioned arrow.',
  'Arrow moves rigidly with the plane — and hides instantly on loss.',
];

/**
 * Live interactive micro-demonstration illustrating Handover's 4 real stages
 * in a clean continuous loop (pauses when user picks a step or prefers reduced motion).
 */
export function ArchitectureFlowVisual({ activeStep, onSelectStep }: ArchitectureFlowVisualProps) {
  const [phase, setPhase] = useState<'locked' | 'lost'>('locked');

  // Within stage 04 (Track or hide), gently toggle between locked and occluded/hidden.
  useEffect(() => {
    if (activeStep !== 3) {
      return;
    }
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const id = window.setInterval(() => {
      setPhase((p) => (p === 'locked' ? 'lost' : 'locked'));
    }, 2100);
    return () => window.clearInterval(id);
  }, [activeStep]);

  const showLost = activeStep === 3 && phase === 'lost';

  return (
    <div className="flow-stage-card" role="region" aria-label="Interactive architecture flow preview">
      <div className="flow-stage-top">
        <span className="flow-stage-tag">
          0{activeStep + 1} / 04 ·{' '}
          {activeStep === 0
            ? 'PAIRING'
            : activeStep === 1
              ? 'HVR1 TRANSFER'
              : activeStep === 2
                ? 'REVISIONED MARK'
                : showLost
                  ? 'HIDDEN ON LOSS'
                  : 'TRACK LOCKED'}
        </span>
        <div className="flow-stage-dots" role="tablist" aria-label="Select stage">
          {([0, 1, 2, 3] as const).map((idx) => (
            <button
              key={idx}
              type="button"
              role="tab"
              aria-selected={activeStep === idx}
              aria-label={`Stage ${idx + 1}`}
              className={`flow-dot ${activeStep === idx ? 'flow-dot--active' : ''}`}
              onClick={() => onSelectStep(idx)}
            />
          ))}
        </div>
      </div>

      <div className="flow-stage-viewport">
        <svg viewBox="0 0 440 280" className="flow-svg" aria-hidden="true">
          <defs>
            <linearGradient id="afv-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FF6B6B" />
              <stop offset="100%" stopColor="#4ECDC4" />
            </linearGradient>
          </defs>

          {/* Subtle optical reference grid */}
          <g opacity="0.14" stroke="#FFFFFF" strokeWidth="0.7">
            <line x1="40" y1="70" x2="400" y2="70" />
            <line x1="40" y1="140" x2="400" y2="140" />
            <line x1="40" y1="210" x2="400" y2="210" />
            <line x1="120" y1="30" x2="120" y2="250" />
            <line x1="220" y1="30" x2="220" y2="250" />
            <line x1="320" y1="30" x2="320" y2="250" />
          </g>

          {/* Stage 01: Admit & Pair */}
          {activeStep === 0 && (
            <g className="afv-scene">
              <line
                x1="126"
                y1="140"
                x2="314"
                y2="140"
                stroke="url(#afv-grad)"
                strokeWidth="2.5"
                strokeDasharray="6 6"
                className="afv-dash-flow"
              />
              <circle cx="110" cy="140" r="30" fill="#18181b" stroke="#4ECDC4" strokeWidth="2" />
              <circle cx="110" cy="140" r="30" fill="none" stroke="#4ECDC4" strokeWidth="1.5" className="afv-ring" />
              <rect x="98" y="126" width="24" height="28" rx="4" fill="none" stroke="#FFFFFF" strokeWidth="1.8" />
              <circle cx="110" cy="148" r="1.5" fill="#4ECDC4" />

              <circle cx="330" cy="140" r="30" fill="#18181b" stroke="#FF6B6B" strokeWidth="2" />
              <rect x="315" y="129" width="30" height="20" rx="2.5" fill="none" stroke="#FFFFFF" strokeWidth="1.8" />
              <line x1="311" y1="152" x2="349" y2="152" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />

              <rect x="176" y="114" width="88" height="22" rx="11" fill="#141416" stroke="rgba(78,205,196,0.6)" />
              <text x="220" y="128.5" textAnchor="middle" fill="#4ECDC4" fontSize="9" fontWeight="700" fontFamily="ui-monospace, monospace">
                PAIR MATCH
              </text>
            </g>
          )}

          {/* Stage 02: Freeze the Frame (HVR1 packets streaming) */}
          {activeStep === 1 && (
            <g className="afv-scene">
              <rect
                x="110"
                y="62"
                width="220"
                height="148"
                rx="12"
                fill="#16161a"
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="1.5"
              />
              {/* 4 corner registration brackets */}
              <path d="M104 82 V56 H130" fill="none" stroke="#FF6B6B" strokeWidth="3" strokeLinecap="round" />
              <path d="M310 56 H336 V82" fill="none" stroke="#4ECDC4" strokeWidth="3" strokeLinecap="round" />
              <path d="M336 190 V216 H310" fill="none" stroke="#FF6B6B" strokeWidth="3" strokeLinecap="round" />
              <path d="M130 216 H104 V190" fill="none" stroke="#4ECDC4" strokeWidth="3" strokeLinecap="round" />

              {/* Subtle wireframe panel controls inside frozen still */}
              <circle cx="170" cy="116" r="18" fill="none" stroke="rgba(255,255,255,0.26)" strokeWidth="1.5" />
              <circle cx="220" cy="116" r="18" fill="none" stroke="rgba(255,255,255,0.26)" strokeWidth="1.5" />
              <circle cx="270" cy="116" r="18" fill="none" stroke="rgba(255,255,255,0.26)" strokeWidth="1.5" />
              <circle cx="170" cy="162" r="14" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1.5" />
              <circle cx="220" cy="162" r="14" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1.5" />
              <circle cx="270" cy="162" r="14" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1.5" />

              {/* Streaming progress bar */}
              <rect x="130" y="232" width="180" height="6" rx="3" fill="rgba(255,255,255,0.1)" />
              <rect x="130" y="232" width="180" height="6" rx="3" fill="url(#afv-grad)" className="afv-progress" />
            </g>
          )}

          {/* Stage 03: Mark & Acknowledge */}
          {activeStep === 2 && (
            <g className="afv-scene">
              <rect
                x="110"
                y="62"
                width="220"
                height="148"
                rx="12"
                fill="#16161a"
                stroke="#FFFFFF"
                strokeWidth="1.5"
              />
              <circle cx="170" cy="116" r="18" fill="none" stroke="rgba(255,255,255,0.26)" strokeWidth="1.5" />
              <circle cx="220" cy="116" r="18" fill="none" stroke="rgba(255,255,255,0.26)" strokeWidth="1.5" />
              <circle cx="270" cy="116" r="18" fill="rgba(78,205,196,0.14)" stroke="#4ECDC4" strokeWidth="2" />
              <circle cx="270" cy="116" r="18" fill="none" stroke="#4ECDC4" strokeWidth="1.5" className="afv-ring" />

              {/* Animated drawn arrow */}
              <line
                x1="158"
                y1="178"
                x2="255"
                y2="124"
                stroke="url(#afv-grad)"
                strokeWidth="4.5"
                strokeLinecap="round"
                className="afv-arrow-draw"
              />
              <circle cx="270" cy="116" r="5" fill="#4ECDC4" stroke="#141416" strokeWidth="2" />
              <rect x="118" y="70" width="56" height="19" rx="9.5" fill="#FF6B6B" />
              <text x="146" y="82.5" textAnchor="middle" fill="#141416" fontSize="8.5" fontWeight="800" fontFamily="ui-monospace, monospace">
                REV 1
              </text>
            </g>
          )}

          {/* Stage 04: Track Locked vs Hide Immediately on Loss */}
          {activeStep === 3 && (
            <g className={showLost ? 'afv-scene afv-lost' : 'afv-scene afv-track-motion'}>
              <polygon
                points="116,74 328,58 318,206 102,218"
                fill="#16161a"
                stroke={showLost ? 'rgba(255,107,107,0.65)' : '#4ECDC4'}
                strokeWidth="1.8"
                strokeDasharray={showLost ? '7 6' : undefined}
              />
              <circle cx="268" cy="112" r="18" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" />
              <circle cx="216" cy="116" r="18" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
              <circle cx="164" cy="120" r="18" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />

              {!showLost && (
                <g>
                  <line
                    x1="158"
                    y1="176"
                    x2="256"
                    y2="120"
                    stroke="url(#afv-grad)"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                  />
                  <circle cx="268" cy="112" r="5" fill="#4ECDC4" stroke="#141416" strokeWidth="2" />
                </g>
              )}

              {showLost && (
                <g>
                  <rect
                    x="156"
                    y="124"
                    width="128"
                    height="26"
                    rx="13"
                    fill="#141416"
                    stroke="#FF6B6B"
                    strokeWidth="1.5"
                  />
                  <text
                    x="220"
                    y="140.5"
                    textAnchor="middle"
                    fill="#FF6B6B"
                    fontSize="9"
                    fontWeight="800"
                    fontFamily="ui-monospace, monospace"
                  >
                    ARROW HIDDEN
                  </text>
                </g>
              )}
            </g>
          )}
        </svg>
      </div>

      <p className="flow-stage-caption" aria-live="polite">
        {STEP_CAPTIONS[activeStep]}
      </p>
    </div>
  );
}
