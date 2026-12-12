import { useSearchParams } from 'react-router';

/**
 * PREVIEW ONLY: Home's background, to compare two watercolour redwood paintings before choosing one.
 * `a` is the two groves in the bottom corners, `b` the full forest behind everything, `none`
 * today's paper. Chosen with `?bg=` in the hash (#/home?bg=a) or the switch in the corner
 * (BackgroundSwitch), and remembered for the visit.
 */
export type HomeBackground = 'none' | 'a' | 'b';

const KEY = 'home-bg-preview';

const parse = (value: string | null): HomeBackground | null =>
  value === 'a' || value === 'b' || value === 'none' ? value : null;

export function useHomeBackground(): HomeBackground {
  const [params] = useSearchParams();
  const fromUrl = parse(params.get('bg'));
  if (fromUrl) {
    try {
      sessionStorage.setItem(KEY, fromUrl);
    } catch {
      // Private mode: just not remembered.
    }
    return fromUrl;
  }
  try {
    return parse(sessionStorage.getItem(KEY)) ?? 'none';
  } catch {
    return 'none';
  }
}
