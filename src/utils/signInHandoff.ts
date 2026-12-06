import { resolveAsset } from './asset';

/**
 * The hand-off from sign-in (Landing) to Home. Landing loads what Home's first screen shows ahead
 * of time and keeps its card up until it's ready, then fades the card away to plain green. Home,
 * told it's arriving from sign-in, starts under a veil of that same green and fades it away, so
 * the green border stays put while the paper, envelope and masthead fade in, with nothing popping
 * in or reflowing afterwards.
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

/** Kept in memory only, so a reload of Home (a returning guest) never gets the veil. */
let arrivingFromSignIn = false;

/** Landing calls this just before it hands over to Home. */
export function markArrivalFromSignIn() {
  arrivingFromSignIn = true;
}

/** Whether Home is being opened by a sign-in that just finished. */
export function isArrivingFromSignIn() {
  return arrivingFromSignIn;
}

/** Home calls this once it has shown the veil, so later visits to Home open as usual. */
export function clearArrivalFromSignIn() {
  arrivingFromSignIn = false;
}
