import { resolveAsset } from './asset';

/**
 * The hand-off from sign-in (Landing) to Home, as one continuous move: the sign-in card grows into
 * Home's page inside the green border, "Emily", "&" and "Arden" glide up into the masthead (the
 * "&" onto the logo's own ampersand), and the divider under them moves to the masthead's and then widens to
 * its length. Then Home's own details (the envelope, logo, menu and vines) fade in.
 *
 * It runs in a layer over the whole screen made of copies of the sign-in page's pieces, so it
 * carries on while the route changes underneath: `beginSignInHandoff` lays the copies exactly over
 * the sign-in page, the caller navigates to Home, and `toHome` measures Home's matching pieces
 * and moves the copies onto them before fading the layer away.
 */

/** Fonts on Home's first screen that Landing doesn't use itself (the seal, stamp and hint). */
const HOME_FONTS = ['1em "Bacasime Antique"', '1em "Reenie Beanie"'];
/** Images on Home's first screen: the masthead logo and the border's vines. */
const HOME_IMAGES = ['logo.svg', 'vine.svg'];

let preloading: Promise<void> | null = null;

function preloadImage(path: string): Promise<void> {
  const img = new Image();
  img.src = resolveAsset(path);
  return img.decode().catch(() => undefined);
}

/** Starts loading Home's fonts and images (once); resolves when they're in, never rejects. */
export function preloadHome(): Promise<void> {
  if (!preloading) {
    const fonts =
      typeof document !== 'undefined' && document.fonts
        ? HOME_FONTS.map((font) => document.fonts.load(font).then(() => undefined, () => undefined))
        : [];
    preloading = Promise.all([...fonts, ...HOME_IMAGES.map(preloadImage)]).then(() => undefined);
  }
  return preloading;
}

/** Resolves after `ms` milliseconds. */
export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/** The longest to wait for a phone's keyboard to close and the card to scroll back down. */
const SETTLE_MAX_MS = 900;
/** How long the page must hold still to count as settled on a phone, which scrolls it itself. */
const SETTLE_STILL_MS = 100;

/**
 * Brings the sign-in page back to rest before the hand-off copies it: closes the on-screen
 * keyboard, waits for it to go, and scrolls the page back to its top. A phone scrolls the page to
 * keep the field above the keyboard, so after Enter the card would otherwise start the move half off
 * the top of the screen. Returns at once when the page is already at rest (a mouse and keyboard).
 */
export async function settleSignInPage(): Promise<void> {
  const viewport = window.visualViewport;
  const touch = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();

  // The keyboard covers the window without resizing it: only the visual viewport gets shorter.
  const keyboardOpen = () =>
    !!viewport && window.innerHeight - viewport.height * viewport.scale > 100;
  const atTop = () => window.scrollY < 1 && (!viewport || viewport.scale > 1.01 || viewport.offsetTop < 1);

  const deadline = performance.now() + SETTLE_MAX_MS;
  let stillSince: number | null = null;
  let scrolling = false;
  while (performance.now() < deadline) {
    if (!keyboardOpen() && atTop()) {
      stillSince ??= performance.now();
      if (!touch || performance.now() - stillSince >= SETTLE_STILL_MS) break;
    } else {
      stillSince = null;
      if (!keyboardOpen() && !scrolling) {
        scrolling = true;
        window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
      }
    }
    await nextFrame();
  }
  if (window.scrollY !== 0) {
    window.scrollTo(0, 0);
    await nextFrame();
  }
}

/** The sign-in page's green, which is also Home's border. */
const GROUND = '#56684c';
/** The names and divider travelling up together (the card grows a little longer). */
const MOVE_MS = 560;
/** Then the divider widening to the masthead's length. */
const WIDEN_MS = 340;
const MORPH_MS = MOVE_MS + WIDEN_MS;
const MOVED = MOVE_MS / MORPH_MS;
/** Home's own details fading in once the pieces are in place. */
const REVEAL_MS = 320;
/** With reduced motion: a plain cross-fade from the sign-in page to Home. */
const CROSSFADE_MS = 220;
/** How long to wait for Home to appear before giving up on the move and just fading. */
const HOME_TIMEOUT_MS = 2000;
const EASE = 'cubic-bezier(0.65, 0, 0.35, 1)';

type Box = { left: number; top: number; width: number; height: number };

function boxOf(el: Element): Box {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}

const center = (b: Box) => ({ x: b.left + b.width / 2, y: b.top + b.height / 2 });

const px = (b: Box) => ({
  left: `${b.left}px`,
  top: `${b.top}px`,
  width: `${b.width}px`,
  height: `${b.height}px`,
});

