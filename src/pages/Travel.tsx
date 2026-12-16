import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { SCHEDULE_PATH } from '../config/nav';
import { FooterBand } from '../components/FooterBand';
import { HomeHeader } from '../components/HomeHeader';
import { TravelMap } from '../components/TravelMap';
import { useEvents } from '../hooks/useEvents';
import { useUser } from '../hooks/useUser';
import { EVENT_TIME_ZONE } from '../config/events';
import type { Event } from '../types';
import { PLANE_SVG } from '../utils/flight';
import { CATEGORY_ICONS } from '../utils/travelIcons';
import {
  googleMapsLink,
  googleMapsSearch,
  hasTravelMap,
  prefersReducedMotion,
  STAY_SELECTION_ID,
  TRAVEL_CATEGORIES,
  TRAVEL_PATH,
  TRAVEL_SECTIONS,
  type TravelCategoryId,
  type TravelPick,
  type TravelPlace,
  type TravelSectionId,
} from '../config/travel';

const dayFormatter = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  timeZone: EVENT_TIME_ZONE,
});
const timeFormatter = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: EVENT_TIME_ZONE,
});

/** "5:00 PM", or "5:00 PM – 7:30 PM" with an end time. Venue time, wherever the guest is. */
function eventTimes(event: Event): string {
  const start = timeFormatter.format(event.start_time);
  return event.end_time ? `${start} – ${timeFormatter.format(event.end_time)}` : start;
}

/** An invited event as a place on the itinerary: the time over its name, the venue under it. */
function eventPlace(event: Event, position: { lat: number; lng: number }): TravelPlace {
  return {
    id: event.slug,
    name: event.name,
    kind: eventTimes(event),
    position,
    blurb: event.location,
    mapsQuery: event.address ?? `${event.location}, CA`,
    mapsUrl: event.map_link,
  };
}

/**
 * Lodging, flights and things to do in the city, over one map that stays put: choosing a section
 * swaps the map's pins, and choosing a place (in the list or on the map) highlights it in both.
 *
 * Wide screens: the list on the left, the map pinned on the right. Phones: the map pinned under
 * the band with the list scrolling beneath it.
 */
/** Set once the plane has flown this visit, so it doesn't replay on every return to Travel. */
const FLIGHT_PLAYED_KEY = 'travel-flight-played';

/** The last tab chosen this visit, so leaving Travel and coming back (by the menu) returns to it. */
const SECTION_KEY = 'travel-section';

function rememberSection(id: TravelSectionId) {
  try {
    sessionStorage.setItem(SECTION_KEY, id);
  } catch {
    // Private modes can refuse storage; the tab just isn't remembered.
  }
}

function rememberedSection(): string | null {
  try {
    return sessionStorage.getItem(SECTION_KEY);
  } catch {
    return null;
  }
}

