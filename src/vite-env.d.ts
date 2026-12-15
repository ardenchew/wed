/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Cloudinary cloud name used to build image delivery URLs. */
  readonly VITE_CLOUDINARY_CLOUD_NAME?: string
  /** Base URL of the API Worker (sign-in, RSVPs, admin), e.g. `http://localhost:8787` in dev. */
  readonly VITE_RSVP_API_URL?: string
  /**
   * Google Maps JavaScript API key for the Travel map. Public by design (it ships in the bundle), so
   * it must be restricted to the site's domains in Google Cloud. Without it the page lists the
   * places but shows no map.
   */
  readonly VITE_GOOGLE_MAPS_API_KEY?: string
  /** Map ID carrying the map's cloud styling. Defaults to Google's unstyled `DEMO_MAP_ID`. */
  readonly VITE_GOOGLE_MAPS_MAP_ID?: string
}
