import { useCallback, useEffect, useId, useRef, useState, useMemo, type CSSProperties } from 'react';
import { AttireGuideDialog } from '../components/AttireGuideDialog';
import { FooterBand } from '../components/FooterBand';
import { HomeHeader } from '../components/HomeHeader';
import { Redwoods } from '../components/Redwoods';
import { RsvpStatusButton } from '../components/RsvpStatusButton';
import { ATTIRE_PAPER, attireGuideFor } from '../config/attire';
import { EVENT_TIME_ZONE } from '../config/events';
import { useEvents } from '../hooks/useEvents';
import { useReveal } from '../hooks/useReveal';
import { useRsvp } from '../hooks/useRsvp';
import { rsvpStatus } from '../rsvp/shared';
import type { Event } from '../types';
import { resolveAsset } from '../utils/asset';
import { cloudinaryUrl, isCloudinaryId } from '../utils/cloudinary';

const HERO_PUBLIC_ID = 'wed/schedule/hero';

/** vine-frame.svg as a CSS mask, so the vine takes the frame's color (see `.schedule__day-card-vine`). */
const vineMask = { '--vine-mask': `url(${resolveAsset('/vine-frame.svg')})` } as CSSProperties;

/*
 * Every formatter below pins `timeZone` to the venue: a guest reading the schedule from another
 * country still sees the local start time, on the local day.
 */

const timeFormatter = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZone: EVENT_TIME_ZONE,
});

const dateHeadingFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  weekday: 'long',
  timeZone: EVENT_TIME_ZONE,
});

const dateShortFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  day: 'numeric',
  timeZone: EVENT_TIME_ZONE,
});

/** en-CA renders as `YYYY-MM-DD`, which is all this key needs to be. */
const dateKeyFormatter = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: EVENT_TIME_ZONE,
});

/** "5 PM", "11:30 AM": the CSS sets it in letterspaced small caps. */
function formatTime(date: Date): string {
  const parts = timeFormatter.formatToParts(date);
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '';
  const period = (parts.find((p) => p.type === 'dayPeriod')?.value ?? '').toUpperCase();
  if (minute === '00') return `${hour} ${period}`;
  return `${hour}:${minute} ${period}`;
}

/** Splits the day heading into the weekday title and the date line beneath it. */
function formatDateHeading(date: Date): { weekday: string; date: string } {
  const parts = dateHeadingFormatter.formatToParts(date);
  const month = parts.find((p) => p.type === 'month')?.value ?? '';
  const day = parts.find((p) => p.type === 'day')?.value ?? '';
  const year = parts.find((p) => p.type === 'year')?.value ?? '';
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? '';
  return { weekday, date: `${month} ${day}, ${year}` };
}

/** Width-to-height ratio of `.schedule__event-image-wrap` (its CSS `aspect-ratio`). */
const IMAGE_BOX_RATIO = 3 / 2;

/**
 * Where the drawing's ink sits in its image, as fractions of the image: the lowest inked row
 * (`base`) and the horizontal extent of the ink near that base (`left`..`right`). Read from the
 * alpha channel of a small copy; null if the pixels can't be read.
 */
function measureInk(img: HTMLImageElement) {
  const w = 120;
  const h = Math.max(1, Math.round((w * img.naturalHeight) / img.naturalWidth));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, w, h).data;
  } catch {
    return null; // cross-origin pixels without CORS
  }
  const inked = (x: number, y: number) => data[(y * w + x) * 4 + 3] > 60;
  // Lowest row with a real run of ink (ignores stray specks).
  let base = -1;
  for (let y = h - 1; y >= 0 && base < 0; y--) {
    let count = 0;
    for (let x = 0; x < w; x++) if (inked(x, y)) count++;
    if (count >= 3) base = y;
  }
  if (base < 0) return null;
  // Width of the ink across the bottom tenth of the drawing.
  let left = w;
  let right = -1;
  for (let y = Math.max(0, base - Math.round(h * 0.1)); y <= base; y++) {
    for (let x = 0; x < w; x++) {
      if (!inked(x, y)) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
  }
  return { base: (base + 1) / h, left: left / w, right: (right + 1) / w };
}

/**
 * Places the ground shadow (`::after` on the wrap) under the drawing's base, at its width. The
 * drawings are `object-fit: contain` in a 3:2 box, so a wide one is letterboxed and a narrow one
 * pillarboxed, and many have empty space inside the image too; both are accounted for here.
 */
