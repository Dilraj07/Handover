interface LogoProps {
  readonly size?: number;
  readonly className?: string;
}

/**
 * Bespoke Handover geometric mark: two interlocking registration brackets
 * converging on a coral-to-teal pivot point. Self-hosted inline SVG, zero CDN.
 */
export function HandoverLogo({ size = 28, className = '' }: LogoProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="ho-grad" x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF6B6B" />
          <stop offset="100%" stopColor="#4ECDC4" />
        </linearGradient>
      </defs>
      {/* Back tilted reference plane bracket */}
      <path
        d="M5 12V7.5A2.5 2.5 0 0 1 7.5 5H13"
        stroke="url(#ho-grad)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M27 20V24.5A2.5 2.5 0 0 1 24.5 27H19"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Interlocking guidance arrow vector */}
      <path
        d="M9 23L22.5 9.5"
        stroke="url(#ho-grad)"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M14.5 9.5H22.5V17.5"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Anchor target dot */}
      <circle cx="9" cy="23" r="2.2" fill="#4ECDC4" />
    </svg>
  );
}

/**
 * Continuous slow-rotating circular reticle seal (inspired by editorial graphic stamps).
 */
export function RotatingSeal({ size = 112, className = '' }: LogoProps) {
  return (
    <svg
      className={`seal-spin ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <path
          id="seal-circle-path"
          d="M 60,60 m -44,0 a 44,44 0 1,1 88,0 a 44,44 0 1,1 -88,0"
        />
      </defs>
      <circle cx="60" cy="60" r="56" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
      <circle cx="60" cy="60" r="32" stroke="rgba(78,205,196,0.35)" strokeWidth="1" strokeDasharray="4 4" />
      <text
        fill="rgba(255,255,255,0.72)"
        fontSize="8.2"
        fontWeight="700"
        letterSpacing="2.9"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
      >
        <textPath href="#seal-circle-path">
          ANCHOR · TRACK · LOCK · VERIFY ·
        </textPath>
      </text>
      <circle cx="60" cy="60" r="4" fill="#FF6B6B" />
      <path d="M52 60H68M60 52V68" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
    </svg>
  );
}

/**
 * Flowing organic wave transition between dark and light editorial bands.
 */
export function FlowWave({ fill = '#FFFFFF', flip = false }: { readonly fill?: string; readonly flip?: boolean }) {
  return (
    <div className="flow-wave" aria-hidden="true" style={flip ? { transform: 'scaleY(-1)' } : undefined}>
      <svg viewBox="0 0 1440 96" preserveAspectRatio="none" fill="none">
        <path
          d="M0,48 C240,96 420,0 720,44 C1020,88 1220,12 1440,52 L1440,96 L0,96 Z"
          fill={fill}
        />
      </svg>
    </div>
  );
}
