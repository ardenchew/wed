/** The stamp loaders. Compare them at /#/splash. */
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

/** The loader marked live on /#/splash (sign-in currently goes straight to Home, with none). */
export const SIGN_IN_LOADER_VARIANT: SplashVariant = 'snake';

export function isSplashVariant(value: unknown): value is SplashVariant {
  return SPLASH_VARIANTS.some(({ id }) => id === value);
}
