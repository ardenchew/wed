import { useId, type ReactNode } from 'react';
import { Link } from 'react-router';
import { resolveAsset } from '../utils/asset';
import { NotchedFrame } from './NotchedFrame';

/**
 * The keepsakes that come with the welcome letter, laid out round it once the envelope is open
 * (see LetterEnvelope). All drawn here in CSS and SVG.
 */

/** The wax seal's face. Rendered twice on the envelope (one per half, so it can crack). */
export function SealFace() {
  return (
    <span className="envelope__seal-face">
      <span className="envelope__seal-monogram">E&amp;A</span>
    </span>
  );
}

/**
 * The envelope's liner: a toile of the Golden Gate sketch, staggered rows on the sage, recoloured
 * to ivory (the sketch's alpha is the drawing).
 */
export function Toile() {
  const id = useId();
  const src = resolveAsset('/golden-gate.png');
  return (
    <svg className="envelope__liner" viewBox="0 0 142 100" preserveAspectRatio="xMidYMin slice" aria-hidden="true" focusable="false">
      <defs>
        <filter id={`${id}-ink`} colorInterpolationFilters="sRGB">
          <feColorMatrix values="0 0 0 0 0.94  0 0 0 0 0.91  0 0 0 0 0.84  0 0 0 1 0" />
        </filter>
        <pattern id={`${id}-toile`} width="34" height="36" patternUnits="userSpaceOnUse" x="-6" y="2">
          <g filter={`url(#${id}-ink)`}>
            <image href={src} x="4" y="2" width="26" height="13.3" />
            <image href={src} x="-13" y="20" width="26" height="13.3" />
            <image href={src} x="21" y="20" width="26" height="13.3" />
          </g>
        </pattern>
      </defs>
      <rect width="142" height="100" fill={`url(#${id}-toile)`} />
    </svg>
  );
}

/** A folded linen napkin with a hemstitched border and the couple's monogram worked in one corner. */
export function Napkin() {
  return (
    <div className="napkin" data-place aria-hidden="true">
      <div className="napkin__cloth">
        <span className="napkin__monogram">E&amp;A</span>
      </div>
    </div>
  );
}

/**
 * The guest's place card, pressed with a wax seal. It comes out of the envelope with the letter
 * (data-tuck-*: its size and depth in the pocket, and how far it rises, as shares of the envelope).
 */
export function PlaceCard({ name }: { name: string }) {
  return (
    <div
      className="place-card"
      data-tuck
      data-tuck-width="0.46"
      data-tuck-top="0.34"
      data-tuck-lift="0.36"
      aria-hidden="true"
    >
      <div className="place-card__paper" />
      <NotchedFrame notch={9} insets={[5]} />
      <span className="place-card__name">{name}</span>
      <span className="place-card__rule" />
      <span className="place-card__seal">
        <SealFace />
      </span>
      <div className="place-card__shade" data-tuck-shade />
    </div>
  );
}

type Curve = readonly (readonly [number, number])[];

/** The sprig's main stem and a side shoot off it (cubics). */
const STEM: Curve = [
  [8, 118],
  [62, 104],
  [120, 70],
  [202, 24],
];
const SHOOT: Curve = [
  [86, 86],
  [98, 62],
  [108, 44],
  [128, 22],
];

/** A point on a cubic, and the direction it's heading there (degrees). */
function along(curve: Curve, t: number) {
  const u = 1 - t;
  const [p0, p1, p2, p3] = curve;
  const x = u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0];
  const y = u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1];
  const dx = 3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]);
  const dy = 3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]);
  return { x, y, angle: (Math.atan2(dy, dx) * 180) / Math.PI };
}

const curvePath = ([p0, p1, p2, p3]: Curve) => `M${p0.join(' ')}C${p1.join(' ')} ${p2.join(' ')} ${p3.join(' ')}`;

/** An olive-like leaf, pointing along +x from its stalk at the origin. */
const leaf = (length: number, width: number) =>
  `M0 0C${length * 0.28} ${-width} ${length * 0.72} ${-width} ${length} 0C${length * 0.72} ${width * 0.9} ${length * 0.28} ${width * 0.9} 0 0Z`;

