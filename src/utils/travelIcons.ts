import type { TravelCategoryId } from '../config/travel';

/**
 * Line icons for the Recommendations categories, drawn in `currentColor`: white inside a map pin
 * or list pin, the category's colour on its filter. The same icon in all three places ties a pin
 * back to its filter.
 */
const icon = (paths: string) =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

/** The starred hotel's pin, in place of a number. */
export const STAR_ICON =
  '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 1.8l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.9l-6.4 3.5L7 14.3l-5.3-5 7.2-.9z"/></svg>';

export const CATEGORY_ICONS: Record<TravelCategoryId, string> = {
  // Fork and knife.
  food: icon(
    '<path d="M7 3v7a2 2 0 0 0 2 2v9"/><path d="M11 3v7a2 2 0 0 1-2 2"/><path d="M9 3v6"/><path d="M17 21V3c-2 1-3 4-3 7v3h3"/>',
  ),
  // A compass.
  things: icon('<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>'),
  // A cocktail glass.
  bars: icon('<path d="M4 4h16l-8 9z"/><path d="M12 13v7"/><path d="M8 20h8"/>'),
  // A bunch of grapes: three over two over one, hanging from a stem with a leaf.
  wineries: icon(
    '<circle cx="7.5" cy="10" r="2"/><circle cx="12" cy="10" r="2"/><circle cx="16.5" cy="10" r="2"/><circle cx="9.75" cy="14.2" r="2"/><circle cx="14.25" cy="14.2" r="2"/><circle cx="12" cy="18.4" r="2"/><path d="M12 8V3.5"/><path d="M12 5.5c1-1.8 3.2-2.4 5-1.6-.6 1.8-2.8 2.6-5 1.6z"/>',
  ),
};
