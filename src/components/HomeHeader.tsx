import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { ADMIN_PATH, NAV_ITEMS, type NavItem } from '../config/nav';
import { openEnvelope, useEnvelopeState, type OpenEnvelopeState } from '../hooks/useEnvelopeState';
import { useGuest } from '../hooks/useGuest';
import { SCHEDULE_PATH, useOpenRsvp } from '../hooks/useOpenRsvp';
import { useRsvp } from '../hooks/useRsvp';
import { useUser } from '../hooks/useUser';
import { rsvpStatus } from '../rsvp/shared';
import { resolveAsset } from '../utils/asset';
import { scrollToId } from '../utils/scrollToId';

const HOME_PATH = NAV_ITEMS[0].path;

type HomeHeaderProps = {
  activePath: string;
  /** Id of the in-page section currently scrolled to, if any (e.g. the homepage's welcome blurb). */
  activeSectionId?: string;
  /** Replaces the logo's usual "go to Home" (Home uses it to reseal its envelope). */
  onLogoClick?: () => void;
  /**
   * `masthead` (Home): the couple's names from the sign-in page, with the logo between them, over
   * the menu as a row of links (a dropdown on phones). `bar` (other pages): logo and dropdown.
   */
  variant?: 'bar' | 'masthead';
};

/**
 * Header for /home and its sibling routes. The `.home-logo` and
 * `.home-menu__trigger` class names are queried by useHomeHeroScene to compute the hero's
 * minimum compressed scale — keep them stable.
 */
