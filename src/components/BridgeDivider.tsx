/**
 * Home's divider: a cartoon Golden Gate Bridge whose deck runs on past both ends as the rule,
 * fading out. The main cable hangs between the towers; the side cables come down from the tower
 * tops to meet the deck where it leaves the bridge, so no wire stops in mid-air. The bridge is
 * drawn 600×90 in the middle of a rule three times as long, in the CSS colours `--bridge` and
 * `--bridge-pier`.
 *
 * The rule is a CSS gradient behind the drawing rather than an SVG stroke: a hairline stroke
 * (non-scaling) with a gradient is mispainted by Safari, which lays the gradient out in screen
 * pixels, so on iPads the rule ran at full strength to its right end and stopped short.
 */

/** The rule runs this far either side of the bridge's 0–600 box. */
const RULE_FROM = -300;
const RULE_TO = 900;
const RULE_LENGTH = RULE_TO - RULE_FROM;

const DECK_Y = 70;
const TOWERS = [200, 400];
const TOWER_TOP = 10;
/** Where the side cables come down to the deck. */
const ANCHORS = [112, 488];

type Point = [number, number];
type Curve = [Point, Point, Point];

/** A quadratic curve whose control point sits midway in x, so x moves evenly along it. */
const cable = (from: Point, to: Point, controlY: number): Curve => [
  from,
  [(from[0] + to[0]) / 2, controlY],
  to,
];

const at = ([p0, c, p2]: Curve, t: number): Point => [
  (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t ** 2 * p2[0],
  (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t ** 2 * p2[1],
];

const pathOf = ([p0, c, p2]: Curve) =>
  `M${p0[0]} ${p0[1]} Q${c[0]} ${c[1]} ${p2[0]} ${p2[1]}`;

const CABLE_TOP = TOWER_TOP + 5;
const MAIN = cable([TOWERS[0], CABLE_TOP], [TOWERS[1], CABLE_TOP], 104);
const SIDES = [
  cable([TOWERS[0], CABLE_TOP], [ANCHORS[0], DECK_Y - 3], DECK_Y - 6),
  cable([TOWERS[1], CABLE_TOP], [ANCHORS[1], DECK_Y - 3], DECK_Y - 6),
];

/** Hangers from a cable down to the deck, evenly spaced, skipping the ends. */
const hangers = (curve: Curve, count: number) =>
  Array.from({ length: count }, (_, i) =>
    at(curve, (i + 1) / (count + 1)),
  ).filter(([, y]) => y < DECK_Y - 6);

const HANGERS = [
  ...hangers(MAIN, 11),
  ...hangers(SIDES[0], 4),
  ...hangers(SIDES[1], 4),
];

/** The deck's truss, as a zigzag between its two edges. */
const TRUSS = (() => {
  const points: string[] = [];
  for (let x = ANCHORS[0], up = true; x <= ANCHORS[1]; x += 8, up = !up) {
    points.push(`${x} ${up ? DECK_Y - 3 : DECK_Y + 3}`);
  }
  return `M${points.join(" L")}`;
})();

function Tower({ x }: { x: number }) {
  const legs = [x - 8, x + 3];
  return (
    <g>
      {/* Legs, with the portal struts between them making the stacked openings. */}
      {legs.map((left) => (
        <rect
          key={left}
          x={left}
          y={TOWER_TOP}
          width="5"
          height={DECK_Y + 14 - TOWER_TOP}
          rx="1"
          fill="var(--bridge)"
        />
      ))}
      {[TOWER_TOP, 24, 38, 52].map((y) => (
        <rect
          key={y}
          x={x - 9}
          y={y}
          width="18"
          height={y === TOWER_TOP ? 5 : 4}
          rx="1.2"
          fill="var(--bridge)"
        />
      ))}
      {/* Cross-bracing below the deck, and the pier it stands on. */}
      <path
        d={`M${x - 4} ${DECK_Y + 4} L${x + 4} ${DECK_Y + 13} M${x + 4} ${DECK_Y + 4} L${x - 4} ${DECK_Y + 13}`}
        stroke="var(--bridge)"
        strokeWidth="1.6"
      />
      <rect
        x={x - 11}
        y={DECK_Y + 14}
        width="22"
        height="5"
        rx="1.5"
        fill="var(--bridge-pier)"
      />
    </g>
  );
}

/** The rule: full strength along the bridge, fading out towards both ends, level with the deck. */
const pct = (x: number) =>
  `${(((x - RULE_FROM) / RULE_LENGTH) * 100).toFixed(2)}%`;
const RULE_STYLE = {
  position: "absolute",
  left: 0,
  right: 0,
  top: `${((DECK_Y / 90) * 100).toFixed(2)}%`,
  height: 1,
  marginTop: -0.5,
  background: `linear-gradient(to right, transparent, var(--bridge) ${pct(ANCHORS[0])}, var(--bridge) ${pct(ANCHORS[1])}, transparent)`,
} as const;

export function BridgeDivider({ className }: { className?: string }) {
  return (
    <span className={className} aria-hidden="true">
      {/* The deck carried on as the divider either side. */}
      <span style={RULE_STYLE} />
      <svg
        viewBox={`${RULE_FROM} 0 ${RULE_LENGTH} 90`}
        focusable="false"
        style={{
          position: "relative",
          display: "block",
          width: "100%",
          height: "100%",
          overflow: "visible",
        }}
      >
        <g stroke="var(--bridge)" strokeLinecap="round" fill="none">
          {HANGERS.map(([x, y]) => (
            <path
              key={`${x.toFixed(1)}`}
              d={`M${x.toFixed(1)} ${y.toFixed(1)} V${DECK_Y - 3}`}
              strokeWidth="1.6"
            />
          ))}
          <path d={pathOf(MAIN)} strokeWidth="3.4" />
          {SIDES.map((side) => (
            <path key={side[2][0]} d={pathOf(side)} strokeWidth="3.4" />
          ))}
        </g>

        {/* The deck between the anchorages: a band with its truss, tapering into the rule at each end. */}
        <path
          d={`M${ANCHORS[0] - 14} ${DECK_Y} L${ANCHORS[0]} ${DECK_Y - 3} H${ANCHORS[1]} L${ANCHORS[1] + 14} ${DECK_Y} L${ANCHORS[1]} ${DECK_Y + 3} H${ANCHORS[0]} Z`}
          fill="var(--bridge)"
          fillOpacity="0.18"
          stroke="var(--bridge)"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path
          d={TRUSS}
          stroke="var(--bridge)"
          strokeWidth="0.9"
          fill="none"
          strokeLinejoin="round"
        />

        {TOWERS.map((x) => (
          <Tower key={x} x={x} />
        ))}
      </svg>
    </span>
  );
}
