import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

interface KineticWordProps {
  readonly text: string;
  readonly gradient?: boolean;
  readonly className?: string;
}

/**
 * Splits a word into `.char` spans that rise into place when scrolled into view
 * (IntersectionObserver). Inside `.gradient-text`, computes `--w` and `--x` per span
 * so all letters slice ONE continuous coral-to-teal gradient instead of repeating it.
 */
export function KineticWord({ text, gradient = false, className = '' }: KineticWordProps) {
  const wrapperRef = useRef<HTMLSpanElement | null>(null);
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return true;
    return (
      typeof IntersectionObserver === 'undefined' ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
    );
  });

  useEffect(() => {
    if (visible) return;
    const node = wrapperRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.15 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  useLayoutEffect(() => {
    if (!gradient) return;
    const container = wrapperRef.current;
    if (!container) return;

    const measure = () => {
      const containerRect = container.getBoundingClientRect();
      container.style.setProperty('--w', `${containerRect.width}px`);
      const chars = container.querySelectorAll<HTMLElement>('.char');
      for (const el of chars) {
        const rect = el.getBoundingClientRect();
        el.style.setProperty('--x', `${rect.left - containerRect.left}px`);
      }
    };

    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(container);
    return () => ro.disconnect();
  }, [gradient, text]);

  const chars = Array.from(text);
  const classes = [
    'kt-word',
    gradient ? 'gradient-text' : '',
    visible ? 'is-visible' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span ref={wrapperRef} className={classes} aria-label={text}>
      {chars.map((ch, i) => (
        <span
          key={`${i}-${ch}`}
          className="char"
          aria-hidden="true"
          style={{ '--i': i } as CSSProperties}
        >
          {ch === ' ' ? '\u00A0' : ch}
        </span>
      ))}
    </span>
  );
}

interface TypewriterProps {
  readonly text: string;
  readonly className?: string;
}

/**
 * Single-line typewriter reveal (recommended <= 40 characters).
 */
export function Typewriter({ text, className = '' }: TypewriterProps) {
  return (
    <span
      className={`typewriter ${className}`.trim()}
      style={{ '--chars': Array.from(text).length } as CSSProperties}
    >
      {text}
    </span>
  );
}

interface MarqueeProps {
  readonly text: string;
  readonly ariaLabel?: string;
}

/**
 * Seamless looping marquee: duplicates text inside `.marquee-track` with
 * `aria-hidden="true"` on the second copy so the -50% loop is continuous.
 */
export function Marquee({ text, ariaLabel }: MarqueeProps) {
  return (
    <div className="marquee" role={ariaLabel ? 'region' : undefined} aria-label={ariaLabel}>
      <div className="marquee-track">
        <span>{text}</span>
        <span aria-hidden="true">{text}</span>
      </div>
    </div>
  );
}
