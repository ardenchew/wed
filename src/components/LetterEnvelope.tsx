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
import { PhotoStack, type StackPhoto } from './PhotoStack';
import { RsvpStamp } from './RsvpStamp';

/** A sketch of the Golden Gate Bridge heading the letter (transparent PNG, used as a mask). */
const ornamentMask = {
  '--ornament-mask': `url(${resolveAsset('/golden-gate.png')})`,
} as CSSProperties;

export interface LetterEnvelopeHandle {
  /** Puts the letter and photos back in the envelope and reseals it (when it's open). */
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
  ref?: Ref<LetterEnvelopeHandle>;
}

/** The wax seal's face. Rendered twice (one per half) so it can crack along a jagged line. */
function SealFace() {
  return (
    <span className="envelope__seal-face">
      <span className="envelope__seal-monogram">E&amp;A</span>
    </span>
  );
}

/**
 * A sealed envelope holding the guest's welcome letter and, behind it, a stack of polaroids. A tap
 * or click opens it: the seal cracks, the flap lifts, and the letter and photos come out and settle
 * side by side (letter right, photos left; on phones the photos go below the letter). `close()`
 * on the ref plays it backwards.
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
  const photosRef = useRef<HTMLDivElement>(null);

  // Where the envelope's screen sat on screen as it opened. Home pulls that screen up under its
  // headline only while it's sealed, so opening moves it down the page; scrolling by as much keeps
  // the letter where the guest is looking.
  const openedAt = useRef<number | null>(null);
  const holdScreen = useCallback(() => {
    if (contentRef.current) openedAt.current = contentRef.current.getBoundingClientRect().top;
  }, []);
  useLayoutEffect(() => {
    const content = contentRef.current;
    if (phase !== 'open' || openedAt.current === null || !content) return;
    const moved = content.getBoundingClientRect().top - openedAt.current;
    openedAt.current = null;
    if (moved) window.scrollBy(0, moved);
  }, [phase]);

  const onSettled = useCallback(
    (settled: 'open' | 'closed') => {
      if (settled === 'open') {
        holdScreen();
        markEnvelopeOpened(recipient);
      }
      setPhase(settled);
    },
    [recipient, holdScreen],
  );

  // With reduced motion it opens at once, with no opening to settle.
  const openNow = useCallback(() => {
    if (prefersReducedMotion()) holdScreen();
    openEnvelope(recipient);
  }, [recipient, holdScreen]);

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
  useLetterEnvelope({ contentRef, envelopeRef, letterRef, photosRef }, phase, onSettled);

  const open = () => {
    // The opening plays in the envelope's own screen: bring all of it into view first (Home has
    // its headline above it). The page is no taller than that, so this is also its bottom.
    const content = contentRef.current;
    if (content) {
      const top = content.getBoundingClientRect().top + window.scrollY;
      if (Math.abs(window.scrollY - top) > 1) {
        window.scrollTo({ top, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      }
    }
    openNow();
  };

  // Scrolling to the bottom of the page while it's sealed opens it, as a tap does. The bottom is
  // where the envelope's screen is all in view, so no scrolling back is needed.
  useEffect(() => {
    if (phase !== 'closed') return;
    let frame = 0;
    const check = () => {
      frame = 0;
      const root = document.documentElement;
      const scrollable = root.scrollHeight - window.innerHeight;
      if (scrollable > 0 && window.scrollY >= scrollable - 2) openNow();
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [phase, openNow]);

  useImperativeHandle(
    ref,
    () => ({
      close: () => {
        if (phase !== 'open') return;
        sealEnvelope(recipient);
        // Back to the top first: the headline, with the closed envelope below it.
        window.scrollTo({ top: 0 });
        letterRef.current?.querySelector('.letter__scroll')?.scrollTo({ top: 0 });
        setPhase(prefersReducedMotion() ? 'closed' : 'closing');
      },
    }),
    [phase, recipient],
  );

  return (
    <div ref={contentRef} className="letter-envelope" data-phase={phase}>
      <article ref={letterRef} className="letter" aria-label="Welcome letter">
        <div className="letter__scroll">
          <div className="letter__ornament" style={ornamentMask} aria-hidden="true" />
          <p className="letter__greeting">{greeting}</p>
          <p className="letter__body">{body}</p>
          <p className="letter__signature">{signature}</p>
        </div>
        <div className="letter__shade" aria-hidden="true" />
      </article>

      <div ref={photosRef} className="letter-envelope__photos">
        <PhotoStack
          key={photos.map((photo) => photo.publicId).join()}
          photos={photos}
          interactive={phase === 'open'}
        />
        <div className="letter-envelope__photos-shade" aria-hidden="true" />
        <RsvpStamp interactive={phase === 'open'} />
      </div>

      {phase === 'closed' && (
        <button type="button" className="letter-envelope__open" onClick={open}>
          <span className="visually-hidden">Open your letter</span>
        </button>
      )}
      {phase !== 'open' && (
        <div ref={envelopeRef} className="envelope" aria-hidden="true">
          {/* Behind the letter: the open flap's lined inside, and the envelope's back panel. */}
          <div className="envelope__layer envelope__layer--back">
            <div className="envelope__hinge">
              <div className="envelope__flap-inner">
                <div className="envelope__flap-inner-shade" />
              </div>
            </div>
            <div className="envelope__back" />
          </div>

          {/* In front of the letter and photos: the pocket, with the lower half of the seal. */}
          <div className="envelope__layer envelope__layer--front">
            <div className="envelope__mask" />
            <div className="envelope__shadow" />
            <div className="envelope__pocket">
              <div className="envelope__side envelope__side--left" />
              <div className="envelope__side envelope__side--right" />
              <div className="envelope__bottom-edge">
                <div className="envelope__bottom" />
              </div>
            </div>
            <div className="envelope__flap-cast" />
            <div className="envelope__seal envelope__seal--lower">
              <SealFace />
            </div>
          </div>

          {/* On top while closed: the flap, carrying the upper half of the seal. */}
          <div className="envelope__layer envelope__layer--flap">
            <div className="envelope__hinge">
              <div className="envelope__flap">
                <div className="envelope__flap-edge">
                  <div className="envelope__flap-paper" />
                </div>
                <div className="envelope__flap-shade" />
                <div className="envelope__seal envelope__seal--upper">
                  <SealFace />
                </div>
              </div>
            </div>
          </div>

          {/* A rule leading down into the sealed envelope; it goes with the hint as it opens. */}
          <div className="envelope__divider" />
          <p className="envelope__hint">
            <span className="envelope__hint-click">Click to open</span>
            <span className="envelope__hint-tap">Tap to open</span>
          </p>
        </div>
      )}

    </div>
  );
}
