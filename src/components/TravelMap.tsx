import { Component, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AdvancedMarker, APIProvider, ColorScheme, Map, useMap } from '@vis.gl/react-google-maps';
import { GOOGLE_MAPS_API_KEY as API_KEY, GOOGLE_MAPS_MAP_ID as MAP_ID } from '../config/travel';
import { CATEGORY_ICONS, STAR_ICON } from '../utils/travelIcons';
import { FLAT_START_ZOOM, NEW_YORK, PLANE_LANDING, PLANE_LANDING_ZOOM, PLANE_START_ZOOM, prefersReducedMotion } from '../config/travel';
import { STAY_SELECTION_ID as STAY_ID } from '../config/travel';
import type { TravelAvoidArea, TravelMapIntro, TravelPlace, TravelSectionId } from '../config/travel';
import { houseSvg } from '../utils/flight';
import { cameraToFit, centreInUncovered, glide, isUncovered, type MapCover } from '../utils/mapGlide';
import { EarthPlaneFlight } from './EarthPlaneFlight';
import { PlaneFlight } from './PlaneFlight';
import { EarthFlight, FlatFlight } from './TravelMapIntro';

/** Where the map starts before it fits the first section: the city. */
const SAN_FRANCISCO = { lat: 37.7749, lng: -122.4194 };

/** Room round the pins when the map fits them, clear of its edges and controls. */
const FIT_PADDING = 56;

/** More room when the guest's house is shown: its name tag is wider than a pin. */
const FIT_PADDING_WITH_STAY = 88;

/** Full screen on phones: a little less, since the controls and the sheet already leave room. */
const FIT_PADDING_COVERED = 40;

/** How clear of the edges, controls and sheet a chosen pin has to be before the map leaves it be. */
const PIN_MARGIN = 28;

/** Closest the map zooms in when fitting a section, so a single pin keeps its neighbourhood. */
const MAX_FIT_ZOOM = 14;

type TravelMapProps = {
  sectionId: TravelSectionId;
  places: TravelPlace[];
  /** The places the map frames, when not all of them (the rest can be just out of view). */
  framedPlaces?: TravelPlace[];
  /** Other spots to keep in frame with the pins. */
  frameAlso?: google.maps.LatLngLiteral[];
  /** A part of the city to shade, with its label. */
  avoid?: TravelAvoidArea;
  /**
   * A home the guest is staying in or wants to be near: a little house on the map.
   * Clicking it selects it as `STAY_ID`, like a pin, when `stayClickable`.
   */
  stay?: { name: string; position: google.maps.LatLngLiteral } | null;
  /** Whether the house is kept in frame with the pins (default), or can fall out of view. */
  frameStay?: boolean;
  /** Whether clicking the house chooses it: only where the list has its card (Lodging). */
  stayClickable?: boolean;
  /** The place whose pin is a star instead of a number. It comes first in `places`. */
  starredId?: string | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /**
   * Set where the map fills the screen under floating controls and the list's sheet (phones): how
   * much of it they cover, read whenever the map moves so the pins land in the part left showing.
   * One finger then moves the map, as there's no page behind it to scroll.
   */
  getCover?: () => MapCover;
  /** A tap on the map itself, not on a pin. */
  onMapClick?: () => void;
  /** An opening flight from New York to play once, when the map first appears. */
  intro?: TravelMapIntro | null;
  /** Where the plane intro takes off: the guest's home. Without it, the plane doesn't fly. */
  introFrom?: google.maps.LatLngLiteral | null;
  /** The name on the house the plane takes off from: "Arden’s house". */
  introHomeLabel?: string;
};

/**
 * One map for the whole Travel page. It stays mounted as the guest moves between sections; only
 * its pins change, and it glides to fit each section's set.
 *
 * If Google turns the key down (wrong, expired, or not allowed on this domain), or the map breaks
 * some other way, the frame says so and the list carries on: each place still links to Google Maps.
 */
export function TravelMap(props: TravelMapProps) {
  if (!API_KEY) return null;
  // The boundary stays mounted whatever happens: a broken map throws even while being taken away.
  return (
    <MapErrorBoundary>
      <TravelMapOrNotice {...props} />
    </MapErrorBoundary>
  );
}

function TravelMapOrNotice(props: TravelMapProps) {
  const authFailed = useMapsAuthFailed();
  return authFailed ? <MapUnavailable /> : <TravelMapCanvas {...props} />;
}

function MapUnavailable() {
  return (
    <p className="travel-map__unavailable">
      The map couldn’t load. Each place’s “Open in Google Maps” link still works.
    </p>
  );
}

class MapErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <MapUnavailable /> : this.props.children;
  }
}

