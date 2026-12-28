/**
 * The Travel page: its sections and the places each one puts on the map.
 *
 * Every guest sees the same thing here, so it lives in the code rather than the API.
 *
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
  /** Recommendations: which filter it falls under, whose pick it is, and how pricey ($ to $$$). */
  category?: TravelCategoryId;
  pick?: TravelPick;
  price?: 1 | 2 | 3;
  /** The place's own site, such as a hotel's booking page. */
  url?: string;
  urlLabel?: string;
};

export type TravelCategoryId = 'food' | 'things' | 'bars' | 'wineries';

/** The Recommendations filters, in order. Each has its own pin colour and icon (see travelIcons). */
export const TRAVEL_CATEGORIES: { id: TravelCategoryId; label: string; empty: string }[] = [
  { id: 'food', label: 'Food', empty: 'Our food picks are coming soon.' },
  { id: 'things', label: 'Things to do', empty: 'Our picks of things to do are coming soon.' },
  { id: 'bars', label: 'Bars', empty: 'Our bar picks are coming soon.' },
  { id: 'wineries', label: 'Wineries', empty: 'Our winery picks are coming soon.' },
];

/** Whose recommendation it is. */
export type TravelPick = 'emily' | 'arden' | 'both';

export type TravelSection = {
  id: TravelSectionId;
  label: string;
  /** Over the list on phones, where it's a sheet pulled up over the map. */
  listTitle: string;
  intro: string;
  /** Lodging only: the intro for a guest invited to stay in someone's home, under that invitation. */
  introWithStay?: string;
  /** Lodging only: the intro when a hotel near a home they want to be close to is starred first. */
  introWithStarred?: string;
  places: TravelPlace[];
  /** Other spots the map keeps in frame with the pins (Flights: a little of the city). */
  frameAlso?: google.maps.LatLngLiteral[];
  /** Recommendations: a row of filters by category over the list. */
  filters?: boolean;
  /**
   * Categories the "All" view doesn't frame: their pins are still on the map, just out of the first
   * view, so it can show the rest up close (the wineries, an hour north, would shrink the city).
   * Chosen on their own, they're framed without the guest's home in the city, for the same reason.
   */
  allFramesWithout?: TravelCategoryId[];
  /** A part of the city shaded on the map, with a note in the list (Lodging: where not to stay). */
  avoid?: TravelAvoidArea;
};

/** How a guest's stay is selected (map house and list card), alongside the places' own ids. */
export const STAY_SELECTION_ID = 'stay';

/**
 * Hotels shown (starred, and first) only to guests who want to be near a particular home. Which
 * home each one is near is in the database (`stays.best_hotel`), not here: this file is public.
 */
