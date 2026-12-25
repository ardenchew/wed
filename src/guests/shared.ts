/**
 * Guest types and rules shared by the site and the API Worker. Keep this file free of browser-
 * and Worker-only APIs: both bundles import it.
 */
import type { GuestPolaroid } from '../types';
import type { PartyMemberRsvp } from '../rsvp/shared';

/** What a signed-in guest gets about themselves (`GET /me`). Never includes passwords. */
export interface GuestProfile {
  slug: string;
  first: string;
  last: string;
  nickname?: string;
  welcomeGreetingText?: string;
  welcomeBodyText?: string;
  welcomeSignatureText?: string;
  /** `polaroids[0]` is the Home page's weekend polaroid; the rest join the gallery loop. */
  polaroids: GuestPolaroid[];
  /** Invited event slugs, in schedule order. */
  events: string[];
  isAdmin: boolean;
  /**
   * Roughly where the guest lives (to about 1km), for the Travel page's opening flight. Never the
   * address itself. Absent when no address is on file, and then there's no flight.
   */
  home?: HomeLocation;
  /** A home they're invited to stay in, instead of a hotel. Only ever their own. */
  stay?: GuestStay;
  /** A home they want to be close to but aren't staying in. Never set along with `stay`. */
  nearHome?: GuestNearHome;
}

export interface HomeLocation {
  lat: number;
  lng: number;
}

/** A home some guests are invited to stay in (see migrations/0007_stays.sql). */
export interface GuestStay {
  slug: string;
  /** "Emily and Arden’s home": the card's title and the map's house tag. */
  name: string;
  /** "You’re kindly invited to stay with Emily and Arden." */
  invitation: string;
  address: string;
  position: HomeLocation;
}

/** A home shown to a guest as a landmark only (see migrations/0009_near_home.sql). */
export interface GuestNearHome {
  slug: string;
  name: string;
  position: HomeLocation;
  /** The best hotel for walking there: an id from NEARBY_HOTELS in src/config/travel.ts. */
  bestHotel?: string;
}

/** A guest the sign-in lookup (`POST /guests/lookup`) matched: slug and display name only. */
export interface GuestName {
  slug: string;
  name: string;
}

/** A guest as the admin page sees them: profile, credentials, party and RSVP. */
export interface AdminGuest extends GuestProfile {
  password: string;
  /** Guests sharing a party id can RSVP for each other; null = on their own. */
  partyId: string | null;
  /** `events` here is the invitations that ask for an RSVP (`events` above is every invitation). */
  rsvp: Pick<PartyMemberRsvp, 'events' | 'phone' | 'dietary' | 'responses' | 'updatedAt' | 'updatedBy'>;
  createdAt: string;
  updatedAt: string;
  /** The home address as typed on the admin page; empty when none. */
  homeAddress: string;
  /** Where that address is, as the admin page found it; null when it hasn't been found. */
  homeLocation: HomeLocation | null;
}

/** Body of `POST /admin/guests` and `PUT /admin/guests/:slug`. */
export interface GuestInput {
  first: string;
  last: string;
  nickname: string;
  password: string;
  welcomeGreetingText: string;
  welcomeBodyText: string;
  welcomeSignatureText: string;
  polaroids: GuestPolaroid[];
  events: string[];
  /**
   * Everyone else in this guest's party (any of them can RSVP for the others). The party becomes
   * exactly this guest plus these people: anyone left out leaves it, and anyone added moves over
   * from whatever party they were in. Empty = on their own.
   */
  partyMembers: string[];
  /** Their home address, for the Travel page's flight. Empty = no address, no flight. */
  homeAddress: string;
  /** Where the address is on a map (the admin page looks it up). Null when blank or not found. */
  homeLocation: HomeLocation | null;
  /** The stay they're invited to (its slug); empty for their own arrangements. */
  stay: string;
  /** The home they want to be near (a stay's slug); empty for none, and always when `stay` is set. */
  nearHome: string;
}

export const GUEST_LIMITS = {
  name: 60,
  nickname: 60,
  password: 100,
  minPassword: 4,
  welcomeGreeting: 200,
  welcomeBody: 4000,
  welcomeSignature: 200,
  polaroids: 12,
  partyMembers: 30,
  publicId: 200,
  dateText: 40,
  homeAddress: 300,
} as const;

/** Stored home locations: three decimal places, about 100m. */
export function roundHomeLocation({ lat, lng }: HomeLocation): HomeLocation {
  return { lat: Math.round(lat * 1000) / 1000, lng: Math.round(lng * 1000) / 1000 };
}

/** What the Home page shows when a guest has no personal welcome message. */
export const WELCOME_DEFAULTS = {
  /** Only when there's no guest to greet by name; see `welcomeGreeting`. */
  greeting: 'Welcome!',
  body:
    "We're so excited for you to celebrate our wedding with us in California. It feels like just " +
    'yesterday we moved to the Bay, and now we get to show it off to the people we love. ' +
    'Come hungry, save some room for Napa wine, and take a look around the site for everything you ' +
    'need for the weekend. See you soon :)',
  signature: 'Much love, Arden & Emily',
} as const;

