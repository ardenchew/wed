/* Shared by the plane flights over the flat map (PlaneFlight) and the 3D globe (EarthPlaneFlight). */

export const smootherstep = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
export const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** The plane's nose tips up or down at most this much, however steep the route looks on screen. */
export const MAX_PITCH_DEG = 30;

/** The trail's dots: the poppy orange, deepened to hold on the map. */
export const TRAIL_COLOUR = '#c4582b';

/**
 * How to turn the plane (drawn facing right) to head east-and-north by (east, north): mirrored to
 * face west, its nose tipped by the climb, within MAX_PITCH_DEG.
 */
export function planeTransform(east: number, north: number): string {
  const pitch = (Math.atan2(north, Math.abs(east)) * 180) / Math.PI;
  const clamped = Math.max(-MAX_PITCH_DEG, Math.min(MAX_PITCH_DEG, pitch));
  // Screen angles run clockwise, so a climb is a negative turn.
  return `${east >= 0 ? '' : 'scaleX(-1) '}rotate(${-clamped}deg)`;
}

/** The plane, side on and facing right, in cream with poppy-orange wings and tail. */
export const PLANE_SVG = `
<svg viewBox="0 0 52 30" width="52" height="30" aria-hidden="true" focusable="false">
  <path d="M8 14.2 4.6 4.4h5.2l6.6 7.2Z" fill="#e0893a" stroke="#3f4a37" stroke-width="1.2" stroke-linejoin="round"/>
  <path d="M7 15.2C7 12 9 11.2 12.4 11.2h24.4c6.4 0 11.4 2.6 11.4 5.2s-5 5.2-11.4 5.2H12.4C9 21.6 7 20.4 7 17.6Z" fill="#fbf6ea" stroke="#3f4a37" stroke-width="1.2" stroke-linejoin="round"/>
  <path d="M11.6 18.6h26.6" fill="none" stroke="#7c8a6c" stroke-width="1.3" stroke-linecap="round"/>
  <path d="M39.6 12.6c3 .3 5.4 1.6 6.6 3.2h-6.6Z" fill="#9fb3bd" stroke="#3f4a37" stroke-width=".9" stroke-linejoin="round"/>
  <circle cx="21.5" cy="15" r="1.25" fill="#9fb3bd"/>
  <circle cx="26.5" cy="15" r="1.25" fill="#9fb3bd"/>
  <circle cx="31.5" cy="15" r="1.25" fill="#9fb3bd"/>
  <path d="M21.6 17.4 16.4 27.4h5.4l9.4-10Z" fill="#e0893a" stroke="#3f4a37" stroke-width="1.2" stroke-linejoin="round"/>
</svg>`;


const escapeXml = (text: string) =>
  text.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!);

/**
 * A little cartoon house over a parchment name tag ("Arden’s house"), as one SVG for a 3D map
 * marker. The tag widens with the name.
 */
export function houseSvg(label: string): string {
  const text = escapeXml(label);
  const tagWidth = Math.round(Math.max(70, label.length * 7.4 + 22));
  const width = Math.max(tagWidth + 4, 60);
  const cx = width / 2;
  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="66" viewBox="0 0 ${width} 66">
  <g transform="translate(${cx - 20} 2)">
    <path d="M7 19v17h26V19" fill="#fbf6ea" stroke="#3f4a37" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M27 8v7" stroke="#3f4a37" stroke-width="1.6"/>
    <rect x="25.4" y="5" width="4.6" height="7" fill="#b9a585" stroke="#3f4a37" stroke-width="1.4"/>
    <path d="M3 21 20 6l17 15" fill="#e0893a" stroke="#3f4a37" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M17 36v-9h6v9" fill="#7c8a6c" stroke="#3f4a37" stroke-width="1.4" stroke-linejoin="round"/>
    <rect x="10" y="23" width="5" height="5" fill="#9fb3bd" stroke="#3f4a37" stroke-width="1.2"/>
    <rect x="25" y="23" width="5" height="5" fill="#9fb3bd" stroke="#3f4a37" stroke-width="1.2"/>
  </g>
  <rect x="${cx - tagWidth / 2}" y="43" width="${tagWidth}" height="20" rx="10" fill="#fbf6ea" stroke="#3f4a37" stroke-width="1.2"/>
  <text x="${cx}" y="57" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="12.5" fill="#2f3a29">${text}</text>
</svg>`;
}
