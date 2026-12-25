import type { GuestName, GuestNearHome, GuestProfile, GuestStay } from '../src/guests/shared';
import { displayName } from '../src/guests/shared';
import { matchGuests, MATCH_QUERY_MAX } from '../src/guests/match';
import type { GuestPolaroid } from '../src/types';
import { HttpError, placeholders } from './http';

export interface GuestRow {
  slug: string;
  first: string;
  last: string;
  nickname: string | null;
  password: string;
  is_admin: number;
  party_id: string | null;
  welcome_greeting: string | null;
  welcome_body: string | null;
  welcome_signature: string | null;
  home_address: string | null;
  home_lat: number | null;
  home_lng: number | null;
  stay_slug: string | null;
  near_slug: string | null;
  created_at: string;
  updated_at: string;
}

/** A guest row plus their invitations (in schedule order), polaroids (in display order), and stay or nearby home. */
export interface GuestRecord {
  row: GuestRow;
  events: string[];
  polaroids: GuestPolaroid[];
  stay: GuestStay | null;
  nearHome: GuestNearHome | null;
}

export interface StayRow {
  slug: string;
  name: string;
  invitation: string;
  address: string;
  lat: number;
  lng: number;
  best_hotel: string | null;
}

export function toStay(row: StayRow): GuestStay {
  return {
    slug: row.slug,
    name: row.name,
    invitation: row.invitation,
    address: row.address,
    position: { lat: row.lat, lng: row.lng },
  };
}

/** A home as a landmark: without its address or invitation, which are for guests staying there. */
function toNearHome(row: StayRow): GuestNearHome {
  return {
    slug: row.slug,
    name: row.name,
    position: { lat: row.lat, lng: row.lng },
    ...(row.best_hotel ? { bestHotel: row.best_hotel } : {}),
  };
}

/** Every stay, by name, for the admin page's picker. */
export async function loadStays(db: D1Database): Promise<GuestStay[]> {
  const { results } = await db.prepare('SELECT * FROM stays ORDER BY name COLLATE NOCASE').all<StayRow>();
  return results.map(toStay);
}

interface GuestEventRow {
  guest_slug: string;
  event_slug: string;
}

interface PolaroidRow {
  guest_slug: string;
  public_id: string;
  date_text: string;
}

/** Loads the given guests (or everyone, when `slugs` is omitted), ordered by last then first name. */
export async function loadGuests(db: D1Database, slugs?: string[]): Promise<GuestRecord[]> {
  if (slugs && slugs.length === 0) return [];
  const filter = slugs ? `WHERE guest_slug IN (${placeholders(slugs.length)})` : '';
  const binds = slugs ?? [];
  const [guests, events, polaroids, stays] = await db.batch<GuestRow | GuestEventRow | PolaroidRow | StayRow>([
    db
      .prepare(
        `SELECT * FROM guests ${slugs ? `WHERE slug IN (${placeholders(slugs.length)})` : ''}
         ORDER BY last COLLATE NOCASE, first COLLATE NOCASE`,
      )
      .bind(...binds),
    // Joined to events for schedule order (and so an invitation always names a real event).
    db
      .prepare(
        `SELECT ge.guest_slug, ge.event_slug FROM guest_events ge
         JOIN events e ON e.slug = ge.event_slug
         ${slugs ? `WHERE ge.guest_slug IN (${placeholders(slugs.length)})` : ''}
         ORDER BY e.start_time, e.slug`,
      )
      .bind(...binds),
    db
      .prepare(`SELECT guest_slug, public_id, date_text FROM guest_polaroids ${filter} ORDER BY position`)
      .bind(...binds),
    // A handful at most: simpler to take them all than to pick out the ones these guests use.
    db.prepare('SELECT * FROM stays'),
  ]);
  const staysBySlug = new Map((stays.results as StayRow[]).map((row) => [row.slug, row]));

  const eventsBySlug = new Map<string, string[]>();
  for (const row of events.results as GuestEventRow[]) {
    eventsBySlug.set(row.guest_slug, [...(eventsBySlug.get(row.guest_slug) ?? []), row.event_slug]);
  }
  const polaroidsBySlug = new Map<string, GuestPolaroid[]>();
  for (const row of polaroids.results as PolaroidRow[]) {
    polaroidsBySlug.set(row.guest_slug, [
      ...(polaroidsBySlug.get(row.guest_slug) ?? []),
      { publicId: row.public_id, dateText: row.date_text },
    ]);
  }

  return (guests.results as GuestRow[]).map((row) => {
    const stay = row.stay_slug ? staysBySlug.get(row.stay_slug) : undefined;
    const near = !stay && row.near_slug ? staysBySlug.get(row.near_slug) : undefined;
    return {
      row,
      events: eventsBySlug.get(row.slug) ?? [],
      polaroids: polaroidsBySlug.get(row.slug) ?? [],
      stay: stay ? toStay(stay) : null,
      nearHome: near ? toNearHome(near) : null,
    };
  });
}

