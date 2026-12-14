import { RefObject, useLayoutEffect } from 'react';

type Refs = {
  /** Positioned box the envelope and the spread are laid out in. */
  contentRef: RefObject<HTMLElement | null>;
  envelopeRef: RefObject<HTMLElement | null>;
  letterRef: RefObject<HTMLElement | null>;
  /** Where the open envelope comes to rest in the spread (its body and standing flap). */
  slotRef: RefObject<HTMLElement | null>;
};

type Pose = { x: number; y: number; s: number; r: number };

/** `opening` and `closing` play the same timeline, forwards and in reverse. */
export type EnvelopePhase = 'closed' | 'opening' | 'open' | 'closing';

/** Length of the whole opening, from the seal cracking to the last piece landing. */
const DURATION_MS = 3600;
const EASE = 'cubic-bezier(0.45, 0, 0.2, 1)';
/** Accelerates away: the envelope dropping out from under the letter. */
const EASE_IN = 'cubic-bezier(0.55, 0, 0.8, 0.4)';
/** Lands softly: a piece set down on the table. */
const EASE_OUT = 'cubic-bezier(0.2, 0.7, 0.25, 1)';

/** Width of the letter inside the envelope, as a share of its width, and how far below its top. */
const LETTER_TUCK = { width: 0.84, top: 0.08 };
/** Share of the rise taken by the envelope sinking rather than the letter lifting. */
const ENVELOPE_SINK_SHARE = 0.35;
/** How tall the open envelope stands, flap and all, as a multiple of its body's height. */
export const OPEN_ENVELOPE_HEIGHT = 1.55;

/**
 * The timeline, as offsets into it. The flap opens, the letter and the other tucked pieces rise
 * out of the pocket, the envelope drops clear of them (only as far as it must), then slides to its
 * place in the spread while everything settles, and the pieces that were never inside it (napkin,
 * sprig, tag) are set down one after another.
 */
const T = {
  flapStart: 0.04,
  flapEnd: 0.26,
  rise: 0.48,
  /** The envelope has cleared the pieces and goes behind them. */
  clear: 0.56,
  envelopeRest: 0.88,
  letterRest: 0.86,
  placeStart: 0.7,
  placeStep: 0.07,
  placeLength: 0.16,
};

const pose = ({ x, y, s, r }: Pose) =>
  `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${s.toFixed(4)}) rotate(${r.toFixed(2)}deg)`;

/** A piece's tilt where it rests in the spread (its CSS `--rest-r`, in degrees). */
const restTilt = (el: HTMLElement) => parseFloat(getComputedStyle(el).getPropertyValue('--rest-r')) || 0;
const settled = (el: HTMLElement) => pose({ x: 0, y: 0, s: 1, r: restTilt(el) });

