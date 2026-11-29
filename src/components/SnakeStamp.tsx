import { useEffect, useId, useState } from 'react';
import { resolveAsset } from '../utils/asset';

interface Shape {
  viewBox: string;
  paths: string[];
}

/** The logo's outlines, read from the same file the <img> shows (already in the browser cache). */
let cached: Promise<Shape | null> | null = null;
function loadShape() {
  cached ??= fetch(resolveAsset('logo.svg'))
    .then((response) => (response.ok ? response.text() : Promise.reject(new Error('logo'))))
    .then((text) => {
      const svg = new DOMParser().parseFromString(text, 'image/svg+xml').querySelector('svg');
      const paths = [...(svg?.querySelectorAll('path') ?? [])]
        .map((path) => path.getAttribute('d') ?? '')
        .filter(Boolean);
      return svg && paths.length
        ? { viewBox: svg.getAttribute('viewBox') ?? '0 0 164 166', paths }
        : null;
    })
    .catch(() => null);
  return cached;
}

/**
 * The stamp drawn inline, with a black dash crawling along every outline. It is clipped to the
 * stamp's own lines, so it reads as black running through the white strokes like a snake. Until the
 * outlines arrive it is the plain white stamp.
 */
export function SnakeStamp({ fallback }: { fallback: React.ReactNode }) {
  const [shape, setShape] = useState<Shape | null>(null);
  const clipId = useId();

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
        <clipPath id={clipId}>
          {shape.paths.map((d) => (
            <path key={d} d={d} />
          ))}
        </clipPath>
      </defs>
      {shape.paths.map((d) => (
        <path key={d} d={d} fill="#fff" />
      ))}
      <g clipPath={`url(#${clipId})`}>
        {shape.paths.map((d, index) => (
          <path
            key={d}
            d={d}
            pathLength={100}
            className="fresh-load-splash__snake-trail"
            style={{ '--snake-index': index } as React.CSSProperties}
          />
        ))}
      </g>
    </svg>
  );
}
