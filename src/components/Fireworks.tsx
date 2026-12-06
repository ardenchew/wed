import type { CSSProperties } from 'react';

/** Rays of a burst: every other one longer, with a spark beyond its tip. */
const RAYS = Array.from({ length: 12 }, (_, i) => {
  const angle = (i / 12) * Math.PI * 2;
  const long = i % 2 === 0;
  const point = (r: number) => ({ x: Math.cos(angle) * r, y: Math.sin(angle) * r });
  return { from: point(long ? 13 : 16), to: point(long ? 34 : 27), spark: long ? point(42) : null };
});

interface FireworkBurstProps {
  className?: string;
  style?: CSSProperties;
}

/**
 * A firework drawn in thin strokes, in `currentColor`. Decoration only: the CSS sets its size,
 * place and colour, and makes it burst now and then.
 */
export function FireworkBurst({ className, style }: FireworkBurstProps) {
  return (
    <svg className={className} style={style} viewBox="-50 -50 100 100" aria-hidden="true" focusable="false">
      {RAYS.map(({ from, to, spark }, i) => (
        <g key={i}>
          <line
            x1={from.x.toFixed(2)}
            y1={from.y.toFixed(2)}
            x2={to.x.toFixed(2)}
            y2={to.y.toFixed(2)}
            stroke="currentColor"
            strokeWidth={i % 2 === 0 ? 2.6 : 2}
            strokeLinecap="round"
          />
          {spark && <circle cx={spark.x.toFixed(2)} cy={spark.y.toFixed(2)} r="2.4" fill="currentColor" />}
        </g>
      ))}
      <circle r="3.2" fill="currentColor" />
    </svg>
  );
}

/** A four-pointed sparkle in `currentColor`. */
export function Sparkle({ className, style }: FireworkBurstProps) {
  return (
    <svg className={className} style={style} viewBox="-10 -10 20 20" aria-hidden="true" focusable="false">
      <path
        d="M0 -10 C1 -3 3 -1 10 0 C3 1 1 3 0 10 C-1 3 -3 1 -10 0 C-3 -1 -1 -3 0 -10 Z"
        fill="currentColor"
      />
    </svg>
  );
}
