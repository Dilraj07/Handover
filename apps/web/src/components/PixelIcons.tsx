import {
  ArrowRight,
  Camera,
  CellularSignal3,
  Check,
  Lock,
  Shield,
  Target,
  WarningDiamond,
} from 'pixelarticons/react';

interface IconProps {
  readonly className?: string;
  readonly size?: number;
}

/**
 * Handcrafted 24x24 pixel-grid icons from MIT-licensed `pixelarticons@2.4.2`.
 * Tree-shaken individually and self-hosted via npm (zero external CDN requests).
 */
export function PixelArrowIcon({ className, size = 18 }: IconProps) {
  return <ArrowRight className={className} width={size} height={size} aria-hidden="true" />;
}

export function PixelCameraIcon({ className, size = 18 }: IconProps) {
  return <Camera className={className} width={size} height={size} aria-hidden="true" />;
}

export function PixelLockIcon({ className, size = 18 }: IconProps) {
  return <Lock className={className} width={size} height={size} aria-hidden="true" />;
}

export function PixelSignalIcon({ className, size = 18 }: IconProps) {
  return <CellularSignal3 className={className} width={size} height={size} aria-hidden="true" />;
}

export function PixelTargetIcon({ className, size = 18 }: IconProps) {
  return <Target className={className} width={size} height={size} aria-hidden="true" />;
}

export function PixelShieldIcon({ className, size = 18 }: IconProps) {
  return <Shield className={className} width={size} height={size} aria-hidden="true" />;
}

export function PixelCheckIcon({ className, size = 16 }: IconProps) {
  return <Check className={className} width={size} height={size} aria-hidden="true" />;
}

export function PixelWarningIcon({ className, size = 16 }: IconProps) {
  return <WarningDiamond className={className} width={size} height={size} aria-hidden="true" />;
}