/** Offset of `el` from `content`, ignoring transforms (offset* skips them). */
function offsetWithin(el: HTMLElement, content: HTMLElement) {
  let x = 0;
  let y = 0;
  let node: HTMLElement | null = el;
  while (node && node !== content) {
    x += node.offsetLeft;
    y += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return { x, y };
}

/** Pieces that start inside the envelope besides the letter (photos, name card), in order. */
const tuckedPieces = (content: HTMLElement) => [...content.querySelectorAll<HTMLElement>('[data-tuck]')];
/** Pieces that are set down around the spread once the envelope is open. */
const placedPieces = (content: HTMLElement) => [...content.querySelectorAll<HTMLElement>('[data-place]')];
const layers = (envelope: HTMLElement) => [...envelope.querySelectorAll<HTMLElement>('.envelope__layer')];

/**
 * Over a painted background (Home's `data-tuck-clip`) the envelope can't hide a long letter with
 * a strip of paper below it, so each tucked piece is clipped at the envelope's bottom edge instead.
 */
const clipsTuck = (content: HTMLElement) => content.closest('[data-tuck-clip]') !== null;
/**
 * Cuts a piece off at the envelope's edge, `px` (layout px, before the piece's scale) above the
 * bottom of its box; negative is below it, for what hangs out of the box (the stamp and polaroids
 * reach below the photos' box). Not `max(0, …)`: a cut at the box's own bottom would slice those.
 */
const tuckClip = (px: number) => `inset(-50% -50% ${px.toFixed(1)}px -50%)`;
/** No cut at all, once a piece is clear of the pocket. (Same shape as tuckClip's, so it steps cleanly.) */
const NO_CLIP = 'inset(-50% -50% -50% -50%)';

/** Where the envelope rests in the spread, as a transform of its (centred) layout box. */
function restPose(content: HTMLElement, envelope: HTMLElement, slot: HTMLElement): Pose {
  const env = offsetWithin(envelope, content);
  const at = offsetWithin(slot, content);
  const ew = envelope.offsetWidth || 1;
  const eh = envelope.offsetHeight || 1;
  const s = slot.offsetWidth / ew;
  // The body sits at the bottom of the slot, its lined flap standing above it.
  const bodyCenterY = at.y + slot.offsetHeight - (eh * s) / 2;
  return {
    x: at.x + slot.offsetWidth / 2 - (env.x + ew / 2),
    y: bodyCenterY - (env.y + eh / 2),
    s,
    r: restTilt(slot),
  };
}

function measure(content: HTMLElement, envelope: HTMLElement, letter: HTMLElement, slot: HTMLElement) {
  const env = offsetWithin(envelope, content);
  const ew = envelope.offsetWidth;
  const eh = envelope.offsetHeight;
  const envCenterX = env.x + ew / 2;
  // Until it's open, the box is one screen tall (100svh): the viewport height the layout uses.
  const vh = content.clientHeight;
  const style = getComputedStyle(content);
  const topLimit = parseFloat(style.paddingTop) || 0;
  const bottomLimit = parseFloat(style.paddingBottom) || 0;

  const tuck = (el: HTMLElement, widthShare: number, topShare: number) => {
    const at = offsetWithin(el, content);
    const w = Math.max(1, el.offsetWidth);
    const s = (ew * widthShare) / w;
    return {
      // transform-origin is the top centre.
      pose: { x: envCenterX - (at.x + w / 2), y: env.y + eh * topShare - at.y, s, r: 0 },
      top: at.y,
      h: el.offsetHeight * s,
    };
  };
  /** How far the bottom of a piece's box (top `top`, height `h`, raised by `rise`) is below the
   * envelope sunk by `drop`: where its cut goes. Negative when the box ends above the edge. */
  const overhang = (t: { pose: Pose; top: number; h: number }, rise: number, drop: number) =>
    (t.top + t.pose.y - rise + t.h - (env.y + eh + drop)) / t.pose.s;

  const letterTuck = tuck(letter, LETTER_TUCK.width, LETTER_TUCK.top);

  // Relative travel for the letter to clear the envelope's top edge, shared between the letter
  // lifting and the envelope sinking. A long letter can't clear, so it stays behind the pocket
  // until the envelope drops away beneath it.
  const tuckTop = env.y + eh * LETTER_TUCK.top;
  const needed = letterTuck.h + eh * LETTER_TUCK.top + 12;
  const maxLift = Math.max(0, tuckTop - topLimit);
  const maxSink = Math.max(0, vh - bottomLimit - (env.y + eh));
  const travel = Math.min(needed, maxLift + maxSink);
  const sink = Math.min(maxSink, Math.max(travel - maxLift, travel * ENVELOPE_SINK_SHARE));
  const lift = travel - sink;

  const letterRisen: Pose = { ...letterTuck.pose, y: letterTuck.pose.y - lift, r: -0.8 };
  let lowest = letterTuck.top + letterRisen.y + letterTuck.h;

  // The others peek out over the letter (data-tuck-width / -top / -lift, as shares of the
  // envelope), tilted their own way, but never past the top border.
  const pieces = tuckedPieces(content).map((el, index) => {
    const t = tuck(el, Number(el.dataset.tuckWidth) || 0.5, Number(el.dataset.tuckTop) || 0.16);
    const rise = Math.min(
      lift + eh * (Number(el.dataset.tuckLift) || 0),
      env.y + eh * (Number(el.dataset.tuckTop) || 0.16) - topLimit,
    );
    const risen: Pose = { ...t.pose, y: t.pose.y - rise, r: index % 2 ? -3 : 2.5 };
    lowest = Math.max(lowest, t.top + risen.y + t.h);
    return { el, tuck: t.pose, risen, clip: [overhang(t, 0, 0), overhang(t, rise, sink)] };
  });

  // Before the envelope goes behind everything, its pocket drops below the lowest piece.
  const clearDrop = Math.max(sink, lowest + 8 - env.y);

  return {
    letterTuck: letterTuck.pose,
    letterRisen,
    /** What hangs below the envelope: tucked, and risen (the envelope sunk). */
    letterClip: [overhang(letterTuck, 0, 0), overhang(letterTuck, lift, sink)],
    pieces,
    sink,
    clearDrop,
    rest: restPose(content, envelope, slot),
  };
}

/**
 * Tucks the letter and the other pieces into the envelope while `phase` is `closed`, and plays the
 * opening when it becomes `opening`: the seal cracks, the flap swings up, the letter, photos and
 * name card rise out of the pocket, the envelope slides to its own place in the spread while they
 * settle around it, and the napkin, sprig and tag are set down. `closing` plays it backwards,
 * putting everything back and resealing it. When either finishes, `onSettled` is called with the
 * phase to move to. While open, the envelope is kept at its place in the spread.
 *
 * Every piece is laid out where it ends up; every transform is relative to that, so a settled
 * piece is just its resting tilt (`--rest-r`). Only `transform`, `opacity` and (for the envelope's
 * layers, at one instant) `z-index` are animated.
 */
export function useLetterEnvelope(
  { contentRef, envelopeRef, letterRef, slotRef }: Refs,
  phase: EnvelopePhase,
  onSettled: (phase: 'open' | 'closed') => void,
) {
  // While closed, keep the pieces tucked in; while open, keep the envelope at its place in the
  // spread. Re-measured whenever the layout changes.
  useLayoutEffect(() => {
    const content = contentRef.current;
    const envelope = envelopeRef.current;
    const letter = letterRef.current;
    const slot = slotRef.current;
    if (!content || !envelope || !letter || !slot) return;
    if (phase !== 'closed' && phase !== 'open') return;

    const place = () => {
      if (phase === 'open') {
        [letter, ...tuckedPieces(content)].forEach((el) => (el.style.clipPath = ''));
        const rest = pose(restPose(content, envelope, slot));
        layers(envelope).forEach((layer) => (layer.style.transform = rest));
        return;
      }
      layers(envelope).forEach((layer) => (layer.style.transform = ''));
      const g = measure(content, envelope, letter, slot);
      letter.style.transform = pose(g.letterTuck);
      g.pieces.forEach(({ el, tuck }) => (el.style.transform = pose(tuck)));
      if (clipsTuck(content)) {
        letter.style.clipPath = tuckClip(g.letterClip[0]);
        g.pieces.forEach(({ el, clip }) => (el.style.clipPath = tuckClip(clip[0])));
      }
    };
    place();

    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    observer?.observe(content);
    observer?.observe(letter);
    observer?.observe(slot);
    tuckedPieces(content).forEach((el) => observer?.observe(el));
    window.addEventListener('resize', place);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [contentRef, envelopeRef, letterRef, slotRef, phase]);

  useLayoutEffect(() => {
    if (phase !== 'opening' && phase !== 'closing') return;
    const closing = phase === 'closing';
    const content = contentRef.current;
    const envelope = envelopeRef.current;
    const letter = letterRef.current;
    const slot = slotRef.current;
    if (!content || !envelope || !letter || !slot) return;

    const g = measure(content, envelope, letter, slot);
    const part = (selector: string) => envelope.querySelector<HTMLElement>(selector);
    const animations: Animation[] = [];
    const play = (el: Element | null, keyframes: Keyframe[]) => {
      if (!el) return undefined;
      const animation = el.animate(keyframes, {
        duration: DURATION_MS,
        fill: 'forwards',
        direction: closing ? 'reverse' : 'normal',
      });
      animations.push(animation);
      return animation;
    };

    // Seal cracks.
    play(part('.envelope__seal--upper'), [
      { offset: 0, transform: 'translate(0px, 0px) rotate(0deg)', easing: 'ease-out' },
      { offset: 0.05, transform: 'translate(-0.5px, -1.5px) rotate(-2.5deg)' },
      { offset: 1, transform: 'translate(-0.5px, -1.5px) rotate(-2.5deg)' },
    ]);
    play(part('.envelope__seal--lower'), [
      { offset: 0, transform: 'translate(0px, 0px) rotate(0deg)', easing: 'ease-out' },
      { offset: 0.05, transform: 'translate(1px, 2.5px) rotate(3deg)' },
      { offset: 1, transform: 'translate(1px, 2.5px) rotate(3deg)' },
    ]);

    // Flap swings up toward the viewer; past 90° its lined inside takes over.
    const flapMid = T.flapStart + (T.flapEnd - T.flapStart) * 0.55;
    play(part('.envelope__flap'), [
      { offset: 0, transform: 'rotateX(0deg)' },
      { offset: T.flapStart, transform: 'rotateX(0deg)', easing: EASE },
      { offset: T.flapEnd, transform: 'rotateX(180deg)' },
      { offset: 1, transform: 'rotateX(180deg)' },
    ]);
    play(part('.envelope__flap-inner'), [
      { offset: 0, transform: 'rotateX(-180deg)' },
      { offset: T.flapStart, transform: 'rotateX(-180deg)', easing: EASE },
      { offset: T.flapEnd, transform: 'rotateX(0deg)' },
      { offset: 1, transform: 'rotateX(0deg)' },
    ]);
    play(part('.envelope__flap-shade'), [
      { offset: 0, opacity: 0 },
      { offset: T.flapStart, opacity: 0 },
      { offset: flapMid, opacity: 1 },
      { offset: 1, opacity: 1 },
    ]);
    play(part('.envelope__flap-inner-shade'), [
      { offset: 0, opacity: 1 },
      { offset: flapMid, opacity: 1 },
      { offset: T.flapEnd, opacity: 0 },
      { offset: 1, opacity: 0 },
    ]);
    play(part('.envelope__flap-cast'), [
      { offset: 0, opacity: 0 },
      { offset: T.flapStart, opacity: 0 },
      { offset: T.flapStart + 0.06, opacity: 0.9 },
      { offset: flapMid, opacity: 0 },
      { offset: 1, opacity: 0 },
    ]);

    // Envelope sinks a little as the letter lifts, drops clear of everything that came out, goes
    // behind it all, then slides to its own place in the spread.
    const envelopeFrames: Keyframe[] = [
      { offset: 0, transform: pose({ x: 0, y: 0, s: 1, r: 0 }) },
      { offset: T.flapEnd, transform: pose({ x: 0, y: 0, s: 1, r: 0 }), easing: EASE },
      { offset: T.rise, transform: pose({ x: 0, y: g.sink, s: 1, r: 0 }), easing: EASE_IN },
      { offset: T.clear, transform: pose({ x: 0, y: g.clearDrop, s: 1, r: 0 }), easing: EASE },
      { offset: T.envelopeRest, transform: pose(g.rest) },
      { offset: 1, transform: pose(g.rest) },
    ];
    layers(envelope).forEach((layer, index) => {
      layer.style.transform = '';
      play(layer, envelopeFrames);
      // Behind the pieces from the moment it's clear of them (the same order among its layers).
      const before = Number(getComputedStyle(layer).zIndex) || 0;
      play(layer, [
        { offset: 0, zIndex: before },
        { offset: T.clear - 0.001, zIndex: before },
        { offset: T.clear, zIndex: index - 3 },
        { offset: 1, zIndex: index - 3 },
      ]);
    });
    play(part('.envelope__mask'), [
      { offset: 0, opacity: 1 },
      { offset: T.clear, opacity: 1 },
      { offset: T.clear + 0.04, opacity: 0 },
      { offset: 1, opacity: 0 },
    ]);

    // Letter and the other tucked pieces rise out of the pocket, then settle in their own places.
    play(letter, [
        { offset: 0, transform: pose(g.letterTuck) },
        { offset: T.flapEnd, transform: pose(g.letterTuck), easing: EASE },
        { offset: T.rise, transform: pose(g.letterRisen) },
        { offset: T.rise + 0.04, transform: pose(g.letterRisen), easing: EASE },
        { offset: T.letterRest, transform: settled(letter) },
        { offset: 1, transform: settled(letter) },
    ]);
    // Over a painted background: the cut at the envelope's edge follows it down as it sinks, and
    // is let go once the pieces are clear (where the paper strip would have faded).
    const clip = clipsTuck(content);
    if (clip) {
      [letter, ...g.pieces.map(({ el }) => el)].forEach((el) => (el.style.clipPath = ''));
      play(letter, [
        { offset: 0, clipPath: tuckClip(g.letterClip[0]) },
        { offset: T.flapEnd, clipPath: tuckClip(g.letterClip[0]), easing: EASE },
        { offset: T.rise, clipPath: tuckClip(g.letterClip[1]) },
        { offset: T.clear, clipPath: tuckClip(g.letterClip[1]) },
        { offset: T.clear + 0.001, clipPath: NO_CLIP },
        { offset: 1, clipPath: NO_CLIP },
      ]);
    }
    g.pieces.forEach(({ el, tuck, risen, clip: cut }, index) => {
      const lag = 0.03 * (index + 1);
      if (clip) {
        play(el, [
          { offset: 0, clipPath: tuckClip(cut[0]) },
          { offset: T.flapEnd + lag, clipPath: tuckClip(cut[0]), easing: EASE },
          { offset: T.rise + lag, clipPath: tuckClip(cut[1]) },
          { offset: Math.max(T.clear, T.rise + lag), clipPath: tuckClip(cut[1]) },
          { offset: Math.max(T.clear, T.rise + lag) + 0.001, clipPath: NO_CLIP },
          { offset: 1, clipPath: NO_CLIP },
        ]);
      }
      play(el, [
          { offset: 0, transform: pose(tuck) },
          { offset: T.flapEnd + lag, transform: pose(tuck), easing: EASE },
          { offset: T.rise + lag, transform: pose(risen) },
          { offset: T.clear + lag, transform: pose(risen), easing: EASE },
          { offset: Math.min(1, T.letterRest + lag * 1.5), transform: settled(el) },
          { offset: 1, transform: settled(el) },
      ]);
    });
    const shade: Keyframe[] = [
      { offset: 0, opacity: 1 },
      { offset: T.flapEnd + 0.08, opacity: 1 },
      { offset: T.clear + 0.06, opacity: 0 },
      { offset: 1, opacity: 0 },
    ];
    content.querySelectorAll('[data-tuck-shade]').forEach((el) => play(el, shade));

    // The napkin, sprig and tag are set down one after another, each from a little above and
    // turned a touch further, as if placed by hand.
    placedPieces(content).forEach((el, index) => {
      const start = T.placeStart + T.placeStep * index;
      const r = restTilt(el);
      const from = `translate(${index % 2 ? 10 : -12}px, -22px) scale(1.06) rotate(${(r + (index % 2 ? -7 : 7)).toFixed(2)}deg)`;
      play(el, [
          { offset: 0, opacity: 0, transform: from },
          { offset: start, opacity: 0, transform: from, easing: EASE_OUT },
          { offset: Math.min(1, start + T.placeLength), opacity: 1, transform: settled(el) },
          { offset: 1, opacity: 1, transform: settled(el) },
      ]);
    });

    Promise.all(animations.map((a) => a.finished))
      .then(() => {
        if (closing) {
          // Everything is back where the CSS draws it closed; hand the tuck back to inline styles.
          letter.style.transform = pose(g.letterTuck);
          g.pieces.forEach(({ el, tuck }) => (el.style.transform = pose(tuck)));
          layers(envelope).forEach((layer) => (layer.style.transform = ''));
          if (clip) {
            letter.style.clipPath = tuckClip(g.letterClip[0]);
            g.pieces.forEach(({ el, clip: cut }) => (el.style.clipPath = tuckClip(cut[0])));
          }
        } else {
          // The pieces end at rest, which their CSS draws; the envelope is held at its place in
          // the spread by an inline pose (re-measured on resize once open).
          letter.style.transform = '';
          g.pieces.forEach(({ el }) => (el.style.transform = ''));
          layers(envelope).forEach((layer) => (layer.style.transform = pose(g.rest)));
        }
        animations.forEach((a) => a.cancel());
        onSettled(closing ? 'closed' : 'open');
      })
      .catch(() => {
        // Cancelled (unmounted, or the phase changed mid-way): nothing to settle.
      });

    return () => animations.forEach((a) => a.cancel());
  }, [contentRef, envelopeRef, letterRef, slotRef, phase, onSettled]);
}
