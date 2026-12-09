import { useState, type ReactNode } from 'react';
import { prefersReducedMotion } from '../hooks/useEnvelopeState';
import { cloudinarySrcSet, cloudinaryUrl } from '../utils/cloudinary';
import { Toile } from './EnvelopeSpread';
import type { StackPhoto } from './PhotoStack';

interface PhotoAlbumProps {
  photos: StackPhoto[];
}

/** One photo mounted on a page with four photo corners, tilted a touch, its date written under it. */
function MountedPhoto({ photo, tilt }: { photo: StackPhoto; tilt: number }) {
  return (
    <figure className="album__photo" style={{ rotate: `${tilt}deg` }}>
      <span className="album__print">
        <img
          src={cloudinaryUrl(photo.publicId, { w: 500, c: 'limit' })}
          srcSet={cloudinarySrcSet(photo.publicId, [400, 600, 900])}
          sizes="(max-width: 640px) 160px, 260px"
          alt={photo.alt}
          loading="lazy"
          decoding="async"
          draggable={false}
        />
        {[0, 1, 2, 3].map((corner) => (
          <span key={corner} className={`album__corner album__corner--${corner}`} />
        ))}
      </span>
      {photo.dateText && <figcaption className="album__caption">{photo.dateText}</figcaption>}
    </figure>
  );
}

/**
 * A cloth-bound photo album, open flat. Each leaf is a page on the right that turns over to the
 * left (a 3D flip about the spine) when its page is clicked; clicking the left page turns back.
 * Toile endpapers inside the covers, a title page, one photo per page, and a last page.
 */
export function PhotoAlbum({ photos }: PhotoAlbumProps) {
  const pages: ReactNode[] = [
    <div key="title" className="album__title-page">
      <span className="album__title">Emily &amp; Arden</span>
      <span className="album__subtitle">a few of our favourite days</span>
    </div>,
    ...photos.map((photo, i) => <MountedPhoto key={photo.publicId} photo={photo} tilt={i % 2 ? 1.6 : -1.4} />),
  ];
  pages.push(
    <div key="end" className="album__title-page">
      <span className="album__end">to be continued…</span>
      <span className="album__subtitle">May 2027</span>
    </div>,
  );
  if (pages.length % 2) pages.push(<div key="blank" />);
  const leaves = pages.length / 2;

  /** How many leaves have been turned to the left. */
  const [turned, setTurned] = useState(0);
  /** The leaf mid-turn, drawn above both stacks until it lands. */
  const [flipping, setFlipping] = useState<number | null>(null);

  const turn = (by: 1 | -1) => {
    const next = Math.min(leaves, Math.max(0, turned + by));
    if (next === turned) return;
    // With reduced motion the page just changes (no transition, so nothing to wait for).
    setFlipping(prefersReducedMotion() ? null : by === 1 ? turned : turned - 1);
    setTurned(next);
  };

  return (
    <div className="album">
      <div className="album__case" aria-hidden="true" />
      <div className="album__pages">
        {/* Inside the covers: toile endpapers, under every leaf. */}
        <div className="album__endpaper album__endpaper--left" aria-hidden="true">
          <Toile />
        </div>
        <div className="album__endpaper album__endpaper--right" aria-hidden="true">
          <Toile />
        </div>
        {Array.from({ length: leaves }, (_, i) => {
          const isTurned = i < turned;
          // Unturned leaves stack first-on-top on the right; turned ones last-on-top on the left.
          const z = flipping === i ? leaves + 2 : isTurned ? i + 1 : leaves - i;
          return (
            <div
              key={i}
              className={`album__leaf${isTurned ? ' is-turned' : ''}`}
              style={{ zIndex: z }}
              onTransitionEnd={(event) => {
                if (event.target === event.currentTarget) setFlipping((f) => (f === i ? null : f));
              }}
              aria-hidden={i !== turned && i !== turned - 1}
            >
              <div className="album__face album__face--front">{pages[i * 2]}</div>
              <div className="album__face album__face--back">{pages[i * 2 + 1]}</div>
            </div>
          );
        })}
        <button
          type="button"
          className="album__turn album__turn--back"
          onClick={() => turn(-1)}
          disabled={turned === 0}
          aria-label="Previous page"
        />
        <button
          type="button"
          className="album__turn album__turn--next"
          onClick={() => turn(1)}
          disabled={turned === leaves}
          aria-label="Next page"
        />
      </div>
    </div>
  );
}
