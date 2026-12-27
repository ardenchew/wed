import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type Ref } from 'react';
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
   * up to the headline. Sealed, the page is already at the top.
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

  // A glide: the page scrolling for the guest while Home's lift on the sealed envelope (a
  // transform, as --seal-shift) changes in step, just before it opens or just after it reseals.
  // The page is locked meanwhile (no swipe can be scrolling it), so it goes exactly where it's sent.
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

  /**
   * Open, the page starts at the envelope's screen: the headline is taken out of the flow (drawn
   * just above the top of the page), so the top of the page is the top of the spread and the
   * headline only ever comes and goes with the opening and closing. Switching keeps everything
   * where it is on screen (the page scrolls by the headline's height), so it can't be seen. Home's
   * masthead is told the headline's height too, so its names stay as far collapsed as they were.
   */
  const setOpenLayout = useCallback((on: boolean) => {
    const content = contentRef.current;
    const home = content?.closest<HTMLElement>('.letter-home');
    if (!content || !home || home.classList.contains('letter-home--open') === on) return;
    const before = content.getBoundingClientRect().top;
    home.classList.toggle('letter-home--open', on);
    const intro = home.querySelector<HTMLElement>('.letter-home__intro');
    const root = document.documentElement;
    if (on) root.dataset.scrollBase = String(intro?.offsetHeight ?? 0);
    else delete root.dataset.scrollBase;
    const after = content.getBoundingClientRect().top;
    if (Math.abs(after - before) > 0.5) window.scrollBy(0, after - before);
    window.dispatchEvent(new Event('scroll'));
  }, []);
  useLayoutEffect(() => {
    setOpenLayout(phase === 'open');
    // Sealed, the page is its first screen.
    if (phase === 'closed' && !glide.current && window.scrollY > 0) window.scrollTo(0, 0);
  }, [phase, setOpenLayout]);
  // And it stays there: the lock stops a guest scrolling, not the browser. Chrome on iPhones puts
  // back the scroll the keyboard gave sign-in, whatever `scrollRestoration` says and a moment after
  // Home opens, which folded the masthead's names away with no way to scroll them back.
  useLayoutEffect(() => {
    if (phase !== 'closed') return;
    const holdAtTop = () => {
      if (glide.current || window.scrollY <= 0) return;
      // Left alone: panning while pinch-zoomed, and a phone making room for its keyboard.
      if ((window.visualViewport?.scale ?? 1) > 1.01) return;
      if (document.activeElement?.matches('input, textarea, select')) return;
      window.scrollTo(0, 0);
    };
    window.addEventListener('scroll', holdAtTop, { passive: true });
    return () => window.removeEventListener('scroll', holdAtTop);
  }, [phase]);
  useEffect(
    () => () => {
      endGlide();
      lockGlide(false);
      delete document.documentElement.dataset.scrollBase;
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
      if (content) {
        lockGlide(true);
        content.classList.add('is-gliding');
        content.style.setProperty('--seal-shift', '0px');
        runGlide(0, 0, -lift, () => {
          endGlide();
          lockGlide(false);
        });
      }
      setPhase('closed');
    },
    [recipient, runGlide, endGlide],
  );

  // Only the open spread scrolls. Sealed, opening or closing, the page holds still: a swipe or
  // wheel there opens it (below) rather than scrolling anything.
  useEffect(() => {
    if (phase === 'open') return;
    document.documentElement.classList.add('page-scroll-locked');
    document.body.classList.add('page-scroll-locked');
    return () => {
      document.documentElement.classList.remove('page-scroll-locked');
      document.body.classList.remove('page-scroll-locked');
    };
  }, [phase]);
  useLetterEnvelope({ contentRef, envelopeRef, letterRef, slotRef }, phase, onSettled);

  /**
   * Opens it, as a tap or a swipe does. The opening plays with the envelope in the middle of its
   * screen and that screen filling the view, so first the page scrolls there. Home draws the sealed
   * envelope lifted to sit just under its headline; the lift is let down as the page scrolls, in
   * step, so the envelope glides to the middle while the headline goes up out of view. Only then
   * does it open, so nothing scrolls under the opening and it never passes over the headline.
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

  /**
   * Puts everything back and reseals it (when it's open), then goes back up to the headline: the
   * opening in reverse. The headline is put back above the spread first (nothing moves on screen),
   * then the page brings the envelope's screen into view, the closing plays there, and (in
   * onSettled) it glides up to sit under the headline again.
   */
  const close = useCallback(() => {
    if (phase !== 'open' || glide.current) return;
    sealEnvelope(recipient);
    letterRef.current?.querySelector('.letter__scroll')?.scrollTo({ top: 0 });
    setOpenLayout(false);
    if (prefersReducedMotion()) {
      window.scrollTo({ top: 0 });
      setPhase('closed');
      return;
    }
    const { top } = screenScrollTop();
    if (Math.abs(top - window.scrollY) < 2) {
      setPhase('closing');
      return;
    }
    runGlide(top, 0, 0, () => {
      endGlide();
      setPhase('closing');
    });
  }, [phase, recipient, runGlide, endGlide, setOpenLayout]);

  useImperativeHandle(ref, () => ({ close }), [close]);

  // Gestures. Sealed, a swipe up (the page would scroll down), a wheel down or a key down opens
  // it; the page itself doesn't move, so a fling can't carry it anywhere. Open, at the top of the
  // spread, a fresh pull down, wheel up or key up closes it: one that starts at the top, so
  // scrolling (or a fling) up through the letter stops there rather than closing it. Pulling down
  // at the top doesn't bounce the page. While a glide, opening or closing plays, touch scrolling
  // is held off too (iOS doesn't always honour overflow: hidden).
  useEffect(() => {
    const sealed = phase === 'closed';
    const open_ = phase === 'open';
    // At the top of the page, and of anything scrolled inside it under the pointer or focus (a long
    // welcome note scrolls in its own box): scrolling back up through the note isn't a pull down.
    // The browser may already have scrolled the note by the time a wheel event reaches us, so the
    // note's own scroll events count too: it was away from its top as of the last one, or it only
    // just got there.
    let innerAway = false;
    let innerMovedAt = -Infinity;
    const onScroll = (event: Event) => {
      if (!(event.target instanceof Element)) return;
      innerAway = event.target.scrollTop > 1;
      innerMovedAt = performance.now();
    };
    const atTop = (target?: EventTarget | null) => {
      if (window.scrollY > 1 || innerAway || performance.now() - innerMovedAt < 250) return false;
      for (let el = target instanceof Element ? target : null; el && el !== document.body; el = el.parentElement) {
        if (el.scrollTop > 1) return false;
      }
      return true;
    };
    let fired = false;
    const trigger = () => {
      if (fired || glide.current) return;
      fired = true;
      if (sealed) open();
      else close();
    };
    const inHeader = (target: EventTarget | null) =>
      target instanceof Element && target.closest('.letter-home__header') !== null;

    let startY: number | null = null;
    let startedAtTop = false;
    const onTouchStart = (event: TouchEvent) => {
      startY = event.touches.length === 1 ? event.touches[0].clientY : null;
      startedAtTop = atTop(event.target);
    };
    const onTouchMove = (event: TouchEvent) => {
      // Pinch zoom, and the menu, are left alone.
      if (startY === null || event.touches.length !== 1 || inHeader(event.target)) return;
      const pulled = event.touches[0].clientY - startY;
      if (!open_ || glide.current) {
        if (event.cancelable) event.preventDefault();
        if (sealed && pulled < -24) trigger();
        return;
      }
      if (!startedAtTop || !atTop(event.target) || pulled <= 0) return;
      if (event.cancelable) event.preventDefault();
      if (pulled > 56) trigger();
    };

    let wheelSum = 0;
    let wheelLast = 0;
    let wheelAtTop = false;
    const onWheel = (event: WheelEvent) => {
      const now = performance.now();
      // A new wheel or trackpad gesture after a pause (a trackpad's own momentum keeps sending).
      if (now - wheelLast > 250) {
        wheelSum = 0;
        wheelAtTop = atTop(event.target);
      }
      wheelLast = now;
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1);
      if (sealed) {
        if (delta > 0 && (wheelSum += delta) > 30) trigger();
        return;
      }
      if (!open_ || !wheelAtTop || !atTop(event.target) || delta >= 0) return;
      if ((wheelSum -= delta) > 60) trigger();
    };

    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) {
        return;
      }
      const down = ['ArrowDown', 'PageDown', 'End'].includes(event.key) || (event.key === ' ' && !event.shiftKey);
      const up = ['ArrowUp', 'PageUp', 'Home'].includes(event.key) || (event.key === ' ' && event.shiftKey);
      if ((sealed && down) || (open_ && up && atTop(target))) trigger();
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('keydown', onKey);
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => {
      document.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
    };
  }, [phase, open, close]);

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
        <button type="button" className="letter-envelope__reseal" onClick={close}>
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