function fitGroundShadow(e: React.SyntheticEvent<HTMLImageElement>) {
  const img = e.currentTarget;
  const wrap = img.parentElement;
  if (!wrap || !img.naturalWidth || !img.naturalHeight) return;
  const ratio = img.naturalWidth / img.naturalHeight;
  const fillW = ratio >= IMAGE_BOX_RATIO ? 1 : ratio / IMAGE_BOX_RATIO;
  const fillH = ratio >= IMAGE_BOX_RATIO ? IMAGE_BOX_RATIO / ratio : 1;
  const ink = measureInk(img) ?? { base: 1, left: 0.04, right: 0.96 };
  const offsetX = (1 - fillW) / 2;
  const offsetY = (1 - fillH) / 2;
  wrap.style.setProperty('--ground-y', (offsetY + fillH * ink.base).toFixed(4));
  wrap.style.setProperty('--ground-x', (offsetX + (fillW * (ink.left + ink.right)) / 2).toFixed(4));
  wrap.style.setProperty('--ground-w', (fillW * (ink.right - ink.left)).toFixed(4));
}

function formatDateShort(date: Date): string {
  return dateShortFormatter.format(date);
}

function dateKey(date: Date): string {
  return dateKeyFormatter.format(date);
}

type DateGroup = {
  key: string;
  weekday: string;
  dateLabel: string;
  shortLabel: string;
  events: Event[];
};

function groupEventsByDate(events: Event[]): DateGroup[] {
  const sorted = [...events].sort(
    (a, b) => a.start_time.getTime() - b.start_time.getTime(),
  );
  const groups: DateGroup[] = [];
  let currentKey = '';

  for (const event of sorted) {
    const key = dateKey(event.start_time);
    if (key !== currentKey) {
      currentKey = key;
      const heading = formatDateHeading(event.start_time);
      groups.push({
        key,
        weekday: heading.weekday,
        dateLabel: heading.date,
        shortLabel: formatDateShort(event.start_time),
        events: [],
      });
    }
    groups[groups.length - 1].events.push(event);
  }
  return groups;
}

/*
 * The timeline's track: a railroad that winds down the column between each pair of dates, crossing
 * the column's centre at every date. The stretches take turns among a few shapes so a long schedule
 * doesn't repeat one curve. Everything is in px of the SVG, which is the size of the track.
 */
/** The height of a stretch between two dates, when the screen has room for it. */
const SLOT_HEIGHT = 140;
/** The least a stretch shrinks to so a long schedule fits under the header. */
const MIN_SLOT_HEIGHT = 84;
/** Room kept between the timeline and the header above it or the window's bottom below it. */
const TIMELINE_MARGIN = 40;
/** Room in the timeline's window above the first date and below the last, for their labels. */
const TIMELINE_PAD = 28;
const TRACK_WIDTH = 80;
/** How far the track swings either side of the centre. */
const TRACK_SWAY = 8;
/** Distance between the two rails. */
const TRACK_GAUGE = 5;
const TIE_SPACING = 5.5;
const TIE_HALF_LENGTH = 4.5;
/** How finely the centreline is sampled (px of height). */
const TRACK_STEP = 2;
/**
 * The rails stop this far either side of a date's centre: half the label's height plus 8px, so 16px
 * for a 1rem label and 22px for the 1.75rem active one (see `.schedule-timeline__gap`).
 */
const LABEL_GAP = 16;
const ACTIVE_LABEL_GAP = 22;

/**
 * The shapes of a stretch between two dates, as the sideways offset (in units of TRACK_SWAY) and
 * its slope at t, from 0 at one date to 1 at the next. Each is 0 at both ends.
 */
const STRETCH_SHAPES: { x: (t: number) => number; dx: (t: number) => number }[] = [
  // An S-curve.
  { x: (t) => Math.sin(2 * Math.PI * t), dx: (t) => 2 * Math.PI * Math.cos(2 * Math.PI * t) },
  // One wide bow out to the left.
  { x: (t) => -1.15 * Math.sin(Math.PI * t), dx: (t) => -1.15 * Math.PI * Math.cos(Math.PI * t) },
  // A lazier wiggle, three small swings.
  { x: (t) => 0.7 * Math.sin(3 * Math.PI * t), dx: (t) => 0.7 * 3 * Math.PI * Math.cos(3 * Math.PI * t) },
];

