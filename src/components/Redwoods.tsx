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

/**
 * A very light watercolour wash of blue sky hanging from the masthead band at the top of a
 * scrolling page, behind its content: place it just after the masthead. It scrolls away with the
 * top of the page, as the redwoods come into view at the bottom.
 */
export function WatercolorSky() {
  return <div className="watercolor-sky" aria-hidden="true" />;
}
