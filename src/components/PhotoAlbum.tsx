import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { prefersReducedMotion } from '../hooks/useEnvelopeState';
import { cloudinarySrcSet, cloudinaryUrl } from '../utils/cloudinary';
import type { StackPhoto } from './PhotoStack';

interface PhotoAlbumProps {
  photos: StackPhoto[];
}

/** Length of one page turn, up over the rings and round to the back. */
const TURN_MS = 1200;

/** One page (spans throughout: it's inside a button): a photo held by four corners, its date written under it, punched for the rings. */
function Page({ photo }: { photo: StackPhoto }) {
  return (
    <>
      <span className="flip-album__face flip-album__face--front">
        <span className="flip-album__hole flip-album__hole--left" />
        <span className="flip-album__hole flip-album__hole--right" />
        <span className="flip-album__photo">
          <span className="flip-album__print">
            <img
              src={cloudinaryUrl(photo.publicId, { w: 500, c: 'limit' })}
              srcSet={cloudinarySrcSet(photo.publicId, [400, 600, 900])}
              sizes="(max-width: 640px) 240px, 280px"
              alt={photo.alt}
              loading="lazy"
              decoding="async"
              draggable={false}
            />
            {[0, 1, 2, 3].map((corner) => (
              <span key={corner} className={`flip-album__corner flip-album__corner--${corner}`} />
            ))}
          </span>
          {photo.dateText && <span className="flip-album__caption">{photo.dateText}</span>}
        </span>
      </span>
      {/* The page's blank back, seen as it goes over. */}
      <span className="flip-album__face flip-album__face--back">
        <span className="flip-album__hole flip-album__hole--left" />
        <span className="flip-album__hole flip-album__hole--right" />
      </span>
    </>
  );
}

/** A metal binder ring: the arc out of the punched hole and over the top edge (the rest is behind). */
function Ring({ side }: { side: 'left' | 'right' }) {
  return (
    <svg className={`flip-album__ring flip-album__ring--${side}`} viewBox="-12 -16 24 32" aria-hidden="true">
      <path className="flip-album__ring-metal" d="M0 11C-8 11-9-12 0-13 6-13 8-6 7 0" />
      <path className="flip-album__ring-shine" d="M-3 7C-7 3-6-9 0-10.5" />
    </svg>
  );
}

/**
 * A ring-bound photo album showing one photo at a time. A tap, click, Enter or Space turns the
 * page: it lifts up over the rings and comes round to the back of the stack, and the next photo
 * is on top. With reduced motion the page just changes.
 */
export function PhotoAlbum({ photos }: PhotoAlbumProps) {
  const n = photos.length;
  /** How many pages have been turned; page `i` is at depth `(i - turns) mod n`. */
  const [turns, setTurns] = useState(0);
  const albumRef = useRef<HTMLButtonElement>(null);
  const pageRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const turning = useRef<Animation | null>(null);
  const top = n ? turns % n : 0;

  // The turned page's animation ends exactly where it rests at the back (every page rests in the
  // same place); drop it once its new depth has rendered, so there's no frame of it back on top.
  useLayoutEffect(() => {
    turning.current?.cancel();
    turning.current = null;
    albumRef.current?.removeAttribute('data-turning');
  }, [turns]);

  const turn = () => {
    if (n < 2 || turning.current) return;
    const page = pageRefs.current[top];
    if (!page || prefersReducedMotion()) {
      setTurns((t) => t + 1);
      return;
    }
    // One full turn about the rings on a single easing curve, so it never stalls. Halfway (180°)
    // the page stands straight up above the rings, clear of the stack: that's when it drops from
    // in front of the stack to behind it, unseen.
    const animation = page.animate(
      [
        { offset: 0, transform: 'rotateX(0deg)', zIndex: n + 1 },
        { offset: 0.5, transform: 'rotateX(180deg)', zIndex: n + 1 },
        { offset: 0.5, transform: 'rotateX(180deg)', zIndex: 0 },
        { offset: 1, transform: 'rotateX(360deg)', zIndex: 0 },
      ],
      { duration: TURN_MS, easing: 'cubic-bezier(0.5, 0, 0.3, 1)', fill: 'forwards' },
    );
    turning.current = animation;
    albumRef.current?.setAttribute('data-turning', '');
    animation.finished.then(() => setTurns((t) => t + 1)).catch(() => {});
  };

  return (
    <button
      ref={albumRef}
      type="button"
      className="flip-album"
      onClick={turn}
      aria-label={`Photo album: photo ${top + 1} of ${n}. Turn the page`}
    >
      <span className="flip-album__board" aria-hidden="true" />
      <span className="flip-album__edges" aria-hidden="true" />
      {photos.map((photo, i) => {
        const depth = (((i - turns) % n) + n) % n;
        const style = { zIndex: n - depth } as CSSProperties;
        return (
          <span
            key={photo.publicId}
            ref={(el) => {
              pageRefs.current[i] = el;
            }}
            className="flip-album__page"
            data-top={depth === 0 || undefined}
            style={style}
            aria-hidden={depth !== 0}
          >
            <Page photo={photo} />
          </span>
        );
      })}
      <Ring side="left" />
      <Ring side="right" />
    </button>
  );
}
