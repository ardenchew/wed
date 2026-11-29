import { useEffect, useId, useState, type CSSProperties, type ReactNode } from 'react';
import { resolveAsset } from '../utils/asset';
import { stampPieces, type StampPiece } from '../utils/stampPieces';

interface Shape {
  viewBox: string;
  pieces: StampPiece[];
}

/** How long each snake is, and how fast they all move, in the logo's units (it is 164 wide). */
const SNAKE_LENGTH = 46;
const SNAKE_SPEED = 95; // units per second
/**
 * A snake runs along one edge of its line (half of it falls outside and is clipped off), so twice
 * the line's width would fill it edge to edge. Bars in the characters sit closer together than
 * that, so it stays a little narrower and leaves a fine white edge rather than eating the next bar.
 */
const SNAKE_WIDTH = 1.5;

/** The logo's pieces, read from the same file the <img> shows (already in the browser cache). */
let cached: Promise<Shape | null> | null = null;
function loadShape() {
  cached ??= fetch(resolveAsset('logo.svg'))
    .then((response) => (response.ok ? response.text() : Promise.reject(new Error('logo'))))
    .then((text) => {
      const svg = new DOMParser().parseFromString(text, 'image/svg+xml').querySelector('svg');
      const paths = [...(svg?.querySelectorAll('path') ?? [])]
        .map((path) => path.getAttribute('d') ?? '')
        .filter(Boolean);
      if (!svg || !paths.length) return null;
      return { viewBox: svg.getAttribute('viewBox') ?? '0 0 164 166', pieces: stampPieces(paths) };
    })
    .catch(() => null);
  return cached;
}

/**
 * The stamp drawn inline, with a black snake running round each of its pieces (the frame and the
 * characters' strokes). Each snake is clipped to its own piece, so it fills the white line it is
 * in without spilling into the next one. Until the outlines arrive it is the plain white stamp.
 */
export function SnakeStamp({ fallback }: { fallback: ReactNode }) {
  const [shape, setShape] = useState<Shape | null>(null);
  const id = useId();

  useEffect(() => {
    let cancelled = false;
    loadShape().then((loaded) => !cancelled && setShape(loaded));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!shape) return <>{fallback}</>;

  return (
    <svg className="fresh-load-splash__snake" viewBox={shape.viewBox} aria-hidden>
      <defs>
        {shape.pieces.map((piece, index) => (
          <clipPath key={piece.d} id={`${id}-${index}`}>
            <path d={piece.d} />
          </clipPath>
        ))}
      </defs>
      {shape.pieces.map((piece, index) => {
        const seconds = piece.length / SNAKE_SPEED;
        const style = {
          '--snake-lap': piece.length,
          '--snake-seconds': `${seconds}s`,
          // Spread the snakes round their pieces rather than starting them all together.
          '--snake-start': `${((index * 0.37) % 1) * seconds}s`,
          strokeWidth: piece.lineWidth * SNAKE_WIDTH,
          strokeDasharray: `${SNAKE_LENGTH} ${piece.length - SNAKE_LENGTH}`,
        } as CSSProperties;
        return (
          <g key={piece.d} clipPath={`url(#${id}-${index})`}>
            <path d={piece.d} fill="#fff" />
            <path
              d={piece.outline}
              pathLength={piece.length}
              className="fresh-load-splash__snake-trail"
              style={style}
            />
          </g>
        );
      })}
    </svg>
  );
}
