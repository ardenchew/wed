/*
 * One smooth camera move for the Travel map, used for every change of view: zooming out a little,
 * panning and zooming back in, as one curve (van Wijk and Nuij's "smooth and efficient zooming
 * and panning", as d3's interpolateZoom does it), so a long move and a short one feel alike.
 */

export interface Camera {
  center: google.maps.LatLngLiteral;
  zoom: number;
}

/** Web Mercator at zoom 0, where the world is 256px across. */
const WORLD = 256;

const toWorld = ({ lat, lng }: google.maps.LatLngLiteral) => {
  const sin = Math.sin((lat * Math.PI) / 180);
  return {
    x: WORLD * (0.5 + lng / 360),
    y: WORLD * (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)),
  };
};

const fromWorld = (x: number, y: number): google.maps.LatLngLiteral => ({
  lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / WORLD))) * 180) / Math.PI,
  lng: (x / WORLD - 0.5) * 360,
});

/**
 * The camera that fits `points` in a `width` × `height` map with `padding` px clear on every
 * side, no closer than `maxZoom`. Fractional zoom, so the fit is snug.
 */
export function cameraToFit(
  points: google.maps.LatLngLiteral[],
  width: number,
  height: number,
  padding: number,
  maxZoom: number,
): Camera {
  const world = points.map(toWorld);
  const xs = world.map((p) => p.x);
  const ys = world.map((p) => p.y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const spanX = Math.max(maxX - minX, 1e-9);
  const spanY = Math.max(maxY - minY, 1e-9);
  const zoom = Math.min(
    maxZoom,
    Math.log2(Math.max(1, width - 2 * padding) / spanX),
    Math.log2(Math.max(1, height - 2 * padding) / spanY),
  );
  return { center: fromWorld((minX + maxX) / 2, (minY + maxY) / 2), zoom };
}

/** How much of the map is hidden behind things floating over its top and bottom, in px. */
export type MapCover = { top: number; bottom: number };

/** The same view, moved so its middle sits in the middle of the part of the map left uncovered. */
export function centreInUncovered({ center, zoom }: Camera, cover: MapCover): Camera {
  const { x, y } = toWorld(center);
  return { center: fromWorld(x, y + (cover.bottom - cover.top) / 2 / 2 ** zoom), zoom };
}

/** Whether a spot is on screen, `margin` px clear of the map's edges and whatever covers it. */
export function isUncovered(
  map: google.maps.Map,
  position: google.maps.LatLngLiteral,
  cover: MapCover,
  margin: number,
): boolean {
  const center = map.getCenter();
  const zoom = map.getZoom();
  if (!center || zoom === undefined) return false;
  const { clientWidth: width, clientHeight: height } = map.getDiv();
  const from = toWorld({ lat: center.lat(), lng: center.lng() });
  const to = toWorld(position);
  const x = width / 2 + (to.x - from.x) * 2 ** zoom;
  const y = height / 2 + (to.y - from.y) * 2 ** zoom;
  return (
    x >= margin && x <= width - margin && y >= cover.top + margin && y <= height - cover.bottom - margin
  );
}

const RHO = Math.SQRT2;
const RHO2 = 2;
const RHO4 = 4;

/** Glide times: quick for a nudge, never a long wait for a big move. */
const MS_PER_UNIT = 380;
const MIN_MS = 550;
const MAX_MS = 1300;

/**
 * Moves `map` from where it is to `target` along the smooth zoom-and-pan curve. Returns a
 * function that stops it where it is. Any touch or wheel on the map stops it too.
 */
export function glide(map: google.maps.Map, target: Camera, onDone?: () => void): () => void {
  const div = map.getDiv();
  const width = div.clientWidth || 400;
  const fromCenter = map.getCenter();
  const fromZoom = map.getZoom();
  if (!fromCenter || fromZoom === undefined) {
    map.moveCamera({ center: target.center, zoom: target.zoom, tilt: 0, heading: 0 });
    onDone?.();
    return () => {};
  }

  // Positions in world units; w is how much of the world the map's width shows.
  const p0 = toWorld({ lat: fromCenter.lat(), lng: fromCenter.lng() });
  const p1 = toWorld(target.center);
  const w0 = width / 2 ** fromZoom;
  const w1 = width / 2 ** target.zoom;
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const d2 = dx * dx + dy * dy;
  const d1 = Math.sqrt(d2);

  let S: number;
  let at: (s: number) => { x: number; y: number; w: number };
  if (d1 < 1e-9) {
    // Only a zoom: change scale evenly.
    const signed = Math.log(w1 / w0) / RHO;
    at = (s) => ({ x: p0.x, y: p0.y, w: w0 * Math.exp(RHO * s * signed) });
    S = Math.abs(signed);
  } else {
    const b0 = (w1 * w1 - w0 * w0 + RHO4 * d2) / (2 * w0 * RHO2 * d1);
    const b1 = (w1 * w1 - w0 * w0 - RHO4 * d2) / (2 * w1 * RHO2 * d1);
    const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0);
    const r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
    S = (r1 - r0) / RHO;
    at = (s) => {
      const u = s * S;
      const coshr0 = Math.cosh(r0);
      const travelled = (w0 / (RHO2 * d1)) * (coshr0 * Math.tanh(RHO * u + r0) - Math.sinh(r0));
      return { x: p0.x + travelled * dx, y: p0.y + travelled * dy, w: (w0 * coshr0) / Math.cosh(RHO * u + r0) };
    };
  }

  const duration = Math.min(MAX_MS, Math.max(MIN_MS, S * MS_PER_UNIT));
  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  const start = performance.now();
  let frame = 0;
  let stopped = false;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    div.removeEventListener('pointerdown', stop);
    div.removeEventListener('wheel', stop);
  };
  div.addEventListener('pointerdown', stop);
  div.addEventListener('wheel', stop, { passive: true });

  const step = (now: number) => {
    if (stopped) return;
    const t = Math.min(1, (now - start) / duration);
    if (t >= 1) {
      map.moveCamera({ center: target.center, zoom: target.zoom, tilt: 0, heading: 0 });
      stop();
      onDone?.();
      return;
    }
    const { x, y, w } = at(ease(t));
    map.moveCamera({ center: fromWorld(x, y), zoom: Math.log2(width / w), tilt: 0, heading: 0 });
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  return stop;
}
