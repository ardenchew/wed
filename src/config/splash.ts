/** The stamp loaders, shown on Landing after sign-in while Home loads. Compare them at /#/splash. */
export const SPLASH_VARIANTS = [
  { id: 'snake', label: 'Snake', note: 'Black snakes run through the stamp’s lines.' },
  { id: 'turn', label: 'Quarter turns', note: 'Turns a quarter, rests, turns again.' },
  { id: 'hue', label: 'Colour wheel', note: 'Sage, gold and paper sweep round through the stamp.' },
  { id: 'fill', label: 'Ink fill', note: 'Ink rises through the outline, then drains away.' },
  { id: 'gilt', label: 'Gilt glint', note: 'A gold-leaf glint passes across the stamp.' },
  { id: 'flip', label: 'Seal flip', note: 'Flips like a coin, showing its mirrored seal side.' },
  { id: 'breathe', label: 'Breathe', note: 'Swells slightly in a soft sage glow.' },
  { id: 'press', label: 'Press', note: 'Lifts and presses down, leaving an ink ring.' },
] as const;

export type SplashVariant = (typeof SPLASH_VARIANTS)[number]['id'];

/** The loader guests see after signing in. */
export const SIGN_IN_LOADER_VARIANT: SplashVariant = 'snake';

/** The shortest the loader stays up, so even a quick sign-in sees the stamp move. */
export const LOADER_MIN_MS = 1400;
/** Never hold guests on Landing for a slow request: Home shows its own loading states. */
export const LOADER_MAX_MS = 6000;
/** How long the loader takes to fade out before Home appears. */
export const LOADER_FADE_MS = 320;

export function isSplashVariant(value: unknown): value is SplashVariant {
  return SPLASH_VARIANTS.some(({ id }) => id === value);
}
