import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { FooterBand } from '../components/FooterBand';
import { HomeHeader } from '../components/HomeHeader';
import { TravelMap } from '../components/TravelMap';
import { useUser } from '../hooks/useUser';
import { PLANE_SVG } from '../utils/flight';
import {
  googleMapsLink,
  googleMapsSearch,
  hasTravelMap,
  prefersReducedMotion,
  STAY_SELECTION_ID,
  TRAVEL_PATH,
  TRAVEL_SECTIONS,
  type TravelPlace,
  type TravelSectionId,
} from '../config/travel';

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
  const showKinds = new Set(section.places.map((place) => place.kind)).size > 1;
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
          {hasTravelMap ? (
            <div className="travel__map">
              <TravelMap
                key={flightRun}
                sectionId={section.id}
                places={section.places}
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
          <p className="travel__intro">{stay ? (section.introWithStay ?? section.intro) : section.intro}</p>
          {section.avoid && (
            <p className="travel__avoid">
              {hasTravelMap && <span className="travel__avoid-swatch" aria-hidden="true" />}
              <span>{section.avoid.note}</span>
            </p>
          )}
          <ol className="travel__places">
            {section.places.map((place, index) => (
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
        </section>
      </div>
      <FooterBand />
    </main>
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
  number: number;
  sectionId: TravelSectionId;
  showKind: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <article className={`travel-place${selected ? ' travel-place--selected' : ''}`}>
      {/* The name finds the place on the map; the links below leave the site. */}
      <button type="button" className="travel-place__select" aria-pressed={selected} onClick={onSelect}>
        <span className={`travel-pin travel-pin--${sectionId} travel-place__number`} aria-hidden="true">
          {number}
        </span>
        <span className="travel-place__heading">
          {showKind && <span className="travel-place__kind">{place.kind}</span>}
          <span className="travel-place__name">{place.name}</span>
        </span>
      </button>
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
