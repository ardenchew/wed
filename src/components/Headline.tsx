import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

/* Home's headline: "We're getting married!" and the place and date under it. */

/** "We're getting" in engraved small caps over "married!" in script. */
export function HeadlineTitle() {
  return (
    <h2 className="hl__title">
      <span className="hl__caps">We’re getting</span>
      <span className="hl__script">married!</span>
    </h2>
  );
}

/**
 * A fine rule ending in a California poppy, an open cup, with a bud nodding beside it (pointing
 * right; `flip` for the left side).
 */
export function RulePoppy({ flip = false }: { flip?: boolean }) {
  return (
    <svg className={`hl-rule${flip ? ' hl-rule--flip' : ''}`} viewBox="0 0 74 20" aria-hidden="true" focusable="false">
      <path className="hl-rule__line" pathLength={1} d="M0 13H44" />
      {/* The stem rising a little to the flower, and the bud's from it. */}
      <path className="hl-rule__stem" pathLength={1} d="M44 13C51 13 56 12 60 8.5" />
      <path className="hl-rule__stem hl-rule__stem--bud" pathLength={1} d="M51 12.6C53.5 12.6 55 14 55.4 16.4" />
      <g transform="translate(55.6 17) rotate(160)">
        <path className="hl-rule__bud" d="M0 0C-1.6-.6-1.9-3.4 0-5.6 1.9-3.4 1.6-.6 0 0Z" />
        <path className="hl-rule__bud-tip" d="M0-5.6C-.6-4.8-.7-4.1-.5-3.6.1-4 .5-4.6 0-5.6Z" />
      </g>
      {/* The cup, opening up and outward: the back petal, then the two in front either side. */}
      <g transform="translate(60.4 8.2) rotate(38)">
        {/* Broad, fan-shaped petals with a soft notch at the rim: a shallow cup, wider than tall. */}
        <path
          className="hl-rule__petal hl-rule__petal--back"
          d="M0-.8C-5.2-2.2-6.6-7.6-3.4-9.4-1.8-8.6-.8-8.6 0-9.4.8-8.6 1.8-8.6 3.4-9.4 6.6-7.6 5.2-2.2 0-.8Z"
        />
        <path className="hl-rule__petal" d="M0 0C-5.6.2-9-3.8-7.6-7.8-6.2-8.4-4.8-7.6-4.2-8.2-1.8-5.8-.8-3 0 0Z" />
        <path className="hl-rule__petal" d="M0 0C5.6.2 9-3.8 7.6-7.8 6.2-8.4 4.8-7.6 4.2-8.2 1.8-5.8.8-3 0 0Z" />
        <path className="hl-rule__vein" d="M-.4-1C-2-3.4-3.6-5.2-5.6-6.6M.4-1C2-3.4 3.6-5.2 5.6-6.6" />
        <ellipse className="hl-rule__calyx" cx="0" cy=".5" rx="1.7" ry="1.05" />
      </g>
    </svg>
  );
}

/** The place and date in small caps between two poppy-ended rules. */
export function PoppyDateline({ className = '' }: { className?: string }) {
  return (
    <p className={`hl-dateline ${className}`.trim()}>
      <RulePoppy flip />
      <span className="hl-dateline__text">San Francisco · May 2027</span>
      <RulePoppy />
    </p>
  );
}

/** A curled corner flourish (top-left; the others are mirrored in CSS). */
function CornerCurl({ className }: { className: string }) {
  return (
    <svg className={`hl-frame__curl ${className}`} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path
        className="hl-frame__line"
        pathLength={1}
        d="M46 3H14C7.5 3 3 7.5 3 14V46M3 22C3 14 8 10 13 10 17.5 10 19 13.5 17.6 16 16.2 18.6 12.4 18 12.4 15.2"
      />
      <path className="hl-frame__line" pathLength={1} d="M22 3C26 7 31 7.4 34 6M3 30C7 33 7.4 38 6 41" />
      <circle className="hl-frame__dot" cx="39" cy="3" r="1.8" />
      <circle className="hl-frame__dot" cx="3" cy="39" r="1.8" />
    </svg>
  );
}

