import { useId, type ReactNode } from 'react';

/**
 * A line of text between the two towers of a little Golden Gate Bridge: the bridge divider Home
 * used to have (BridgeDivider, in git history) split down the middle, with the text where its
 * main span was. Each side is one tower with its side cable coming down to the deck, and the deck
 * running on outward as the rule, fading out; the left side is the right one mirrored. The text
 * sits level with the deck.
 *
 * Drawn in the same 90-high units as the old divider, in the CSS colours `--bridge` and
 * `--bridge-pier`. On narrow screens each side gives up rule (the far end is cropped), never tower.
 */

const DECK_Y = 70;
const TOWER = 400;
const TOWER_TOP = 10;
const CABLE_TOP = TOWER_TOP + 5;
/** Where the side cable comes down to the deck, and where the deck tapers into the rule. */
const ANCHOR = 488;
const TAPER = 14;
/** The rule runs out to here, fading. */
const RULE_END = 700;
/** The drawing's box: from just left of the tower's pier to the end of the rule. */
const VIEW_FROM = TOWER - 13;
const BRIDGE_VIEW = { width: RULE_END - VIEW_FROM, height: 90, deckY: DECK_Y };

type Point = [number, number];
type Curve = [Point, Point, Point];

const SIDE: Curve = [
  [TOWER, CABLE_TOP],
  [(TOWER + ANCHOR) / 2, DECK_Y - 6],
  [ANCHOR, DECK_Y - 3],
];

const at = ([p0, c, p2]: Curve, t: number): Point => [
  (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t ** 2 * p2[0],
  (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t ** 2 * p2[1],
];

const pathOf = ([p0, c, p2]: Curve) => `M${p0[0]} ${p0[1]}Q${c[0]} ${c[1]} ${p2[0]} ${p2[1]}`;

/** Hangers from the side cable down to the deck, evenly spaced, skipping the ends. */
const HANGERS = Array.from({ length: 4 }, (_, i) => at(SIDE, (i + 1) / 5)).filter(([, y]) => y < DECK_Y - 6);

/** The deck's truss, as a zigzag between its two edges. */
const TRUSS = (() => {
  const points: string[] = [];
  for (let x = TOWER + 6, up = true; x <= ANCHOR; x += 8, up = !up) {
    points.push(`${x} ${up ? DECK_Y - 3 : DECK_Y + 3}`);
  }
  return `M${points.join('L')}`;
})();

function Tower() {
  const x = TOWER;
  return (
    <g>
      {/* Legs, with the portal struts between them making the stacked openings. */}
      {[x - 8, x + 3].map((left) => (
        <rect key={left} x={left} y={TOWER_TOP} width="5" height={DECK_Y + 14 - TOWER_TOP} rx="1" fill="var(--bridge)" />
      ))}
      {[TOWER_TOP, 24, 38, 52].map((y) => (
        <rect key={y} x={x - 9} y={y} width="18" height={y === TOWER_TOP ? 5 : 4} rx="1.2" fill="var(--bridge)" />
      ))}
      {/* Cross-bracing below the deck, and the pier it stands on. */}
      <path
        d={`M${x - 4} ${DECK_Y + 4}L${x + 4} ${DECK_Y + 13}M${x + 4} ${DECK_Y + 4}L${x - 4} ${DECK_Y + 13}`}
        stroke="var(--bridge)"
        strokeWidth="1.6"
      />
      <rect x={x - 11} y={DECK_Y + 14} width="22" height="5" rx="1.5" fill="var(--bridge-pier)" />
    </g>
  );
}

/** One side: the tower nearest the text, its side cable, and the deck running out as the rule. */
function Half({ side }: { side: 'left' | 'right' }) {
  const fade = `${useId()}-fade`;
  return (
    <svg
      className={`bridge-dateline__half bridge-dateline__half--${side}`}
      viewBox={`${VIEW_FROM} 0 ${BRIDGE_VIEW.width} ${BRIDGE_VIEW.height}`}
      preserveAspectRatio="xMinYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={fade} gradientUnits="userSpaceOnUse" x1={ANCHOR} y1="0" x2={RULE_END} y2="0">
          <stop offset="0" stopColor="var(--bridge)" />
          <stop offset="1" stopColor="var(--bridge)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* The deck carried on as the rule. */}
      <rect x={ANCHOR} y={DECK_Y - 0.7} width={RULE_END - ANCHOR} height="1.4" fill={`url(#${fade})`} />
      <g stroke="var(--bridge)" strokeLinecap="round" fill="none">
        {HANGERS.map(([x, y]) => (
          <path key={x.toFixed(1)} d={`M${x.toFixed(1)} ${y.toFixed(1)}V${DECK_Y - 3}`} strokeWidth="1.6" />
        ))}
        <path d={pathOf(SIDE)} strokeWidth="3.4" />
      </g>
      {/* The deck from the tower to the anchorage: a band with its truss, tapering into the rule. */}
      <path
        d={`M${TOWER} ${DECK_Y - 3}H${ANCHOR}L${ANCHOR + TAPER} ${DECK_Y}L${ANCHOR} ${DECK_Y + 3}H${TOWER}Z`}
        fill="var(--bridge)"
        fillOpacity="0.18"
        stroke="var(--bridge)"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d={TRUSS} stroke="var(--bridge)" strokeWidth="0.9" fill="none" strokeLinejoin="round" />
      <Tower />
    </svg>
  );
}

export function BridgeDateline({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <p className={`bridge-dateline ${className}`.trim()}>
      <Half side="left" />
      <span className="bridge-dateline__text">{children}</span>
      <Half side="right" />
    </p>
  );
}
