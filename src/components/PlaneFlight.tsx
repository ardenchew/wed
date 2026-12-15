import { useEffect, useRef } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { PLANE_LANDING, PLANE_START_ZOOM } from '../config/travel';
import {
  easeInOutSine,
  lerp,
  PLANE_SVG,
  planeTransform,
  smootherstep,
  TRAIL_COLOUR,
} from '../utils/flight';

/**
 * A little cartoon plane that flies from the guest's home to SFO over the parchment map, leaving a
 * dotted trail, with the camera following it: close in over home, out far enough to see the whole
 * route, and back in to land. Then it hands the map back to fit the section's pins.
 *
 * Stops the moment the guest touches the map. The caller skips it for guests who ask their device
 * for less motion.
 */

/** A short look at home before take-off, and a beat on the ground at SFO before the map moves on. */
const HOLD_MS = 800;
const LANDED_MS = 700;

/** Flight time grows with distance: a hop from Oakland is quick, a cross-country one about 7s. */
const MIN_FLIGHT_MS = 3000;
const MS_PER_RADIAN = 5500;
const MAX_FLIGHT_MS = 8000;

/** Where the camera ends, over the airport, before it fits the pins. */
const LANDING_ZOOM = 11;

/** How far the route bows north of a straight line, as a share of its length. */
const ARC_BOW = 0.18;

/** Share of the map the whole route fills at the flight's furthest pull-out. */
const ROUTE_FILL = 0.7;

type Point = { x: number; y: number };

/** Web Mercator, in radians: straight lines and angles here are straight and true on screen. */
const project = ({ lat, lng }: google.maps.LatLngLiteral): Point => ({
  x: (lng * Math.PI) / 180,
  y: Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)),
});
const unproject = ({ x, y }: Point): google.maps.LatLngLiteral => ({
  lat: ((2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180) / Math.PI,
  lng: (x * 180) / Math.PI,
});


/** A gentle arc from home to SFO: a quadratic curve bowed to the north. */
function routeBetween(from: google.maps.LatLngLiteral) {
  const a = project(from);
  const c = project(PLANE_LANDING);
  const dx = c.x - a.x;
  const dy = c.y - a.y;
  const length = Math.hypot(dx, dy) || 1e-9;
  // The normal that points north (up the map).
  let nx = -dy / length;
  let ny = dx / length;
  if (ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  const b = {
    x: (a.x + c.x) / 2 + nx * length * ARC_BOW,
    y: (a.y + c.y) / 2 + ny * length * ARC_BOW,
  };
  const at = (t: number): Point => ({
    x: (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * b.x + t * t * c.x,
    y: (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * b.y + t * t * c.y,
  });
  const tangent = (t: number): Point => ({
    x: 2 * (1 - t) * (b.x - a.x) + 2 * t * (c.x - b.x),
    y: 2 * (1 - t) * (b.y - a.y) + 2 * t * (c.y - b.y),
  });
  const span = {
    x: Math.max(a.x, b.x, c.x) - Math.min(a.x, b.x, c.x),
    y: Math.max(a.y, b.y, c.y) - Math.min(a.y, b.y, c.y),
  };
  return { at, tangent, length, span };
}

export function PlaneFlight({ from, onDone }: { from: google.maps.LatLngLiteral; onDone: () => void }) {
  const map = useMap();
  const markerLibrary = useMapsLibrary('marker');
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    if (!map || !markerLibrary) return;
    const route = routeBetween(from);
    const div = map.getDiv();
    const width = div.clientWidth || 360;
    const height = div.clientHeight || 480;
    // The zoom that shows the whole arc: 256px is the world's width at zoom 0, 2π radians across.
    const fitZoom = Math.min(
      Math.log2((width * ROUTE_FILL * 2 * Math.PI) / (256 * Math.max(route.span.x, 1e-6))),
      Math.log2((height * ROUTE_FILL * 2 * Math.PI) / (256 * Math.max(route.span.y, 1e-6))),
    );
    const pullOut = Math.max(0.5, (PLANE_START_ZOOM + LANDING_ZOOM) / 2 - fitZoom);
    const duration = Math.min(MAX_FLIGHT_MS, MIN_FLIGHT_MS + route.length * MS_PER_RADIAN);

    // The plane, in a wrapper that turns it to face the way it's going.
    const plane = document.createElement('div');
    plane.className = 'travel-plane';
    plane.innerHTML = `<div class="travel-plane__body">${PLANE_SVG}</div>`;
    const body = plane.firstElementChild as HTMLElement;
    const marker = new markerLibrary.AdvancedMarkerElement({
      map,
      position: from,
      content: plane,
      zIndex: 10,
    });

    // The way it's come, in poppy-orange dots.
    const trail = new google.maps.Polyline({
      map,
      path: [],
      clickable: false,
      strokeOpacity: 0,
      zIndex: 5,
      icons: [
        {
          icon: {
            path: 'M0 0V0.01',
            strokeColor: TRAIL_COLOUR,
            strokeOpacity: 0.85,
            strokeWeight: 3.2,
          },
          offset: '0',
          repeat: '9px',
        },
      ],
    });

    const face = (t: number) => {
      const { x, y } = route.tangent(t);
      body.style.transform = planeTransform(x, y);
    };
    face(0);

    let frame = 0;
    let timer = 0;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      marker.map = null;
      trail.setMap(null);
      map.moveCamera({ tilt: 0, heading: 0 });
      done.current();
    };

    const fly = () => {
      const start = performance.now();
      const step = (now: number) => {
        const linear = Math.min(1, (now - start) / duration);
        const along = smootherstep(linear);
        const here = unproject(route.at(along));
        const zoomT = easeInOutSine(linear);
        marker.position = here;
        face(Math.min(along, 0.999));
        const samples = Math.max(2, Math.ceil(along * 80));
        const path: google.maps.LatLngLiteral[] = [];
        for (let i = 0; i <= samples; i += 1) path.push(unproject(route.at((along * i) / samples)));
        trail.setPath(path);
        map.moveCamera({
          center: here,
          zoom: lerp(PLANE_START_ZOOM, LANDING_ZOOM, zoomT) - pullOut * Math.sin(Math.PI * zoomT),
        });
        if (linear < 1) {
          frame = requestAnimationFrame(step);
        } else {
          // Touch down: level the plane, let it sit a moment, then hand over.
          body.style.transform = body.style.transform.replace(/rotate\([^)]*\)/, 'rotate(0deg)');
          plane.classList.add('travel-plane--landed');
          timer = window.setTimeout(finish, LANDED_MS);
        }
      };
      frame = requestAnimationFrame(step);
    };

    // Take off once home's tiles are in (or soon anyway, if they were already there).
    let cleared = false;
    const takeOff = () => {
      if (cleared || finished) return;
      cleared = true;
      timer = window.setTimeout(fly, HOLD_MS);
    };
    const tiles = google.maps.event.addListenerOnce(map, 'tilesloaded', takeOff);
    const fallback = window.setTimeout(takeOff, 2500);
    div.addEventListener('pointerdown', finish);
    div.addEventListener('wheel', finish, { passive: true });

    return () => {
      tiles.remove();
      window.clearTimeout(fallback);
      div.removeEventListener('pointerdown', finish);
      div.removeEventListener('wheel', finish);
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      marker.map = null;
      trail.setMap(null);
    };
    // `from` is read once, when the flight starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, markerLibrary]);

  return null;
}
