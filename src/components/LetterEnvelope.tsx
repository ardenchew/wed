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

  // The pin: while the envelope glides, opens and closes, it's drawn where the page is meant to be
  // scrolled to (`intended`), offset (CSS --pin, a translate) by however far the real scroll is from
  // that. On iOS a swipe's momentum carries on past the page's own scrolling, which Safari ignores
  // until the momentum stops: without the pin the envelope was thrown about with the momentum and
  // then jumped when the page caught up. Once it's done, the page is scrolled to where it was meant
  // to be and the offset dropped in the same frame, so nothing moves.
  const intended = useRef<number | null>(null);
  const pinFrame = useRef(0);
  const applyPin = useCallback(() => {
    const content = contentRef.current;
    if (!content || intended.current === null) return;
    content.style.setProperty('--pin', `${(window.scrollY - intended.current).toFixed(2)}px`);
  }, []);
  const pinTo = useCallback(
    (y: number) => {
      intended.current = y;
      contentRef.current?.setAttribute('data-pinned', '');
      applyPin();
      if (pinFrame.current) return;
      const follow = () => {
        applyPin();
        pinFrame.current = intended.current === null ? 0 : requestAnimationFrame(follow);
      };
      pinFrame.current = requestAnimationFrame(follow);
    },
    [applyPin],
  );
  const dropPin = useCallback(() => {
    intended.current = null;
    cancelAnimationFrame(pinFrame.current);
    pinFrame.current = 0;
    contentRef.current?.style.removeProperty('--pin');
    contentRef.current?.removeAttribute('data-pinned');
  }, []);
  /** Scrolls the page to where it was meant to be and drops the pin, once the momentum lets it. */
  const settlePin = useCallback(
    (done: () => void) => {
      const y = intended.current;
      if (y === null) {
        done();
        return;
      }
      let tries = 0;
      const attempt = () => {
        if (intended.current !== y) return;
        if (Math.abs(window.scrollY - y) > 0.5) window.scrollTo(0, y);
        tries += 1;
        // Give up after a couple of seconds (it can't be reached): better a small jump than stuck.
        if (Math.abs(window.scrollY - y) <= 1 || tries > 150) {
          dropPin();
          done();
          return;
        }
        applyPin();
        requestAnimationFrame(attempt);
      };
      attempt();
    },
    [applyPin, dropPin],
  );

  const runGlide = useCallback(
    (to: number, shiftFrom: number, shiftTo: number, done: () => void) => {
      const content = contentRef.current;
      if (!content) return;
      lockGlide(true);
      content.classList.add('is-gliding');
      // From where the page is meant to be (it may not be there yet), else where it is.
      const from = intended.current ?? window.scrollY;
      const distance = to - from;
      const travel = Math.max(Math.abs(distance), Math.abs(shiftTo - shiftFrom));
      const duration = Math.min(900, 420 + travel * 0.5);
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
        const y = from + distance * eased;
        window.scrollTo(0, y);
        pinTo(y);
        content.style.setProperty('--seal-shift', `${(shiftFrom + (shiftTo - shiftFrom) * eased).toFixed(2)}px`);
        if (t < 1) {
          glide.current = { frame: requestAnimationFrame(step) };
          return;
        }
        done();
      };
      glide.current = { frame: requestAnimationFrame(step) };
    },
    [pinTo],
  );
  useEffect(
    () => () => {
      endGlide();
      dropPin();
      lockGlide(false);
    },
    [endGlide, dropPin],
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
    const pin = intended.current === null ? 0 : window.scrollY - intended.current;
    const top = content ? content.getBoundingClientRect().top + window.scrollY - shift - pin : 0;
    return { shift, top: Math.min(top, document.documentElement.scrollHeight - window.innerHeight) };
  };

  const onSettled = useCallback(
    (settled: 'open' | 'closed') => {
      if (settled === 'open') {
        markEnvelopeOpened(recipient);
        setPhase('open');
        // Hold the page still until it's where the spread was drawn for.
        if (intended.current !== null) {
          lockGlide(true);
          settlePin(() => lockGlide(false));
        }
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
          settlePin(() => lockGlide(false));
        });
      }
      setPhase('closed');
    },
    [recipient, runGlide, endGlide, settlePin],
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
    if (glide.current || intended.current !== null || !contentRef.current) return;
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
  // (a resize, with no downward move), or the page settling as it reseals.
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
    const check = () => {
      frame = 0;
      const y = window.scrollY;
      const movedDown = y > lastY + 0.5;
      lastY = y;
      const content = contentRef.current;
      if (!movedDown || y <= 0 || glide.current || intended.current !== null || !content) return;
      if (intent !== 'down' && intent !== 'either') return;
      // The visual viewport's height, which doesn't jump as the address bar comes and goes.
      const viewHeight = window.visualViewport?.height ?? window.innerHeight;
      const scrollable = document.documentElement.scrollHeight - viewHeight;
      // Where the lifted screen is at the top of the view. On phones the lift can reach above the
      // page's top (negative), so at least a short, deliberate way down.
      const centred = content.getBoundingClientRect().top + y;
      const target = Math.min(scrollable, Math.max(centred, 40));
      if (scrollable > 0 && y >= target - 2) open();
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      listeners.forEach(([type, listener]) => window.removeEventListener(type, listener as EventListener));
      cancelAnimationFrame(frame);
    };
  }, [phase, open]);

  /**
   * Puts everything back and reseals it (when it's open), then goes back up to the headline. When
   * it isn't open, just goes back up to the top.
   */
  const close = useCallback((inPlace = false) => {
    const smooth = prefersReducedMotion() ? 'auto' : 'smooth';
    if (phase !== 'open' || glide.current || intended.current !== null) {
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
    if (inPlace && contentRef.current) {
      // The guest is already well up the page (a fling that outran the check): close where the page
      // is, rather than pulling it back down, with the envelope raised just enough to be in view.
      const content = contentRef.current;
      const envelope = content.querySelector<HTMLElement>('.envelope');
      const lift = liftRef.current?.offsetHeight ?? 0;
      const bottom = content.getBoundingClientRect().top + (envelope ? envelope.offsetTop + envelope.offsetHeight : 0);
      const raise = Math.min(lift, Math.max(0, bottom - (window.innerHeight * 0.9 - 8)));
      resealShift.current = -raise;
      setPhase('closing');
      runGlide(window.scrollY, 0, -raise, () => {
        // Hold the raise, and the pin, until the closing has played (onSettled carries on).
        if (glide.current) cancelAnimationFrame(glide.current.frame);
        glide.current = null;
      });
      return;
    }
    if (Math.abs(top - window.scrollY) < 2) {
      setPhase('closing');
      return;
    }
    runGlide(top, 0, 0, () => {
      endGlide();
      setPhase('closing');
    });
  }, [phase, recipient, runGlide, endGlide]);

  useImperativeHandle(ref, () => ({ close: () => close() }), [close]);

  // Open, scrolling on up past the top of its screen reseals it, as scrolling down opened it:
  // everything goes back in and it glides on up to the headline. Only once the guest has been on
  // the open spread (arriving from the headline with it already open doesn't count). It fires
  // before the place and date under the headline come into view, so the page holds just above the
  // spread, plays the closing there and then glides up: the opening in reverse. Short of that, a
  // little past the top (a flick while rereading the top of the letter) doesn't count.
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
    const check = () => {
      frame = 0;
      if (glide.current || intended.current !== null) return;
      const { top } = screenScrollTop();
      if (window.scrollY >= top - 2) armed = true;
      else if (armed && (window.scrollY < threshold(top) || window.scrollY <= 0)) {
        armed = false;
        // Well past where it should have fired (the dateline already in view): close in place.
        close(window.scrollY < threshold(top) - 40);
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
    };
  }, [phase, close]);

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