declare global {
  interface Window {
    /** Google calls this when it refuses the Maps API key. */
    gm_authFailure?: () => void;
  }
}

let mapsAuthFailed = false;
const authListeners = new Set<() => void>();

/** Whether Google has refused the key. Its broken map would throw on the next change of pins. */
function useMapsAuthFailed(): boolean {
  return useSyncExternalStore(
    (listener) => {
      authListeners.add(listener);
      window.gm_authFailure = () => {
        mapsAuthFailed = true;
        authListeners.forEach((notify) => notify());
      };
      return () => authListeners.delete(listener);
    },
    () => mapsAuthFailed,
  );
}

function TravelMapCanvas({
  sectionId,
  places,
  framedPlaces,
  frameAlso,
  avoid,
  stay = null,
  frameStay = true,
  stayClickable = true,
  starredId = null,
  selectedId,
  onSelect,
  getCover,
  onMapClick,
  intro = null,
  introFrom = null,
  introHomeLabel = 'Home',
}: TravelMapProps) {
  // Settled once, when the map first appears: switching sections never replays it.
  const [playing, setPlaying] = useState<TravelMapIntro | null>(() =>
    intro && !prefersReducedMotion() && ((intro !== 'plane' && intro !== 'earth-plane') || introFrom) ? intro : null,
  );
  const flatFlight = playing === 'flat';
  const planeFrom = playing === 'plane' ? introFrom : null;
  const earthPlaneFrom = playing === 'earth-plane' ? introFrom : null;
  return (
    <APIProvider apiKey={API_KEY!}>
      <Map
        className="travel-map__canvas"
        mapId={MAP_ID}
        // Always the light (parchment) style: the site itself has no dark mode.
        colorScheme={ColorScheme.LIGHT}
        defaultCenter={planeFrom ?? (earthPlaneFrom ? PLANE_LANDING : flatFlight ? NEW_YORK : SAN_FRANCISCO)}
        defaultZoom={
          planeFrom ? PLANE_START_ZOOM : earthPlaneFrom ? PLANE_LANDING_ZOOM : flatFlight ? FLAT_START_ZOOM : 12
        }
        // Beside a list, the wheel scrolls the page unless Ctrl/Cmd is held; full screen, it's all map.
        gestureHandling={getCover ? 'greedy' : 'cooperative'}
        disableDefaultUI
        zoomControl={!getCover}
        onClick={onMapClick}
        // Google's own place icons would compete with the guest's pins.
        clickableIcons={false}
        // Fits each section snugly rather than stopping at the next whole zoom level out.
        isFractionalZoomEnabled
        reuseMaps
      >
        {avoid && <AvoidShading area={avoid} />}
        {avoid && (
          <AdvancedMarker position={avoid.labelAt} zIndex={0} clickable={false}>
            <span className="travel-avoid-label">{avoid.label}</span>
          </AdvancedMarker>
        )}
        {stay && (
          <AdvancedMarker
            position={stay.position}
            title={stay.name}
            // Above the pins where it can be chosen (Lodging); under them where it's only a landmark.
            zIndex={stayClickable ? places.length + (selectedId === STAY_ID ? 3 : 2) : 0}
            clickable={stayClickable}
            onClick={stayClickable ? () => onSelect(STAY_ID) : undefined}
          >
            <span
              className={`travel-stay-house${selectedId === STAY_ID ? ' travel-stay-house--selected' : ''}`}
              aria-hidden="true"
              dangerouslySetInnerHTML={{ __html: houseSvg(stay.name) }}
            />
          </AdvancedMarker>
        )}
        {places.map((place, index) => {
          const starred = place.id === starredId;
          const icon = starred ? STAR_ICON : place.category && CATEGORY_ICONS[place.category];
          return (
            <AdvancedMarker
              key={place.id}
              position={place.position}
              title={starred ? `${place.name} (our pick for you)` : place.name}
              // Overlapping pins stack in order, 1 on top; the chosen one rises above them all.
              zIndex={place.id === selectedId ? places.length + 1 : places.length - index}
              onClick={() => onSelect(place.id)}
            >
              {/* A recommendation's pin shows its category's icon and colour, as on its filter. */}
              <span
                className={`travel-pin travel-pin--${place.category ?? sectionId}${
                  icon ? ' travel-pin--icon' : ''
                }${starred ? ' travel-pin--star' : ''}${place.id === selectedId ? ' travel-pin--selected' : ''}`}
                dangerouslySetInnerHTML={icon ? { __html: icon } : undefined}
              >
                {icon ? undefined : starredId ? index : index + 1}
              </span>
            </AdvancedMarker>
          );
        })}
        {/* The flat flight holds the camera until it lands; the earth one flies over a fitted map. */}
        <FitToPlaces places={places} framedPlaces={framedPlaces ?? places} selectedId={selectedId} stay={stay}
          frameAlso={[...(frameAlso ?? []), ...(avoid ? [avoid.labelAt] : []), ...(stay && frameStay ? [stay.position] : [])]}
          frameStay={frameStay}
          getCover={getCover}
          paused={flatFlight || Boolean(planeFrom)} />
        {flatFlight && <FlatFlight onDone={() => setPlaying(null)} />}
        {planeFrom && <PlaneFlight from={planeFrom} onDone={() => setPlaying(null)} />}
      </Map>
      {playing === 'earth' && <EarthFlight onDone={() => setPlaying(null)} />}
      {earthPlaneFrom && (
        <EarthPlaneFlight from={earthPlaneFrom} homeLabel={introHomeLabel} onDone={() => setPlaying(null)} />
      )}
    </APIProvider>
  );
}

