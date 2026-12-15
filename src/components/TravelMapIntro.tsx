import { useEffect, useRef, useState } from 'react';
import { GestureHandling, Map3D, MapMode, useMap, type Map3DRef } from '@vis.gl/react-google-maps';
import { FLAT_START_ZOOM, NEW_YORK } from '../config/travel';

/**
 * Two ways for the Travel map to open, flying from New York to San Francisco. Both are prototypes
 * for choosing between, switched on with `?intro=flat` or `?intro=earth` on the Travel page.
 *
 * - flat: the parchment map itself pulls out over New York, glides west across the country and
 *   comes in to land on the city.
 * - earth: Google's photorealistic 3D globe flies the same route over the parchment map, then fades
 *   away to show it, lined up with where the flight ended.
 *
 * Either stops the moment the guest touches the map, and neither plays for guests who ask their
 * device for less motion.
 */

/** How long the flat flight takes, after a short look at New York. */
const FLAT_DURATION_MS = 6000;
const FLAT_HOLD_MS = 700;

/** Where the flat flight lands, before the map fits the section's pins. */
const FLAT_END = { lat: 37.7749, lng: -122.4194 };
const FLAT_END_ZOOM = 11.5;

/** How far it pulls out mid-flight: enough to show both coasts. */
const FLAT_PULL_OUT = 8;

/** Most the camera tilts mid-flight, levelling out as it lands. */
const FLAT_MAX_TILT = 45;

const smootherstep = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * The flat flight, inside the parchment map: zoom follows a hump (out, across, back in) while the
 * centre moves mostly in the middle of it, when the map is zoomed out and the move reads as a glide.
 */
export function FlatFlight({ onDone }: { onDone: () => void }) {
  const map = useMap();
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    if (!map) return;
    let frame = 0;
    let holdTimer = 0;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(holdTimer);
      map.moveCamera({ tilt: 0, heading: 0 });
      done.current();
    };

    const fly = () => {
      const start = performance.now();
      const step = (now: number) => {
        const linear = Math.min(1, (now - start) / FLAT_DURATION_MS);
        const t = easeInOutSine(linear);
        const along = smootherstep(linear);
        map.moveCamera({
          center: { lat: lerp(NEW_YORK.lat, FLAT_END.lat, along), lng: lerp(NEW_YORK.lng, FLAT_END.lng, along) },
          zoom: lerp(FLAT_START_ZOOM, FLAT_END_ZOOM, t) - FLAT_PULL_OUT * Math.sin(Math.PI * t),
          tilt: FLAT_MAX_TILT * Math.sin(Math.PI * t),
          heading: 0,
        });
        if (linear < 1) frame = requestAnimationFrame(step);
        else finish();
      };
      frame = requestAnimationFrame(step);
    };

    // Let New York's tiles arrive, hold on it a moment, then go.
    const tiles = google.maps.event.addListenerOnce(map, 'tilesloaded', () => {
      holdTimer = window.setTimeout(fly, FLAT_HOLD_MS);
    });

    // Any touch, click or wheel on the map ends the flight where it is and hands the map over.
    const div = map.getDiv();
    div.addEventListener('pointerdown', finish);
    div.addEventListener('wheel', finish, { passive: true });

    return () => {
      tiles.remove();
      div.removeEventListener('pointerdown', finish);
      div.removeEventListener('wheel', finish);
      cancelAnimationFrame(frame);
      window.clearTimeout(holdTimer);
    };
  }, [map]);

  return null;
}

/** How long the 3D flight takes, after a short look at New York. */
const EARTH_DURATION_MS = 8000;
const EARTH_HOLD_MS = 900;

/** How long the globe takes to fade into the parchment map. */
export const EARTH_FADE_MS = 1000;

/** The 3D camera's vertical field of view, in degrees, to line its end up with the 2D map. */
const EARTH_FOV_DEG = 35;

/**
 * The 3D flight, laid over the parchment map. It ends looking straight down on the same view the
 * parchment map shows (which has already fitted the section's pins), then fades out.
 */
export function EarthFlight({ onDone }: { onDone: () => void }) {
  const flatMap = useMap();
  const earth = useRef<Map3DRef>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  const [fading, setFading] = useState(false);
  const started = useRef(false);
  const finished = useRef(false);

  const fadeOut = () => {
    if (finished.current) return;
    finished.current = true;
    earth.current?.stopCameraAnimation();
    setFading(true);
    window.setTimeout(() => done.current(), EARTH_FADE_MS);
  };

  const flyWhenReady = (isSteady: boolean) => {
    if (!isSteady || started.current || !flatMap) return;
    started.current = true;
    window.setTimeout(() => {
      if (finished.current) return;
      const center = flatMap.getCenter();
      const zoom = flatMap.getZoom();
      const height = flatMap.getDiv().clientHeight;
      if (!center || zoom === undefined) return fadeOut();
      // Ground the 2D map shows top to bottom, then how far back a camera must sit to see it.
      const metresPerPixel = (156543.03392 * Math.cos((center.lat() * Math.PI) / 180)) / 2 ** zoom;
      const range = (height * metresPerPixel) / 2 / Math.tan((EARTH_FOV_DEG * Math.PI) / 360);
      earth.current?.flyCameraTo({
        endCamera: { center: { lat: center.lat(), lng: center.lng(), altitude: 0 }, range, tilt: 0, heading: 0 },
        durationMillis: EARTH_DURATION_MS,
      });
    }, EARTH_HOLD_MS);
  };

  return (
    <div
      className={`travel-map__earth${fading ? ' travel-map__earth--fading' : ''}`}
      style={{ transitionDuration: `${EARTH_FADE_MS}ms` }}
      onPointerDown={fadeOut}
      onWheel={fadeOut}
    >
      <Map3D
        id="earth"
        ref={earth}
        mode={MapMode.SATELLITE}
        gestureHandling={GestureHandling.COOPERATIVE}
        defaultUIHidden
        defaultCenter={{ ...NEW_YORK, altitude: 0 }}
        defaultRange={9000}
        defaultTilt={60}
        defaultHeading={210}
        onSteadyChange={(event) => flyWhenReady(event.detail.isSteady)}
        onAnimationEnd={() => {
          if (started.current) fadeOut();
        }}
        onError={fadeOut}
      />
    </div>
  );
}
