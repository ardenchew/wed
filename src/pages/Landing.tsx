import { useEffect, useRef, useState, FormEvent, KeyboardEvent, ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useUser } from '../hooks/useUser';
import { ApiError } from '../api/client';
import { fetchMe, lookupGuests } from '../api/guests';
import type { GuestName } from '../guests/shared';
import { FreshLoadSplash } from '../components/FreshLoadSplash';
import { resolveAsset } from '../utils/asset';

/** How long the splash takes to fade in over Landing (its 480ms opacity transition, plus a beat). */
const LANDING_EXIT_TO_HOME_MS = 620;
const noop = () => {};

/**
 * The name field shows on arrival. Each later step is its own browser-history entry (in
 * `location.state`, never the URL), so the browser's back and forward buttons move between them.
 * `depth` counts the entries sign-in has pushed, so it can step back to the name field or out of
 * sign-in in one go. The typed name and matches stay in component state only.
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
      className={`postcard__arrow${visible ? ' postcard__arrow--visible' : ''}${
        busy ? ' postcard__arrow--busy' : ''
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

/** The card's big italic line, over a small-caps line when there is one, as on the save the date. */
function PostcardHeading({ title, subtitle }: { title: ReactNode; subtitle?: string }) {
  return (
    <div className="postcard__heading">
      <h2 className="postcard__title">{title}</h2>
      {subtitle && <p className="postcard__subtitle">{subtitle}</p>}
    </div>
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
  const nameInputRef = useRef<HTMLInputElement>(null);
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
  const [exitToHome, setExitToHome] = useState(false);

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
    document.body.classList.add('landing-page');
    document.documentElement.classList.add('landing-page');

    return () => {
      document.body.classList.remove('landing-page');
      document.documentElement.classList.remove('landing-page');
    };
  }, []);

  // The name field is ready to type in on arrival. `autoFocus` covers most loads; this catches a
  // page that loaded without focus (a background tab, focus left in the address bar) once the
  // guest comes back to it, without taking focus from anything they've chosen.
  useEffect(() => {
    if (!onNameStep) return;
    const focusName = () => {
      const active = document.activeElement;
      if (!active || active === document.body) nameInputRef.current?.focus({ preventScroll: true });
    };
    const frame = requestAnimationFrame(focusName);
    window.addEventListener('focus', focusName);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('focus', focusName);
    };
  }, [onNameStep]);

  useEffect(() => {
    if (!user || deferAutoHomeNavRef.current) return;
    navigate('/home', { replace: true });
  }, [user, navigate]);

  useEffect(() => {
    if (!exitToHome) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ms = reduced ? 40 : LANDING_EXIT_TO_HOME_MS;
    const t = window.setTimeout(() => {
      // Drop the sign-in steps from history first, so Back from Home doesn't land on them.
      if (depth > 0) {
        setLeaving(true);
        navigate(-depth);
      } else {
        navigate('/home', { replace: true });
      }
    }, ms);
    return () => window.clearTimeout(t);
    // `depth` is read once, when the exit starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exitToHome, navigate]);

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
        setError('We couldn’t find that name.');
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
      setExitToHome(true);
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

  /** Straight back to the name field (kept, to edit), from the list of names. */
  const handleSearchAgain = () => {
    if (depth > 0) navigate(-depth);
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

  return (
    <div className={`landing-hero${exitToHome ? ' landing-hero--exit-to-home' : ''}`}>
      {/* After sign-in: fade to the splash, which the app then fades out onto Home. */}
      {exitToHome && <FreshLoadSplash fadeIn onComplete={noop} />}

      {/* The save the date on the Home border's green, with sign-in where its invitation text was. */}
      <div className="landing-center-content">
        {/* The couple's first names, as on the save the date, over its dotted-and-solid rule with the ampersand. */}
        <header className="landing-names">
          <h1 className="landing-names__row" aria-label="Emily and Arden">
            <span>Emily</span>
            <span>Arden</span>
          </h1>
          <div className="landing-names__rule" aria-hidden="true">
            <span className="landing-names__dots" />
            <span className="landing-names__line" />
            <span className="landing-names__amp">&amp;</span>
            <span className="landing-names__line" />
            <span className="landing-names__dots" />
          </div>
        </header>

        <div className="postcard">
          <img
            className="postcard__art"
            src={resolveAsset('/save-the-date/cable-car.png')}
            alt=""
            aria-hidden="true"
            decoding="async"
          />
          <img
            className="postcard__stamp"
            src={resolveAsset('/save-the-date/stamp.png')}
            alt=""
            aria-hidden="true"
            decoding="async"
          />

          <section className="postcard__text" aria-label="Sign in">
            {onNameStep ? (
              <form onSubmit={handleNameSubmit} className="postcard__form">
                <PostcardHeading title="You’re invited" subtitle="Please enter your name" />
                <div className="postcard__field">
                  <input
                    ref={nameInputRef}
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="your name"
                    aria-label="Your name"
                    autoComplete="name"
                    className="postcard__input"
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
                </div>

                {error && <p className="postcard__message" role="alert">{error}</p>}
              </form>
            ) : showPicker ? (
              <div className="postcard__form">
                <PostcardHeading title="You’re invited" />
                <ul
                  ref={pickerRef}
                  className="postcard__picker"
                  aria-label="Which one are you?"
                  onKeyDown={handlePickerKeyDown}
                >
                  {(candidates ?? []).map((guest) => (
                    <li key={guest.slug}>
                      <button
                        type="button"
                        className="postcard__picker-option"
                        onClick={() => chooseGuest(guest)}
                      >
                        {guest.name}
                      </button>
                    </li>
                  ))}
                </ul>
                <button type="button" className="postcard__back" onClick={handleSearchAgain}>
                  Back
                </button>
              </div>
            ) : (
              <form onSubmit={handlePasswordSubmit} className="postcard__form">
                <PostcardHeading title={matchedDisplayName} subtitle="Please enter your password" />
                <div className="postcard__field">
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="password"
                    aria-label="Password"
                    autoComplete="current-password"
                    className="postcard__input"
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
                  <p className="postcard__message" role="alert">
                    Incorrect password.
                  </p>
                ) : (
                  error && <p className="postcard__message" role="alert">{error}</p>
                )}

                <button
                  type="button"
                  className="postcard__back"
                  onClick={handleBack}
                  disabled={loading || exitToHome}
                >
                  Back
                </button>
              </form>
            )}

            {/* Where the card said "For wedding details, visit": the way to the password. */}
            <footer className="postcard__footer">
              <p className="postcard__footer-caps">Need the password?</p>
              <p className="postcard__footer-note">Check your invite or reach out to Emily or Arden.</p>
            </footer>
          </section>
        </div>
      </div>
    </div>
  );
}
