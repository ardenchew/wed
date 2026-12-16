/**
 * The Travel page: its sections and the places each one puts on the map.
 *
 * Every guest sees the same thing here, so it lives in the code rather than the API, except the
 * itinerary: its places are the guest's own invited events, from the API.
 *
 * PLACEHOLDER: the recommendations below are stand-ins. The airports and hotels are real.
 */

export { TRAVEL_PATH } from './nav';

/** See VITE_GOOGLE_MAPS_API_KEY in vite-env.d.ts: public, and restricted to the site's domains. */
export const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
export const GOOGLE_MAPS_MAP_ID = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID';

/** Whether the Travel map can be drawn: without a key the page lists the places alone. */
export const hasTravelMap = Boolean(GOOGLE_MAPS_API_KEY);

export type TravelSectionId = 'lodging' | 'flights' | 'recommendations' | 'itinerary';

export type TravelPlace = {
  id: string;
  name: string;
  /** A short label over the name, such as "Hotel" or "Coffee". */
  kind: string;
  position: { lat: number; lng: number };
  blurb: string;
  /** What "Open in Google Maps" searches for; the name plus the city when not given. */
  mapsQuery?: string;
  /** A ready-made Google Maps link, used instead of a search (an event's own map link). */
  mapsUrl?: string;
  /** The place's own site, such as a hotel's booking page. */
  url?: string;
  urlLabel?: string;
};

export type TravelSection = {
  id: TravelSectionId;
  label: string;
  intro: string;
  /** Lodging only: the intro for a guest invited to stay in someone's home, under that invitation. */
  introWithStay?: string;
  places: TravelPlace[];
  /** Other spots the map keeps in frame with the pins (Flights: a little of the city). */
  frameAlso?: google.maps.LatLngLiteral[];
  /** A part of the city shaded on the map, with a note in the list (Lodging: where not to stay). */
  avoid?: TravelAvoidArea;
};

/** How a guest's stay is selected (map house and list card), alongside the places' own ids. */
export const STAY_SELECTION_ID = 'stay';

export type TravelAvoidArea = {
  /** On the map, over the shading. */
  label: string;
  /**
   * Where the label sits, squarely on the shading: along Market by 6th, shaded on both sides. The
   * map keeps this spot in frame, so some of the area always shows; the label itself may be cut
   * off at a narrow map's edge.
   */
  labelAt: google.maps.LatLngLiteral;
  /** The note under the section's intro, after the swatch. */
  note: string;
  /** The outline, as one shape. Rough on purpose: it's a hint, not a boundary. */
  path: google.maps.LatLngLiteral[];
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
        blurb: 'About 30 minutes to the city. The easiest choice for most guests.',
        mapsQuery: 'San Francisco International Airport',
      },
      {
        id: 'oak',
        name: 'Oakland International (OAK)',
        kind: 'Airport',
        position: { lat: 37.7126, lng: -122.2197 },
        blurb: 'About 45 minutes to the city. Often a cheaper alternative to SFO.',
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
      'The three hotels we recommend: two a block apart in Japantown, and one atop Nob Hill. Book early: May is busy in the city.',
    introWithStay:
      'If you’d rather have a hotel, these are the three we recommend: two a block apart in Japantown, and one atop Nob Hill. Book early: May is busy in the city.',
    places: [
      {
        id: 'hotel-kabuki',
        name: 'Hotel Kabuki',
        kind: 'Hotel',
        position: { lat: 37.78558, lng: -122.42894 },
        blurb: 'In Japantown on Post Street, beside the Japan Center.',
        mapsQuery: 'Hotel Kabuki, 1625 Post St, San Francisco, CA 94115',
      },
      {
        id: 'fairmont',
        name: 'The Fairmont',
        kind: 'Hotel',
        position: { lat: 37.79239, lng: -122.41044 },
        blurb: 'Atop Nob Hill on Mason Street, with the cable cars passing the door.',
        mapsQuery: 'Fairmont San Francisco, 950 Mason St, San Francisco, CA 94108',
      },
      {
        id: 'kimpton-enso',
        name: 'Kimpton Hotel Enso',
        kind: 'Hotel',
        position: { lat: 37.78673, lng: -122.43026 },
        blurb: 'In Japantown at Sutter and Buchanan, a block from Hotel Kabuki.',
        mapsQuery: 'Kimpton Hotel Enso, 1800 Sutter St, San Francisco, CA 94115',
      },
    ],
    avoid: {
      label: 'Kindly avoid hotels here',
      labelAt: { lat: 37.779, lng: -122.408 },
      note: 'We’d skip hotels in the shaded area (the Tenderloin, Civic Center and SoMa): it can feel rough on foot, especially at night.',
      // The Tenderloin and Civic Center north of Market, SoMa south of it, as one rough outline.
      path: [
        { lat: 37.7856, lng: -122.4214 }, // Van Ness & Geary
        { lat: 37.787, lng: -122.4098 }, // Geary & Mason
        { lat: 37.7843, lng: -122.4086 }, // Mason & Market
        { lat: 37.7946, lng: -122.3948 }, // Market & the Embarcadero
        { lat: 37.7785, lng: -122.3893 }, // the Embarcadero & King
        { lat: 37.7706, lng: -122.403 }, // Townsend & 7th
        { lat: 37.77, lng: -122.411 }, // Division & 9th
        { lat: 37.7697, lng: -122.4196 }, // Mission & 13th
        { lat: 37.7752, lng: -122.4193 }, // Market & Van Ness
      ],
    },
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
  {
    id: 'itinerary',
    label: 'Itinerary',
    // No intro: the days and times say what it is.
    intro: '',
    // Filled from the guest's invited events on the page.
    places: [],
  },
];

/** A Google Maps search link for a place, which opens the app on phones. */
export function googleMapsLink(place: TravelPlace): string {
  if (place.mapsUrl) return place.mapsUrl;
  return googleMapsSearch(place.mapsQuery ?? `${place.name}, San Francisco, CA`);
}

export function googleMapsSearch(query: string): string {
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
