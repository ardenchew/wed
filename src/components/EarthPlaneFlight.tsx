import { useEffect, useRef, useState } from 'react';
import { GestureHandling, Map3D, MapMode, useMap, useMapsLibrary, type Map3DRef } from '@vis.gl/react-google-maps';
import { PLANE_LANDING } from '../config/travel';
import { easeInOutSine, houseSvg, lerp, PLANE_SVG, planeTransform, TRAIL_COLOUR } from '../utils/flight';

/**
 * The cartoon plane over Google's photorealistic 3D globe: it takes off from a little house with
 * the guest's name on it, the camera rising with it until both coasts are in view, flies the great
 * circle to SFO trailing a poppy-orange line, and lands. The plane parks, the camera eases over to
 * take in all three airports, and the globe fades into the parchment map, which has been waiting
 * on the same view.
 *
 * The camera looks straight at the plane throughout, so the plane itself is drawn in the middle of
 * the frame rather than on the globe. Stops the moment the guest touches the map or presses Skip.
 * Until the globe has drawn, a cover shows instead (see LOAD_TIMEOUT_MS).
 */

/** A look at home before take-off, and a beat on the ground at SFO before the fade. */
const HOLD_MS = 1000;
const LANDED_MS = 500;

/** After landing: the plane fades as it parks, while the camera eases over to the airports. */
const PARK_MS = 500;
const SETTLE_MS = 1600;

/**
 * The house sits just south of the take-off point, so at the start the plane is over its roof
 * and name tag rather than on top of them. Degrees of latitude: about 2km, which only shows while
 * the camera is low over home.
 */
const HOUSE_SOUTH_DEG = 0.02;
const EARTH_PLANE_FADE_MS = 1000;

/**
 * Google's 3D globe can take a while to draw on a slow connection. Until it has, a parchment cover
 * says the plane is getting ready; if it still hasn't after this long, the flight is skipped and
 * the cover fades into the parchment map, so nobody sits looking at a black box.
 */
const LOAD_TIMEOUT_MS = 6000;

/** Flight time grows with distance: about 9s across the country. */
const MIN_FLIGHT_MS = 4000;
const MS_PER_KM = 1.25;
const MAX_FLIGHT_MS = 10000;

/** How far back the camera starts over home, and how much of the route it shows at its highest. */
const START_RANGE_M = 14000;
const PEAK_RANGE_PER_M = 1;

/**
 * The flight's shape in time: the camera climbs to its full height over the first CLIMB_END of
 * the flight, cruises, and comes down from DESCENT_START. The plane covers ground in proportion to
 * the camera's height (and a gentle ease at either end), so the ground slides by at a calm, even
 * pace instead of rushing past while the camera is still low.
 */
const CLIMB_END = 0.2;
const DESCENT_START = 0.62;
/** Once the camera has climbed, the cruise and descent play this much faster than the climb. */
const AFTER_CLIMB_SPEED = 1.15;

/** The camera starts looking out across home at an angle and levels to look straight down as it climbs. */
const START_TILT = 55;
/** By this many times its starting height, the camera looks straight down. */
const LEVEL_BY_RANGE = 40;

/** The 3D camera's vertical field of view, to match its last frame to the parchment map's. */
const FOV_DEG = 35;

const EARTH_RADIUS_M = 6371000;
const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;
const smoothstep = (x: number) => x * x * (3 - 2 * x);

/**
 * The camera's height (its range) and the plane's progress along the route, each against the
 * flight's time from 0 to 1.
 */
function flightProfile(startRange: number, peakRange: number, endRange: number) {
  const logStart = Math.log(startRange);
  const logPeak = Math.log(peakRange);
  const logEnd = Math.log(endRange);
  const range = (t: number) => {
    if (t < CLIMB_END) return Math.exp(lerp(logStart, logPeak, smoothstep(t / CLIMB_END)));
    if (t < DESCENT_START) return peakRange;
    return Math.exp(lerp(logPeak, logEnd, smoothstep((t - DESCENT_START) / (1 - DESCENT_START))));
  };
  // Ground covered so far: the running total of height × ease, as a share of the whole.
  const steps = 600;
  const covered = [0];
  for (let i = 0; i < steps; i += 1) {
    const t = (i + 0.5) / steps;
    covered.push(covered[i] + range(t) * Math.sin(Math.PI * t) ** 0.6);
  }
  const total = covered[steps];
  const along = (t: number) => {
    const x = Math.min(1, Math.max(0, t)) * steps;
    const i = Math.min(steps - 1, Math.floor(x));
    return lerp(covered[i], covered[i + 1], x - i) / total;
  };
  return { range, along };
}

