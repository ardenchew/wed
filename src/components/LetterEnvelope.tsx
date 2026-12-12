import { useCallback, useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type Ref } from 'react';
import {
  markEnvelopeOpened,
  openEnvelope,
  prefersReducedMotion,
  sealEnvelope,
  useEnvelopeState,
} from '../hooks/useEnvelopeState';
import { useLetterEnvelope, type EnvelopePhase } from '../hooks/useLetterEnvelope';
import { resolveAsset } from '../utils/asset';
import { DetailsTag, EnvelopeArt, Napkin, PlaceCard, Sprig, WelcomeLetter } from './EnvelopeSpread';
import { PhotoStack, type StackPhoto } from './PhotoStack';
import { RsvpStamp } from './RsvpStamp';

/**
 * A sketch of the Golden Gate Bridge (transparent PNG, used as a mask): it heads the letter and
 * is printed as a toile on the envelope's liner.
 */
const goldenGateMask = {
  '--ornament-mask': `url(${resolveAsset('/golden-gate.png')})`,
} as CSSProperties;

export interface LetterEnvelopeHandle {
  /**
   * Puts the letter and photos back in the envelope and reseals it (when it's open), then goes back
   * up to the top of the page. When it isn't open, just goes back up to the top.
   */
  close: () => void;
}

interface LetterEnvelopeProps {
  greeting: string;
  body: string;
  signature: string;
  photos: StackPhoto[];
  /**
   * Who the letter is for. Whether their envelope is sealed lives in useEnvelopeState: once
   * opened, it stays open when they come back to the page (until they reseal it, reload, or
   * someone else signs in).
   */
  recipient: string;
  /** The guest's name, for their place card (none without one). */
  guestName: string;
  ref?: Ref<LetterEnvelopeHandle>;
}

/**
 * A sealed envelope holding the guest's welcome letter, a stack of polaroids and their place card.
 * A tap or click opens it: the seal cracks, the flap lifts, everything comes out, and it's laid out
 * as a spread on the table: the letter with a linen napkin under it, a sprig across its corner and
 * the place card on it; the open envelope (its toile liner showing) with the polaroids and a
 * "details" tag beside it (to the left; on phones, below the letter). `close()` on the ref plays
 * it backwards.
 *
 * The envelope is decoration. The letter is ordinary text laid out where it ends up, so it reads
 * the same to screen readers before and after opening. With reduced motion it starts open, and it
 * also starts open for a recipient who has already opened it in this tab (see useEnvelopeState).
 */
