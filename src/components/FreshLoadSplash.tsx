import { useEffect, useState, type CSSProperties } from 'react';
import { resolveAsset } from '../utils/asset';

type Props = {
  /**
   * `preview`: hold forever, for the /#/splash design page.
   * `fadeIn`: fade in over the current page and hold. Sign-in uses it to cover Landing before
   * switching to Home, where a `loading` splash takes over.
   * `loading`: already showing; fade out once `ready` (and the stamp has pressed at least once),
   * then call `onComplete`.
   */
  mode: 'preview' | 'fadeIn' | 'loading';
  /** When the splash first appeared (performance.now()), so the stamp carries on where it was. */
  startedAt: number;
  ready?: boolean;
  onComplete?: () => void;
};

/** One full press of the stamp (keep in step with `splash-stamp-press` in index.css). */
const PRESS_MS = 1400;
/** Never hold Home hostage to a slow request: it renders its own loading states. */
const MAX_MS = 6000;
const FADE_MS = 480;

const stampMask = { '--stamp-mask': `url(${resolveAsset('logo.svg')})` } as CSSProperties;

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function FreshLoadSplash({ mode, startedAt, ready = false, onComplete }: Props) {
  /** False for the first frame of a fade-in, so the opacity transition has a start to run from. */
  const [entered, setEntered] = useState(mode !== 'fadeIn');
  const [exiting, setExiting] = useState(false);
  /** Read once, so the stamp's place in its press doesn't change as the splash re-renders. */
  const [animationDelay] = useState(() => `${-Math.round(performance.now() - startedAt)}ms`);

  useEffect(() => {
    if (entered) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setEntered(true));
    });
    return () => cancelAnimationFrame(frame);
  }, [entered]);

  useEffect(() => {
    document.body.classList.add('splash-active');
    return () => document.body.classList.remove('splash-active');
  }, []);

  // Leave once Home is ready, but not before the stamp has come down once: a splash that blinks
  // away reads as a glitch. A slow request only holds it so long.
  useEffect(() => {
    if (mode !== 'loading' || exiting) return;
    const elapsed = performance.now() - startedAt;
    const minMs = prefersReducedMotion() ? 400 : PRESS_MS;
    const wait = ready ? Math.max(0, minMs - elapsed) : Math.max(0, MAX_MS - elapsed);
    const timer = window.setTimeout(() => setExiting(true), wait);
    return () => window.clearTimeout(timer);
  }, [mode, ready, exiting, startedAt]);

  useEffect(() => {
    if (!exiting) return;
    const timer = window.setTimeout(() => onComplete?.(), prefersReducedMotion() ? 0 : FADE_MS);
    return () => window.clearTimeout(timer);
  }, [exiting, onComplete]);

  return (
    <div
      className={`fresh-load-splash${exiting || !entered ? ' fresh-load-splash--exiting' : ''}`}
      role="status"
      aria-label="Loading"
    >
      <div className="fresh-load-splash__stack" aria-hidden>
        <p className="fresh-load-splash__name">Emily</p>
        <div className="fresh-load-splash__stamp" style={{ ...stampMask, animationDelay }}>
          <span className="fresh-load-splash__ink" style={{ animationDelay }} />
          <img
            className="fresh-load-splash__logo"
            src={resolveAsset('logo.svg')}
            alt=""
            width={89}
            height={90}
          />
        </div>
        <p className="fresh-load-splash__name">Arden</p>
      </div>
    </div>
  );
}