/** A copy of `el`, fixed at its place on screen, keeping how its text looks. */
function pinnedCopy(el: HTMLElement, layer: HTMLElement): { copy: HTMLElement; from: Box } {
  const from = boxOf(el);
  const cs = getComputedStyle(el);
  const copy = el.cloneNode(true) as HTMLElement;
  copy.removeAttribute('id');
  copy.setAttribute('aria-hidden', 'true');
  Object.assign(copy.style, {
    position: 'fixed',
    margin: '0',
    boxSizing: 'border-box',
    ...px(from),
    minWidth: '0',
    minHeight: '0',
    fontFamily: cs.fontFamily,
    fontSize: cs.fontSize,
    fontStyle: cs.fontStyle,
    fontWeight: cs.fontWeight,
    lineHeight: cs.lineHeight,
    letterSpacing: cs.letterSpacing,
    color: cs.color,
    whiteSpace: 'nowrap',
    opacity: cs.opacity,
  });
  layer.append(copy);
  return { copy, from };
}

/** Where `el` will land on Home: its box once Home is on screen. */
function findOnHome(selector: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(selector);
}

/**
 * Home is measured at its top: scrolled, its masthead has folded the names away. A phone's browser
 * can put sign-in's scroll back a moment after Home opens, so there it must hold still at the top
 * for a beat first.
 */
async function holdHomeAtTop(): Promise<void> {
  const touch = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  const deadline = performance.now() + SETTLE_MAX_MS;
  let stillSince = performance.now();
  window.scrollTo(0, 0);
  while (touch && performance.now() < deadline && performance.now() - stillSince < SETTLE_STILL_MS) {
    await nextFrame();
    if (window.scrollY > 0) {
      window.scrollTo(0, 0);
      stillSince = performance.now();
    }
  }
}

async function waitForHome(): Promise<boolean> {
  const deadline = performance.now() + HOME_TIMEOUT_MS;
  while (performance.now() < deadline) {
    if (findOnHome('.letter-home__frame') && findOnHome('.home-masthead__rule')) {
      await holdHomeAtTop();
      // Two frames for the masthead to size its divider around the menu.
      await nextFrame();
      await nextFrame();
      return true;
    }
    await nextFrame();
  }
  return false;
}

/** Home's page: the paper inside the green border's inner edge. */
function homePaperBox(): Box | null {
  const frame = findOnHome('.letter-home__frame');
  if (!frame) return null;
  const outer = boxOf(frame);
  const cs = getComputedStyle(frame);
  const top = parseFloat(cs.borderTopWidth);
  const right = parseFloat(cs.borderRightWidth);
  const bottom = parseFloat(cs.borderBottomWidth);
  const left = parseFloat(cs.borderLeftWidth);
  return {
    left: outer.left + left,
    top: outer.top + top,
    width: outer.width - left - right,
    height: outer.height - top - bottom,
  };
}

export interface SignInHandoff {
  /** Call once the app has navigated to Home: moves the pieces into place and fades the layer. */
  toHome(): Promise<void>;
}

/**
 * Lays copies of the sign-in page's card, names and divider over it, exactly where they are, so
 * the page underneath can change to Home unseen. Returns null if the sign-in page isn't there.
 */
