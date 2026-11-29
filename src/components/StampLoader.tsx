import { useState, type CSSProperties } from 'react';
import { SIGN_IN_LOADER_VARIANT, type SplashVariant } from '../config/splash';
import { resolveAsset } from '../utils/asset';
import { SnakeStamp } from './SnakeStamp';

interface Props {
  /** When the loader first appeared (performance.now()), so the animation starts from its top. */
  startedAt: number;
  /** Which animation to play (see SPLASH_VARIANTS). */
  variant?: SplashVariant;
  className?: string;
}

const stampMask = { '--stamp-mask': `url(${resolveAsset('logo.svg')})` } as CSSProperties;

/** The white stamp, animated as a loading indicator. */
export function StampLoader({ startedAt, variant = SIGN_IN_LOADER_VARIANT, className }: Props) {
  /** Read once, so the animation's place doesn't jump as the loader re-renders. */
  const [animationDelay] = useState(() => `${-Math.round(performance.now() - startedAt)}ms`);

  const logo = (
    <img
      className="stamp-loader__logo"
      src={resolveAsset('logo.svg')}
      alt=""
      width={89}
      height={90}
    />
  );

  return (
    <div
      className={`stamp-loader stamp-loader--${variant}${className ? ` ${className}` : ''}`}
      style={{ ...stampMask, animationDelay, '--splash-delay': animationDelay } as CSSProperties}
      aria-hidden
    >
      <span className="stamp-loader__ink" style={{ animationDelay }} />
      {variant === 'snake' ? <SnakeStamp fallback={logo} /> : logo}
    </div>
  );
}