export function LetterEnvelope({
  greeting,
  body,
  signature,
  photos,
  recipient,
  guestName,
  ref,
}: LetterEnvelopeProps) {
  const envelopeState = useEnvelopeState(recipient);
  const [phase, setPhase] = useState<EnvelopePhase>(() => {
    if (envelopeState === 'sealed') return 'closed';
    // Opened but not yet played (Home remounted mid-opening): play it now.
    return envelopeState === 'opening' && !prefersReducedMotion() ? 'opening' : 'open';
  });
  // Opened while sealed on this page (a tap): start the opening. Adjusting
  // state during render rather than in an effect, so the first frame is already the opening.
  if (envelopeState !== 'sealed' && phase === 'closed') {
    setPhase(prefersReducedMotion() ? 'open' : 'opening');
  }
  const contentRef = useRef<HTMLDivElement>(null);
  const envelopeRef = useRef<HTMLDivElement>(null);
  const letterRef = useRef<HTMLElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);

  const liftRef = useRef<HTMLDivElement>(null);
  /** How far up its screen is drawn as a closing ends (raised when it closes where the guest
   * scrolled to); onSettled carries on from there to the sealed lift. */
  const resealShift = useRef(0);

  // The guest's scrolling coming to rest: no finger on the screen, and no scrolling or wheel for a
  // moment. Scrolling only ever decides to open or reseal it; what that does waits for the rest.
  // On iOS a swipe's momentum carries on after the finger lifts, and Safari ignores the page's own
  // scrolling until it stops, so anything played meanwhile was thrown about and then jumped.
  const motion = useRef({ touching: false, last: 0 });
  useEffect(() => {
    const m = motion.current;
    const moved = () => {
      m.last = performance.now();
    };
    const onTouchStart = () => {
      m.touching = true;
      moved();
    };
    const onTouchEnd = (event: TouchEvent) => {
      m.touching = event.touches.length > 0;
      moved();
    };
    const listeners = [
      ['scroll', moved],
      ['wheel', moved],
      ['touchstart', onTouchStart],
      ['touchend', onTouchEnd],
      ['touchcancel', onTouchEnd],
    ] as const;
    listeners.forEach(([type, listener]) => window.addEventListener(type, listener as EventListener, { passive: true }));
    return () => listeners.forEach(([type, listener]) => window.removeEventListener(type, listener as EventListener));
  }, []);
  /** Runs `then` once the guest's scrolling has come to rest (no finger down, and the page held
   * still for a moment); returns a cancel. */
  const whenAtRest = useCallback((then: () => void) => {
    let frame = 0;
    let y = window.scrollY;
    let still = performance.now();
    const wait = () => {
      const m = motion.current;
      const now = performance.now();
      if (Math.abs(window.scrollY - y) > 0.5) {
        y = window.scrollY;
        still = now;
      }
      if (m.touching || now - Math.max(still, m.last) < 200) {
        frame = requestAnimationFrame(wait);
        return;
      }
      frame = 0;
      then();
    };
    frame = requestAnimationFrame(wait);
    return () => cancelAnimationFrame(frame);
  }, []);

  // A glide: the page scrolling for the guest while Home's lift on the sealed envelope (a
  // transform, as --seal-shift) changes in step, just before it opens or just after it reseals.
  const glide = useRef<{ frame: number } | null>(null);
  const endGlide = useCallback(() => {
    if (glide.current) cancelAnimationFrame(glide.current.frame);
    glide.current = null;
    contentRef.current?.classList.remove('is-gliding');
    contentRef.current?.style.removeProperty('--seal-shift');
  }, []);
  const lockGlide = (locked: boolean) => {
    document.documentElement.classList.toggle('envelope-gliding', locked);
    document.body.classList.toggle('envelope-gliding', locked);
  };
  const runGlide = useCallback(
    (to: number, shiftFrom: number, shiftTo: number, done: () => void) => {
      const content = contentRef.current;
      if (!content) return;
      lockGlide(true);
      content.classList.add('is-gliding');
      const from = window.scrollY;
      const distance = to - from;
      const travel = Math.max(Math.abs(distance), Math.abs(shiftTo - shiftFrom));
      const duration = Math.min(900, 420 + travel * 0.5);
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
        window.scrollTo(0, from + distance * eased);
        content.style.setProperty('--seal-shift', `${(shiftFrom + (shiftTo - shiftFrom) * eased).toFixed(2)}px`);
        if (t < 1) {
          glide.current = { frame: requestAnimationFrame(step) };
          return;
        }
        done();
      };
      glide.current = { frame: requestAnimationFrame(step) };
    },
    [],
  );
  useEffect(
    () => () => {
      endGlide();
      lockGlide(false);
    },
    [endGlide],
  );
  // The opening's and closing's own scroll lock takes over from the glide's.
  useEffect(() => {
    if (phase === 'opening' || phase === 'closing') lockGlide(false);
  }, [phase]);

  /** Where the envelope's screen fills the view, which is where it opens and closes. */
  const screenScrollTop = () => {
    const content = contentRef.current;
    const transform = content ? getComputedStyle(content).transform : 'none';
    const shift = transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m42;
    const top = content ? content.getBoundingClientRect().top + window.scrollY - shift : 0;
    return { shift, top: Math.min(top, document.documentElement.scrollHeight - window.innerHeight) };
  };

  const onSettled = useCallback(
    (settled: 'open' | 'closed') => {
      if (settled === 'open') {
        markEnvelopeOpened(recipient);
        setPhase('open');
        return;
      }
      // Resealed in the middle of its screen. Hold it there (no lift yet) as it becomes the sealed
      // envelope, then scroll back up to the headline while the lift comes in, so it rises to sit
      // under the divider again.
      const content = contentRef.current;
      const lift = liftRef.current?.offsetHeight ?? 0;
      const from = resealShift.current;
      resealShift.current = 0;
      if (content) {
        lockGlide(true);
        content.classList.add('is-gliding');
        content.style.setProperty('--seal-shift', `${from}px`);
        runGlide(0, from, -lift, () => {
          endGlide();
          lockGlide(false);
        });
      }
      setPhase('closed');
    },
    [recipient, runGlide, endGlide],
  );

  // The page holds still while the envelope opens or closes (its letter is being laid out). Sealed
  // or open, it scrolls to whatever Home has below.
  useEffect(() => {
    if (phase !== 'opening' && phase !== 'closing') return;
    document.documentElement.classList.add('page-scroll-locked');
    document.body.classList.add('page-scroll-locked');
    return () => {
      document.documentElement.classList.remove('page-scroll-locked');
      document.body.classList.remove('page-scroll-locked');
    };
  }, [phase]);
  useLetterEnvelope({ contentRef, envelopeRef, letterRef, slotRef }, phase, onSettled);

  /**
   * Opens it, as a tap or a scroll does. The opening plays with the envelope in the middle of its
   * screen and that screen filling the view, so first the page scrolls there. Home draws the sealed
   * envelope lifted to sit just under its headline; the lift is let down as the page scrolls, in
   * step, so the envelope glides to the middle while the headline scrolls away. Only then does it
   * open, so nothing scrolls under the opening and it never passes over the headline.
   */
  const open = useCallback(() => {
    if (glide.current || !contentRef.current) return;
    const { shift, top } = screenScrollTop();
    if (prefersReducedMotion() || (Math.abs(top - window.scrollY) < 2 && Math.abs(shift) < 1)) {
      if (Math.abs(top - window.scrollY) >= 2) window.scrollTo({ top });
      openEnvelope(recipient);
      return;
    }
    runGlide(top, shift, 0, () => {
      openEnvelope(recipient);
      endGlide();
    });
  }, [recipient, runGlide, endGlide]);

  // Scrolling down towards the sealed envelope opens it, as a tap does: once the page has moved down
  // to where the envelope's (lifted) screen would be at the top of the view, or at least a short
  // way, or to the bottom of the page, whichever comes first. Only a deliberate scroll down by the
  // guest counts: the page moving down while their last wheel, swipe or key went down. Not
  // scrolling up, the bounce back from overscrolling the top, the address bar showing or hiding
  // (a resize, with no downward move), or the page settling as it reseals. It opens once their
  // scrolling has come to rest, if they're still down there.
  useEffect(() => {
    if (phase !== 'closed') return;
    let frame = 0;
    let lastY = window.scrollY;
    // Which way the guest's own input last went: down, up, or (dragging the scrollbar) either.
    let intent: 'down' | 'up' | 'either' | null = null;
    let touchY: number | null = null;
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY) intent = event.deltaY > 0 ? 'down' : 'up';
    };
    const onTouchStart = (event: TouchEvent) => {
      touchY = event.touches[0]?.clientY ?? null;
    };
    const onTouchMove = (event: TouchEvent) => {
      const y = event.touches[0]?.clientY;
      if (y === undefined || touchY === null) return;
      // The finger going up scrolls the page down.
      if (Math.abs(touchY - y) > 2) intent = touchY > y ? 'down' : 'up';
      touchY = y;
    };
    const onKey = (event: KeyboardEvent) => {
      if (['ArrowDown', 'PageDown', 'End'].includes(event.key) || (event.key === ' ' && !event.shiftKey)) {
        intent = 'down';
      } else if (['ArrowUp', 'PageUp', 'Home'].includes(event.key) || (event.key === ' ' && event.shiftKey)) {
        intent = 'up';
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') intent = 'either';
    };
    const listeners = [
      ['wheel', onWheel],
      ['touchstart', onTouchStart],
      ['touchmove', onTouchMove],
      ['keydown', onKey],
      ['pointerdown', onPointerDown],
    ] as const;
    listeners.forEach(([type, listener]) => window.addEventListener(type, listener as EventListener, { passive: true }));
    const farEnough = (y: number) => {
      const content = contentRef.current;
      if (!content || y <= 0) return false;
      // The visual viewport's height, which doesn't jump as the address bar comes and goes.
      const viewHeight = window.visualViewport?.height ?? window.innerHeight;
      const scrollable = document.documentElement.scrollHeight - viewHeight;
      // Where the lifted screen is at the top of the view. On phones the lift can reach above the
      // page's top (negative), so at least a short, deliberate way down.
      const centred = content.getBoundingClientRect().top + y;
      const target = Math.min(scrollable, Math.max(centred, 40));
      return scrollable > 0 && y >= target - 2;
    };
    let pending: (() => void) | null = null;
    const check = () => {
      frame = 0;
      const y = window.scrollY;
      const movedDown = y > lastY + 0.5;
      lastY = y;
      if (pending || !movedDown || glide.current) return;
      if (intent !== 'down' && intent !== 'either') return;
      if (!farEnough(y)) return;
      pending = whenAtRest(() => {
        pending = null;
        if (farEnough(window.scrollY)) open();
      });
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      listeners.forEach(([type, listener]) => window.removeEventListener(type, listener as EventListener));
      cancelAnimationFrame(frame);
      pending?.();
    };
  }, [phase, open, whenAtRest]);

  /**
   * Puts everything back and reseals it (when it's open), then goes back up to the headline. When
   * it isn't open, just goes back up to the top. `inPlace`: closes where the page is (the guest's
   * scrolling having carried them up to the headline), raised just enough to be in view, rather
   * than first bringing its screen back into view.
   */
  const close = useCallback((inPlace = false) => {
    const smooth = prefersReducedMotion() ? 'auto' : 'smooth';
    if (phase !== 'open' || glide.current) {
      window.scrollTo({ top: 0, behavior: smooth });
      return;
    }
    sealEnvelope(recipient);
    letterRef.current?.querySelector('.letter__scroll')?.scrollTo({ top: 0 });
    if (prefersReducedMotion()) {
      window.scrollTo({ top: 0 });
      setPhase('closed');
      return;
    }
    // The opening backwards: bring its screen into view, put everything back, then (in
    // onSettled) glide back up to the headline.
    const { top } = screenScrollTop();
    const closeHere = () => {
      const content = contentRef.current;
      if (!content) return;
      const envelope = content.querySelector<HTMLElement>('.envelope');
      const lift = liftRef.current?.offsetHeight ?? 0;
      const bottom = content.getBoundingClientRect().top + (envelope ? envelope.offsetTop + envelope.offsetHeight : 0);
      const raise = Math.min(lift, Math.max(0, bottom - (window.innerHeight * 0.9 - 8)));
      resealShift.current = -raise;
      setPhase('closing');
      runGlide(window.scrollY, 0, -raise, () => {
        // Hold the raise until the closing has played (onSettled carries on from it).
        if (glide.current) cancelAnimationFrame(glide.current.frame);
        glide.current = null;
      });
    };
    if (inPlace) {
      closeHere();
      return;
    }
    if (Math.abs(top - window.scrollY) < 2) {
      setPhase('closing');
      return;
    }
    runGlide(top, 0, 0, () => {
      endGlide();
      // A swipe's momentum still going (iOS ignores the glide's scrolling meanwhile) has taken
      // the page elsewhere: close where it is, rather than play the closing off the screen.
      if (Math.abs(screenScrollTop().top - window.scrollY) > 40) closeHere();
      else setPhase('closing');
    });
  }, [phase, recipient, runGlide, endGlide]);

  useImperativeHandle(ref, () => ({ close: () => close() }), [close]);

  // Open, scrolling on up past the top of its screen reseals it, as scrolling down opened it:
  // everything goes back in and it glides on up to the headline. Only once the guest has been on
  // the open spread (arriving from the headline with it already open doesn't count), and only well
  // past its top (a flick while rereading the top of the letter doesn't count). It waits for their
  // scrolling to come to rest. Stopped short of the place and date under the headline, the page
  // goes back to the spread, plays the closing there and glides up: the opening in reverse. Carried
  // on up to the headline, it closes there instead, rather than pulling the page back down.
  useEffect(() => {
    if (phase !== 'open') return;
    const touch = window.matchMedia('(pointer: coarse)').matches;
    // The scroll position at which the date line's bottom would show below the header.
    const datelineShows = () => {
      const dateline = document.querySelector('.letter-home__dateline');
      if (!dateline) return -Infinity;
      const header = document.querySelector('.home-header')?.getBoundingClientRect().bottom ?? 0;
      return dateline.getBoundingClientRect().bottom + window.scrollY - Math.max(0, header);
    };
    const threshold = (top: number) => {
      const slack = touch ? 40 : 24;
      return Math.min(top - slack, Math.max(datelineShows() + 12, top - (touch ? 140 : 80)));
    };
    let frame = 0;
    let armed = false;
    let pending: (() => void) | null = null;
    const check = () => {
      frame = 0;
      if (glide.current || pending) return;
      const { top } = screenScrollTop();
      if (window.scrollY >= top - 2) armed = true;
      else if (armed && (window.scrollY < threshold(top) || window.scrollY <= 0)) {
        armed = false;
        pending = whenAtRest(() => {
          pending = null;
          const y = window.scrollY;
          // Came back down to the spread meanwhile: leave it open.
          if (y >= threshold(screenScrollTop().top)) return;
          close(y < datelineShows());
        });
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    check();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
      pending?.();
    };
  }, [phase, close, whenAtRest]);

  return (
    <div ref={contentRef} className="letter-envelope" data-phase={phase} style={goldenGateMask}>
      {/* Measures how far Home lifts the sealed envelope (CSS --seal-lift; none elsewhere). */}
      <div ref={liftRef} className="letter-envelope__lift" aria-hidden="true" />
      <div className="spread">
        <div className="spread__main">
          <Napkin />
          <WelcomeLetter ref={letterRef} greeting={greeting} body={body} signature={signature} />
          {guestName && <PlaceCard name={guestName} />}
          <Sprig />
        </div>

        <div className="spread__side">
          {/* Where the open envelope comes to rest (useLetterEnvelope moves it here). */}
          <div ref={slotRef} className="spread__envelope-slot" aria-hidden="true" />
          <div
            className="letter-envelope__photos"
            data-tuck
            data-tuck-width="0.58"
            data-tuck-top="0.16"
            data-tuck-lift="0.2"
          >
            <PhotoStack
              key={photos.map((photo) => photo.publicId).join()}
              photos={photos}
              interactive={phase === 'open'}
            />
            <div className="letter-envelope__photos-shade" data-tuck-shade aria-hidden="true" />
            <RsvpStamp interactive={phase === 'open'} />
          </div>
          <DetailsTag interactive={phase === 'open'} />
        </div>
      </div>

      {phase === 'open' && (
        <button type="button" className="letter-envelope__reseal" onClick={() => close()}>
          Reseal the envelope
        </button>
      )}
      {phase === 'closed' && (
        <button type="button" className="letter-envelope__open" onClick={open}>
          <span className="visually-hidden">Open your letter</span>
        </button>
      )}
      <EnvelopeArt ref={envelopeRef} />
    </div>
  );
}