/** Which way the plane faces at a point on the route: east and north, in local degrees. */
function headingAt(route: ReturnType<typeof greatCircle>, t: number) {
  const here = route.at(t);
  const ahead = route.at(Math.min(1, t + 0.002));
  const behind = route.at(Math.max(0, t - 0.002));
  return {
    here,
    east: (ahead.lng - behind.lng) * Math.cos(toRad(here.lat)),
    north: ahead.lat - behind.lat,
  };
}

/** The great circle from `from` to SFO, and its length in metres. */
function greatCircle(from: google.maps.LatLngLiteral, to: google.maps.LatLngLiteral) {
  const vector = ({ lat, lng }: google.maps.LatLngLiteral) => [
    Math.cos(toRad(lat)) * Math.cos(toRad(lng)),
    Math.cos(toRad(lat)) * Math.sin(toRad(lng)),
    Math.sin(toRad(lat)),
  ];
  const a = vector(from);
  const b = vector(to);
  const angle = Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const at = (t: number): google.maps.LatLngLiteral => {
    if (angle < 1e-9) return from;
    const wa = Math.sin((1 - t) * angle) / Math.sin(angle);
    const wb = Math.sin(t * angle) / Math.sin(angle);
    const [x, y, z] = [0, 1, 2].map((i) => wa * a[i] + wb * b[i]);
    return { lat: toDeg(Math.atan2(z, Math.hypot(x, y))), lng: toDeg(Math.atan2(y, x)) };
  };
  return { at, metres: angle * EARTH_RADIUS_M };
}

