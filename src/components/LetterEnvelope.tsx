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

  const onSettled = useCallback(
    (settled: 'open' | 'closed') => {
      if (settled === 'open') markEnvelopeOpened(recipient);
      setPhase(settled);
    },
    [recipient],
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
  useLetterEnvelope({ contentRef, envelopeRef, letterRef, photosRef }, phase, onSettled);

  // While the envelope is gliding to the middle of the screen, just before it opens.
  const glide = useRef<{ frame: number } | null>(null);
  const endGlide = useCallback(() => {
    if (glide.current) cancelAnimationFrame(glide.current.frame);
    glide.current = null;
    contentRef.current?.classList.remove('is-gliding');
    contentRef.current?.style.removeProperty('--seal-shift');
  }, []);
  const unlockGlide = () => {
    document.documentElement.classList.remove('envelope-gliding');
    document.body.classList.remove('envelope-gliding');
  };
  useEffect(
    () => () => {
      endGlide();
      unlockGlide();
    },
    [endGlide],
  );
  // The opening's own scroll lock takes over from the glide's.
  useEffect(() => {
    if (phase !== 'closed') unlockGlide();
  }, [phase]);

  /**
   * Opens it, as a tap or a scroll does. The opening plays with the envelope in the middle of its
   * screen and that screen filling the view, so first the page scrolls there. Home draws the sealed
   * envelope lifted (a transform) to sit just under its headline; the lift is let down as the page
   * scrolls, in step, so the envelope glides to the middle while the headline scrolls away. Only
   * then does it open, so nothing scrolls under the opening and it never passes over the headline.
   */
  const open = useCallback(() => {
    const content = contentRef.current;
    if (glide.current || !content) return;
    const transform = getComputedStyle(content).transform;
    const shift = transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m42;
    const from = window.scrollY;
    const screenTop = content.getBoundingClientRect().top + from - shift;
    const to = Math.min(screenTop, document.documentElement.scrollHeight - window.innerHeight);
    const distance = to - from;
    if (prefersReducedMotion() || (Math.abs(distance) < 2 && Math.abs(shift) < 1)) {
      if (Math.abs(distance) >= 2) window.scrollTo({ top: to });
      openEnvelope(recipient);
      return;
    }

    document.documentElement.classList.add('envelope-gliding');
    document.body.classList.add('envelope-gliding');
    content.classList.add('is-gliding');
    const duration = Math.min(900, 420 + Math.abs(distance) * 0.5);
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
      window.scrollTo(0, from + distance * eased);
      content.style.setProperty('--seal-shift', `${(shift * (1 - eased)).toFixed(2)}px`);
      if (t < 1) {
        glide.current = { frame: requestAnimationFrame(step) };
        return;
      }
      openEnvelope(recipient);
      endGlide();
    };
    glide.current = { frame: requestAnimationFrame(step) };
  }, [recipient, endGlide]);

  // Scrolling down to where the sealed envelope sits in the middle of the screen (or to the bottom
  // of the page, whichever comes first) opens it, as a tap does.
  useEffect(() => {
    if (phase !== 'closed') return;
    let frame = 0;
    const check = () => {
      frame = 0;
      const content = contentRef.current;
      if (glide.current || !content) return;
      const root = document.documentElement;
      const scrollable = root.scrollHeight - window.innerHeight;
      // Where the sealed envelope is centred: its (lifted) screen at the top of the view.
      const centred = content.getBoundingClientRect().top + window.scrollY;
      if (scrollable > 0 && window.scrollY >= Math.min(centred, scrollable) - 2) open();
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [phase, open]);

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

          <p className="envelope__hint">
            <span className="envelope__hint-click">Click to open</span>
            <span className="envelope__hint-tap">Tap to open</span>
          </p>
        </div>
      )}

    </div>
  );
}
