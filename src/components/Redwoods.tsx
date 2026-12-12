/**
 * The watercolour redwood panorama, standing on the green footer band (place it just before
 * `<FooterBand />`). `overlay` draws it over the bottom of a one-screen page (Gifts), behind the
 * content; `strip` gives it its own room at the very end of a scrolling page (Schedule), so it only
 * comes into view once the guest has scrolled to the bottom.
 */
export function Redwoods({ variant }: { variant: 'overlay' | 'strip' }) {
  return (
    <div className={`redwoods redwoods--${variant}`} aria-hidden="true">
      <div className="redwoods__trees" />
    </div>
  );
}
