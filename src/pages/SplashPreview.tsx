import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { StampLoader } from '../components/StampLoader';
import {
  isSplashVariant,
  SIGN_IN_LOADER_VARIANT,
  SPLASH_VARIANTS,
  type SplashVariant,
} from '../config/splash';

/**
 * The stamp loaders, running on a plain backdrop for design tweaks. Open /#/splash (e.g.
 * https://emilyandarden.com/#/splash); the buttons switch between them, and /#/splash?v=hue opens
 * one directly. Guests see the live one on Landing after signing in.
 */
export default function SplashPreview() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('v');
  const variant: SplashVariant = isSplashVariant(requested) ? requested : SIGN_IN_LOADER_VARIANT;
  const [startedAt, setStartedAt] = useState(() => performance.now());
  const current = SPLASH_VARIANTS.find(({ id }) => id === variant);

  /** `at` is the click's timestamp (same clock as performance.now()), so the new loader starts fresh. */
  const choose = (id: SplashVariant, at: number) => {
    setStartedAt(at);
    setParams({ v: id }, { replace: true });
  };

  return (
    <>
      <div className="splash-preview">
        <div className="splash-preview__stack">
          <p className="splash-preview__name">Emily</p>
          <StampLoader key={`${variant}-${startedAt}`} startedAt={startedAt} variant={variant} />
          <p className="splash-preview__name">Arden</p>
        </div>
      </div>
      <div className="splash-preview-picker">
        <p className="splash-preview-picker__note">{current?.note}</p>
        <div className="splash-preview-picker__options" role="group" aria-label="Loader">
          {SPLASH_VARIANTS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className="splash-preview-picker__option"
              aria-pressed={id === variant}
              onClick={(event) => choose(id, event.timeStamp)}
            >
              {label}
              {id === SIGN_IN_LOADER_VARIANT ? ' (picked)' : ''}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
