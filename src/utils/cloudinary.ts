/**
 * Cloudinary URL builder.
 *
 * Images live at https://res.cloudinary.com/<cloud>/image/upload/<transforms>/<public_id>
 * where `<transforms>` is a comma-separated list (e.g. `f_auto,q_auto,w_800,c_limit`).
 *
 * `f_auto` serves AVIF/WebP/JPEG based on the browser's Accept header.
 * `q_auto` picks a content-aware quality level.
 *
 * Pixel density is handled by `srcset` + `sizes`, not `dpr_auto`: Cloudinary only honours
 * `dpr_auto` when the browser sends client hints (it usually doesn't), and when it does the
 * returned width no longer matches the `srcset` `w` descriptor.
 *
 * In dev (no env), returns the raw publicId so missing config is loud.
 */

type Crop = 'fill' | 'fit' | 'limit';
type Quality = 'auto' | 'auto:best' | 'auto:good' | 'auto:eco' | 'auto:low' | number;

export interface CloudinaryOpts {
  w?: number;
  h?: number;
  c?: Crop;
  q?: Quality;
  dpr?: 'auto' | number;
  /** Transformation steps applied first, before the resize, e.g. layering another image on. */
  before?: string[];
  /** Further transformation steps applied after the resize, e.g. `e_outline:outer:8:0`. */
  then?: string[];
}

const CLOUD = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;

export function cloudinaryUrl(publicId: string, opts: CloudinaryOpts = {}): string {
  if (!CLOUD) return publicId;
  const t: string[] = ['f_auto', `q_${opts.q ?? 'auto'}`];
  if (opts.dpr) t.push(`dpr_${opts.dpr}`);
  if (opts.w) t.push(`w_${opts.w}`);
  if (opts.h) t.push(`h_${opts.h}`);
  if (opts.c) t.push(`c_${opts.c}`);
  const steps = [...(opts.before ?? []), t.join(','), ...(opts.then ?? [])];
  return `https://res.cloudinary.com/${CLOUD}/image/upload/${steps.join('/')}/${publicId}`;
}

/** Build a srcSet string covering common DPRs / breakpoints. */
export function cloudinarySrcSet(
  publicId: string,
  widths: number[] = [480, 768, 1200, 1800],
  quality?: Quality,
): string {
  return widths
    .map((w) => `${cloudinaryUrl(publicId, { w, c: 'limit', q: quality })} ${w}w`)
    .join(', ');
}

/**
 * Heuristic: anything starting with `wed/` is a Cloudinary public_id, anything else
 * (e.g. `/placeholder_event.svg`) is a local public asset path.
 */
export const isCloudinaryId = (value: string): boolean => value.startsWith('wed/');
