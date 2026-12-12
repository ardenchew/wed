/**
 * Home's watercolour redwood panorama as a strip of its own at the very end of a scrolling page
 * (Schedule, Admin), standing on the green footer band: place it just before `<FooterBand />`. It
 * only comes into view once the guest has scrolled to the bottom. (Gifts, one screen like Home,
 * uses Home's own fixed layer instead.)
 */
export function Redwoods() {
  return (
    <div className="redwoods" aria-hidden="true">
      <div className="redwoods__trees" />
    </div>
  );
}