/** Rust, like the plane's trail, but faint: a hint on the map, not an alarm. */
const AVOID_COLOUR = '#b5532b';

/** A soft wash over part of the city, under the pins. Taps go through it to the map. */
function AvoidShading({ area }: { area: TravelAvoidArea }) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    const shape = new google.maps.Polygon({
      map,
      paths: area.path,
      clickable: false,
      fillColor: AVOID_COLOUR,
      fillOpacity: 0.1,
      strokeColor: AVOID_COLOUR,
      strokeOpacity: 0.45,
      strokeWeight: 1.25,
      zIndex: 0,
    });
    return () => shape.setMap(null);
  }, [map, area]);
  return null;
}

/**
 * Fits the map to the section's pins (and anything else it should keep in frame) when the section
 * changes, and brings a chosen pin into view. Every move is the same smooth glide; the very first
 * fit, as the map appears, is immediate.
 */
function FitToPlaces({
  places,
  framedPlaces,
  frameAlso,
  selectedId,
  stay,
  frameStay,
  getCover,
  paused,
}: {
  places: TravelPlace[];
  framedPlaces: TravelPlace[];
  frameAlso?: google.maps.LatLngLiteral[];
  selectedId: string | null;
  stay: { position: google.maps.LatLngLiteral } | null;
  frameStay: boolean;
  getCover?: () => MapCover;
  paused: boolean;
}) {
  const map = useMap();
  const frameKey = JSON.stringify(frameAlso ?? []);
  const fitted = useRef(false);
  const stopGlide = useRef<() => void>(() => {});

  /** The camera that shows every place in the section. */
  const fitAll = (target: google.maps.Map) => {
    const div = target.getDiv();
    const cover = getCover?.() ?? { top: 0, bottom: 0 };
    const width = div.clientWidth || 400;
    const height = Math.max(120, (div.clientHeight || 400) - cover.top - cover.bottom);
    const padding = stay && frameStay ? FIT_PADDING_WITH_STAY : getCover ? FIT_PADDING_COVERED : FIT_PADDING;
    const camera = cameraToFit(
      [...framedPlaces.map((place) => place.position), ...(frameAlso ?? [])],
      width,
      height,
      // A phone on its side has less height than the usual room round the pins would take.
      Math.min(padding, Math.min(width, height) * 0.3),
      MAX_FIT_ZOOM,
    );
    return centreInUncovered(camera, cover);
  };

  useEffect(() => {
    if (!map || framedPlaces.length === 0) return;
    // An opening flight is moving the camera: when it hands over, glide on from where it landed.
    if (paused) {
      fitted.current = true;
      return;
    }
    const target = fitAll(map);
    stopGlide.current();
    if (fitted.current) {
      stopGlide.current = glide(map, target);
    } else {
      map.moveCamera({ center: target.center, zoom: target.zoom, tilt: 0, heading: 0 });
      fitted.current = true;
    }
    // `frameAlso` is a new array each render; `frameKey` changes only when its points do (such as
    // the guest's stay arriving with their refreshed profile).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, framedPlaces, paused, frameKey]);

  useEffect(() => {
    if (!map || paused || !selectedId) return;
    const place =
      selectedId === STAY_ID && stay ? stay : places.find((candidate) => candidate.id === selectedId);
    if (!place) return;
    // Only when the pin is off screen (or behind the sheet): otherwise the map holds still.
    const cover = getCover?.() ?? { top: 0, bottom: 0 };
    if (isUncovered(map, place.position, cover, getCover ? PIN_MARGIN : 0)) return;
    stopGlide.current();
    stopGlide.current = glide(
      map,
      centreInUncovered({ center: place.position, zoom: map.getZoom() ?? MAX_FIT_ZOOM }, cover),
    );
    // `places` changes only with the section, which the other effect handles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, selectedId, paused]);

  useEffect(() => () => stopGlide.current(), []);

  return null;
}
