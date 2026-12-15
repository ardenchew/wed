/**
 * The Travel page: its sections and the places each one puts on the map.
 *
 * Every guest sees the same thing here, so it lives in the code rather than the API.
 *
 * PLACEHOLDER: the lodging and recommendations below are stand-ins for the prototype. Swap them for
 * the real room blocks and picks before this goes live. The airports are real.
 */

export { TRAVEL_PATH } from './nav';

/** See VITE_GOOGLE_MAPS_API_KEY in vite-env.d.ts: public, and restricted to the site's domains. */
export const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
export const GOOGLE_MAPS_MAP_ID = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID';

/** Whether the Travel map can be drawn: without a key the page lists the places alone. */
export const hasTravelMap = Boolean(GOOGLE_MAPS_API_KEY);

export type TravelSectionId = 'lodging' | 'flights' | 'recommendations';

export type TravelPlace = {
  id: string;
  name: string;
  /** A short label over the name, such as "Hotel" or "Coffee". */
  kind: string;
  position: { lat: number; lng: number };
  blurb: string;
  /** What "Open in Google Maps" searches for; the name plus the city when not given. */
  mapsQuery?: string;
  /** The place's own site, such as a hotel's booking page. */
  url?: string;
  urlLabel?: string;
};

export type TravelSection = {
  id: TravelSectionId;
  label: string;
  intro: string;
  places: TravelPlace[];
  /** Other spots the map keeps in frame with the pins (Flights: a little of the city). */
  frameAlso?: google.maps.LatLngLiteral[];
};

export const TRAVEL_SECTIONS: TravelSection[] = [
  {
    id: 'flights',
    label: 'Flights',
    intro:
      'Three airports serve the Bay Area. SFO is the closest and has the most flights; Oakland is often cheaper and just across the bay.',
    // A little of the city and the peninsula, as well as the three airports.
    frameAlso: [{ lat: 37.7749, lng: -122.4194 }],
    places: [
      {
        id: 'sfo',
        name: 'San Francisco International (SFO)',
        kind: 'Airport',
        position: { lat: 37.6213, lng: -122.379 },
        blurb: 'About 30 minutes to the city by BART or car. The easiest choice for most guests.',
        mapsQuery: 'San Francisco International Airport',
      },
      {
        id: 'oak',
        name: 'Oakland International (OAK)',
        kind: 'Airport',
        position: { lat: 37.7126, lng: -122.2197 },
        blurb: 'About 35 minutes to the city by BART, more by car across the Bay Bridge at rush hour.',
        mapsQuery: 'Oakland International Airport',
      },
      {
        id: 'sjc',
        name: 'San José Mineta International (SJC)',
        kind: 'Airport',
        position: { lat: 37.3639, lng: -121.9289 },
        blurb: 'About an hour’s drive south of the city. Worth it only for a much better fare.',
        mapsQuery: 'San Jose Mineta International Airport',
      },
    ],
  },
  {
    id: 'lodging',
    label: 'Lodging',
    intro:
      'A few places to stay, all an easy ride from the weekend’s events. Book early: May is busy in the city.',
    places: [
      {
        id: 'hotel-kabuki',
        name: 'Hotel Kabuki',
        kind: 'Hotel',
        position: { lat: 37.7853, lng: -122.4302 },
        blurb: 'Placeholder. Japantown, quiet and central, with a garden courtyard.',
      },
      {
        id: 'proper',
        name: 'San Francisco Proper',
        kind: 'Hotel',
        position: { lat: 37.7811, lng: -122.4122 },
        blurb: 'Placeholder. Mid-Market, a short walk to City Hall and Hayes Valley.',
      },
      {
        id: 'fairmont',
        name: 'Fairmont San Francisco',
        kind: 'Hotel',
        position: { lat: 37.7924, lng: -122.4102 },
        blurb: 'Placeholder. Atop Nob Hill, with the cable cars at the door.',
      },
    ],
  },
  {
    id: 'recommendations',
    label: 'Recommendations',
    intro: 'Some of our favorite things to eat, see and do while you’re in town.',
    places: [
      {
        id: 'rich-table',
        name: 'Rich Table',
        kind: 'Dinner',
        position: { lat: 37.7757, lng: -122.4232 },
        blurb: 'Placeholder. An Emily and Arden favorite. Order the sardine chips.',
      },
      {
        id: 'zuni',
        name: 'Zuni Café',
        kind: 'Lunch',
        position: { lat: 37.7735, lng: -122.4216 },
        blurb: 'Placeholder. The roast chicken for two is worth the wait.',
      },
      {
        id: 'tartine',
        name: 'Tartine Bakery',
        kind: 'Coffee & pastry',
        position: { lat: 37.7614, lng: -122.4241 },
        blurb: 'Placeholder. Morning buns in the Mission, then a walk to Dolores Park.',
      },
      {
        id: 'ferry-building',
        name: 'Ferry Building',
        kind: 'Market',
        position: { lat: 37.7955, lng: -122.3937 },
        blurb: 'Placeholder. Food stalls on the water; the farmers market runs Saturday mornings.',
      },
      {
        id: 'golden-gate-park',
        name: 'Golden Gate Park',
        kind: 'Outdoors',
        position: { lat: 37.7694, lng: -122.4862 },
        blurb: 'Placeholder. Gardens, museums and bison, three miles long.',
      },
      {
        id: 'lands-end',
        name: 'Lands End Trail',
        kind: 'Outdoors',
        position: { lat: 37.7802, lng: -122.5115 },
        blurb: 'Placeholder. A cliffside walk with views of the Golden Gate Bridge.',
      },
    ],
  },
];

/** A Google Maps search link for a place, which opens the app on phones. */
export function googleMapsLink(place: TravelPlace): string {
  const query = place.mapsQuery ?? `${place.name}, San Francisco, CA`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/**
 * Opening flights for the map, from New York to San Francisco (TravelMapIntro): `flat` over the
 * parchment map, `earth` on Google's 3D globe. Prototypes, previewed with `?intro=` on Travel.
 */
export type TravelMapIntro = 'flat' | 'earth' | 'plane' | 'earth-plane';

/** The cartoon plane's flight (PlaneFlight): it lands at SFO, starting this close over home. */
export const PLANE_LANDING = { lat: 37.6213, lng: -122.379 };
export const PLANE_START_ZOOM = 10;

/** Where the parchment map waits under the 3D plane flight, at the scale the flight lands at. */
export const PLANE_LANDING_ZOOM = 11;

export const NEW_YORK = { lat: 40.7128, lng: -74.006 };

/** How close the flat flight starts over New York. */
export const FLAT_START_ZOOM = 11;

export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