/** How fast the sides draw on from the corners, in curl units (1/48 of a curl) a second: about
 * the pace the corners themselves draw at. */
const SIDE_PACE = 80;
/** When the sides start, as the corners' lines come round. */
const SIDE_START = 1.25;
/** The spacing of the flick-and-dot repeats along the sides, in curl units. */
const SIDE_REPEAT = 40;

type Pt = [number, number];

/**
 * The frame's sides: the corners' line carried on from each curl to the middle of each side, with
 * the corners' little flicks and poppy dots repeating along it and, midway along the top and
 * bottom, two small curls meeting at a dot. Each corner draws its own quarter, starting where its
 * curl's line ends and running on toward the middles at the corners' pace, so the decoration
 * spreads out from the corners. Drawn at the frame's measured pixel size in the curls' units, so it
 * matches them at any width.
 */
function FrameSides() {
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<{ w: number; h: number; u: number } | null>(null);

  useLayoutEffect(() => {
    const frame = svgRef.current?.parentElement;
    if (!frame) return;
    const measure = () => {
      // A curl's width in the frame's own pixels (so a transform on the page doesn't skew it), /48.
      const curl = frame.querySelector('.hl-frame__curl');
      const frameBox = frame.getBoundingClientRect();
      const u = curl && frameBox.width ? (curl.getBoundingClientRect().width / frameBox.width) * frame.offsetWidth / 48 : 0.7;
      setSize({ w: frame.offsetWidth, h: frame.offsetHeight, u });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  if (!size) return <svg ref={svgRef} className="hl-frame__sides" aria-hidden="true" focusable="false" />;

  const { w, h, u } = size;
  const cx = w / 2 / u; // the middle of the top and bottom, in curl units
  const cy = h / 2 / u; // the middle of the sides
  const timing = (delay: number, duration: number): CSSProperties => ({
    animationDelay: `${delay.toFixed(2)}s`,
    animationDuration: `${duration.toFixed(2)}s`,
  });
  // When the pen, running on from the curl's line end (46 units in), reaches a point d units in.
  const at = (d: number) => SIDE_START + (d - 46) / SIDE_PACE;
  // Flick-and-dot repeats from the corner to the middle, leaving room for what's there.
  const repeats = (half: number, room: number) =>
    Array.from({ length: Math.max(0, Math.floor((half - room - 69) / SIDE_REPEAT) + 1) }, (_, k) => 52 + k * SIDE_REPEAT);
  const topRepeats = repeats(cx, 18);
  const sideRepeats = repeats(cy, 6);
  const midCurls = cx - 46 > 40;

  const parts: ReactNode[] = [];
  for (const [fx, fy] of [
    [false, false],
    [true, false],
    [false, true],
    [true, true],
  ] as const) {
    // A point in the top-left quarter's units, mirrored to this corner, in pixels.
    const P = ([x, y]: Pt) =>
      `${((fx ? w / u - x : x) * u).toFixed(2)} ${((fy ? h / u - y : y) * u).toFixed(2)}`;
    const path = (start: Pt, ...curves: Pt[][]) => `M${P(start)}` + curves.map((c) => `C${c.map(P).join(' ')}`).join('');
    const key = `${fx ? 'r' : 'l'}${fy ? 'b' : 't'}`;
    const line = (id: string, d: string, timed: CSSProperties) => (
      <path key={`${key}${id}`} className="hl-frame__line" pathLength={1} d={d} style={{ strokeWidth: 1.1 * u, ...timed }} />
    );
    const dot = (id: string, c: Pt, delay: number) => {
      const [x, y] = P(c).split(' ');
      return (
        <circle key={`${key}${id}`} className="hl-frame__dot" cx={x} cy={y} r={1.3 * u} style={timing(delay, 0.5)} />
      );
    };

    // Along the top (or bottom) to its middle, and down (or up) the side to its middle.
    parts.push(line('top', `M${P([46, 3])}L${P([cx, 3])}`, timing(at(46), (cx - 46) / SIDE_PACE)));
    parts.push(line('side', `M${P([3, 46])}L${P([3, cy])}`, timing(at(46), (cy - 46) / SIDE_PACE)));
    // The corners' flick, just inside the line, then a dot on it; across the top and down the side.
    for (const x0 of topRepeats) {
      parts.push(line(`tf${x0}`, path([x0, 3], [[x0 + 4, 7], [x0 + 9, 7.4], [x0 + 12, 6]]), timing(at(x0), 0.35)));
      parts.push(dot(`td${x0}`, [x0 + 17, 3], at(x0 + 17)));
    }
    for (const y0 of sideRepeats) {
      parts.push(line(`sf${y0}`, path([3, y0], [[7, y0 + 4], [7.4, y0 + 9], [6, y0 + 12]]), timing(at(y0), 0.35)));
      parts.push(dot(`sd${y0}`, [3, y0 + 17], at(y0 + 17)));
    }
    // Midway along the top and bottom: a small curl from each side, like the corners' own, winding in
    // either side of a dot once the pen gets there.
    if (midCurls) {
      const k = 0.75;
      const c = ([x, y]: Pt): Pt => [cx - 2 - (22 - x) * k, 3 + (y - 3) * k];
      parts.push(
        line(
          'mid',
          path(c([22, 3]), [c([14, 3]), c([10, 8]), c([10, 13])], [c([10, 17.5]), c([13.5, 19]), c([16, 17.6])], [c([18.6, 16.2]), c([18, 12.4]), c([15.2, 12.4])]),
          timing(at(cx - 2), 0.9),
        ),
      );
      if (!fx) parts.push(dot('mdot', [cx, 3], at(cx)));
    }
    if (!fx) parts.push(dot('sdot', [3, cy], at(cy)));
  }

  return (
    <svg ref={svgRef} className="hl-frame__sides" viewBox={`0 0 ${w} ${h}`} aria-hidden="true" focusable="false">
      {parts}
    </svg>
  );
}

export type HeadlineFrameStyle = 'arch' | 'corners' | 'oval';

/**
 * A light frame round the headline and dateline, in fine sage lines that draw themselves in on
 * load (static with reduced motion) and keep their weight as the frame scales with the text.
 * - corners (Home's): four curled corner flourishes with poppy-orange dots, their line, flicks
 *   and dots carried on round all four sides (FrameSides);
 * - arch: an arched cartouche with a stitched inner line;
 * - oval: a long oval with a stitched inner line and a small heart knot at the top.
 */
export function HeadlineFrame({ variant = 'corners', children }: { variant?: HeadlineFrameStyle; children: ReactNode }) {
  return (
    <div className={`hl-frame hl-frame--${variant}`}>
      {variant === 'arch' && (
        <>
          <svg className="hl-frame__shape" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <path className="hl-frame__line" pathLength={1} d="M1 99V34C1 14 22 1 50 1S99 14 99 34V99Z" />
            <path className="hl-frame__stitch" d="M4 96V35C4 17 24 5 50 5S96 17 96 35V96Z" />
          </svg>
        </>
      )}
      {variant === 'corners' && (
        <>
          <FrameSides />
          <CornerCurl className="hl-frame__curl--tl" />
          <CornerCurl className="hl-frame__curl--tr" />
          <CornerCurl className="hl-frame__curl--bl" />
          <CornerCurl className="hl-frame__curl--br" />
        </>
      )}
      {variant === 'oval' && (
        <>
          <svg className="hl-frame__shape" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <path className="hl-frame__line" pathLength={1} d="M50 1C78 1 99 22 99 50S78 99 50 99 1 78 1 50 22 1 50 1Z" />
            <path className="hl-frame__stitch" d="M50 5C75 5 95 25 95 50S75 95 50 95 5 75 5 50 25 5 50 5Z" />
          </svg>
          <svg className="hl-frame__knot" viewBox="0 0 24 16" aria-hidden="true" focusable="false">
            <path className="hl-frame__heart" d="M12 14.5C6 10.5 3.5 7.6 3.5 4.9 3.5 2.8 5.1 1.5 7 1.5 9 1.5 10.6 2.8 12 4.6 13.4 2.8 15 1.5 17 1.5 18.9 1.5 20.5 2.8 20.5 4.9 20.5 7.6 18 10.5 12 14.5Z" />
          </svg>
        </>
      )}
      {children}
    </div>
  );
}
