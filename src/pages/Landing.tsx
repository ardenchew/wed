import { useCallback, useEffect, useLayoutEffect, useRef, useState, FormEvent, KeyboardEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useUser } from '../hooks/useUser';
import { ApiError } from '../api/client';
import { fetchMe, lookupGuests } from '../api/guests';
import type { GuestName } from '../guests/shared';
import { Button } from '../components/Button';
import { HeroImage } from '../components/HeroImage';
import { StampLoader } from '../components/StampLoader';
import { LOADER_FADE_MS, LOADER_MAX_MS, LOADER_MIN_MS } from '../config/splash';
import { useEvents } from '../hooks/useEvents';


/**
 * Each sign-in step is its own browser-history entry (in `location.state`, never the URL), so the
 * browser's back and forward buttons move between them. `depth` counts the entries sign-in has
 * pushed, so it can step back to the name field or out of sign-in in one go. The typed name and
 * matches stay in component state only.
 */
type SignInStep = 'name' | 'pick' | 'password';
interface SignInHistoryState {
  signIn: SignInStep;
  depth: number;
}

function readSignInState(state: unknown): SignInHistoryState | null {
  const value = state as Partial<SignInHistoryState> | null;
  return value && typeof value.signIn === 'string' && typeof value.depth === 'number'
    ? (value as SignInHistoryState)
    : null;
}

/**
 * The subtle submit arrow at the right end of a sign-in field. It fades in once something is
 * typed and pulses while the request runs; Enter in the field submits too.
 */
