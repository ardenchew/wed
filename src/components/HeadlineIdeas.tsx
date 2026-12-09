import { useId } from 'react';

/**
 * Three ideas for Home's headline and its place-and-date line, in the envelope's stationery voice
 * (sage ink on ivory, engraved small caps and script) rather than red type on a blue ribbon. Mock
 * page only for now.
 */

/** "We're getting" in engraved small caps over "married!" in script. Shared by all three. */
function Title() {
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
      <Title />
      <p className="hl-ribbon">
        <span className="hl-ribbon__text">San Francisco · May 2027</span>
      </p>
    </header>
  );
}

/** A short rule ending in a sprig of olive, like the one on the letter (pointing right). */
function RuleSprig({ flip = false }: { flip?: boolean }) {
  const leaves = [
    { x: 47, y: 6, r: -38 },
    { x: 51, y: 6, r: 36 },
    { x: 55, y: 5.6, r: -32 },
    { x: 58.5, y: 5.5, r: 30 },
  ];
  return (
    <svg className={`hl-rule${flip ? ' hl-rule--flip' : ''}`} viewBox="0 0 66 12" aria-hidden="true" focusable="false">
      <path className="hl-rule__line" d="M0 6H44" />
      <path className="hl-rule__stem" d="M44 6C50 6 56 5.4 63 4.6" />
      {leaves.map(({ x, y, r }) => (
        <ellipse key={x} className="hl-rule__leaf" cx={x} cy={y} rx={3.4} ry={1.25} transform={`rotate(${r} ${x - 2.6} ${y})`} />
      ))}
      <ellipse className="hl-rule__leaf" cx={64} cy={4.4} rx={2.6} ry={1.05} transform="rotate(-8 64 4.4)" />
    </svg>
  );
}

/** B: a letterpress invitation: no ribbon, the place and date in small caps between sprigged rules. */
export function HeadlineLetterpress() {
  return (
    <header className="hl hl--letterpress">
      <Title />
      <p className="hl-dateline">
        <RuleSprig flip />
        <span>San Francisco · May 2027</span>
        <RuleSprig />
      </p>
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
      <Title />
    </header>
  );
}