export function HomeHeader({ activePath, activeSectionId, onLogoClick, variant = 'bar' }: HomeHeaderProps) {
  const navigate = useNavigate();
  const { user, signOut } = useUser();
  const openRsvp = useOpenRsvp();
  const { myRsvp } = useRsvp();
  /** Offer RSVP in the menu only until the guest has answered (still shown while it loads). */
  const showRsvp = !myRsvp || rsvpStatus(myRsvp) === 'pending';
  /** Home's envelope is keyed by the guest's slug, like this. */
  const envelopeRecipient = useGuest()?.slug ?? '';
  const isEnvelopeSealed = useEnvelopeState(envelopeRecipient) === 'sealed';
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const skipCloseScrollRef = useRef(false);

  useEffect(() => {
    if (isMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
      if (skipCloseScrollRef.current) {
        skipCloseScrollRef.current = false;
      } else if (activePath !== SCHEDULE_PATH) {
        // Back to the header at the top. Schedule pins its header, so the menu can be opened
        // mid-page there: closing it keeps the guest's place.
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isMenuOpen, activePath]);

  useEffect(() => {
    if (!isMenuOpen) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMenuOpen(false);
    };
    const handleClickOutside = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setIsMenuOpen(false);
    };

    document.addEventListener('keydown', handleEscape);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isMenuOpen]);

  const handleLogoClick = () => {
    if (onLogoClick) {
      onLogoClick();
      return;
    }
    navigate(HOME_PATH);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const selectRsvp = () => {
    // Already on Schedule: keep the scroll position; the modal opens over it.
    if (activePath === SCHEDULE_PATH) skipCloseScrollRef.current = true;
    setIsMenuOpen(false);
    openRsvp();
  };

  const selectNavItem = (item: NavItem) => {
    setIsMenuOpen(false);
    if (item.opensEnvelope && activePath === item.path) {
      openEnvelope(envelopeRecipient);
    } else if (item.opensEnvelope) {
      // AppRoutes opens it once Home has appeared.
      navigate(item.path, { state: { openEnvelope: true } satisfies OpenEnvelopeState });
    } else if (item.scrollTargetId && activePath === item.path) {
      skipCloseScrollRef.current = true;
      scrollToId(item.scrollTargetId);
    } else if (item.scrollTargetId) {
      navigate(item.path, { state: { scrollTargetId: item.scrollTargetId } });
    } else if (item.path === SCHEDULE_PATH && activePath === SCHEDULE_PATH) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      navigate(item.path);
    }
  };

  const selectAdmin = () => {
    setIsMenuOpen(false);
    navigate(ADMIN_PATH);
  };

  /** Everything the menu offers, shared by the dropdown and Home's row of links. */
  const entries: MenuEntry[] = [];
  if (showRsvp) entries.push({ key: 'rsvp', label: 'RSVP', icon: 'rsvp' });
  for (const item of NAV_ITEMS) {
    if (item.opensEnvelope && !isEnvelopeSealed) continue;
    entries.push({
      key: item.label,
      label: item.label,
      group: 'pages',
      active:
        !item.opensEnvelope &&
        activePath === item.path &&
        (item.scrollTargetId ? activeSectionId === item.scrollTargetId : !activeSectionId),
      item,
    });
  }
  if (user?.isAdmin) {
    entries.push({
      key: 'admin',
      label: 'Admin',
      group: 'pages',
      active: activePath === ADMIN_PATH,
    });
  }
  entries.push({ key: 'sign-out', label: 'Sign Out', icon: 'sign-out' });

  const select = (entry: MenuEntry) => {
    if (entry.item) selectNavItem(entry.item);
    else if (entry.key === 'rsvp') selectRsvp();
    else if (entry.key === 'admin') selectAdmin();
    else signOut();
  };

  const pages = entries.filter((entry) => entry.group === 'pages');
  const rsvp = entries.find((entry) => entry.key === 'rsvp');
  const signOutEntry = entries[entries.length - 1];

  const menu = (
    <div className="home-menu" ref={menuRef}>
      <button
        type="button"
        className="home-menu__trigger"
        aria-label="Open menu"
        aria-expanded={isMenuOpen}
        aria-controls="home-menu-panel"
        onClick={() => setIsMenuOpen((o) => !o)}
      >
        <span className="home-menu__line" />
        <span className="home-menu__line" />
        <span className="home-menu__line" />
      </button>

      {isMenuOpen && (
        <div id="home-menu-panel" className="home-menu__panel" role="menu" aria-label="User menu">
          {rsvp && (
            <>
              <MenuButton entry={rsvp} onSelect={() => select(rsvp)} />
              <div className="home-menu__divider" aria-hidden="true" />
            </>
          )}
          <div className="home-menu__section">
            {pages.map((entry) => (
              <MenuButton key={entry.key} entry={entry} onSelect={() => select(entry)} />
            ))}
          </div>
          <div className="home-menu__divider" aria-hidden="true" />
          <MenuButton entry={signOutEntry} onSelect={() => select(signOutEntry)} />
        </div>
      )}
    </div>
  );

  const logo = (
    <button type="button" className="home-logo" onClick={handleLogoClick} aria-label="Go home">
      <img src={resolveAsset('logo.svg')} alt="E & A" className="home-logo__img" />
    </button>
  );

  if (variant === 'masthead') {
    return (
      <header className="home-header home-header--masthead">
        <div className="home-masthead">
          {/* The sign-in page's names and rule, with the logo where its ampersand was. */}
          <div className="landing-names home-masthead__names">
            <h1 className="landing-names__row home-masthead__row" aria-label="Emily and Arden">
              <span aria-hidden="true">Emily</span>
              {logo}
              <span aria-hidden="true">Arden</span>
            </h1>
            <div className="landing-names__rule" aria-hidden="true">
              <span className="landing-names__dots" />
              <span className="landing-names__line" />
              <span className="landing-names__dots" />
            </div>
          </div>
          {/* The menu as a row of links on wider screens; phones keep the dropdown. */}
          <nav className="home-masthead__nav" aria-label="Site">
            {entries.map((entry) => (
              <button
                key={entry.key}
                type="button"
                className={`home-masthead__link${entry.active ? ' home-masthead__link--active' : ''}`}
                aria-current={entry.active ? 'page' : undefined}
                onClick={() => select(entry)}
              >
                {entry.label}
              </button>
            ))}
          </nav>
        </div>
        {menu}
      </header>
    );
  }

  return (
    <header className="home-header">
      {logo}
      {menu}
    </header>
  );
}

type MenuEntry = {
  key: string;
  label: string;
  /** The site's pages (and Welcome), listed together between RSVP and Sign Out in the dropdown. */
  group?: 'pages';
  active?: boolean;
  icon?: 'rsvp' | 'sign-out';
  /** For the site's pages: the nav item it stands for. */
  item?: NavItem;
};

function MenuButton({ entry, onSelect }: { entry: MenuEntry; onSelect: () => void }) {
  const className = [
    'home-menu__action',
    entry.icon ? 'home-menu__action--icon' : '',
    entry.active ? 'home-menu__action--active' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <button type="button" className={className} role="menuitem" onClick={onSelect}>
      {entry.icon && (
        <svg
          className="home-menu__icon"
          viewBox="0 0 16 16"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          {entry.icon === 'rsvp' ? (
            <>
              <rect x="2" y="3.5" width="12" height="9" rx="1" />
              <path d="m2.5 4.5 5.5 4 5.5-4" />
            </>
          ) : (
            <>
              <path d="M6 2.5H3.5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1H6" />
              <path d="M10.5 5 13.5 8l-3 3" />
              <path d="M13.5 8H6.5" />
            </>
          )}
        </svg>
      )}
      {entry.label}
    </button>
  );
}