function SubmitArrow({
  visible,
  busy,
  label,
  busyLabel,
  disabled,
}: {
  visible: boolean;
  busy: boolean;
  label: string;
  busyLabel: string;
  disabled: boolean;
}) {
  return (
    <button
      type="submit"
      className={`landing-submit-arrow${visible ? ' landing-submit-arrow--visible' : ''}${
        busy ? ' landing-submit-arrow--busy' : ''
      }`}
      aria-label={busy ? busyLabel : label}
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      disabled={!visible || busy || disabled}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
        <path
          d="M4 12h15M13 6l6 6-6 6"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

export default function Landing() {
  const location = useLocation();
  const navigate = useNavigate();
  const historyState = readSignInState(location.state);
  const step = historyState?.signIn ?? null;
  const depth = historyState?.depth ?? 0;
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [matchedGuest, setMatchedGuest] = useState<GuestName | null>(null);
  const matchedDisplayName = matchedGuest?.name ?? null;
  /** The guests the last search matched, when there were several to pick from. */
  const [candidates, setCandidates] = useState<GuestName[] | null>(null);
  /** Past ENTER: the name field (or a later step) is showing. */
  const isAuthVisible = step !== null;
  const showPicker = step === 'pick' && candidates !== null;
  const showPassword = step === 'password' && matchedGuest !== null;
  /** True while the name form (ENTER / name input) is the step on screen. */
  const onNameStep = !showPicker && !showPassword;
  /** Set once sign-in succeeds and the page is stepping back out of its history entries. */
  const [leaving, setLeaving] = useState(false);
  const hasName = name.trim().length > 0;
  const [error, setError] = useState('');
  const [wrongPassword, setWrongPassword] = useState(false);
  const pickerRef = useRef<HTMLUListElement>(null);
  // Messages and the typed password belong to the step they were shown on (reset during render,
  // React's pattern for state that follows a changing value).
  const [shownStep, setShownStep] = useState(step);
  if (shownStep !== step) {
    setShownStep(step);
    setError('');
    setWrongPassword(false);
    if (step !== 'password') setPassword('');
  }
  const [loading, setLoading] = useState(false);
  const { user, signIn } = useUser();
  const deferAutoHomeNavRef = useRef(false);
  /** When the stamp loader appeared; set once the password is accepted. */
  const [loaderStartedAt, setLoaderStartedAt] = useState<number | null>(null);
  const exitToHome = loaderStartedAt !== null;
  /** True while the loader fades out, just before Home. */
  const [loaderLeaving, setLoaderLeaving] = useState(false);
  // Signing in starts loading the guest's events (Home's profile came with sign-in itself).
  const { loading: eventsLoading } = useEvents();
  const enterTriggerRef = useRef<HTMLButtonElement>(null);
  const morphRef = useRef<HTMLDivElement>(null);
  const [enterRulePx, setEnterRulePx] = useState(0);
  const [morphWidthPx, setMorphWidthPx] = useState(0);

  const measureEnterRule = useCallback(() => {
    const el = enterTriggerRef.current;
    if (el) setEnterRulePx(el.offsetWidth);
  }, []);

  useLayoutEffect(() => {
    if (!onNameStep) return;
    const node = morphRef.current;
    if (!node) return;
    const syncMorphWidth = () => setMorphWidthPx(node.getBoundingClientRect().width);
    const ro = new ResizeObserver(syncMorphWidth);
    ro.observe(node);
    syncMorphWidth();
    return () => ro.disconnect();
  }, [onNameStep, isAuthVisible]);

  useLayoutEffect(() => {
    if (isAuthVisible || !onNameStep) return;
    measureEnterRule();
  }, [isAuthVisible, onNameStep, measureEnterRule]);

  useEffect(() => {
    if (isAuthVisible || !onNameStep) return;
    window.addEventListener('resize', measureEnterRule);
    return () => window.removeEventListener('resize', measureEnterRule);
  }, [isAuthVisible, onNameStep, measureEnterRule]);

  // Move focus to the first name when the picker opens, so keyboard and screen-reader users land on it.
  useEffect(() => {
    if (showPicker) pickerRef.current?.querySelector('button')?.focus();
  }, [showPicker]);

  // A step whose details are gone (after a reload, say) falls back to the name field.
  useEffect(() => {
    if (leaving) return;
    if ((step === 'pick' && !candidates) || (step === 'password' && !matchedGuest)) {
      navigate(location.pathname, { replace: true, state: { signIn: 'name', depth } });
    }
  }, [step, candidates, matchedGuest, depth, leaving, location.pathname, navigate]);


  // After sign-in has stepped back out of its history entries, swap the landing entry for Home.
  useEffect(() => {
    if (leaving && step === null) navigate('/home', { replace: true });
  }, [leaving, step, navigate]);

  useEffect(() => {
    document.body.classList.add('landing-no-scroll');
    document.documentElement.classList.add('landing-no-scroll');

    return () => {
      document.body.classList.remove('landing-no-scroll');
      document.documentElement.classList.remove('landing-no-scroll');
    };
  }, []);

  useEffect(() => {
    if (!user || deferAutoHomeNavRef.current) return;
    navigate('/home', { replace: true });
  }, [user, navigate]);

  // After sign-in the form fades away and the stamp loader runs until Home's data is in: at least
  // one pass of the animation, so it never just blinks, and never more than LOADER_MAX_MS.
  useEffect(() => {
    if (loaderStartedAt === null || loaderLeaving) return;
    const elapsed = performance.now() - loaderStartedAt;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const minMs = reduced ? 400 : LOADER_MIN_MS;
    const wait = eventsLoading ? LOADER_MAX_MS - elapsed : minMs - elapsed;
    const timer = window.setTimeout(() => setLoaderLeaving(true), Math.max(0, wait));
    return () => window.clearTimeout(timer);
  }, [loaderStartedAt, loaderLeaving, eventsLoading]);

  // Once the loader has faded, go to Home.
  useEffect(() => {
    if (!loaderLeaving) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(
      () => {
        // Drop the sign-in steps from history first, so Back from Home doesn't land on them.
        if (depth > 0) {
          setLeaving(true);
          navigate(-depth);
        } else {
          navigate('/home', { replace: true });
        }
      },
      reduced ? 0 : LOADER_FADE_MS,
    );
    return () => window.clearTimeout(timer);
    // `depth` is read once, when the loader leaves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaderLeaving, navigate]);

  const pushStep = (next: SignInStep) =>
    navigate(location.pathname, { state: { signIn: next, depth: depth + 1 } });

  const handleNameSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    if (!name.trim()) {
      setError('Please enter your name');
      setLoading(false);
      return;
    }

    try {
      const matches = await lookupGuests(name.trim());

      if (matches.length === 0) {
        setError(
          'We couldn’t find that name. Try your full first name, or your first and last name.',
        );
      } else if (matches.length === 1) {
        chooseGuest(matches[0]);
      } else {
        setCandidates(matches);
        pushStep('pick');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'An error occurred. Please try again.');
      console.error('Search error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    if (!password.trim()) {
      setError('Please enter your password');
      setLoading(false);
      return;
    }

    if (!matchedGuest) {
      setError('Please enter your name first');
      setLoading(false);
      return;
    }

    setWrongPassword(false);
    try {
      const guest = await fetchMe({ slug: matchedGuest.slug, password: password.trim() });
      deferAutoHomeNavRef.current = true;
      signIn(guest, password.trim());
      setLoaderStartedAt(performance.now());
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setWrongPassword(true);
        setPassword('');
      } else {
        setError(err instanceof ApiError ? err.message : 'An error occurred. Please try again.');
        console.error('Sign-in error:', err);
      }
    } finally {
      setLoading(false);
    }
  };

  const chooseGuest = (guest: GuestName) => {
    setMatchedGuest(guest);
    pushStep('password');
  };

  /** The on-page Back: the same as the browser's (password → list or name, list → name). */
  const handleBack = () => navigate(-1);

  /** Straight back to the name field (kept, to edit), from the list or a wrong password. */
  const handleSearchAgain = () => {
    if (depth > 1) navigate(-(depth - 1));
  };

  /** Up/down arrows (and Home/End) move between the names in the list. */
  const handlePickerKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    const buttons = Array.from(e.currentTarget.querySelectorAll('button'));
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      e.key === 'ArrowDown' ? current + 1
      : e.key === 'ArrowUp' ? current - 1
      : e.key === 'Home' ? 0
      : e.key === 'End' ? buttons.length - 1
      : null;
    if (next === null) return;
    e.preventDefault();
    buttons[(next + buttons.length) % buttons.length]?.focus();
  };

  /** ENTER turns into the name field right where it is; its underline widens to full width. */
  const handleEnterClick = () => {
    if (isAuthVisible) return;
    navigate(location.pathname, { state: { signIn: 'name', depth: 1 } });
  };

  return (
    <div
      className={`landing-hero${isAuthVisible ? ' landing-hero--auth' : ''}${
        exitToHome ? ' landing-hero--exit-to-home' : ''
      }`}
    >
      {/* After sign-in the form fades away and the stamp loader runs until Home is ready. */}
      {loaderStartedAt !== null && (
        <div
          className={`landing-loader${loaderLeaving ? ' landing-loader--leaving' : ''}`}
          role="status"
          aria-label="Loading"
        >
          <StampLoader startedAt={loaderStartedAt} />
        </div>
      )}
      <HeroImage className="landing-cover-image" priority />
      <div className="landing-cover-gradient" aria-hidden="true" />

      <div className="landing-center-content">
        <div className="landing-transition-shell landing-transition-shell--compact">
          <section className="landing-panel-auth-inner" aria-label="Sign in">
            {onNameStep ? (
              <form onSubmit={handleNameSubmit} className="sign-in-form">
                <div className="landing-entry-morph" ref={morphRef}>
                  <div
                    className={`landing-entry-morph__stack${isAuthVisible ? ' landing-entry-morph__stack--expanded' : ''}`}
                  >
                    <div
                      className={`landing-entry-morph__text-slot${isAuthVisible ? ' landing-entry-morph__text-slot--expanded' : ''}`}
                    >
                      {!isAuthVisible ? (
                        <button
                          ref={enterTriggerRef}
                          type="button"
                          className="landing-entry-morph__trigger"
                          onClick={handleEnterClick}
                          aria-label="Enter wedding site"
                        >
                          Enter
                        </button>
                      ) : (
                        <>
                          <input
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Enter guest name"
                            aria-label="Your name"
                            className="landing-entry-morph__input"
                            disabled={loading || exitToHome}
                            autoFocus
                          />
                          <SubmitArrow
                            visible={hasName}
                            busy={loading}
                            label="Search"
                            busyLabel="Searching"
                            disabled={exitToHome}
                          />
                        </>
                      )}
                    </div>
                    <div
                      className="landing-entry-morph__rule"
                      style={{
                        transform: isAuthVisible
                          ? 'scaleX(1)'
                          : `scaleX(${
                              morphWidthPx > 0 && enterRulePx > 0
                                ? Math.min(1, enterRulePx / morphWidthPx)
                                : 0.12
                            })`,
                      }}
                    />
                  </div>
                </div>

                {error && <div className="error-message" role="alert">{error}</div>}
              </form>
            ) : showPicker ? (
              <div className="landing-picker">
                <ul
                  ref={pickerRef}
                  className="landing-picker__list"
                  aria-label="Which one are you?"
                  onKeyDown={handlePickerKeyDown}
                >
                  {(candidates ?? []).map((guest) => (
                    <li key={guest.slug}>
                      <button
                        type="button"
                        className="landing-picker__option"
                        onClick={() => chooseGuest(guest)}
                      >
                        {guest.name}
                      </button>
                    </li>
                  ))}
                </ul>
                <Button type="button" variant="text" onClick={handleSearchAgain}>
                  Back
                </Button>
              </div>
            ) : (
              <div className="landing-step">
                <p className="landing-auth-title landing-step__title">{matchedDisplayName}</p>

                <form onSubmit={handlePasswordSubmit} className="sign-in-form">
                  <div className="form-group landing-field">
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password"
                      aria-label="Password"
                      className="name-input name-input--plain landing-field__input"
                      disabled={loading || exitToHome}
                      autoFocus
                    />
                    <SubmitArrow
                      visible={password.trim().length > 0}
                      busy={loading}
                      label="Sign in"
                      busyLabel="Signing in"
                      disabled={exitToHome}
                    />
                  </div>

                  {wrongPassword ? (
                    <div className="error-message" role="alert">
                      That password doesn’t match {matchedDisplayName}. Try again, or{' '}
                      <button type="button" className="error-message__link" onClick={handleSearchAgain}>
                        choose a different name
                      </button>
                      .
                    </div>
                  ) : (
                    error && <div className="error-message" role="alert">{error}</div>
                  )}

                  <div className="form-actions form-actions--inline">
                    <Button
                      type="button"
                      variant="text"
                      onClick={handleBack}
                      disabled={loading || exitToHome}
                    >
                      Back
                    </Button>
                  </div>
                </form>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
