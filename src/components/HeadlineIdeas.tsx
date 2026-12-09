import { useId } from 'react';

/**
 * Three ideas for Home's headline and its place-and-date line, in the envelope's stationery voice
 * (sage ink on ivory, engraved small caps and script) rather than red type on a blue ribbon. Mock
 * page only for now.
 */

/** "We're getting" in engraved small caps over "married!" in script. Shared by all three, and Home's. */
export function HeadlineTitle() {
  return (
    <h2 className="hl__title">
      <span className="hl__caps">We’re getting</span>
      <span className="hl__script">married!</span>
    </h2>
  );
}

/** A: the ribbon kept, in sage satin with ivory capitals. */
export function HeadlineRibbon() {
  return (
    <header className="hl hl--ribbon">
      <HeadlineTitle />
      <p className="hl-ribbon">
        <span className="hl-ribbon__text">San Francisco · May 2027</span>
      </p>
    </header>
  );
}

/**
 * A fine rule ending in a California poppy, an open cup, with a bud nodding beside it (pointing
 * right; `flip` for the left side).
 */
function RulePoppy({ flip = false }: { flip?: boolean }) {
  return (
    <svg className={`hl-rule${flip ? ' hl-rule--flip' : ''}`} viewBox="0 0 74 20" aria-hidden="true" focusable="false">
      <path className="hl-rule__line" d="M0 13H44" />
      {/* The stem rising a little to the flower, and the bud's from it. */}
      <path className="hl-rule__stem" d="M44 13C51 13 56 12 60 8.5" />
      <path className="hl-rule__stem" d="M51 12.6C53.5 12.6 55 14 55.4 16.4" />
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

/** The place and date in small caps between two poppy-ended rules. On Home, and idea B. */
export function PoppyDateline({ className = '' }: { className?: string }) {
  return (
    <p className={`hl-dateline ${className}`.trim()}>
      <RulePoppy flip />
      <span className="hl-dateline__text">San Francisco · May 2027</span>
      <RulePoppy />
    </p>
  );
}

/**
 * B (chosen, now on Home): a letterpress invitation: no ribbon, the place and date in small caps
 * between two fine rules, each ending in a California poppy.
 */
export function HeadlineLetterpress() {
  return (
    <header className="hl hl--letterpress">
      <HeadlineTitle />
      <PoppyDateline />
    </header>
  );
}

/**
 * C: a postmark: a circular date stamp (the city round the edge, the month and year in the middle)
 * with wavy cancellation lines, inked over the sealed envelope's corner, as if it came in the post.
 */
export function Postmark() {
  const id = useId();
  const ring = `${id}-ring`;
  return (
    <svg className="hl-postmark" viewBox="0 0 230 96" aria-label="San Francisco, May 2027" role="img">
      <defs>
        {/* Round the stamp clockwise from the bottom, so the lettering centred on it sits over the top. */}
        <path id={ring} d="M48 83a35 35 0 1 1 0 -70a35 35 0 1 1 0 70" />
        {/* Uneven ink: thinner in places, as a rubber stamp leaves it. */}
        <filter id={`${id}-ink`} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="noise" />
          <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 1.7" result="speckle" />
          <feComposite in="SourceGraphic" in2="speckle" operator="in" />
        </filter>
      </defs>
      <g filter={`url(#${id}-ink)`}>
        <circle className="hl-postmark__ring" cx={48} cy={48} r={43} />
        <circle className="hl-postmark__ring hl-postmark__ring--inner" cx={48} cy={48} r={27} />
        <text className="hl-postmark__round">
          <textPath href={`#${ring}`} startOffset="50%" textAnchor="middle">
            SAN FRANCISCO · CA
          </textPath>
        </text>
        <text className="hl-postmark__month" x={48} y={46} textAnchor="middle">
          MAY
        </text>
        <text className="hl-postmark__year" x={48} y={60} textAnchor="middle">
          2027
        </text>
        {[28, 39, 50, 61, 72].map((y, i) => (
          <path
            key={y}
            className="hl-postmark__wave"
            d={`M${98 + (i % 2) * 4} ${y}c8-6 16-6 24 0s16 6 24 0 16-6 24 0 16 6 24 0 16-6 24 0`}
          />
        ))}
      </g>
    </svg>
  );
}

/** C's headline: the same title, no ribbon (the postmark, on the envelope, carries the place and date). */
export function HeadlinePostmark() {
  return (
    <header className="hl hl--postmark">
      <HeadlineTitle />
    </header>
  );
}
