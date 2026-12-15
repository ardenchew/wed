import { useMemo, useRef, useState } from 'react';
import { APIProvider, useMapsLibrary } from '@vis.gl/react-google-maps';
import { GOOGLE_MAPS_API_KEY } from '../config/travel';
import { GUEST_LIMITS, roundHomeLocation, type HomeLocation } from '../guests/shared';

/** Whether the typed address has been found on the map yet. */
export type HomeLookup = 'idle' | 'looking' | 'found' | 'not-found' | 'unavailable';

interface HomeAddressFieldProps {
  address: string;
  location: HomeLocation | null;
  onChange: (address: string, location: HomeLocation | null) => void;
  onLookup: (lookup: HomeLookup) => void;
}

/**
 * The guest's home address, for the Travel page's opening flight. When the admin leaves the
 * field, it's looked up on Google's map and the place it found is shown underneath, so a wrong
 * match is easy to spot. Editing the address forgets the old location until it's found again.
 */
export function HomeAddressField(props: HomeAddressFieldProps) {
  if (!GOOGLE_MAPS_API_KEY) return <AddressInput {...props} geocoder={null} />;
  return (
    <APIProvider apiKey={GOOGLE_MAPS_API_KEY}>
      <GeocodedAddressInput {...props} />
    </APIProvider>
  );
}

function GeocodedAddressInput(props: HomeAddressFieldProps) {
  const geocoding = useMapsLibrary('geocoding');
  const geocoder = useMemo(() => (geocoding ? new geocoding.Geocoder() : null), [geocoding]);
  return <AddressInput {...props} geocoder={geocoder} />;
}

function AddressInput({
  address,
  location,
  onChange,
  onLookup,
  geocoder,
}: HomeAddressFieldProps & { geocoder: google.maps.Geocoder | null }) {
  const [found, setFound] = useState<string | null>(null);
  const [lookup, setLookup] = useState<HomeLookup>(location ? 'found' : 'idle');
  const looked = useRef<string | null>(location ? address.trim() : null);

  const report = (next: HomeLookup) => {
    setLookup(next);
    onLookup(next);
  };

  const find = async () => {
    const query = address.trim();
    if (!query || query === looked.current) return;
    if (!geocoder) {
      report('unavailable');
      return;
    }
    looked.current = query;
    report('looking');
    try {
      const { results } = await geocoder.geocode({ address: query });
      // The admin may have kept typing meanwhile.
      if (looked.current !== query) return;
      const best = results[0];
      if (!best) {
        report('not-found');
        return;
      }
      const spot = best.geometry.location;
      onChange(address, roundHomeLocation({ lat: spot.lat(), lng: spot.lng() }));
      setFound(best.formatted_address);
      report('found');
    } catch {
      if (looked.current === query) report('not-found');
    }
  };

  const note =
    lookup === 'looking'
      ? 'Finding it on the map…'
      : lookup === 'found'
        ? found
          ? `Found: ${found}`
          : 'On the map.'
        : lookup === 'not-found'
          ? 'Couldn’t find that address on the map. Check it, or leave it blank.'
          : lookup === 'unavailable'
            ? 'The map isn’t available here, so the address can’t be looked up.'
            : 'A little plane flies from here on their Travel page. Leave blank for no plane.';

  return (
    <label className="admin-field">
      <span>Home address</span>
      <input
        value={address}
        maxLength={GUEST_LIMITS.homeAddress}
        autoComplete="off"
        placeholder="Street, town, state"
        onChange={(e) => {
          looked.current = null;
          setFound(null);
          report('idle');
          onChange(e.target.value, null);
        }}
        onBlur={() => void find()}
      />
      <span
        className={`admin-field__note${lookup === 'not-found' ? ' admin-field__note--error' : ''}`}
        aria-live="polite"
      >
        {note}
      </span>
    </label>
  );
}
