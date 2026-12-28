import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useSearchParams } from 'react-router';
import { FooterBand } from '../components/FooterBand';
import { HomeHeader } from '../components/HomeHeader';
import { TravelMap } from '../components/TravelMap';
import { useMapSheet } from '../hooks/useMapSheet';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useUser } from '../hooks/useUser';
import { PLANE_SVG } from '../utils/flight';
import { CATEGORY_ICONS, STAR_ICON } from '../utils/travelIcons';
import {
  googleMapsLink,
  googleMapsSearch,
  hasTravelMap,
  NEARBY_HOTELS,
  NEW_YORK,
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

/**
 * Lodging, flights and things to do in the city, over one map that stays put: choosing a section
 * swaps the map's pins, and choosing a place (in the list or on the map) highlights it in both.
 *
 * Wide screens: the list on the left, the map pinned on the right. Phones: the map fills the
 * screen, with the sections and filters floating over it and the list in a sheet pulled up from the
 * bottom, which shows just the chosen place when there is one.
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
  const isPhone = useMediaQuery('(max-width: 899px)');
  // Phones: the list is a sheet over the map. Without a map it stays a plain list.
  const asSheet = isPhone && hasTravelMap;
  const homeFrom = previewFrom ?? user?.home ?? null;
  // Phones always have the plane button: with no home on file, it flies in from New York.
  const introFrom = homeFrom ?? (flightRun > 0 ? NEW_YORK : null);
  const canFlyAgain = hasTravelMap && (asSheet || Boolean(homeFrom)) && !reducedMotion;
  const guestName = user?.nickname || user?.first;
  const homeLabel = !homeFrom ? 'New York' : guestName ? `${guestName}’s house` : 'Home';
  // The section is in the URL, so a link can open Flights directly and Back returns to the last one.
  // Flights comes first, which is also where the plane lands.
  const defaultSection = TRAVEL_SECTIONS[0];
  // A link's ?section= wins; then the tab last chosen this visit, except when the plane is about to
  // fly in, which lands on Flights.
  const wantedSection = sectionParam ?? (intro === 'earth-plane' ? null : rememberedSection());
  const section = TRAVEL_SECTIONS.find((candidate) => candidate.id === wantedSection) ?? defaultSection;
  // Recommendations: one category at a time, or all of them.
  const [category, setCategory] = useState<TravelCategoryId | 'all'>('all');
  const activeCategory = section.filters ? category : 'all';
  const filteredPlaces = useMemo(
    () =>
      activeCategory === 'all' ? section.places : section.places.filter((place) => place.category === activeCategory),
    [section, activeCategory],
  );
  // A home the guest isn't staying in but wants to be near: a landmark on the map, with the best
  // hotel for walking there starred at the top of Lodging.
  const nearHome = user?.nearHome ?? null;
  const starredHotelId = section.id === 'lodging' ? nearHome?.bestHotel : undefined;
  const starred = NEARBY_HOTELS.find((hotel) => hotel.id === starredHotelId) ?? null;
  const places = useMemo(() => (starred ? [starred, ...filteredPlaces] : filteredPlaces), [starred, filteredPlaces]);
  // What the map frames: in All, everything but the categories it leaves out of view.
  const framedPlaces = useMemo(() => {
    const without = activeCategory === 'all' ? section.allFramesWithout : undefined;
    if (!without) return places;
    const framed = places.filter((place) => !place.category || !without.includes(place.category));
    return framed.length > 0 ? framed : places;
  }, [places, section, activeCategory]);
  // A home the guest is invited to stay in: shown first on Lodging, with the hotels after it.
  const stay = section.id === 'lodging' ? (user?.stay ?? null) : null;
  // On Recommendations the house (theirs, or the one they're near) stays on the map too, so guests can see what's near them.
  const mapStay = section.id === 'lodging' || section.id === 'recommendations' ? (user?.stay ?? nearHome) : null;
  // Except in a category too far out for All to frame (the wineries): with the house in view as
  // well, the map would show the whole Bay rather than the places chosen.
  const frameStay = activeCategory === 'all' || !section.allFramesWithout?.includes(activeCategory);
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
  const showKinds = new Set(section.places.map((place) => place.kind)).size > 1;
  const stayId = STAY_SELECTION_ID;
  const staySelected = selectedId === stayId;

  const cardOpen = asSheet && selectedId !== null;
  const {
    stop: sheetStop,
    setStop: setSheetStop,
    sheetRef,
    headRef,
    listRef,
    contentRef,
    getCover,
    rememberScroll,
    forgetScroll,
  } = useMapSheet({
    enabled: asSheet,
    cardId: asSheet ? selectedId : null,
    onDismissCard: () => setSelectedId(null),
  });
  const handleRef = useRef<HTMLButtonElement>(null);
  const listedPlaces = cardOpen ? places.filter((place) => place.id === selectedId) : places;
  const placeCount = places.length + (stay ? 1 : 0);

  /** From the list: choosing the chosen place again lets it go, except where its card is all there is. */
  const toggleSelected = (id: string) => {
    if (asSheet) {
      rememberScroll();
      setSelectedId(id);
    } else {
      setSelectedId(id === selectedId ? null : id);
    }
  };

  const chooseSection = (id: TravelSectionId) => {
    if (id === section.id) return;
    if (asSheet) setSelectedId(null);
    rememberSection(id);
    setSearchParams(id === defaultSection.id ? {} : { section: id }, {
      replace: true,
    });
  };

  /** The plane lands among the airports, so it flies back to Flights first. */
  const flyAgain = () => {
    rememberSection(defaultSection.id);
    if (section.id !== defaultSection.id) setSearchParams({}, { replace: true });
    if (asSheet) {
      setSelectedId(null);
      setSheetStop('peek');
    }
    setFlightRun((run) => run + 1);
  };

  // The switch's thumb slides under the chosen section: measured, since the labels differ in width.
  const tabsRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const list = tabsRef.current;
    if (!list) return;
    const place = () => {
      const active = list.querySelector<HTMLElement>('[aria-selected="true"]');
      if (!active) return;
      list.style.setProperty('--thumb-x', `${active.offsetLeft}px`);
      list.style.setProperty('--thumb-w', `${active.offsetWidth}px`);
    };
    place();
    // It glides only once it has a place, so it doesn't sweep in as the page opens.
    const ready = requestAnimationFrame(() => list.classList.add('travel__tabs--ready'));
    const resized = new ResizeObserver(place);
    resized.observe(list);
    document.fonts?.ready.then(place);
    return () => {
      cancelAnimationFrame(ready);
      resized.disconnect();
    };
  }, [section.id]);

  // The list scrolls on its own: back to its top for each section and filter.
  useEffect(() => {
    forgetScroll();
    listRef.current?.scrollTo({ top: 0 });
  }, [section.id, activeCategory, listRef, forgetScroll]);

  /** From a pin: highlight its place and bring it into view in the list. */
  const selectFromMap = (id: string) => {
    if (asSheet) rememberScroll();
    setSelectedId(id);
    // The sheet shows the place on its own; there's no list to scroll.
    if (asSheet) return;
    placeRefs.current.get(id)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const filters = section.filters && (
    <CategoryFilters
      places={section.places}
      value={activeCategory}
      onChange={(next) => {
        setCategory(next);
        setSelectedId(null);
      }}
    />
  );

  return (
    <main className="home-page home-page--schedule paper-bg travel-page">
      <div className="masthead-band">
        <HomeHeader variant="masthead" activePath={TRAVEL_PATH} />
      </div>
      <div
        className={`travel${hasTravelMap ? '' : ' travel--no-map'}${asSheet ? ' travel--sheet' : ''}${canFlyAgain ? ' travel--fly-again' : ''}`}
      >
        {/* No visible title: the tabs and map say what the page is. Kept for screen readers. */}
        <h1 className="visually-hidden">Info</h1>

        {/* The sections as one sliding switch, pinned over the page so it stays in reach. */}
        <div className="travel__switch">
          <div className="travel__tabs" role="tablist" aria-label="Info sections" ref={tabsRef}>
            <span className="travel__tabs-thumb" aria-hidden="true" />
            {TRAVEL_SECTIONS.map((candidate) => (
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
              </button>
            ))}
          </div>
        </div>

        {/* Phones: the filters float on the map too, under the switch. */}
        {asSheet && filters}

        {/* The map stays in view while the list scrolls. */}
        <div className="travel__stage">
          {hasTravelMap ? (
            <div className="travel__map">
              <TravelMap
                key={flightRun}
                sectionId={section.id}
                places={places}
                framedPlaces={framedPlaces}
                frameAlso={section.frameAlso}
                avoid={section.avoid}
                stay={mapStay}
                frameStay={frameStay}
                stayClickable={Boolean(stay)}
                starredId={starred?.id}
                selectedId={selectedId}
                onSelect={selectFromMap}
                getCover={asSheet ? getCover : undefined}
                onMapClick={
                  asSheet
                    ? () => {
                        setSelectedId(null);
                        setSheetStop('peek');
                      }
                    : undefined
                }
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
          {/* On phones it's a small round button floating on the map. */}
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
          ref={sheetRef}
          data-stop={asSheet ? (cardOpen ? 'card' : sheetStop) : undefined}
        >
          {asSheet && (
            <div className="travel__sheet-head" ref={headRef}>
              {cardOpen ? (
                <button
                  type="button"
                  className="travel__sheet-back"
                  onClick={() => {
                    setSelectedId(null);
                    requestAnimationFrame(() => handleRef.current?.focus({ preventScroll: true }));
                  }}
                >
                  <span aria-hidden="true">‹ </span>All places
                </button>
              ) : (
                <button
                  type="button"
                  className="travel__sheet-handle"
                  ref={handleRef}
                  aria-expanded={sheetStop !== 'peek'}
                  onClick={() => setSheetStop(sheetStop === 'peek' ? 'half' : 'peek')}
                >
                  <span className="travel__sheet-title">
                    {TRAVEL_CATEGORIES.find((c) => c.id === activeCategory)?.label ?? section.listTitle}
                  </span>
                  <span className="travel__sheet-count">
                    {placeCount} {placeCount === 1 ? 'place' : 'places'}
                  </span>
                </button>
              )}
            </div>
          )}
          {/* The filters hold still over the list, which scrolls on its own beneath them. */}
          {!asSheet && filters}
          <div
            className="travel__scroll"
            ref={listRef}
            // Tabbing into the list opens the sheet, so what has focus is never off the screen.
            onFocus={(event) => {
              if (asSheet && !cardOpen && event.target.matches(':focus-visible')) setSheetStop('full');
            }}
          >
            <div className="travel__list" ref={contentRef}>
              {stay && (!cardOpen || staySelected) && (
                <article
                  className={`travel-stay${staySelected ? ' travel-stay--selected' : ''}`}
                  onClick={whenCardClicked(() => toggleSelected(stayId))}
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
                      onClick={() => toggleSelected(stayId)}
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
              {!cardOpen && section.intro && (
                <p className="travel__intro">
                  {(stay && section.introWithStay) || (starred && section.introWithStarred) || section.intro}
                </p>
              )}
              {!cardOpen && section.avoid && (
                <p className="travel__avoid">
                  {hasTravelMap && <span className="travel__avoid-swatch" aria-hidden="true" />}
                  <span>{section.avoid.note}</span>
                </p>
              )}
              {section.filters && places.length === 0 && (
                <p className="travel__status" role="status">
                  {TRAVEL_CATEGORIES.find((c) => c.id === activeCategory)?.empty}
                </p>
              )}
              <ol className="travel__places">
                {listedPlaces.map((place) => (
                  <li
                    key={place.id}
                    ref={(element) => {
                      if (element) placeRefs.current.set(place.id, element);
                      else placeRefs.current.delete(place.id);
                    }}
                  >
                    <PlaceCard
                      place={place}
                      number={places.indexOf(place) + (starred ? 0 : 1)}
                      starredNear={place === starred ? nearHome?.name : undefined}
                      sectionId={section.id}
                      showKind={showKinds}
                      selected={place.id === selectedId}
                      onSelect={() => toggleSelected(place.id)}
                    />
                  </li>
                ))}
              </ol>
            </div>
          </div>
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

/**
 * A click anywhere on a card chooses it, as its name does. The name stays the real button (for the
 * keyboard and screen readers), so clicks on it, and on the card's links, are left to them.
 */
function whenCardClicked(choose: () => void) {
  return (event: MouseEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest('a, button')) return;
    // Selecting text on the card isn't a click on it.
    if (window.getSelection()?.toString()) return;
    choose();
  };
}

function PlaceCard({
  place,
  number,
  starredNear,
  sectionId,
  showKind,
  selected,
  onSelect,
}: {
  place: TravelPlace;
  number: number;
  /** Set on the hotel starred for this guest: the home it's an easy walk from. */
  starredNear?: string;
  sectionId: TravelSectionId;
  showKind: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  const icon = starredNear ? STAR_ICON : place.category && CATEGORY_ICONS[place.category];
  return (
    <article
      className={`travel-place${selected ? ' travel-place--selected' : ''}`}
      onClick={whenCardClicked(onSelect)}
    >
      {/* The name finds the place on the map; the links below leave the site. */}
      <button type="button" className="travel-place__select" aria-pressed={selected} onClick={onSelect}>
        <span
          className={`travel-pin travel-pin--${place.category ?? sectionId} travel-place__number${icon ? ' travel-pin--icon' : ''}${starredNear ? ' travel-pin--star' : ''}`}
          aria-hidden="true"
          dangerouslySetInnerHTML={icon ? { __html: icon } : undefined}
        >
          {icon ? undefined : number}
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
      {starredNear && (
        <p className="travel-place__starred">Best hotel for you: walking distance to {starredNear.replace(/^The /, 'the ')}</p>
      )}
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
