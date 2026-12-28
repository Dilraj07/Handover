interface IconProps {
  readonly className?: string;
  readonly size?: number;
}

/**
 * Self-hosted 16x16 pixel-grid SVG icons inspired by minimalist pixel iconography.
 * Zero external CDN requests (satisfies CSP default-src 'self' and test:release).
 */
export function PixelArrowIcon({ className, size = 18 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      shapeRendering="crispEdges"
    >
      <rect x="2" y="7" width="10" height="2" />
      <rect x="8" y="3" width="2" height="2" />
      <rect x="10" y="5" width="2" height="2" />
      <rect x="12" y="7" width="2" height="2" />
      <rect x="10" y="9" width="2" height="2" />
      <rect x="8" y="11" width="2" height="2" />
    </svg>
  );
}

export function PixelCameraIcon({ className, size = 18 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      shapeRendering="crispEdges"
    >
      <rect x="5" y="2" width="6" height="2" />
      <rect x="2" y="4" width="12" height="2" />
      <rect x="2" y="6" width="2" height="6" />
      <rect x="12" y="6" width="2" height="6" />
      <rect x="2" y="12" width="12" height="2" />
      <rect x="6" y="7" width="4" height="4" />
    </svg>
  );
}

export function PixelLockIcon({ className, size = 18 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      shapeRendering="crispEdges"
    >
      <rect x="5" y="2" width="6" height="2" />
      <rect x="4" y="4" width="2" height="3" />
      <rect x="10" y="4" width="2" height="3" />
      <rect x="3" y="7" width="10" height="7" />
      <rect x="7" y="9" width="2" height="3" fill="#1A1A1A" />
    </svg>
  );
}

export function PixelSignalIcon({ className, size = 18 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      shapeRendering="crispEdges"
    >
      <rect x="2" y="10" width="2" height="4" />
      <rect x="6" y="7" width="2" height="7" />
      <rect x="10" y="4" width="2" height="10" />
      <rect x="13" y="2" width="1" height="12" />
    </svg>
  );
}

export function PixelTargetIcon({ className, size = 18 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      shapeRendering="crispEdges"
    >
      <rect x="2" y="2" width="4" height="2" />
      <rect x="2" y="2" width="2" height="4" />
      <rect x="10" y="2" width="4" height="2" />
      <rect x="12" y="2" width="2" height="4" />
      <rect x="2" y="12" width="4" height="2" />
      <rect x="2" y="10" width="2" height="4" />
      <rect x="10" y="12" width="4" height="2" />
      <rect x="12" y="10" width="2" height="4" />
      <rect x="7" y="7" width="2" height="2" />
    </svg>
  );
}

export function PixelShieldIcon({ className, size = 18 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      shapeRendering="crispEdges"
    >
      <rect x="3" y="2" width="10" height="2" />
      <rect x="2" y="4" width="2" height="5" />
      <rect x="12" y="4" width="2" height="5" />
      <rect x="4" y="9" width="2" height="2" />
      <rect x="10" y="9" width="2" height="2" />
      <rect x="6" y="11" width="4" height="2" />
      <rect x="7" y="13" width="2" height="1" />
      <rect x="6" y="6" width="4" height="2" />
    </svg>
  );
}

export function PixelCheckIcon({ className, size = 16 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      shapeRendering="crispEdges"
    >
      <rect x="2" y="8" width="2" height="2" />
      <rect x="4" y="10" width="2" height="2" />
      <rect x="6" y="8" width="2" height="2" />
      <rect x="8" y="6" width="2" height="2" />
      <rect x="10" y="4" width="2" height="2" />
      <rect x="12" y="2" width="2" height="2" />
    </svg>
  );
}

export function PixelWarningIcon({ className, size = 16 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      shapeRendering="crispEdges"
    >
      <rect x="7" y="2" width="2" height="2" />
      <rect x="5" y="4" width="6" height="2" />
      <rect x="4" y="6" width="8" height="2" />
      <rect x="3" y="8" width="10" height="2" />
      <rect x="2" y="10" width="12" height="3" />
      <rect x="7" y="5" width="2" height="4" fill="#1A1A1A" />
      <rect x="7" y="10" width="2" height="2" fill="#1A1A1A" />
    </svg>
  );
}