export function beginSignInHandoff(): SignInHandoff | null {
  const hero = document.querySelector<HTMLElement>('.landing-hero');
  const card = hero?.querySelector<HTMLElement>('.postcard');
  const row = hero?.querySelector<HTMLElement>('.landing-names__row');
  const rule = hero?.querySelector<HTMLElement>('.landing-names__rule');
  if (!hero || !card || !row || !rule) return null;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const layer = document.createElement('div');
  layer.className = 'signin-handoff';
  layer.setAttribute('aria-hidden', 'true');
  Object.assign(layer.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '1000',
    pointerEvents: 'none',
    background: GROUND,
    overflow: 'hidden',
  });
  // The card's frame is drawn in the ground's colour.
  layer.style.setProperty('--landing-ground', GROUND);

  // The card: its paper and frame grow; what's printed on it fades.
  const { copy: cardCopy, from: cardFrom } = pinnedCopy(card, layer);
  cardCopy.style.aspectRatio = 'auto';

  // The names, word by word, and the divider.
  const [emily, amp, arden] = Array.from(row.children) as HTMLElement[];
  const words = [emily, amp, arden].filter(Boolean).map((el) => pinnedCopy(el, layer));
  // The divider in two halves, like Home's divider ends (dots and line, line and dots), meeting
  // in the middle so together they draw the sign-in page's divider exactly.
  const ruleFrom = boxOf(rule);
  const ruleStyle = getComputedStyle(rule);
  const halfWidth = ruleFrom.width / 2;
  const halves = [0, 1].map((side) => {
    const half = document.createElement('div');
    Object.assign(half.style, {
      position: 'fixed',
      display: 'flex',
      alignItems: 'center',
      gap: '0.55rem',
      color: ruleStyle.color,
      opacity: ruleStyle.opacity,
      ...px({ ...ruleFrom, left: ruleFrom.left + side * halfWidth, width: halfWidth }),
    });
    const dots = document.createElement('span');
    dots.className = 'landing-names__dots';
    const line = document.createElement('span');
    line.className = 'landing-names__line';
    // Half the divider's line each, so the two meet as one.
    line.style.flexGrow = '1.1';
    half.append(...(side === 0 ? [dots, line] : [line, dots]));
    layer.append(half);
    return half;
  });

  document.body.append(layer);

  const fadeOut = (ms: number) =>
    layer
      .animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' })
      .finished.catch(() => undefined)
      .then(() => layer.remove());

  return {
    async toHome() {
      try {
        await morphToHome();
      } catch (error) {
        console.error('Sign-in hand-off:', error);
      } finally {
        // Whatever happens, the layer goes: it must never be left over Home.
        if (layer.isConnected) await fadeOut(REVEAL_MS);
      }
    },
  };

  async function morphToHome() {
    const ready = await waitForHome();
    if (!ready || reduceMotion) {
      await fadeOut(reduceMotion ? CROSSFADE_MS : REVEAL_MS);
      return;
    }

    const paper = homePaperBox();
    const homeRow = findOnHome('.home-masthead__row');
    const homeWords = homeRow ? (Array.from(homeRow.children) as HTMLElement[]) : [];
    const homeRule = findOnHome('.home-masthead__rule');
    const running: Animation[] = [];
    const timing = { duration: MORPH_MS, easing: 'linear', fill: 'forwards' as const };

    // The card grows into the page; its print fades in the first part of the way.
    if (paper) {
      const grown = Math.min(1, MOVED + 0.15);
      running.push(
        cardCopy.animate(
          [
            { ...px(cardFrom), offset: 0, easing: EASE },
            { ...px(paper), offset: grown },
            { ...px(paper), offset: 1 },
          ],
          timing,
        ),
      );
      // A wrapper with no box of its own (the cable car's <picture>) can't fade: fade what's in it.
      const faders = Array.from(cardCopy.children).flatMap((child) =>
        getComputedStyle(child).display === 'contents' ? Array.from(child.children) : [child],
      );
      for (const child of faders) {
        running.push(
          (child as HTMLElement).animate([{ opacity: 1 }, { opacity: 0 }], {
            duration: MOVE_MS * 0.45,
            easing: 'ease-out',
            fill: 'forwards',
          }),
        );
      }
    }

    // Each name glides and shrinks onto its place in the masthead. The "&" lands on the logo's
    // ampersand (the face of the logo's coin) and stays; if the coin is showing its stamp instead,
    // it fades as it goes so the stamp can take its place.
    words.forEach(({ copy, from }, i) => {
      const isAmp = i === 1;
      const ampFace = isAmp ? homeWords[i]?.querySelector<HTMLElement>('.home-logo__face--amp') : null;
      const coin = ampFace?.closest<HTMLElement>('.home-logo__coin');
      const ampShowing = !!ampFace && !!coin && getComputedStyle(coin).transform === 'none';
      const target = ampShowing ? ampFace : homeWords[i];
      if (!target) return;
      const to = boxOf(target);
      const scale =
        parseFloat(getComputedStyle(target).fontSize) / parseFloat(copy.style.fontSize) || 1;
      const a = center(from);
      const b = center(to);
      const fades = isAmp && !ampShowing;
      const landed = {
        transform: `translate(${b.x - a.x}px, ${b.y - a.y}px) scale(${fades ? scale * 0.6 : scale})`,
        opacity: fades ? 0 : 1,
      };
      running.push(
        copy.animate(
          [
            { transform: 'none', opacity: 1, offset: 0, easing: EASE },
            { ...landed, offset: MOVED },
            { ...landed, offset: 1 },
          ],
          timing,
        ),
      );
    });

    // The divider travels with the names to the masthead at its own length, then its halves
    // part, each stretching to its end of Home's divider, to make room for the page's name.
    const homeEnds = homeRule
      ? Array.from(homeRule.querySelectorAll<HTMLElement>('.home-masthead__rule-end'))
      : [];
    if (homeRule && homeEnds.length === 2) {
      const b = center(boxOf(homeRule));
      const top = `${b.y - ruleFrom.height / 2}px`;
      const height = `${ruleFrom.height}px`;
      halves.forEach((half, side) => {
        const end = boxOf(homeEnds[side]);
        running.push(
          half.animate(
            [
              {
                ...px({ ...ruleFrom, left: ruleFrom.left + side * halfWidth, width: halfWidth }),
                offset: 0,
                easing: EASE,
              },
              {
                left: `${b.x - halfWidth + side * halfWidth}px`,
                top,
                width: `${halfWidth}px`,
                height,
                offset: MOVED,
                easing: EASE,
              },
              { left: `${end.left}px`, top, width: `${end.width}px`, height, offset: 1 },
            ],
            timing,
          ),
        );
        // Home's ends give the line its full share again.
        const line = half.querySelector<HTMLElement>('.landing-names__line');
        if (line) {
          running.push(
            line.animate(
              [
                { flexGrow: 1.1, offset: 0 },
                { flexGrow: 1.1, offset: MOVED, easing: EASE },
                { flexGrow: 2.2, offset: 1 },
              ],
              timing,
            ),
          );
        }
      });
    }

    await Promise.all(running.map((anim) => anim.finished.catch(() => undefined)));
    await fadeOut(REVEAL_MS);
  }
}