/**
 * On narrow screens: how far down the window the riding cable car sits (see `--rider-line`), and how
 * far (px) it travels with a divider's end dot, away from there, as it fades out.
 */
const RIDER_LINE = 0.55;
const RIDER_FADE_DISTANCE = 72;

type TrackSample = { x: number; y: number; len: number; tx: number; ty: number };

/**
 * Samples along the centreline, with the running length, so a length maps to a point cheaply, and
 * the length at each date (`stops`).
 */
function buildTrack(stretches: number, slot: number) {
  const samples: TrackSample[] = [];
  const stops = [0];
  let len = 0;
  const steps = Math.ceil(slot / TRACK_STEP);
  // Shorter stretches swing a little less, so their curves stay about as gentle.
  const sway = TRACK_SWAY * Math.sqrt(Math.min(1, slot / SLOT_HEIGHT));
  for (let s = 0; s < stretches; s++) {
    const shape = STRETCH_SHAPES[s % STRETCH_SHAPES.length];
    for (let i = s === 0 ? 0 : 1; i <= steps; i++) {
      const t = i / steps;
      const y = (s + t) * slot;
      const x = TRACK_WIDTH / 2 + sway * shape.x(t);
      const dx = (sway / slot) * shape.dx(t);
      const norm = Math.hypot(dx, 1);
      const prev = samples[samples.length - 1];
      if (prev) len += Math.hypot(x - prev.x, y - prev.y);
      samples.push({ x, y, len, tx: dx / norm, ty: 1 / norm });
    }
    stops.push(len);
  }
  return { samples, stops };
}

/**
 * Where the car is at a scroll progress: date i sits at progress i/(n-1), and between two dates the
 * car travels that stretch at an even pace, whatever its length.
 */
function lengthAtProgress(stops: number[], progress: number) {
  const stretches = stops.length - 1;
  if (stretches < 1) return 0;
  const pos = Math.min(1, Math.max(0, progress)) * stretches;
  const i = Math.min(stretches - 1, Math.floor(pos));
  return stops[i] + (stops[i + 1] - stops[i]) * (pos - i);
}

/** The point (and unit tangent) at a length along the track. */
function pointAtLength(samples: TrackSample[], len: number) {
  // A single date has no track.
  if (samples.length < 2) return { x: TRACK_WIDTH / 2, y: 0, tx: 0, ty: 1 };
  let lo = 0;
  let hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].len < len) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const t = b.len === a.len ? 0 : Math.min(1, Math.max(0, (len - a.len) / (b.len - a.len)));
  const tx = a.tx + (b.tx - a.tx) * t;
  const ty = a.ty + (b.ty - a.ty) * t;
  const norm = Math.hypot(tx, ty) || 1;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, tx: tx / norm, ty: ty / norm };
}

const fmt = (n: number) => n.toFixed(2);

/** Path data for the two rails (offset either side of the centreline) and the cross ties. */
function trackPaths(samples: TrackSample[]) {
  const rail = (side: 1 | -1) =>
    samples
      .map((s, i) => {
        // The normal is the tangent turned a quarter.
        const x = s.x - side * s.ty * (TRACK_GAUGE / 2);
        const y = s.y + side * s.tx * (TRACK_GAUGE / 2);
        return `${i === 0 ? 'M' : 'L'}${fmt(x)} ${fmt(y)}`;
      })
      .join('');
  const total = samples[samples.length - 1]?.len ?? 0;
  let ties = '';
  for (let len = TIE_SPACING / 2; len < total; len += TIE_SPACING) {
    const p = pointAtLength(samples, len);
    const nx = -p.ty * TIE_HALF_LENGTH;
    const ny = p.tx * TIE_HALF_LENGTH;
    ties += `M${fmt(p.x - nx)} ${fmt(p.y - ny)}L${fmt(p.x + nx)} ${fmt(p.y + ny)}`;
  }
  return { rails: rail(1) + rail(-1), ties };
}

/**
 * A little San Francisco cable car, side on, facing +x with its wheels on y = 0, in green and
 * yellow. It stays level, centred on the rails, as it rides down the column.
 */