/** Leaves along a stem: where (0–1), which side, and length. Smaller toward the tip. */
type Leaf = { t: number; side: 1 | -1; l: number };
const STEM_LEAVES: Leaf[] = [
  { t: 0.06, side: 1, l: 34 },
  { t: 0.12, side: -1, l: 38 },
  { t: 0.2, side: 1, l: 40 },
  { t: 0.28, side: -1, l: 40 },
  { t: 0.37, side: 1, l: 38 },
  { t: 0.5, side: -1, l: 35 },
  { t: 0.58, side: 1, l: 33 },
  { t: 0.66, side: -1, l: 30 },
  { t: 0.74, side: 1, l: 27 },
  { t: 0.82, side: -1, l: 23 },
  { t: 0.89, side: 1, l: 19 },
  { t: 0.95, side: -1, l: 15 },
  { t: 1, side: 1, l: 11 },
];
const SHOOT_LEAVES: Leaf[] = [
  { t: 0.3, side: -1, l: 26 },
  { t: 0.52, side: 1, l: 24 },
  { t: 0.72, side: -1, l: 20 },
  { t: 0.9, side: 1, l: 15 },
  { t: 1, side: -1, l: 10 },
];

function Leaves({ curve, leaves, tone }: { curve: Curve; leaves: Leaf[]; tone: string }) {
  return leaves.map(({ t, side, l }) => {
    const p = along(curve, t);
    const angle = p.angle + side * (34 + t * 16);
    return (
      <g key={t} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${angle.toFixed(1)})`}>
        <path className="sprig__leaf" fill={`url(#${tone})`} d={leaf(l, l * 0.32)} />
        <path className="sprig__vein" d={`M1 0Q${l * 0.45} ${side * -0.8} ${l * 0.85} 0`} />
      </g>
    );
  });
}

function Blossom({ x, y, r, turn }: { x: number; y: number; r: number; turn: number }): ReactNode {
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn})`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} className="sprig__petal" cx={0} cy={-r * 0.55} rx={r * 0.44} ry={r * 0.62} transform={`rotate(${a})`} />
      ))}
      <circle className="sprig__eye" r={r * 0.24} />
      {[20, 140, 260].map((a) => (
        <circle
          key={a}
          className="sprig__anther"
          r={r * 0.07}
          cx={Math.cos((a * Math.PI) / 180) * r * 0.3}
          cy={Math.sin((a * Math.PI) / 180) * r * 0.3}
        />
      ))}
    </g>
  );
}

/** A sprig of olive with a side shoot, a few small white blossoms and a curling tendril. */
export function Sprig() {
  const id = useId();
  return (
    <div className="sprig" data-place aria-hidden="true">
      <svg viewBox="0 0 220 136" focusable="false">
        <defs>
          <linearGradient id={`${id}-leaf`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#97a585" />
            <stop offset="0.55" stopColor="#6f7d62" />
            <stop offset="1" stopColor="#4b5741" />
          </linearGradient>
          <linearGradient id={`${id}-leaf-pale`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#b7c1a6" />
            <stop offset="1" stopColor="#7f8d70" />
          </linearGradient>
        </defs>
        <path className="sprig__tendril" d="M166 40c9 6 19 4 22-3 3-6-2-11-7-9-4 2-4 7 0 8" />
        <path className="sprig__stem" d={curvePath(STEM)} />
        <path className="sprig__stem sprig__stem--shoot" d={curvePath(SHOOT)} />
        <Leaves curve={SHOOT} leaves={SHOOT_LEAVES} tone={`${id}-leaf-pale`} />
        <Leaves curve={STEM} leaves={STEM_LEAVES} tone={`${id}-leaf`} />
        <Blossom x={54} y={100} r={11} turn={8} />
        <Blossom x={93} y={80} r={9.5} turn={-14} />
        <Blossom x={72} y={78} r={7} turn={30} />
        <Blossom x={124} y={30} r={7.5} turn={12} />
        <circle className="sprig__bud" cx={150} cy={48} r={3.6} />
        <circle className="sprig__bud" cx={40} cy={110} r={3} />
        <circle className="sprig__bud" cx={112} cy={48} r={2.8} />
      </svg>
    </div>
  );
}

/** A luggage tag on a loop of twine: "The details", linking to the Schedule. */
export function DetailsTag({ interactive }: { interactive: boolean }) {
  return (
    <Link
      to="/schedule"
      className="details-tag"
      data-place
      tabIndex={interactive ? undefined : -1}
      aria-label="The details: see the schedule"
    >
      <svg className="details-tag__twine" viewBox="0 0 60 40" aria-hidden="true" focusable="false">
        <path d="M58 20C44 18 30 6 16 9 4 12 3 28 14 31c10 3 22-6 44-11" />
        <path className="details-tag__twist" d="M58 20C44 18 30 6 16 9 4 12 3 28 14 31c10 3 22-6 44-11" />
      </svg>
      <span className="details-tag__card" aria-hidden="true">
        <span className="details-tag__hole" />
        <span className="details-tag__title">The details</span>
        <span className="details-tag__cta">see the schedule</span>
      </span>
    </Link>
  );
}
