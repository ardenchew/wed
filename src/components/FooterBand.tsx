import type { CSSProperties } from 'react';
import { resolveAsset } from '../utils/asset';

const vineMask = { '--vine-mask': `url(${resolveAsset('/vine.svg')})` } as CSSProperties;

/**
 * The bottom of Home's green frame, closing the pages that carry its top band (Schedule, Gifts,
 * Admin): its two hairlines edge to edge, and the vine upside down in the green beneath them.
 */
export function FooterBand() {
  return (
    <div className="footer-band" aria-hidden="true">
      <span className="footer-band__vine" style={vineMask} />
    </div>
  );
}