function CableCar() {
  return (
    <g transform="scale(0.85) translate(0 8.5)">
      {/* A larger, invisible shape to grab. */}
      <rect x="-17" y="-20" width="34" height="24" fill="transparent" />
      <g
        className="schedule-timeline__car-body"
        strokeWidth="0.6"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {/* Grip reaching down into the cable slot. */}
        <path d="M0 -3.4V0.6" stroke="#4a3b30" />
        {/* Wheels and underframe. */}
        <circle cx="-8.5" cy="-1.5" r="1.5" fill="#4a3b30" stroke="none" />
        <circle cx="8.5" cy="-1.5" r="1.5" fill="#4a3b30" stroke="none" />
        <path d="M-13.6 -3.2H13.6" stroke="#4a3b30" strokeWidth="0.9" />
        {/* Green lower panel, slightly bowed ends. */}
        <path
          d="M-13.4 -3.4L-13.8 -7.6H13.8L13.4 -3.4Z"
          fill="#3f6a4c"
          stroke="#2b4433"
        />
        {/* Yellow enclosed cabin in the middle. */}
        <rect x="-8.2" y="-13.6" width="16.4" height="6" fill="#e9c75f" stroke="#7a6230" />
        {/* Its windows. */}
        <g fill="#f6efd9" stroke="#7a6230" strokeWidth="0.4">
          <rect x="-6.9" y="-12.6" width="3.6" height="3.4" rx="0.4" />
          <rect x="-1.8" y="-12.6" width="3.6" height="3.4" rx="0.4" />
          <rect x="3.3" y="-12.6" width="3.6" height="3.4" rx="0.4" />
        </g>
        {/* Open bench ends: just the roof posts. */}
        <path
          d="M-13.4 -7.6V-13.6M-10.8 -7.6V-13.6M10.8 -7.6V-13.6M13.4 -7.6V-13.6"
          stroke="#2b4433"
          strokeWidth="0.55"
        />
        {/* Roof, overhanging both ends, and the clerestory on top. */}
        <path
          d="M-15 -13.4Q-14.6 -15.4 -12.6 -15.6H12.6Q14.6 -15.4 15 -13.4Z"
          fill="#3f6a4c"
          stroke="#2b4433"
        />
        <rect x="-6.5" y="-17" width="13" height="1.4" rx="0.5" fill="#e9c75f" stroke="#7a6230" />
        {/* Headlamp. */}
        <circle cx="14" cy="-5.6" r="0.8" fill="#f6dc8e" stroke="#2b4433" strokeWidth="0.35" />
      </g>
    </g>
  );
}