export const NEARBY_HOTELS: TravelPlace[] = [
  {
    id: 'comfort-inn-by-the-bay',
    name: 'Comfort Inn by the Bay',
    kind: 'Hotel',
    position: { lat: 37.80093, lng: -122.42494 },
    blurb: 'On Van Ness Avenue at Lombard Street.',
    mapsQuery: 'Comfort Inn by the Bay, 2775 Van Ness Ave, San Francisco, CA 94109',
  },
];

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
    listTitle: 'Airports',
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
    listTitle: 'Where to stay',
    intro:
      'The three hotels we recommend: two a block apart in Japantown, and one atop Nob Hill. Book early: May is busy in the city.',
    introWithStay:
      'If you’d rather have a hotel, these are the three we recommend: two a block apart in Japantown, and one atop Nob Hill. Book early: May is busy in the city.',
    introWithStarred:
      'The starred hotel is our pick for you. We also recommend three others: two a block apart in Japantown, and one atop Nob Hill. Book early: May is busy in the city.',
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
    listTitle: 'Our favorites',
    // No intro: the filters say what's here.
    intro: '',
    filters: true,
    allFramesWithout: ['wineries'],
    places: [
      // Food
      {
        id: 'arsicault',
        name: 'Arsicault Bakery',
        kind: 'Bakery',
        category: 'food',
        pick: 'both',
        price: 1,
        position: { lat: 37.78343, lng: -122.45931 },
        blurb:
          'Kouign-amanns to die for. We tried a bunch in France, and none were as good as these. The almond croissant and the ham and cheese croissant are just as amazing. The lines are long, but they move fast.',
        mapsQuery: 'Arsicault Bakery, 397 Arguello Blvd, San Francisco, CA 94118',
      },
      {
        id: 'pineapple-king',
        name: 'Pineapple King Bakery',
        kind: 'Bakery',
        category: 'food',
        pick: 'both',
        price: 1,
        position: { lat: 37.76341, lng: -122.47847 },
        blurb: 'Better with butter. Cash-only buns that are fluffy, crispy and melt-in-your-mouth.',
        mapsQuery: 'Pineapple King Bakery, 1915 Irving St, San Francisco, CA 94122',
      },
      {
        id: 'saint-frank',
        name: 'Saint Frank Coffee',
        kind: 'Coffee',
        category: 'food',
        pick: 'both',
        price: 1,
        position: { lat: 37.79848, lng: -122.42208 },
        blurb:
          'If the seasonal orange crème latte is available, get nothing else. Some of the purest, highest-quality coffee the city has to offer, a short walk from our old neighborhood.',
        mapsQuery: 'Saint Frank Coffee, 2340 Polk St, San Francisco, CA 94109',
      },
      {
        id: 'the-mill',
        name: 'The Mill',
        kind: 'Coffee',
        category: 'food',
        pick: 'emily',
        price: 1,
        position: { lat: 37.77649, lng: -122.43789 },
        blurb: 'Our new local spot. Quaint, with fantastic baked goods and coffee to match.',
        mapsQuery: 'The Mill, 736 Divisadero St, San Francisco, CA 94117',
      },
      {
        id: 'early-to-rise',
        name: 'Early to Rise',
        kind: 'Brunch',
        category: 'food',
        pick: 'both',
        price: 2,
        position: { lat: 37.77722, lng: -122.4419 },
        blurb:
          'Our neighborhood brunch go-to. Everything is made from scratch; even the butter is hand-churned. Charming vibes and wonderful service.',
        mapsQuery: 'Early To Rise, 1801 McAllister St, San Francisco, CA 94115',
      },
      {
        id: 'sorrel',
        name: 'Sorrel',
        kind: 'Californian',
        category: 'food',
        pick: 'both',
        price: 3,
        position: { lat: 37.78842, lng: -122.44617 },
        blurb: 'Where we had our engagement dinner, in Presidio Heights.',
        mapsQuery: 'Sorrel, 3228 Sacramento St, San Francisco, CA 94115',
      },
      {
        id: 'mandalay',
        name: 'Mandalay',
        kind: 'Burmese',
        category: 'food',
        pick: 'both',
        price: 2,
        position: { lat: 37.78517, lng: -122.46432 },
        blurb:
          'Our go-to for guests visiting the city. A true taste of San Francisco’s exceptional Burmese cuisine. Tea leaf salad, balada and garlic noodles are staples of our order.',
        mapsQuery: 'Mandalay Restaurant, 4348 California St, San Francisco, CA 94118',
      },
      {
        id: 'seven-hills',
        name: 'Seven Hills',
        kind: 'Italian',
        category: 'food',
        pick: 'both',
        price: 3,
        position: { lat: 37.79817, lng: -122.4187 },
        blurb: 'Our favorite date night, on Russian Hill.',
        mapsQuery: 'Seven Hills, 1896 Hyde St, San Francisco, CA 94109',
      },
      {
        id: 'tacos-el-patron',
        name: 'Tacos El Patron',
        kind: 'Taqueria',
        category: 'food',
        pick: 'arden',
        price: 1,
        position: { lat: 37.74902, lng: -122.41612 },
        blurb:
          'Arden’s hot take: this is the best taqueria in San Francisco. Birria, mole, queso fundido, what’s not to love?',
        mapsQuery: 'Tacos El Patron, 1500 S Van Ness Ave, San Francisco, CA 94110',
      },
      {
        id: 'cotogna',
        name: 'Cotogna',
        kind: 'Italian',
        category: 'food',
        pick: 'emily',
        price: 3,
        position: { lat: 37.79745, lng: -122.40358 },
        blurb: 'Italian in Jackson Square. You must try the massive raviolo.',
        mapsQuery: 'Cotogna, 490 Pacific Ave, San Francisco, CA 94133',
      },
      {
        id: 'garden-creamery',
        name: 'Garden Creamery',
        kind: 'Ice cream',
        category: 'food',
        pick: 'emily',
        price: 1,
        position: { lat: 37.75868, lng: -122.42044 },
        blurb:
          'We visited on Emily’s very first trip to San Francisco, when she was visiting Arden. This hidden gem is not so hidden anymore, but the Lilikoi Creamsicle is as good as it’s always been.',
        mapsQuery: 'Garden Creamery, 3566 20th St, San Francisco, CA 94110',
      },
      // Things to do
      {
        id: 'lands-end',
        name: 'Lands End & the Sutro Baths',
        kind: 'Hike',
        category: 'things',
        pick: 'both',
        position: { lat: 37.77972, lng: -122.51159 },
        blurb: 'A cliffside trail over the Golden Gate, ending at the ruins of the Sutro Baths.',
        mapsQuery: 'Lands End Lookout, 680 Point Lobos Ave, San Francisco, CA 94121',
      },
      {
        id: 'valencia-street',
        name: 'Valencia Street',
        kind: 'Wander',
        category: 'things',
        pick: 'arden',
        position: { lat: 37.7605, lng: -122.4216 },
        blurb:
          'Browse the vintage shops, try artisan chocolate at Dandelion, and stop by Mission Dolores Park.',
        mapsQuery: 'Valencia St & 19th St, San Francisco, CA 94110',
      },
      {
        id: 'japantown',
        name: 'Japantown',
        kind: 'Shops',
        category: 'things',
        pick: 'both',
        position: { lat: 37.78528, lng: -122.42944 },
        blurb:
          'Explore the shops, get traditional noodles at Udon Mugizo, and try a Japanese crepe at Sophie’s.',
        mapsQuery: 'Japan Center Malls, 1737 Post St, San Francisco, CA 94115',
      },
      {
        id: 'baker-beach',
        name: 'Baker Beach',
        kind: 'Beach',
        category: 'things',
        pick: 'both',
        position: { lat: 37.79357, lng: -122.48366 },
        blurb: 'A sandy stretch on the Presidio’s western edge, with views straight up to the Golden Gate Bridge.',
        mapsQuery: 'Baker Beach, San Francisco, CA 94129',
      },
      {
        id: 'golden-gate-park',
        name: 'Golden Gate Park',
        kind: 'Park',
        category: 'things',
        pick: 'both',
        position: { lat: 37.7694, lng: -122.4862 },
        blurb:
          'Three miles of park to explore: the Japanese Tea Garden, the de Young museum, the Conservatory of Flowers, the flower garden beneath the windmills, disc golf, and even a herd of bison.',
        mapsQuery: 'Golden Gate Park, San Francisco, CA',
      },
      {
        id: 'sail-the-bay',
        name: 'Sail around the Bay',
        kind: 'Sailing',
        category: 'things',
        pick: 'arden',
        position: { lat: 37.80944, lng: -122.40996 },
        blurb: 'Get out on the water at Pier 39, with tours of Angel Island, under the Golden Gate Bridge, and Alcatraz.',
        mapsQuery: 'Pier 39, San Francisco, CA 94133',
      },
      // Bars
      {
        id: 'union-larder',
        name: 'Union Larder',
        kind: 'Wine bar',
        category: 'bars',
        pick: 'both',
        price: 2,
        position: { lat: 37.79885, lng: -122.41916 },
        blurb:
          'Wines you’ve never heard of but wish you had, cheeses you’ve never tasted but wish you had.',
        mapsQuery: 'Union Larder, 1945 Hyde St, San Francisco, CA 94109',
      },
      {
        id: 'shanghai-kellys',
        name: 'Shanghai Kelly’s',
        kind: 'Dive bar',
        category: 'bars',
        pick: 'emily',
        price: 1,
        position: { lat: 37.79586, lng: -122.42155 },
        blurb: 'A staple San Francisco dive. Our go-to for live sports and a pint.',
        mapsQuery: 'Shanghai Kelly’s, 2064 Polk St, San Francisco, CA 94109',
      },
      {
        id: 'bar-iris',
        name: 'Bar Iris',
        kind: 'Cocktail bar',
        category: 'bars',
        pick: 'arden',
        price: 2,
        position: { lat: 37.79811, lng: -122.42208 },
        blurb: 'Inventive cocktails, immaculate vibes.',
        mapsQuery: 'Bar Iris, 2310 Polk St, San Francisco, CA 94109',
      },
      {
        id: 'rampant',
        name: 'Rampant',
        kind: 'Wine bar',
        category: 'bars',
        pick: 'emily',
        price: 2,
        position: { lat: 37.77591, lng: -122.49654 },
        blurb: 'Bright, summery wines, close to the beach in the Outer Richmond.',
        mapsQuery: 'Rampant Bottle & Bar, 3516 Balboa St, San Francisco, CA 94121',
      },
      {
        id: 'mr-tipples',
        name: 'Mr. Tipple’s',
        kind: 'Jazz club',
        category: 'bars',
        pick: 'both',
        price: 2,
        position: { lat: 37.77637, lng: -122.41858 },
        blurb: 'A cozy jazz bar with great bites.',
        mapsQuery: 'Mr. Tipple’s Jazz Club, 39 Fell St, San Francisco, CA 94102',
      },
      // Wineries
      {
        id: 'ehlers',
        name: 'Ehlers Estate',
        kind: 'Winery · St. Helena',
        category: 'wineries',
        pick: 'both',
        position: { lat: 38.53209, lng: -122.49824 },
        blurb: 'Charming and family owned, with bold cabs and lovely staff.',
        mapsQuery: 'Ehlers Estate, 3222 Ehlers Ln, St Helena, CA 94574',
      },
      {
        id: 'monticello',
        name: 'Monticello Vineyards',
        kind: 'Winery · Napa',
        category: 'wineries',
        pick: 'emily',
        position: { lat: 38.35898, lng: -122.31041 },
        blurb:
          'A personal favorite: Emily is friends with Hayden Corley, part of the family that owns it.',
        mapsQuery: 'Monticello Vineyards, 4242 Big Ranch Rd, Napa, CA 94558',
      },
      {
        id: 'cakebread',
        name: 'Cakebread Cellars',
        kind: 'Winery · Rutherford',
        category: 'wineries',
        pick: 'emily',
        position: { lat: 38.44779, lng: -122.41089 },
        blurb: 'A lovely property with crisp chardonnays.',
        mapsQuery: 'Cakebread Cellars, 8300 St Helena Hwy, Rutherford, CA 94573',
      },
      {
        id: 'failla',
        name: 'Failla',
        kind: 'Winery · St. Helena',
        category: 'wineries',
        pick: 'both',
        position: { lat: 38.54842, lng: -122.49 },
        blurb: 'Bright pinots, and the wine we served at our engagement party.',
        mapsQuery: 'Failla Wines, 3530 Silverado Trail N, St Helena, CA 94574',
      },
      {
        id: 'corison',
        name: 'Corison Winery',
        kind: 'Winery · St. Helena',
        category: 'wineries',
        pick: 'arden',
        position: { lat: 38.48498, lng: -122.44737 },
        blurb: 'Some of the best cabs in the valley, from a legendary winemaker.',
        mapsQuery: 'Corison Winery, 987 St Helena Hwy, St Helena, CA 94574',
      },
    ],
  },
];

/** A Google Maps search link for a place, which opens the app on phones. */
export function googleMapsLink(place: TravelPlace): string {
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
