/** Default photos for the Home pages; a guest's own polaroids (from their profile) come first. */
export const DEFAULT_WEEKEND_POLAROID_PUBLIC_ID = 'wed/home/emily_arden_stony_hill';
export const DEFAULT_WEEKEND_POLAROID_DATE = '9 5 2025';
export const HOME_GALLERY_PUBLIC_IDS = ['wed/home/home1', 'wed/home/home2', 'wed/home/home3'];

/** Cut-outs (transparent PNGs) for the two stickers round Home's headline: Emily and Arden now,
 * and the two of them as children, side by side on one sticker. `before` holds Cloudinary steps
 * run before the sticker is sized: here they set Arden's cut-out beside Emily's, overlapping a
 * little, so the ivory border is drawn round the pair as one shape. */
export const HEADLINE_STICKERS: { publicId: string; alt: string; before?: string[] }[] = [
  { publicId: 'wed/site/profile', alt: 'Emily and Arden' },
  {
    publicId: 'wed/site/profile_em',
    alt: 'Emily and Arden as children',
    before: ['c_scale,h_1000', 'l_wed:site:profile_ard/c_scale,h_880/fl_layer_apply,g_south_west,x_400'],
  },
];