function ScheduleTimeline({
  groups,
  activeIndex,
  dotProgress,
  isVisible,
  onLabelClick,
  onDragStart,
  onDragProgress,
  onDragEnd,
  onHoverStart,
  onHoverEnd,
  headerBottom,
  viewportHeight,
}: {
  groups: DateGroup[];
  activeIndex: number;
  dotProgress: number;
  isVisible: boolean;
  onLabelClick: (i: number) => void;
  onDragStart: () => void;
  onDragProgress: (progress: number) => void;
  onDragEnd: () => void;
  onHoverStart: () => void;
  onHoverEnd: () => void;
  /** Where the pinned header ends, and the window's height (px). */
  headerBottom: number;
  viewportHeight: number;
}) {
  // The timeline sits a third of the way down the window, but never under the pinned header nor
  // past the window's bottom: with many dates the stretches between them shrink to fit, and with
  // more still the timeline shows a window onto the track that follows the car.
  const stretches = Math.max(groups.length - 1, 0);
  const room = viewportHeight - headerBottom - TIMELINE_MARGIN * 2;
  const slot =
    stretches > 0
      ? Math.round(Math.max(MIN_SLOT_HEIGHT, Math.min(SLOT_HEIGHT, room / stretches)))
      : SLOT_HEIGHT;
  const totalHeight = stretches * slot;
  const viewHeight = Math.min(totalHeight, Math.max(room, slot));
  const top = Math.max(viewportHeight / 3 - viewHeight / 2, headerBottom + TIMELINE_MARGIN);
  const overflowing = totalHeight > viewHeight;
  // While the car is dragged the window holds still, or it would run off under the pointer.
  const [dragOffset, setDragOffset] = useState<number | null>(null);
  const { samples: track, stops } = useMemo(
    () => buildTrack(stretches, slot),
    [stretches, slot],
  );
  const paths = useMemo(() => trackPaths(track), [track]);
  const maskId = `schedule-track-gaps-${useId().replace(/:/g, '')}`;

  const car = pointAtLength(track, lengthAtProgress(stops, dotProgress));
  const offset =
    dragOffset ??
    (overflowing ? Math.min(totalHeight - viewHeight, Math.max(0, car.y - viewHeight / 2)) : 0);
  // The labels have no background, so the car fades while it would cover one: inside the rails'
  // gap, where the car (about 15px tall) would reach the label's text.
  const carOnLabel = groups.some(
    (_, i) =>
      Math.abs(car.y - i * slot) < (i === activeIndex ? ACTIVE_LABEL_GAP : LABEL_GAP),
  );
  const trackRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);

  const handlePointerDown = (e: React.PointerEvent<SVGGElement>) => {
    e.preventDefault();
    isDraggingRef.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* fallback ok */
    }
    setDragOffset(offset);
    onDragStart();
  };

  const handlePointerMove = (e: React.PointerEvent<SVGGElement>) => {
    if (!isDraggingRef.current || !trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    if (rect.height === 0) return;
    const progress = Math.max(
      0,
      Math.min(1, (e.clientY - rect.top) / rect.height),
    );
    onDragProgress(progress);
  };

  const handlePointerUp = (e: React.PointerEvent<SVGGElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* fallback ok */
    }
    setDragOffset(null);
    onDragEnd();
  };

  return (
    <div
      className={`schedule-timeline${isVisible ? ' schedule-timeline--visible' : ''}`}
      style={{ top: top - TIMELINE_PAD, height: viewHeight + TIMELINE_PAD * 2 }}
      data-overflowing={overflowing || undefined}
    >
      <div
        ref={trackRef}
        className="schedule-timeline__track"
        style={{
          height: totalHeight,
          transform: `translateY(${fmt(TIMELINE_PAD - offset)}px)`,
        }}
        onMouseEnter={onHoverStart}
        onMouseLeave={onHoverEnd}
      >
        <svg
          className="schedule-timeline__rail"
          width={TRACK_WIDTH}
          height={totalHeight}
          viewBox={`0 0 ${TRACK_WIDTH} ${totalHeight}`}
        >
          {/*
            * The track stops short of each date (the mask's dark bands), so it never crosses the
            * text and the labels need no background. The bands grow with the active label.
            */}
          <mask
            id={maskId}
            maskUnits="userSpaceOnUse"
            x={-TRACK_WIDTH}
            y={-40}
            width={TRACK_WIDTH * 3}
            height={totalHeight + 80}
          >
            <rect
              x={-TRACK_WIDTH}
              y={-40}
              width={TRACK_WIDTH * 3}
              height={totalHeight + 80}
              fill="#fff"
            />
            {groups.map((group, i) => (
              <rect
                key={group.key}
                className={`schedule-timeline__gap${
                  i === activeIndex ? ' schedule-timeline__gap--active' : ''
                }`}
                x={-TRACK_WIDTH}
                y={i * slot - LABEL_GAP}
                width={TRACK_WIDTH * 3}
                height={LABEL_GAP * 2}
                fill="#000"
              />
            ))}
          </mask>
          <g mask={`url(#${maskId})`} aria-hidden="true">
            <path className="schedule-timeline__ties" d={paths.ties} />
            <path className="schedule-timeline__rails" d={paths.rails} />
          </g>
          {groups.length > 1 && (
            <g
              className={`schedule-timeline__car${
                carOnLabel ? ' schedule-timeline__car--on-label' : ''
              }`}
              style={{
                transform: `translate(${fmt(car.x)}px, ${fmt(car.y)}px)`,
              }}
              role="slider"
              aria-label="Timeline scroll position"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(dotProgress * 100)}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            >
              <CableCar />
            </g>
          )}
        </svg>
        {groups.map((group, i) => (
          <button
            key={group.key}
            type="button"
            className={`schedule-timeline__label${
              i === activeIndex ? ' schedule-timeline__label--active' : ''
            }`}
            style={{
              top:
                groups.length > 1
                  ? `${(i / (groups.length - 1)) * 100}%`
                  : '50%',
            }}
            onClick={() => onLabelClick(i)}
          >
            {group.shortLabel}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * How far down the screen the pinned masthead band and RSVP row reach: a day scrolled to sits just
 * below them rather than under them. Once the guest has replied the row scrolls away (see
 * `.schedule__actions--scrolls`), and only the band stays.
 */
function pinnedBottom(actions: HTMLElement | null) {
  if (!actions) return 0;
  const style = getComputedStyle(actions);
  if (style.position === 'sticky') {
    return (parseFloat(style.top) || 0) + actions.offsetHeight + 12;
  }
  const band = document.querySelector<HTMLElement>('.masthead-band');
  if (!band) return 0;
  return band.offsetHeight + (parseFloat(getComputedStyle(band).top) || 0) + 12;
}

/**
 * The scroll position at which each day's header sits just below the pinned header: the car is on
 * that day's date there. Null without two days to go between.
 */
function dayScrollStops(refs: (HTMLDivElement | null)[], actions: HTMLElement | null) {
  if (refs.length < 2 || refs.some((ref) => !ref)) return null;
  const offset = window.scrollY - pinnedBottom(actions);
  return refs.map((ref) => ref!.getBoundingClientRect().top + offset);
}

export default function Schedule() {
  // Only the guest's invited events: the API never sends the others.
  const { events, loading, loadError, reload } = useEvents();
  // The RSVP row stays pinned under the band as a nudge until the guest replies, then scrolls away
  // with the page. "Replied" as the button itself shows it (see RsvpStatusButton).
  const { myRsvp } = useRsvp();
  const replied = myRsvp !== null && rsvpStatus(myRsvp) !== 'pending';
  /** The event whose attire guide is open. */
  const [attireEvent, setAttireEvent] = useState<Event | null>(null);
  const openGuide = attireEvent && attireGuideFor(attireEvent);
  // Fetched ahead, so a guide never opens without its paper.
  const hasAttire = events?.some((event) => attireGuideFor(event)) ?? false;
  useEffect(() => {
    if (hasAttire) new Image().src = ATTIRE_PAPER;
  }, [hasAttire]);
  const dateGroups = useMemo(() => groupEventsByDate(events ?? []), [events]);

  const heroUrl = cloudinaryUrl(HERO_PUBLIC_ID, { w: 1200, c: 'limit' });

  const dayHeaderRefs = useRef<(HTMLDivElement | null)[]>([]);
  const contentRef = useRef<HTMLDivElement>(null);
  useReveal(contentRef, dateGroups);
  const scrollIdleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const actionsRef = useRef<HTMLDivElement>(null);

  const [activeGroupIndex, setActiveGroupIndex] = useState(0);
  const [isScrolling, setIsScrolling] = useState(false);
  const [pastFirstHeader, setPastFirstHeader] = useState(false);
  const [dotProgress, setDotProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isHovering, setIsHovering] = useState(false);
  /** The RSVP row has scrolled up into the header band and stuck there (see `.schedule__actions`). */
  const [actionsPinned, setActionsPinned] = useState(false);
  /** Where the pinned header ends and the window's height, for fitting the timeline between. */
  const [headerBottom, setHeaderBottom] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(() => window.innerHeight);

  useEffect(() => {
    // Layout is read once per frame at most, however many scroll events arrive in it.
    let frame = 0;
    // Where the side timeline is hidden (see `.schedule-timeline`), a cable car rides each divider
    // between events. CSS moves it (`position: sticky`, see `.schedule__rider`): it waits on the
    // top dot, holds its place on the screen while the divider scrolls under it, and stays on the
    // bottom dot after. Sticky positioning runs with the scroll itself, so it can't lag behind it
    // the way a car moved from a scroll handler does on iOS. The handler only sets each car's
    // opacity, by how far it is from its place on the screen.
    const narrowScreen = window.matchMedia('(max-width: 1099px)');
    // The car's place on the screen, in px. Fixed while only the height changes, as when iOS
    // Safari's toolbar shows or hides mid-scroll, so the car doesn't jump.
    let riderLine = 0;
    let riderLineWidth = -1;
    const placeRiderLine = () => {
      if (window.innerWidth === riderLineWidth) return;
      riderLineWidth = window.innerWidth;
      riderLine = Math.round(window.innerHeight * RIDER_LINE);
      contentRef.current?.style.setProperty('--rider-line', `${riderLine}px`);
    };
    const fadeRiders = () => {
      placeRiderLine();
      for (const el of contentRef.current?.querySelectorAll<HTMLElement>(
        '.schedule__event-connector',
      ) ?? []) {
        const rider = el.querySelector<SVGElement>('.schedule__rider');
        if (!rider) continue;
        const rect = el.getBoundingClientRect();
        const away = Math.abs(Math.min(rect.bottom, Math.max(rect.top, riderLine)) - riderLine);
        const opacity = Math.max(0, 1 - away / RIDER_FADE_DISTANCE).toFixed(2);
        if (rider.style.opacity !== opacity) rider.style.opacity = opacity;
      }
    };
    const onScroll = () => {
      setIsScrolling(true);
      clearTimeout(scrollIdleTimer.current);
      scrollIdleTimer.current = setTimeout(() => setIsScrolling(false), 1500);
      schedule();
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const measure = () => {
      frame = 0;

      const actions = actionsRef.current;
      if (actions) {
        const style = getComputedStyle(actions);
        const stickyTop = parseFloat(style.top) || 0;
        setActionsPinned(
          style.position === 'sticky' && actions.getBoundingClientRect().top <= stickyTop + 1,
        );
        setHeaderBottom(pinnedBottom(actions));
      }

      setViewportHeight(window.innerHeight);
      if (narrowScreen.matches) fadeRiders();
      const refs = dayHeaderRefs.current;

      if (refs[0]) {
        setPastFirstHeader(refs[0].getBoundingClientRect().top <= pinnedBottom(actions));
      }

      let active = 0;
      for (let i = 0; i < refs.length; i++) {
        if (refs[i] && refs[i]!.getBoundingClientRect().top <= pinnedBottom(actions) + 24) active = i;
      }
      setActiveGroupIndex(active);

      const stops = dayScrollStops(refs, actions);
      if (stops) {
        // Day by day: the car reaches a date's label just as that day's header reaches the top.
        const y = window.scrollY;
        const span = stops.length - 1;
        let i = 0;
        while (i < span - 1 && y >= stops[i + 1]) i++;
        const within = Math.min(1, Math.max(0, (y - stops[i]) / (stops[i + 1] - stops[i] || 1)));
        setDotProgress(Math.min(1, Math.max(0, (i + within) / span)));
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    // The page's height changes as events load and images arrive, and with the window's size.
    window.addEventListener('resize', schedule);
    const resizeObserver = new ResizeObserver(schedule);
    if (contentRef.current) resizeObserver.observe(contentRef.current);
    resizeObserver.observe(document.body);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', schedule);
      resizeObserver.disconnect();
      cancelAnimationFrame(frame);
      clearTimeout(scrollIdleTimer.current);
    };
    // Re-measured when the row stops (or starts) pinning: the observers report once on start.
  }, [replied]);

  const scrollToDate = useCallback((index: number) => {
    const ref = dayHeaderRefs.current[index];
    if (!ref) return;
    const y = ref.getBoundingClientRect().top + window.scrollY - pinnedBottom(actionsRef.current);
    window.scrollTo({ top: y, behavior: 'smooth' });
  }, []);

  const handleDragStart = useCallback(() => {
    setIsDragging(true);
  }, []);

  const handleDragEnd = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleHoverStart = useCallback(() => {
    setIsHovering(true);
  }, []);

  const handleHoverEnd = useCallback(() => {
    setIsHovering(false);
  }, []);

  const handleDragProgress = useCallback((progress: number) => {
    const stops = dayScrollStops(dayHeaderRefs.current, actionsRef.current);
    if (!stops) return;
    const span = stops.length - 1;
    const pos = progress * span;
    const i = Math.min(span - 1, Math.floor(pos));
    window.scrollTo({
      top: stops[i] + (stops[i + 1] - stops[i]) * (pos - i),
      behavior: 'auto',
    });
  }, []);

  return (
    <main
      className={`home-page home-page--schedule home-page--pinned-header paper-bg${
        actionsPinned ? ' home-page--actions-pinned' : ''
      }`}
    >
      {/* Home's masthead, in just the top of its green frame (as on Gifts and Admin). */}
      <div className="masthead-band">
        <HomeHeader variant="masthead" activePath="/schedule" />
      </div>
      <section className="schedule">
        <ScheduleTimeline
        groups={dateGroups}
        activeIndex={activeGroupIndex}
        dotProgress={dotProgress}
        isVisible={
          isHovering || (pastFirstHeader && (isScrolling || isDragging))
        }
        onLabelClick={scrollToDate}
        onDragStart={handleDragStart}
        onDragProgress={handleDragProgress}
        onDragEnd={handleDragEnd}
        onHoverStart={handleHoverStart}
        onHoverEnd={handleHoverEnd}
        headerBottom={headerBottom}
        viewportHeight={viewportHeight}
      />

      {/* The band's divider already names the page; the heading stays for screen readers. */}
      <h1 className="visually-hidden">Schedule</h1>

      <div
        className={`schedule__actions${replied ? ' schedule__actions--scrolls' : ''}`}
        ref={actionsRef}
      >
        <RsvpStatusButton textClassName="schedule__action" />
      </div>

      <div className="schedule__hero">
        <img className="schedule__hero-image" src={heroUrl} alt="" />
      </div>

      {!events && loading && <p className="schedule__message">Loading the schedule…</p>}
      {!events && loadError && (
        <div className="schedule__message" role="alert">
          <p>{loadError.message}</p>
          <button type="button" className="rsvp-button" onClick={reload}>
            Try again
          </button>
        </div>
      )}
      {events && events.length === 0 && (
        <p className="schedule__message">Details for your events are coming soon.</p>
      )}

      <div className="schedule__content" ref={contentRef}>
        {dateGroups.map((group, i) => (
          <div
            key={group.key}
            className="schedule__day"
            ref={(el) => {
              dayHeaderRefs.current[i] = el;
            }}
          >
            <h2 className="schedule__day-header" data-reveal="">
              <button
                type="button"
                className="schedule__day-header-button"
                onClick={() => scrollToDate(i)}
              >
                <span className="schedule__day-weekday">{group.weekday}</span>
                <span className="schedule__day-date">{group.dateLabel}</span>
              </button>
            </h2>

            <div className="schedule__day-card">
              <span
                className="schedule__day-card-vine schedule__day-card-vine--top"
                aria-hidden="true"
              >
                <span className="schedule__day-card-vine-art" style={vineMask} />
              </span>
              <span
                className="schedule__day-card-vine schedule__day-card-vine--bottom"
                aria-hidden="true"
              >
                <span className="schedule__day-card-vine-art" style={vineMask} />
              </span>
              {group.events.map((event, j) => {
                const sideClass = event.image
                  ? j % 2 === 0
                    ? 'schedule__event--image-left'
                    : 'schedule__event--image-right'
                  : 'schedule__event--no-image';
                const isLast = j === group.events.length - 1;
                const attire = attireGuideFor(event);

                return (
                  <div
                    key={event.slug}
                    className={`schedule__event ${sideClass}`}
                    data-reveal=""
                  >
                    <div className="schedule__event-row">
                      {event.image && (
                        <div className="schedule__event-image-wrap">
                          <img
                            className="schedule__event-image"
                            src={
                              isCloudinaryId(event.image)
                                ? cloudinaryUrl(event.image, { w: 600, c: 'limit' })
                                : resolveAsset(event.image)
                            }
                            alt={event.name}
                            crossOrigin="anonymous"
                            onLoad={fitGroundShadow}
                          />
                        </div>
                      )}
                      <div className="schedule__event-text">
                        <time
                          className="schedule__event-time"
                          dateTime={event.start_time.toISOString()}
                        >
                          {formatTime(event.start_time)}
                        </time>
                        <p className="schedule__event-name">{event.name}</p>
                        <p className="schedule__event-meta">
                          {event.map_link ? (
                            <a
                              className="schedule__event-location-link"
                              href={event.map_link}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`${event.location} (opens map in a new tab)`}
                            >
                              <span className="schedule__event-location">
                                {event.location}
                              </span>
                              <svg
                                className="schedule__event-map-icon"
                                viewBox="0 0 24 24"
                                width="14"
                                height="14"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                                <polyline points="15 3 21 3 21 9" />
                                <line x1="10" y1="14" x2="21" y2="3" />
                              </svg>
                            </a>
                          ) : (
                            <span className="schedule__event-location">
                              {event.location}
                            </span>
                          )}
                        </p>
                        {attire && (
                          <button
                            type="button"
                            className="schedule__event-attire"
                            aria-haspopup="dialog"
                            onClick={() => setAttireEvent(event)}
                          >
                            Attire: {attire.title}
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="schedule__event-description">
                      {event.description}
                    </p>

                    {!isLast && (
                      <span
                        className="schedule__event-connector"
                        aria-hidden="true"
                      >
                        {/* On narrow screens, where there's no timeline, a car rides it. */}
                        <span className="schedule__rider-track">
                          <svg
                            className="schedule__rider"
                            viewBox="-14 -9 28 18"
                            style={{ opacity: 0 }}
                          >
                            <CableCar />
                          </svg>
                        </span>
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      </section>
      <Redwoods />
      <FooterBand />
      {attireEvent && openGuide && (
        <AttireGuideDialog
          guide={openGuide}
          eventName={attireEvent.name}
          onClose={() => setAttireEvent(null)}
        />
      )}
    </main>
  );
}
