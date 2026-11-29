import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { FreshLoadSplash } from '../components/FreshLoadSplash';
import {
  isSplashVariant,
  SIGN_IN_SPLASH_VARIANT,
  SPLASH_VARIANTS,
  type SplashVariant,
} from '../config/splash';

/**
 * The sign-in splash, held on screen with its stamp loader running, for design tweaks. Open /#/splash
 * (e.g. https://emilyandarden.com/#/splash); the buttons switch between the loaders, and
 * /#/splash?v=hue opens one directly.
 */
export default function SplashPreview() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('v');
  const variant: SplashVariant = isSplashVariant(requested) ? requested : SIGN_IN_SPLASH_VARIANT;
  const [startedAt, setStartedAt] = useState(() => performance.now());
  const current = SPLASH_VARIANTS.find(({ id }) => id === variant);

  /** `at` is the click's timestamp (same clock as performance.now()), so the new loader starts fresh. */
  const choose = (id: SplashVariant, at: number) => {
    setStartedAt(at);
    setParams({ v: id }, { replace: true });
  };

  return (
    <>
      <FreshLoadSplash
        key={`${variant}-${startedAt}`}
        mode="preview"
        startedAt={startedAt}
        variant={variant}
      />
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
              {id === SIGN_IN_SPLASH_VARIANT ? ' (live)' : ''}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
