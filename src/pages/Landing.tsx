import { useEffect, useId, useLayoutEffect, useRef, useState, FormEvent, KeyboardEvent, ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useUser } from '../hooks/useUser';
import { ApiError } from '../api/client';
import { fetchMe, lookupGuests } from '../api/guests';
import type { GuestName } from '../guests/shared';
import { resolveAsset } from '../utils/asset';
import { cloudinarySrcSet, cloudinaryUrl } from '../utils/cloudinary';
import { beginSignInHandoff, preloadHome, settleSignInPage, wait } from '../utils/signInHandoff';

/**
 * Phones and tablets: a touch screen with no mouse, where focusing a text field opens the on-screen
 * keyboard over the card.
 */
const isTouchScreen = () => window.matchMedia('(hover: none) and (pointer: coarse)').matches;

/** The longest sign-in holds the card up for Home's fonts and images, on a slow connection. */
const HOME_READY_MAX_WAIT = 1500;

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

/** An eye at the left end of the password field, once something is typed: shows or hides it. */
function RevealToggle({
  visible,
  shown,
  onToggle,
  disabled,
}: {
  visible: boolean;
  shown: boolean;
  onToggle: () => void;
  disabled: boolean;
}) {
  return (
    <button
      type="button"
      className={`postcard__reveal${visible ? ' postcard__reveal--visible' : ''}`}
      aria-label={shown ? 'Hide password' : 'Show password'}
      aria-pressed={shown}
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      // A mouse or tap leaves focus (and the caret) in the field instead of moving it to the eye.
      onPointerDown={(e) => e.preventDefault()}
      onClick={onToggle}
      disabled={!visible || disabled}
    >
      <svg
        viewBox="0 0 24 24"
        width="18"
        height="18"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" />
        <circle cx="12" cy="12" r="2.75" />
        {shown && <path d="M4 20 20 4" />}
      </svg>
    </button>
  );
}

/** The card's big italic line, over a small-caps line when there is one, as on the save the date. */
/**
 * The save the date's red seal: the site logo tinted red, inside a postage stamp's perforated
 * edge. Drawn in a 100-unit box so it scales with the card.
 */
/** The save the date's cable car, cut out on a transparent background. */
const CABLE_CAR = 'wed/site/cable';
/** The same cable car for phones, with the rider on the left whole, so it can sit centred. */
const CABLE_CAR_MOBILE = 'wed/site/cable_mobile';
/** The printed card's postcard divider: arrows, the circled 17 and "Established 2017". */
const POSTCARD_DIVIDER = 'wed/site/postcard_divider';

const STAMP_HOLES = Array.from({ length: 28 }, (_, i) => 1.8 + i * (96.4 / 27));