/** The guest's own greeting, else "Hi {nickname or first name}!", else the generic default. */
export function welcomeGreeting(
  guest: Pick<GuestProfile, 'first' | 'nickname' | 'welcomeGreetingText'> | null | undefined,
): string {
  if (guest?.welcomeGreetingText) return guest.welcomeGreetingText;
  const name = guest?.nickname?.trim() || guest?.first.trim();
  return name ? `Hi ${name}!` : WELCOME_DEFAULTS.greeting;
}

export function displayName(guest: Pick<GuestProfile, 'first' | 'last'>): string {
  return `${guest.first} ${guest.last}`;
}

/** `Mary-Jane  O'Neil` → `mary_jane_oneil`. Callers add a numeric suffix if it's taken. */
export function slugForName(first: string, last: string): string {
  const slug = `${first} ${last}`
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return slug || 'guest';
}

/**
 * Checks and tidies admin form input. Returns the cleaned input, or an error message naming the
 * first problem. The API runs this too, so the page and server always agree. `eventSlugs` is
 * every event that exists (the API reads it from the database, the page from the admin list).
 */
export function validateGuestInput(
  input: GuestInput,
  eventSlugs: ReadonlySet<string>,
  staySlugs?: ReadonlySet<string>,
): { value: GuestInput } | { error: string } {
  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
  const first = text(input?.first);
  const last = text(input?.last);
  const password = text(input?.password);
  const L = GUEST_LIMITS;

  if (!first || !last) return { error: 'First and last name are required.' };
  if (first.length > L.name || last.length > L.name) return { error: `Names must be under ${L.name} characters.` };
  if (password.length < L.minPassword) return { error: `Password must be at least ${L.minPassword} characters.` };
  if (password.length > L.password) return { error: `Password must be under ${L.password} characters.` };

  const nickname = text(input.nickname);
  const welcomeGreetingText = text(input.welcomeGreetingText);
  const welcomeBodyText = text(input.welcomeBodyText);
  const welcomeSignatureText = text(input.welcomeSignatureText);
  if (nickname.length > L.nickname) return { error: `Nickname must be under ${L.nickname} characters.` };
  if (welcomeGreetingText.length > L.welcomeGreeting) return { error: 'The welcome greeting is too long.' };
  if (welcomeBodyText.length > L.welcomeBody) return { error: 'The welcome message is too long.' };
  if (welcomeSignatureText.length > L.welcomeSignature) return { error: 'The signature is too long.' };

  if (!Array.isArray(input.events)) return { error: 'Invalid events.' };
  const events = [...new Set(input.events)];
  if (events.some((slug) => typeof slug !== 'string' || !eventSlugs.has(slug))) {
    return { error: 'One of the chosen events no longer exists. Reload and try again.' };
  }

  if (!Array.isArray(input.polaroids)) return { error: 'Invalid polaroids.' };
  if (input.polaroids.length > L.polaroids) return { error: `Up to ${L.polaroids} polaroids.` };
  const polaroids: GuestPolaroid[] = [];
  for (const polaroid of input.polaroids) {
    const publicId = text(polaroid?.publicId);
    const dateText = text(polaroid?.dateText);
    if (!publicId && !dateText) continue; // blank row
    if (!publicId) return { error: 'Each polaroid needs a Cloudinary image id.' };
    if (publicId.length > L.publicId || !/^[\w\-./]+$/.test(publicId)) {
      return { error: `“${publicId}” doesn’t look like a Cloudinary image id.` };
    }
    if (dateText.length > L.dateText) return { error: 'A polaroid date is too long.' };
    polaroids.push({ publicId, dateText });
  }

  if (!Array.isArray(input.partyMembers)) return { error: 'Invalid party.' };
  const partyMembers = [...new Set(input.partyMembers)];
  if (partyMembers.some((slug) => typeof slug !== 'string' || !slug)) return { error: 'Invalid party.' };
  if (partyMembers.length > L.partyMembers) return { error: `Up to ${L.partyMembers} people per party.` };

  const homeAddress = text(input.homeAddress);
  if (homeAddress.length > L.homeAddress) return { error: 'The home address is too long.' };
  const location = input.homeLocation;
  let homeLocation: HomeLocation | null = null;
  if (homeAddress && location != null) {
    const { lat, lng } = location;
    if (
      typeof lat !== 'number' ||
      typeof lng !== 'number' ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180
    ) {
      return { error: 'The home address’s map location is invalid. Re-enter the address.' };
    }
    homeLocation = roundHomeLocation({ lat, lng });
  }

  const stay = text(input.stay);
  if (stay && staySlugs && !staySlugs.has(stay)) return { error: 'That stay no longer exists.' };
  const nearHome = stay ? '' : text(input.nearHome);
  if (nearHome && staySlugs && !staySlugs.has(nearHome)) return { error: 'That home no longer exists.' };

  return {
    value: {
      first,
      last,
      nickname,
      password,
      welcomeGreetingText,
      welcomeBodyText,
      welcomeSignatureText,
      polaroids,
      events,
      partyMembers,
      homeAddress,
      homeLocation,
      stay,
      nearHome,
    },
  };
}
