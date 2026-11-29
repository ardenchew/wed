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
 * How far each snake grows per filter step, in the logo's units. It must stay under the narrowest
 * gap between lines (about 3) so a snake can't jump into the next line, and come to at least a
 * device pixel at the stamp's on-screen size, or browsers round the step down to nothing.
 */
const GROW_STEP = 2;
/** The width of the green line each snake starts from (half of it lies outside and is clipped). */
const SEED_WIDTH = 3;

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
 * characters' strokes), filling the full width of the line it is in. Until the outlines arrive it
 * is the plain white stamp.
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
          <g key={piece.d}>
            <clipPath id={`${id}-clip-${index}`}>
              <path d={piece.d} />
            </clipPath>
            <GrowFilter
              id={`${id}-grow-${index}`}
              // The seed already covers SEED_WIDTH / 2 of the line; grow across the rest.
              steps={Math.ceil((piece.lineWidth * 1.05 - SEED_WIDTH / 2) / GROW_STEP)}
            />
          </g>
        ))}
      </defs>
      {shape.pieces.map((piece) => (
        <path key={piece.d} d={piece.d} fill="#fff" />
      ))}
      {shape.pieces.map((piece, index) => {
        const seconds = piece.length / SNAKE_SPEED;
        const style = {
          '--snake-lap': piece.length,
          '--snake-seconds': `${seconds}s`,
          // Spread the snakes round their pieces rather than starting them all together.
          '--snake-start': `${((index * 0.37) % 1) * seconds}s`,
          strokeWidth: SEED_WIDTH,
          strokeDasharray: `${SNAKE_LENGTH} ${piece.length - SNAKE_LENGTH}`,
        } as CSSProperties;
        return (
          <g key={piece.d} filter={`url(#${id}-grow-${index})`}>
            <path d={piece.d} fill="#f00" />
            <path
              d={piece.outline}
              pathLength={piece.length}
              clipPath={`url(#${id}-clip-${index})`}
              className="fresh-load-splash__snake-trail"
              style={style}
            />
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Turns one piece's snake (green, drawn over the piece in red) into a black snake as wide as the
 * piece's line: it grows the green a step at a time, keeping only what is still inside the piece
 * after each step. Steps are shorter than the gaps between lines, so the snake fills its own line
 * edge to edge but can't jump into the next one.
 */
function GrowFilter({ id, steps }: { id: string; steps: number }) {
  return (
    <filter
      id={id}
      filterUnits="userSpaceOnUse"
      x="-4"
      y="-4"
      width="172"
      height="174"
      colorInterpolationFilters="sRGB"
    >
      {/*
        The seed is wherever green beats red. (Wide-gamut screens convert colours before the filter
        runs, so the red picks up some green and a plain green channel would leak.)
      */}
      <feColorMatrix
        in="SourceGraphic"
        type="matrix"
        values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -3 3 0 0 0"
        result="grow-0"
      />
      {Array.from({ length: steps }, (_, step) => [
        <feMorphology
          key={`dilate-${step}`}
          in={`grow-${step}`}
          operator="dilate"
          radius={GROW_STEP}
          result={`dilated-${step}`}
        />,
        <feComposite
          key={`keep-${step}`}
          in={`dilated-${step}`}
          in2="SourceAlpha"
          operator="in"
          result={`grow-${step + 1}`}
        />,
      ])}
      <feFlood floodColor="#000" />
      <feComposite in2={`grow-${steps}`} operator="in" />
    </filter>
  );
}
