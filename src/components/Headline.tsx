import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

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
function RulePoppy({ flip = false }: { flip?: boolean }) {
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

/** A corner's curl, flicks and dots (top-left; the others are mirrored in CSS). The border line
 * itself is FrameBorder's. */
function CornerCurl({ className }: { className: string }) {
  return (
    <svg className={`hl-frame__curl ${className}`} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path
        className="hl-frame__line"
        pathLength={1}
        d="M3 22C3 14 8 10 13 10 17.5 10 19 13.5 17.6 16 16.2 18.6 12.4 18 12.4 15.2"
      />
      <path className="hl-frame__line" pathLength={1} d="M22 3C26 7 31 7.4 34 6M3 30C7 33 7.4 38 6 41" />
      <circle className="hl-frame__dot" cx="39" cy="3" r="1.3" />
      <circle className="hl-frame__dot" cx="3" cy="39" r="1.3" />
    </svg>
  );
}

/**
 * The border line of the corners frame, in the curls' own drawing: four pen strokes, one per
 * corner, each starting midway along the top or bottom edge, running out to its corner, round the
 * curl's rounded turn and on down (or up) the side to meet the next. Drawn in the frame's real
 * pixel size, so the corners keep the curls' exact proportions at any width.
 */
function FrameBorder() {
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<{ w: number; h: number; u: number } | null>(null);

  useLayoutEffect(() => {
    const el = svgRef.current?.parentElement;
    if (!el) return;
    const measure = () => {
      const curl = el.querySelector('.hl-frame__curl');
      // One unit of a curl's 48-unit drawing, in pixels.
      const u = curl ? curl.getBoundingClientRect().width / 48 : 0.7;
      setSize({ w: el.offsetWidth, h: el.offsetHeight, u });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (!size) return <svg ref={svgRef} className="hl-frame__border" aria-hidden="true" focusable="false" />;
  const { w, h, u } = size;
  // The top-left quarter in the curl's units (line 3 in from the edge, a turn of radius 11),
  // mirrored to the other corners.
  const quarter = (flipX: boolean, flipY: boolean) => {
    const x = (v: number) => (flipX ? w - v : v).toFixed(2);
    const y = (v: number) => (flipY ? h - v : v).toFixed(2);
    return (
      `M${x(w / 2)} ${y(3 * u)}H${x(14 * u)}` +
      `C${x(7.5 * u)} ${y(3 * u)} ${x(3 * u)} ${y(7.5 * u)} ${x(3 * u)} ${y(14 * u)}` +
      `V${y(h / 2)}`
    );
  };
  return (
    <svg ref={svgRef} className="hl-frame__border" viewBox={`0 0 ${w} ${h}`} aria-hidden="true" focusable="false">
      {[
        [false, false],
        [true, false],
        [false, true],
        [true, true],
      ].map(([fx, fy]) => (
        <path
          key={`${fx}${fy}`}
          className="hl-frame__line"
          pathLength={1}
          style={{ strokeWidth: 1.1 * u }}
          d={quarter(fx, fy)}
        />
      ))}
    </svg>
  );
}

export type HeadlineFrameStyle = 'arch' | 'corners' | 'oval';

/**
 * A light frame round the headline and dateline, in fine sage lines that draw themselves in on
 * load (static with reduced motion) and keep their weight as the frame scales with the text.
 * - corners (Home's): a full border drawn in the curls' line, curling in at each corner, with
 *   poppy-orange dots;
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
          <FrameBorder />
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