export function EarthPlaneFlight({
  from,
  homeLabel,
  onDone,
}: {
  from: google.maps.LatLngLiteral;
  homeLabel: string;
  onDone: () => void;
}) {
  const flatMap = useMap();
  const maps3d = useMapsLibrary('maps3d');
  const earth = useRef<Map3DRef>(null);
  const planeBody = useRef<HTMLDivElement>(null);
  const [parked, setParked] = useState(false);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  const [steady, setSteady] = useState(false);
  // Facing the way it'll fly from the very first frame, before the flight has started.
  const [initialFacing] = useState(() => {
    const { east, north } = headingAt(greatCircle(from, PLANE_LANDING), 0);
    return planeTransform(east, north);
  });
  const [fading, setFading] = useState(false);
  // Until the flight is under way, a touch or an error just fades the globe away.
  const fadeOut = useRef<() => void>(() => {
    setFading(true);
    window.setTimeout(() => done.current(), EARTH_PLANE_FADE_MS);
  });

  // The globe is too slow to draw: skip the flight rather than keep the guest waiting.
  useEffect(() => {
    if (steady) return;
    const timer = window.setTimeout(() => fadeOut.current(), LOAD_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [steady]);

  useEffect(() => {
    const map3d = earth.current?.map3d;
    const body = planeBody.current;
    if (!steady || !maps3d || !map3d || !body || !flatMap) return;

    const route = greatCircle(from, PLANE_LANDING);
    const duration = Math.min(MAX_FLIGHT_MS, MIN_FLIGHT_MS + (route.metres / 1000) * MS_PER_KM);

    // End on the parchment map's view, which has fitted the section (Flights: the three airports
    // and a little of the city): looking down from as high as matches its scale.
    // Read at take-off, once that map has certainly fitted itself.
    let finalCenter = PLANE_LANDING;
    const measureEnd = () => {
      const flatCenter = flatMap.getCenter();
      if (flatCenter) finalCenter = { lat: flatCenter.lat(), lng: flatCenter.lng() };
      const zoom = flatMap.getZoom() ?? 11;
      const height = flatMap.getDiv().clientHeight || 480;
      const metresPerPixel = (156543.03392 * Math.cos(toRad(finalCenter.lat))) / 2 ** zoom;
      return (height * metresPerPixel) / 2 / Math.tan(toRad(FOV_DEG / 2));
    };

    // The guest's house, where the plane takes off.
    const house = new maps3d.Marker3DElement({
      position: { lat: from.lat - HOUSE_SOUTH_DEG, lng: from.lng, altitude: 0 },
      altitudeMode: 'CLAMP_TO_GROUND',
      drawsWhenOccluded: true,
      zIndex: 2,
    });
    const houseTemplate = document.createElement('template');
    houseTemplate.innerHTML = houseSvg(homeLabel);
    house.append(houseTemplate);
    map3d.append(house);
    const levelBy = Math.log(LEVEL_BY_RANGE);

    const trail = new maps3d.Polyline3DElement({
      altitudeMode: 'CLAMP_TO_GROUND',
      strokeColor: TRAIL_COLOUR,
      strokeWidth: 4,
      drawsOccludedSegments: true,
    });
    map3d.append(trail);

    let frame = 0;
    let timer = 0;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      setFading(true);
      timer = window.setTimeout(() => done.current(), EARTH_PLANE_FADE_MS);
    };
    fadeOut.current = finish;

    const place = (t: number) => {
      const { here, east, north } = headingAt(route, t);
      if (east !== 0 || north !== 0) body.style.transform = planeTransform(east, north);
      return here;
    };

    const fly = () => {
      const endRange = measureEnd();
      const peakRange = Math.max(START_RANGE_M, endRange, route.metres * PEAK_RANGE_PER_M);
      const profile = flightProfile(START_RANGE_M, peakRange, endRange);
      const start = performance.now();
      const step = (now: number) => {
        if (finished) return;
        // The climb at its own pace, then the rest of the flight sped up.
        const elapsed = (now - start) / duration;
        const linear = Math.min(
          1,
          elapsed < CLIMB_END ? elapsed : CLIMB_END + (elapsed - CLIMB_END) * AFTER_CLIMB_SPEED,
        );
        const along = profile.along(linear);
        const range = profile.range(linear);
        const here = place(along);
        map3d.center = { ...here, altitude: 0 };
        map3d.range = range;
        // Level out as it climbs, and stay level coming down, to land on the parchment map's view.
        const climbed = Math.log(range / START_RANGE_M) / levelBy;
        map3d.tilt = linear < DESCENT_START ? START_TILT * Math.max(0, 1 - climbed) : 0;
        map3d.heading = 0;
        const samples = Math.max(2, Math.ceil(along * 120));
        trail.path = Array.from({ length: samples + 1 }, (_, i) => route.at((along * i) / samples));
        if (linear < 1) {
          frame = requestAnimationFrame(step);
        } else {
          timer = window.setTimeout(settle, LANDED_MS);
        }
      };
      frame = requestAnimationFrame(step);
    };
    // Landed: the plane parks while the camera eases from SFO to the parchment map's view.
    const settle = () => {
      setParked(true);
      const start = performance.now();
      const step = (now: number) => {
        if (finished) return;
        const t = easeInOutSine(Math.min(1, (now - start) / SETTLE_MS));
        map3d.center = {
          lat: lerp(PLANE_LANDING.lat, finalCenter.lat, t),
          lng: lerp(PLANE_LANDING.lng, finalCenter.lng, t),
          altitude: 0,
        };
        if (t < 1) frame = requestAnimationFrame(step);
        else finish();
      };
      frame = requestAnimationFrame(step);
    };

    timer = window.setTimeout(fly, HOLD_MS);

    return () => {
      finished = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      trail.remove();
      house.remove();
    };
    // `from` is read once, when the flight starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steady, maps3d, flatMap]);

  return (
    <div
      className={`travel-map__earth${fading ? ' travel-map__earth--fading' : ''}`}
      style={{ transitionDuration: `${EARTH_PLANE_FADE_MS}ms` }}
      onPointerDown={() => fadeOut.current()}
      onWheel={() => fadeOut.current()}
    >
      <Map3D
        id="earth-plane"
        ref={earth}
        mode={MapMode.SATELLITE}
        gestureHandling={GestureHandling.COOPERATIVE}
        defaultUIHidden
        defaultCenter={{ ...from, altitude: 0 }}
        defaultRange={START_RANGE_M}
        defaultTilt={START_TILT}
        defaultHeading={0}
        onSteadyChange={(event) => {
          if (event.detail.isSteady) setSteady(true);
        }}
        onError={() => fadeOut.current()}
      />
      {/* Over the globe until it has drawn: what would otherwise be a black box. */}
      <div
        className={`travel-map__earth-cover${steady ? ' travel-map__earth-cover--gone' : ''}`}
        aria-hidden={steady}
      >
        <div className="travel-map__earth-cover-plane" dangerouslySetInnerHTML={{ __html: PLANE_SVG }} />
        <p className="travel-map__earth-cover-text" role="status">
          Getting ready for take-off…
        </p>
      </div>
      {/* The camera keeps the plane in the middle of the frame, so it's drawn there. */}
      <div
        className={`travel-plane travel-plane--earth${parked ? ' travel-plane--parked' : ''}${
          steady ? '' : ' travel-plane--waiting'
        }`}
        style={{ transitionDuration: `${PARK_MS}ms` }}
      >
        <div
          ref={planeBody}
          className="travel-plane__body"
          style={{ transform: initialFacing }}
          dangerouslySetInnerHTML={{ __html: PLANE_SVG }}
        />
      </div>
      <button
        type="button"
        className="travel-map__skip"
        // Its own press, so the overlay's "any touch stops it" doesn't also fire.
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => fadeOut.current()}
      >
        Skip
      </button>
    </div>
  );
}