export default function Travel() {
  const [searchParams, setSearchParams] = useSearchParams();
  const sectionParam = searchParams.get('section');
  const { user } = useUser();
  // A guest with a home on file gets the plane from their house the first time they open Travel
  // in a visit (not for those who ask their device for less motion). Settled once, on arrival.
  const [flightDue] = useState(
    () =>
      hasTravelMap && Boolean(user?.home) && !prefersReducedMotion() && !sessionStorage.getItem(FLIGHT_PLAYED_KEY),
  );
  useEffect(() => {
    if (flightDue) sessionStorage.setItem(FLIGHT_PLAYED_KEY, '1');
  }, [flightDue]);
  // Previews, for comparing the openings: ?intro=flat|earth|plane|earth-plane, and ?from=lat,lng.
  const introParam = searchParams.get('intro');
  const previewIntro =
    introParam === 'flat' || introParam === 'earth' || introParam === 'plane' || introParam === 'earth-plane'
      ? introParam
      : null;
  const [fromLat, fromLng] = (searchParams.get('from') ?? '').split(',').map(Number);
  const previewFrom =
    Number.isFinite(fromLat) && Number.isFinite(fromLng) && searchParams.get('from')
      ? { lat: fromLat, lng: fromLng }
      : null;
  // "Fly again" remounts the map with the flight playing; each press is a new run.
  const [flightRun, setFlightRun] = useState(0);
  const [reducedMotion] = useState(prefersReducedMotion);
  const intro = flightRun > 0 ? 'earth-plane' : (previewIntro ?? (flightDue ? 'earth-plane' : null));
  const introFrom = previewFrom ?? user?.home ?? null;
  const canFlyAgain = hasTravelMap && Boolean(introFrom) && !reducedMotion;
  const guestName = user?.nickname || user?.first;
  const homeLabel = guestName ? `${guestName}’s house` : 'Home';
  // The section is in the URL, so a link can open Flights directly and Back returns to the last one.
  // Flights comes first, which is also where the plane lands.
  const defaultSection = TRAVEL_SECTIONS[0];
  // A link's ?section= wins; then the tab last chosen this visit, except when the plane is about to
  // fly in, which lands on Flights.
  const wantedSection = sectionParam ?? (intro === 'earth-plane' ? null : rememberedSection());
  const section = TRAVEL_SECTIONS.find((candidate) => candidate.id === wantedSection) ?? defaultSection;
  // The itinerary is the guest's own invited events (the API sends no others), in schedule order.
  // Those with a map pin are numbered on the map and in the list; the rest are listed unnumbered.
  const { events, loading: eventsLoading } = useEvents();
  const itinerary = useMemo(() => {
    let pinned = 0;
    const days: { label: string; items: { event: Event; place: TravelPlace; number: number | null }[] }[] = [];
    for (const event of events ?? []) {
      const label = dayFormatter.format(event.start_time);
      const place = eventPlace(event, event.position ?? { lat: 0, lng: 0 });
      const item = { event, place, number: event.position ? ++pinned : null };
      const day = days[days.length - 1];
      if (day?.label === label) day.items.push(item);
      else days.push({ label, items: [item] });
    }
    const places = days.flatMap((day) => day.items.filter((item) => item.number !== null).map((item) => item.place));
    return { days, places };
  }, [events]);
  const isItinerary = section.id === 'itinerary';
  // Recommendations: one category at a time, or all of them.
  const [category, setCategory] = useState<TravelCategoryId | 'all'>('all');
  const activeCategory = section.filters ? category : 'all';
  const filteredPlaces = useMemo(
    () =>
      activeCategory === 'all' ? section.places : section.places.filter((place) => place.category === activeCategory),
    [section, activeCategory],
  );
  const places = isItinerary ? itinerary.places : filteredPlaces;
  // A home the guest is invited to stay in: shown first on Lodging, with the hotels after it.
  const stay = section.id === 'lodging' ? (user?.stay ?? null) : null;
  // Kept with its section, so moving to another section starts with nothing chosen.
  const [selection, setSelection] = useState<{
    sectionId: TravelSectionId;
    placeId: string;
  } | null>(null);
  const selectedId = selection?.sectionId === section.id ? selection.placeId : null;
  const setSelectedId = (placeId: string | null) =>
    setSelection(placeId ? { sectionId: section.id, placeId } : null);
  const placeRefs = useRef(new Map<string, HTMLElement>());
  // Each place's kind ("Hotel", "Airport") only says something when a section mixes them.
  // The itinerary's "kind" is each event's time, always shown.
  const showKinds = isItinerary || new Set(section.places.map((place) => place.kind)).size > 1;
  const stayId = STAY_SELECTION_ID;
  const staySelected = selectedId === stayId;

  const chooseSection = (id: TravelSectionId) => {
    if (id === section.id) return;
    rememberSection(id);
    setSearchParams(id === defaultSection.id ? {} : { section: id }, {
      replace: true,
    });
  };

  /** The plane lands among the airports, so it flies back to Flights first. */
  const flyAgain = () => {
    rememberSection(defaultSection.id);
    if (section.id !== defaultSection.id) setSearchParams({}, { replace: true });
    setFlightRun((run) => run + 1);
  };

  /** From a pin: highlight its place and bring it into view in the list. */
  const selectFromMap = (id: string) => {
    setSelectedId(id);
    placeRefs.current.get(id)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  return (
    <main className="home-page home-page--schedule paper-bg travel-page">
      <div className="masthead-band">
        <HomeHeader variant="masthead" activePath={TRAVEL_PATH} />
      </div>
      <div className={`travel${hasTravelMap ? '' : ' travel--no-map'}${canFlyAgain ? ' travel--fly-again' : ''}`}>
        {/* No visible title: the tabs and map say what the page is. Kept for screen readers. */}
        <h1 className="visually-hidden">Travel</h1>

        {/* The tabs ride with the map, so on phones they stay in reach while the list scrolls. */}
        <div className="travel__stage">
          <div className="travel__tabs" role="tablist" aria-label="Travel sections">
            {TRAVEL_SECTIONS.map((candidate, index) => [
              // Phones set the tabs on two lines: this marks where the second starts.
              index === Math.ceil(TRAVEL_SECTIONS.length / 2) && (
                <span key="break" className="travel__tabs-break" role="presentation" />
              ),
              <button
                key={candidate.id}
                id={`travel-tab-${candidate.id}`}
                type="button"
                role="tab"
                className="travel__tab"
                aria-selected={candidate.id === section.id}
                aria-controls="travel-panel"
                tabIndex={candidate.id === section.id ? 0 : -1}
                onClick={() => chooseSection(candidate.id)}
                onKeyDown={(event) => {
                  // Arrow keys move between tabs, as in any tab list.
                  const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
                  if (!step) return;
                  event.preventDefault();
                  const index = TRAVEL_SECTIONS.findIndex((s) => s.id === section.id);
                  const next =
                    TRAVEL_SECTIONS[(index + step + TRAVEL_SECTIONS.length) % TRAVEL_SECTIONS.length];
                  chooseSection(next.id);
                  document.getElementById(`travel-tab-${next.id}`)?.focus();
                }}
              >
                <span className="travel__tab-label">{candidate.label}</span>
              </button>,
            ])}
          </div>
          {hasTravelMap ? (
            <div className="travel__map">
              <TravelMap
                key={flightRun}
                sectionId={section.id}
                places={places}
                frameAlso={section.frameAlso}
                avoid={section.avoid}
                stay={stay}
                selectedId={selectedId}
                onSelect={selectFromMap}
                intro={intro}
                introFrom={introFrom}
                introHomeLabel={homeLabel}
              />
            </div>
          ) : (
            import.meta.env.DEV && (
              <p className="travel__map-missing">
                No map: set <code>VITE_GOOGLE_MAPS_API_KEY</code> in <code>.env</code>.
              </p>
            )
          )}
          {canFlyAgain && (
            <button type="button" className="travel__fly-again" onClick={flyAgain}>
              <span className="travel__fly-again-plane" aria-hidden="true" dangerouslySetInnerHTML={{ __html: PLANE_SVG }} />
              <span className="travel__fly-again-label">Fly again</span>
            </button>
          )}
        </div>

        <section
          id="travel-panel"
          className="travel__panel"
          role="tabpanel"
          aria-labelledby={`travel-tab-${section.id}`}
        >
          {stay && (
            <article
              className={`travel-stay${staySelected ? ' travel-stay--selected' : ''}`}
              ref={(element) => {
                if (element) placeRefs.current.set(stayId, element);
                else placeRefs.current.delete(stayId);
              }}
            >
              <span className="travel-stay__kind">Your stay</span>
              {/* Like a hotel's name: finds the house on the map. */}
              <h2 className="travel-stay__name">
                <button
                  type="button"
                  className="travel-stay__select"
                  aria-pressed={staySelected}
                  onClick={() => setSelectedId(staySelected ? null : stayId)}
                >
                  {stay.name}
                </button>
              </h2>
              <p className="travel-stay__invitation">{stay.invitation}</p>
              <p className="travel-stay__address">{stay.address}</p>
              <p className="travel-place__links travel-stay__links">
                <a href={googleMapsSearch(stay.address)} target="_blank" rel="noopener noreferrer">
                  Open in Google Maps
                  <span className="visually-hidden"> (opens in a new tab)</span>
                </a>
              </p>
            </article>
          )}
          {section.intro && (
            <p className="travel__intro">{stay ? (section.introWithStay ?? section.intro) : section.intro}</p>
          )}
          {isItinerary && (
            <Link to={SCHEDULE_PATH} className="travel__schedule-link">
              <span className="travel__schedule-link-text">
                <span className="travel__schedule-link-title">The full schedule</span>
                <span className="travel__schedule-link-note">Details and attire for each event</span>
              </span>
              <span className="travel__schedule-link-arrow" aria-hidden="true">
                →
              </span>
            </Link>
          )}
          {isItinerary && itinerary.days.length === 0 && (
            <p className="travel__status" role="status">
              {events === null && eventsLoading
                ? 'Loading your itinerary…'
                : events === null
                  ? 'Your itinerary couldn’t be loaded. Please try again in a moment.'
                  : 'Your itinerary will show here once there are events on it.'}
            </p>
          )}
          {isItinerary &&
            itinerary.days.map((day) => (
              <div key={day.label} className="travel__itinerary-day">
                <h2 className="travel__day">{day.label}</h2>
                <ol className="travel__places">
                  {day.items.map(({ event, place, number }) => (
                    <li
                      key={event.slug}
                      ref={(element) => {
                        if (element) placeRefs.current.set(place.id, element);
                        else placeRefs.current.delete(place.id);
                      }}
                    >
                      <PlaceCard
                        place={place}
                        number={number}
                        sectionId={section.id}
                        showKind
                        selected={number !== null && place.id === selectedId}
                        onSelect={() => {
                          if (number !== null) setSelectedId(place.id === selectedId ? null : place.id);
                        }}
                      />
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          {section.avoid && (
            <p className="travel__avoid">
              {hasTravelMap && <span className="travel__avoid-swatch" aria-hidden="true" />}
              <span>{section.avoid.note}</span>
            </p>
          )}
          {section.filters && (
            <CategoryFilters
              places={section.places}
              value={activeCategory}
              onChange={(next) => {
                setCategory(next);
                setSelectedId(null);
              }}
            />
          )}
          {section.filters && places.length === 0 && (
            <p className="travel__status" role="status">
              {TRAVEL_CATEGORIES.find((c) => c.id === activeCategory)?.empty}
            </p>
          )}
          {!isItinerary && (
          <ol className="travel__places">
            {places.map((place, index) => (
              <li
                key={place.id}
                ref={(element) => {
                  if (element) placeRefs.current.set(place.id, element);
                  else placeRefs.current.delete(place.id);
                }}
              >
                <PlaceCard
                  place={place}
                  number={index + 1}
                  sectionId={section.id}
                  showKind={showKinds}
                  selected={place.id === selectedId}
                  onSelect={() => setSelectedId(place.id === selectedId ? null : place.id)}
                />
              </li>
            ))}
          </ol>
          )}
        </section>
      </div>
      <FooterBand />
    </main>
  );
}

/** The filters over the Recommendations: each with its pin's icon and colour, and how many. */
function CategoryFilters({
  places,
  value,
  onChange,
}: {
  places: TravelPlace[];
  value: TravelCategoryId | 'all';
  onChange: (value: TravelCategoryId | 'all') => void;
}) {
  const count = (id: TravelCategoryId) => places.filter((place) => place.category === id).length;
  return (
    <div className="travel-filters" role="group" aria-label="Show recommendations for">
      <button
        type="button"
        className="travel-filter travel-filter--all"
        aria-pressed={value === 'all'}
        onClick={() => onChange('all')}
      >
        All
      </button>
      {TRAVEL_CATEGORIES.map((c) => (
        <button
          key={c.id}
          type="button"
          className={`travel-filter travel-filter--${c.id}`}
          aria-pressed={value === c.id}
          onClick={() => onChange(c.id)}
        >
          <span
            className="travel-filter__icon"
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: CATEGORY_ICONS[c.id] }}
          />
          {c.label}
          <span className="travel-filter__count">
            {count(c.id)}
            <span className="visually-hidden"> places</span>
          </span>
        </button>
      ))}
    </div>
  );
}

const PRICE_WORDS = ['inexpensive', 'moderately priced', 'pricey'];

const PICK_LABELS: Record<TravelPick, string> = {
  emily: 'Emily’s pick',
  arden: 'Arden’s pick',
  both: 'A double pick: Emily & Arden',
};

/** Whose recommendation it is, as a little wax seal (two, overlapping, for a double pick). */
function PickBadge({ pick }: { pick: TravelPick }) {
  return (
    <span className={`travel-pick travel-pick--${pick}`}>
      <span className="travel-pick__seals" aria-hidden="true">
        {pick !== 'arden' && <span className="travel-pick__seal travel-pick__seal--emily">E</span>}
        {pick !== 'emily' && <span className="travel-pick__seal travel-pick__seal--arden">A</span>}
      </span>
      <span className="travel-pick__label">{PICK_LABELS[pick]}</span>
    </span>
  );
}

function PlaceCard({
  place,
  number,
  sectionId,
  showKind,
  selected,
  onSelect,
}: {
  place: TravelPlace;
  /** Its pin's number; null for a place with no pin (an event without an address). */
  number: number | null;
  sectionId: TravelSectionId;
  showKind: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <article className={`travel-place${selected ? ' travel-place--selected' : ''}`}>
      {/* The name finds the place on the map; the links below leave the site. */}
      <button type="button" className="travel-place__select" aria-pressed={selected} onClick={onSelect}>
        <span
          className={`travel-pin travel-pin--${place.category ?? sectionId} travel-place__number${
            number === null ? ' travel-place__number--none' : ''
          }${place.category ? ' travel-pin--icon' : ''}`}
          aria-hidden="true"
          dangerouslySetInnerHTML={place.category ? { __html: CATEGORY_ICONS[place.category] } : undefined}
        >
          {place.category ? undefined : number}
        </span>
        <span className="travel-place__heading">
          {showKind && (
            <span className="travel-place__kind">
              {place.kind}
              {place.price && (
                <span className="travel-place__price">
                  <span aria-hidden="true">
                    {' · '}
                    {'$'.repeat(place.price)}
                  </span>
                  <span className="visually-hidden">, {PRICE_WORDS[place.price - 1]}</span>
                </span>
              )}
            </span>
          )}
          <span className="travel-place__name">{place.name}</span>
        </span>
      </button>
      {place.pick && <PickBadge pick={place.pick} />}
      <p className="travel-place__blurb">{place.blurb}</p>
      <p className="travel-place__links">
        <a href={googleMapsLink(place)} target="_blank" rel="noopener noreferrer">
          Open in Google Maps
          <span className="visually-hidden"> (opens in a new tab)</span>
        </a>
        {place.url && (
          <a href={place.url} target="_blank" rel="noopener noreferrer">
            {place.urlLabel ?? 'Website'}
            <span className="visually-hidden"> (opens in a new tab)</span>
          </a>
        )}
      </p>
    </article>
  );
}
