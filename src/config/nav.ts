export type NavItem = {
  label: string;
  path: string;
  scrollTargetId?: string;
};

/** Id of Home V2's welcome section, which its hero scroll cue jumps to. */
export const HOME_WELCOME_SECTION_ID = 'home-welcome';

/** Where guests land after signing in: the envelope Home. */
export const HOME_PATH = '/home';

/**
 * The previous Home (photo hero and marquee). It's no longer in the menu, but the route still works
 * by direct URL.
 */
export const HOME_V2_PATH = '/home-v2';

/** Guest management for Emily and Arden; shown in the menu only to admins. */
export const ADMIN_PATH = '/admin';

/** The gifts page and the registry it links to. */
export const GIFTS_PATH = '/gifts';
export const REGISTRY_URL = 'https://registry.theknot.com/arden-chew-january-2028-ca/81636010';

/** Every event the guest is invited to, with its details and attire. */
export const SCHEDULE_PATH = '/schedule';

/** Lodging, flights and recommendations over one map (src/config/travel.ts). */
export const TRAVEL_PATH = '/travel';

export const NAV_ITEMS: NavItem[] = [
  { label: 'Home', path: HOME_PATH },
  { label: 'Schedule', path: SCHEDULE_PATH },
  { label: 'Travel', path: TRAVEL_PATH },
  { label: 'Gift', path: GIFTS_PATH },
];
