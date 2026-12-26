import { useState, type CSSProperties } from 'react';
import { cloudinarySrcSet, cloudinaryUrl } from '../utils/cloudinary';

export interface StackPhoto {
  publicId: string;
  /** Shown in the polaroid's corner, like a camera date stamp. */
  dateText?: string;
  alt: string;
}

interface PhotoStackProps {
  photos: StackPhoto[];
  className?: string;
  /**
   * False while the stack is tucked away (e.g. inside the sealed envelope): it ignores the mouse,
   * clicks and the keyboard, so nothing shuffles out of sight. Defaults to true.
   */
  interactive?: boolean;
}

/**
 * Where each depth of the stack sits: offset (px) and tilt. Index 0 is the top card. The angles
 * alternate sides so the pile looks tossed together rather than squared up.
 */
const SLOTS = [
  { x: 0, y: 0, r: -2 },
  { x: 16, y: -8, r: 6 },
  { x: -18, y: 6, r: -8 },
  { x: 12, y: 12, r: 10 },
  { x: -10, y: -12, r: -5 },
  { x: 20, y: 4, r: 3 },
];

/**
 * An artsy pile of polaroids (every photo it's given; past the last slot, cards wait hidden under
 * the bottom one): a tap, click, Enter or Space swings the top card out and tucks it in
 * at the back, showing the next ("Tap for more", printed on each one). It only ever moves when
 * asked: no hover, no timer.
 */
export function PhotoStack({ photos, className = '', interactive = true }: PhotoStackProps) {
  const cards = photos;
  /** How many times the stack has cycled; card `i` is at depth `(i - turns) mod n`. */
  const [turns, setTurns] = useState(0);

  const onClick = () => {
    if (!interactive || cards.length < 2) return;
    setTurns((t) => t + 1);
  };

  const n = cards.length;
  const topCard = n ? turns % n : 0;
  /** The card that just went to the back plays the swing; alternate sides each turn. */
  const pulledCard = turns > 0 ? (turns - 1) % n : -1;
  const pullDir = turns % 2 ? 1 : -1;

  return (
    <button
      type="button"
      className={`photo-stack${interactive ? '' : ' photo-stack--inert'} ${className}`.trim()}
      tabIndex={interactive ? undefined : -1}
      aria-label={`Photo ${topCard + 1} of ${n}. Show the next photo`}
      onClick={onClick}
    >
      {cards.map((photo, card) => {
        const depth = (((card - turns) % n) + n) % n;
        const slot = SLOTS[Math.min(depth, SLOTS.length - 1)];
        const isPulled = card === pulledCard;
        const style = {
          '--x': `${slot.x}px`,
          '--y': `${slot.y}px`,
          '--r': `${slot.r}deg`,
          '--pull-dir': pullDir,
          zIndex: n - depth,
        } as CSSProperties;

        return (
          <span
            key={photo.publicId}
            className="photo-stack__card"
            style={style}
            data-top={depth === 0 || undefined}
            data-pull={isPulled ? (turns % 2 ? 'a' : 'b') : undefined}
          >
            <span className="polaroid photo-stack__polaroid">
              <span className="polaroid__imageWrap">
                <img
                  className="polaroid__image"
                  src={cloudinaryUrl(photo.publicId, { w: 600, c: 'limit' })}
                  srcSet={cloudinarySrcSet(photo.publicId, [400, 600, 900])}
                  sizes="(max-width: 640px) 300px, 320px"
                  alt={photo.alt}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                />
                {photo.dateText && <span className="polaroid__date">{photo.dateText}</span>}
              </span>
              {n > 1 && (
                <span className="photo-stack__hint" aria-hidden="true">
                  <span>
                    Tap for <br />
                    more
                  </span>
                </span>
              )}
            </span>
          </span>
        );
      })}
    </button>
  );
}
