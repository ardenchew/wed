import type { Event } from '../types';
import { resolveAsset } from '../utils/asset';

/** The card's paper, its feathered edges included (scripts/make-attire-paper.py). */
export const ATTIRE_PAPER = resolveAsset('/attire-paper.webp');

/** What to wear to an event: the Schedule page's "Attire" link opens it (AttireGuideDialog). */
export interface AttireGuide {
  /** The dress code, as the link and the dialog's title show it. */
  title: string;
  /** Cloudinary public id of a 3:4 watercolor: four figures across the middle, paper all around. */
  image: string;
  alt: string;
  summary: string;
  ladies: string;
  gentlemen: string;
}

/**
 * Events are managed on the admin page, so each guide finds its event by name ("Banquet Dinner"),
 * ignoring case. An event that matches none shows no attire.
 */
const GUIDES: { event: RegExp; guide: AttireGuide }[] = [
  {
    event: /\bcourthouse\b/i,
    guide: {
      title: 'Formal',
      image: 'wed/site/attire_1',
      alt: 'Watercolor of four guests: a floor-length black gown, an ankle-length dark blue gown, a navy suit with brown shoes and a black suit with black shoes.',
      summary: 'Classic formal wear. Dark colors preferred.',
      ladies: 'An ankle-length or maxi dress. Please avoid white.',
      gentlemen: 'A dark suit, such as navy or black.',
    },
  },
  {
    event: /\bwine tasting\b/i,
    guide: {
      title: 'Summer Semi-Formal',
      image: 'wed/site/attire_2',
      alt: 'Watercolor of four guests: a yellow floral sundress, a light brown slip dress, a pastel green shirt with cream linen pants and a light blue shirt with navy pants.',
      summary: 'Bright colors and light fabrics.',
      ladies: 'A sundress or midi dress, floral or solid.',
      gentlemen: 'A nice shirt and pants, jacket optional.',
    },
  },
  {
    event: /\bbanquet\b/i,
    guide: {
      title: 'Taiwanese or Western Formal',
      image: 'wed/site/attire_3',
      alt: 'Watercolor of four guests: an emerald green qipao, a floor-length blue satin gown, a dark grey suit and a dark blue suit.',
      summary: 'Formal wear in either tradition, whichever you feel most comfortable in.',
      ladies: 'A qipao or a floor-length gown. Please avoid white and red.',
      gentlemen: 'A dark suit, such as grey or navy.',
    },
  },
];

export function attireGuideFor(event: Pick<Event, 'name'>): AttireGuide | undefined {
  return GUIDES.find((entry) => entry.event.test(event.name))?.guide;
}