function StampSeal({ className }: { className?: string }) {
  const id = useId();
  const edgeMask = `${id}-edge`;
  const tint = `${id}-tint`;
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <defs>
        <mask id={edgeMask}>
          <rect width="100" height="100" fill="#fff" />
          {STAMP_HOLES.map((at) => (
            <g key={at} fill="#000">
              <circle cx={at} cy="0" r="1.15" />
              <circle cx={at} cy="100" r="1.15" />
              <circle cx="0" cy={at} r="1.15" />
              <circle cx="100" cy={at} r="1.15" />
            </g>
          ))}
        </mask>
        <filter id={tint} colorInterpolationFilters="sRGB">
          <feFlood floodColor="currentColor" />
          <feComposite in2="SourceAlpha" operator="in" />
        </filter>
      </defs>
      <path
        fill="currentColor"
        fillRule="evenodd"
        mask={`url(#${edgeMask})`}
        d="M0 0H100V100H0Z M3.4 3.4V96.6H96.6V3.4Z"
      />
      <image
        href={resolveAsset('logo.svg')}
        x="7.5"
        y="7.5"
        width="85"
        height="85"
        preserveAspectRatio="xMidYMid meet"
        filter={`url(#${tint})`}
      />
    </svg>
  );
}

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
  const [revealPassword, setRevealPassword] = useState(false);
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
  const passwordInputRef = useRef<HTMLInputElement>(null);
  // Where the caret was when the eye was pressed: swapping the field's type can send it to the start.
  const caretRef = useRef<[number | null, number | null] | null>(null);
  useLayoutEffect(() => {
    const input = passwordInputRef.current;
    const caret = caretRef.current;
    caretRef.current = null;
    if (!input || !caret) return;
    input.focus();
    const [start, end] = caret;
    input.setSelectionRange(start ?? input.value.length, end ?? input.value.length);
  }, [revealPassword]);
  // Messages and the typed password belong to the step they were shown on (reset during render,
  // React's pattern for state that follows a changing value).
  const [shownStep, setShownStep] = useState(step);
  // Whether the guest has searched from this name step (a touch screen focuses the field only then).
  const [nameSearched, setNameSearched] = useState(false);
  if (shownStep !== step) {
    setShownStep(step);
    setError('');
    setWrongPassword(false);
    setNameSearched(false);
    if (step !== 'password') {
      setPassword('');
      setRevealPassword(false);
    }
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

  // Home's fonts and images load while the guest signs in, so it opens complete.
  useEffect(() => {
    void preloadHome();
  }, []);

  // A hand-off that's still waiting when the page goes (Back, say) doesn't navigate.
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    document.body.classList.add('landing-page');
    document.documentElement.classList.add('landing-page');

    return () => {
      document.body.classList.remove('landing-page');
      document.documentElement.classList.remove('landing-page');
    };
  }, []);

  /*
   * The browser saves each history entry's scroll and puts it back, a moment late, on stepping back
   * to it. Signing in steps back out of its entries to open Home, so Home would get the scroll a
   * phone's keyboard gave the name field, and its masthead would fold its names away. Steps pushed
   * from here inherit this setting; the page that replaces sign-in goes back to the default.
   */
  useEffect(() => {
    window.history.scrollRestoration = 'manual';
    return () => {
      window.history.scrollRestoration = 'auto';
    };
  }, []);

  /*
   * The step's field is always ready to type in: on arrival, on reaching the password step, and
   * after a search that found no one. `autoFocus` alone misses some of these: the fields are
   * disabled while a request runs, and the password field appears during the name search, so it
   * can't take focus until the search ends. This also catches a page that loaded without focus (a
   * background tab, the address bar) when the guest comes back to it. It never takes focus from
   * something the guest has chosen.
   *
   * On a touch screen focus opens the keyboard, so the name field waits for a tap: it isn't focused
   * on arrival or on coming back to it, only after a search that found no one (the guest was just
   * typing there). The password field still is, as the guest has just tapped their name.
   */
  useEffect(() => {
    if (loading || exitToHome) return;
    const nameField = onNameStep && (nameSearched || !isTouchScreen()) ? nameInputRef.current : null;
    const field = showPassword ? passwordInputRef.current : nameField;
    if (!field) return;
    const focusField = () => {
      const active = document.activeElement;
      if (!active || active === document.body) field.focus({ preventScroll: true });
    };
    const frame = requestAnimationFrame(focusField);
    window.addEventListener('focus', focusField);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('focus', focusField);
    };
  }, [loading, exitToHome, showPassword, onNameStep, nameSearched]);

  useEffect(() => {
    if (!user || deferAutoHomeNavRef.current) return;
    navigate('/home', { replace: true });
  }, [user, navigate]);

  const pushStep = (next: SignInStep) =>
    navigate(location.pathname, { state: { signIn: next, depth: depth + 1 } });

  const handleNameSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    setNameSearched(true);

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
      // Signed in now, so Home's events and RSVPs start loading during the hand-off.
      signIn(guest, password.trim());
      // The card stays up (its arrow still pulsing) until Home's fonts and images are in. Then
      // the card, names and divider move into their places on Home (see signInHandoff).
      await Promise.race([preloadHome(), wait(HOME_READY_MAX_WAIT)]);
      if (!mountedRef.current) return;
      // A phone may have scrolled the card to fit its keyboard: both go back before the move.
      await settleSignInPage();
      if (!mountedRef.current) return;
      setExitToHome(true);
      const handoff = beginSignInHandoff();
      void handoff?.toHome();
      // Straight to Home, dropping the sign-in steps from history first so Back from Home doesn't
      // land on them (the `leaving` effect swaps in Home once they're gone).
      if (depth > 0) {
        setLeaving(true);
        navigate(-depth);
      } else {
        navigate('/home', { replace: true });
      }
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

      {/* The save the date on the Home border's green, with sign-in where its invitation text was. */}
      <div className="landing-center-content">
        {/* The couple's first names, as on the save the date, over its dotted-and-solid rule. */}
        <header className="landing-names">
          <h1 className="landing-names__row" aria-label="Emily and Arden">
            <span>Emily</span>
            <span className="landing-names__amp" aria-hidden="true">&amp;</span>
            <span>Arden</span>
          </h1>
          <div className="landing-names__rule" aria-hidden="true">
            <span className="landing-names__dots" />
            <span className="landing-names__line" />
            <span className="landing-names__dots" />
          </div>
        </header>

        <div className="postcard">
          <picture className="postcard__picture">
            <source
              media="(max-width: 640px)"
              srcSet={cloudinarySrcSet(CABLE_CAR_MOBILE, [400, 600, 900])}
              sizes="min(62vw, 30vh)"
              width={1097}
              height={1103}
            />
            <img
              className="postcard__art"
              src={cloudinaryUrl(CABLE_CAR, { w: 900, c: 'limit' })}
              srcSet={cloudinarySrcSet(CABLE_CAR, [400, 600, 900, 1200])}
              sizes="min(500px, 55vw)"
              width={316}
              height={351}
              alt=""
              aria-hidden="true"
              decoding="async"
            />
          </picture>
          {/*
            At its full size, at least twice as big as it's drawn, so it stays sharp. Phones stack the
            card, so there it lies across it: turned a quarter anticlockwise, its words read upright.
          */}
          <picture className="postcard__picture">
            <source
              media="(max-width: 640px)"
              srcSet={cloudinaryUrl(POSTCARD_DIVIDER, { a: -90, q: 'auto:best' })}
              width={884}
              height={62}
            />
            <img
              className="postcard__divider"
              src={cloudinaryUrl(POSTCARD_DIVIDER, { q: 'auto:best' })}
              width={62}
              height={884}
              alt=""
              aria-hidden="true"
              decoding="async"
            />
          </picture>
          <StampSeal className="postcard__stamp" />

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
                    ref={passwordInputRef}
                    type={revealPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="password"
                    aria-label="Password"
                    autoComplete="current-password"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    className="postcard__input"
                    disabled={loading || exitToHome}
                  />
                  <RevealToggle
                    visible={password.length > 0}
                    shown={revealPassword}
                    onToggle={() => {
                      const input = passwordInputRef.current;
                      if (input) caretRef.current = [input.selectionStart, input.selectionEnd];
                      setRevealPassword((shown) => !shown);
                    }}
                    disabled={loading || exitToHome}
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