export async function loadGuest(db: D1Database, slug: string): Promise<GuestRecord | null> {
  const [guest] = await loadGuests(db, [slug]);
  return guest ?? null;
}

export function toProfile({ row, events, polaroids, stay, nearHome }: GuestRecord): GuestProfile {
  return {
    slug: row.slug,
    first: row.first,
    last: row.last,
    nickname: row.nickname ?? undefined,
    welcomeGreetingText: row.welcome_greeting ?? undefined,
    welcomeBodyText: row.welcome_body ?? undefined,
    welcomeSignatureText: row.welcome_signature ?? undefined,
    polaroids,
    events,
    isAdmin: row.is_admin === 1,
    // Only roughly where they live (two decimal places, about 1km): enough for the plane.
    ...(row.home_lat != null && row.home_lng != null
      ? { home: { lat: Math.round(row.home_lat * 100) / 100, lng: Math.round(row.home_lng * 100) / 100 } }
      : {}),
    ...(stay ? { stay } : {}),
    ...(nearHome ? { nearHome } : {}),
  };
}

/**
 * Everyone's display name, for the old sign-in search. Public.
 * @deprecated Kept only until the site that uses `POST /guests/lookup` is live; then remove it.
 */
export async function loadGuestNames(db: D1Database): Promise<GuestName[]> {
  const { results } = await db
    .prepare('SELECT slug, first, last FROM guests ORDER BY first COLLATE NOCASE, last COLLATE NOCASE')
    .all<Pick<GuestRow, 'slug' | 'first' | 'last'>>();
  return results.map((row) => ({ slug: row.slug, name: displayName(row) }));
}

/**
 * The guests a typed sign-in name could mean (`POST /guests/lookup`). Public, so it only answers
 * specific names — see src/guests/match.ts — and returns names and slugs, nothing else.
 */
export async function lookupGuests(db: D1Database, body: unknown): Promise<GuestName[]> {
  const name = (body as { name?: unknown } | null)?.name;
  if (typeof name !== 'string' || name.length > MATCH_QUERY_MAX) throw new HttpError(400, 'Please enter your name.');
  const { results } = await db
    .prepare('SELECT slug, first, last, nickname FROM guests')
    .all<Pick<GuestRow, 'slug' | 'first' | 'last' | 'nickname'>>();
  return matchGuests(name, results).map((row) => ({ slug: row.slug, name: displayName(row) }));
}

/** The guest named by `Authorization: Basic base64(slug:password)`, or a 401. */
export async function authenticate(request: Request, db: D1Database): Promise<GuestRecord> {
  const signInAgain = new HttpError(401, 'Please sign in again.');
  const match = /^Basic\s+(.+)$/i.exec(request.headers.get('Authorization') ?? '');
  if (!match) throw signInAgain;

  let decoded: string;
  try {
    decoded = new TextDecoder().decode(Uint8Array.from(atob(match[1]), (c) => c.charCodeAt(0)));
  } catch {
    throw signInAgain;
  }
  const separator = decoded.indexOf(':');
  if (separator < 1) throw signInAgain;

  const guest = await loadGuest(db, decoded.slice(0, separator));
  // Same message for an unknown guest and a wrong password; the sign-in page words it for people.
  if (!guest || guest.row.password !== decoded.slice(separator + 1)) throw signInAgain;
  return guest;
}

/** The guest first, then everyone else sharing their party, by name. */
export async function partyMembers(db: D1Database, guest: GuestRow): Promise<string[]> {
  if (!guest.party_id) return [guest.slug];
  const { results } = await db
    .prepare(
      `SELECT slug FROM guests WHERE party_id = ? AND slug != ?
       ORDER BY first COLLATE NOCASE, last COLLATE NOCASE`,
    )
    .bind(guest.party_id, guest.slug)
    .all<{ slug: string }>();
  return [guest.slug, ...results.map((row) => row.slug)];
}
