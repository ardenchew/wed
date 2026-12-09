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
