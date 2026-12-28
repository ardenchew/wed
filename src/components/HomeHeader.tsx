import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { ADMIN_PATH, NAV_ITEMS, type NavItem } from '../config/nav';
import { SCHEDULE_PATH, useOpenRsvp } from '../hooks/useOpenRsvp';
import { useUser } from '../hooks/useUser';
import { resolveAsset } from '../utils/asset';
import { scrollToId } from '../utils/scrollToId';
import { NotchedFrame } from './NotchedFrame';

const HOME_PATH = NAV_ITEMS[0].path;

/** The dropdown's scooped corners and its two hairlines (px; `.home-menu__paper` cuts the same notch). */
const MENU_NOTCH = 14;
const MENU_RULES = [0.5, 4.5];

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
      } else if (activePath !== SCHEDULE_PATH && variant !== 'masthead') {
        // Back to the header at the top. Schedule pins its header and Home fixes its masthead, so
        // the menu can be opened mid-page there: closing it keeps the guest's place.
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isMenuOpen, activePath, variant]);

  useEffect(() => {
    if (!isMenuOpen) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMenuOpen(false);
    };
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Element;
      // The phone masthead's page name toggles the menu itself.
      if (target.closest?.('[data-opens-menu]')) return;
      if (!menuRef.current?.contains(target)) setIsMenuOpen(false);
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
    if (item.scrollTargetId && activePath === item.path) {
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
  // Always offered: guests come back to change their answer, too.
  entries.push({ key: 'rsvp', label: 'RSVP', icon: 'rsvp' });
  for (const item of NAV_ITEMS) {
    entries.push({
      key: item.label,
      label: item.label,
      group: 'pages',
      active:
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
        {variant === 'masthead' ? (
          // Home's phones: a coin with the ☰ on its face and the stamp on its back, which turns over
          // while the dropdown is open (CSS, from the header's data-menu-open).
          <span className="home-menu__coin" aria-hidden="true">
            <span className="home-menu__face home-menu__face--lines">
              <span className="home-menu__line" />
              <span className="home-menu__line" />
              <span className="home-menu__line" />
            </span>
            <img src={resolveAsset('logo.svg')} alt="" className="home-menu__face home-menu__face--stamp" />
          </span>
        ) : (
          <>
            <span className="home-menu__line" />
            <span className="home-menu__line" />
            <span className="home-menu__line" />
          </>
        )}
      </button>

      {isMenuOpen && (
        <div id="home-menu-panel" className="home-menu__panel" role="menu" aria-label="User menu">
          <span className="home-menu__paper" aria-hidden="true">
            <NotchedFrame notch={MENU_NOTCH} insets={MENU_RULES} />
          </span>
          <div className="home-menu__items" role="presentation">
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
    // A coin between the names: the sign-in page's ampersand on its face, the stamp on its back.
    // It flips over to the stamp while the row of links is out (CSS, from the masthead's
    // data-expanded), and back again when it folds. Phones have no row: the ampersand stays, and
    // the ☰ is the coin there.
    const coin = (
      <button type="button" className="home-logo home-logo--coin" onClick={handleLogoClick} aria-label="Go home">
        <span className="home-logo__coin">
          <span className="home-logo__face home-logo__face--amp" aria-hidden="true">
            &amp;
          </span>
          <img src={resolveAsset('logo.svg')} alt="" className="home-logo__img home-logo__face home-logo__face--stamp" />
        </span>
      </button>
    );
    return (
      <header className="home-header home-header--masthead" data-menu-open={isMenuOpen ? '' : undefined}>
        <Masthead
          logo={coin}
          entries={entries}
          onSelect={select}
          onToggleMenu={() => setIsMenuOpen((open) => !open)}
        />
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
  /** The site's pages, listed together between RSVP and Sign Out in the dropdown. */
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
      {entry.icon && <MenuIcon icon={entry.icon} className="home-menu__icon" />}
      <span className="home-menu__label">{entry.label}</span>
    </button>
  );
}

/** RSVP's envelope and Sign Out's door, in the dropdown and in Home's row of links alike. */
function MenuIcon({ icon, className }: { icon: NonNullable<MenuEntry['icon']>; className: string }) {
  return (
    <svg
      className={className}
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
      {icon === 'rsvp' ? (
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
  );
}

/**
 * Home's row of links, with one hairline under them that sits beneath the current page and
 * glides to whichever link is hovered or focused, then back again.
 */
function MastheadNav({
  entries,
  onSelect,
}: {
  entries: MenuEntry[];
  onSelect: (entry: MenuEntry) => void;
}) {
  const navRef = useRef<HTMLElement>(null);
  const activeKey = entries.find((entry) => entry.active)?.key;
  /** Changes when links come or go (Admin), which moves the others along. */
  const layoutKey = entries.map((entry) => entry.key).join(' ');

  /** Puts the line under `link`, or hides it where there's no link to sit under. */
  const placeUnder = (link: Element | null | undefined) => {
    const nav = navRef.current;
    if (!nav) return;
    if (!(link instanceof HTMLElement)) {
      nav.style.setProperty('--underline-opacity', '0');
      return;
    }
    // Letter spacing leaves a space after the last letter; keep the line under the letters.
    const trailing = parseFloat(getComputedStyle(link).letterSpacing) || 0;
    nav.style.setProperty('--underline-x', `${link.offsetLeft}px`);
    // Just under the letters, not under the link's extra click padding.
    const padBottom = parseFloat(getComputedStyle(link).paddingBottom) || 0;
    nav.style.setProperty('--underline-y', `${link.offsetTop + link.offsetHeight - padBottom + 3}px`);
    nav.style.setProperty('--underline-w', `${Math.max(0, link.offsetWidth - trailing)}px`);
    nav.style.setProperty('--underline-opacity', '1');
  };

  const activeLink = () => navRef.current?.querySelector('[aria-current="page"]');

  /** Back under the current page, unless focus is still on one of the links. */
  const settle = () => {
    const focused = navRef.current?.querySelector(':focus-visible');
    placeUnder(focused ?? activeLink());
  };

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    placeUnder(activeLink());
    // The first placement doesn't slide in from the corner; later moves glide.
    const frame = requestAnimationFrame(() => nav.setAttribute('data-glide', ''));
    // Fonts loading or the row wrapping move the links: follow them.
    const observer = new ResizeObserver(() => settle());
    observer.observe(nav);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
    // placeUnder and settle only read the DOM.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey, layoutKey]);

  return (
    <nav
      ref={navRef}
      id="home-masthead-nav"
      className="home-masthead__nav"
      aria-label="Site"
      onPointerLeave={settle}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) placeUnder(activeLink());
      }}
    >
      {entries.map((entry) => (
        <button
          key={entry.key}
          type="button"
          className={`home-masthead__link${entry.active ? ' home-masthead__link--active' : ''}`}
          aria-current={entry.active ? 'page' : undefined}
          onPointerEnter={(event) => placeUnder(event.currentTarget)}
          onFocus={(event) => placeUnder(event.currentTarget)}
          onClick={() => onSelect(entry)}
        >
          {entry.icon && <MenuIcon icon={entry.icon} className="home-masthead__icon" />}
          {entry.label}
        </button>
      ))}
      <span className="home-masthead__underline" aria-hidden="true" />
    </nav>
  );
}

/**
 * Keeps `--scroll-y` on the page root: how far it has scrolled, held at 200px (past the names'
 * height) so the style stops changing once the names are gone. The CSS uses it to slide the names
 * out of the band and bring the phone ☰ down beside the divider.
 */
function useScrollYVar() {
  useEffect(() => {
    const root = document.documentElement;
    let frame = 0;
    let last = -1;
    const update = () => {
      frame = 0;
      // Home's open envelope takes its headline out of the page above the spread
      // (LetterEnvelope): counted as still scrolled past.
      const base = Number(root.dataset.scrollBase) || 0;
      const y = Math.min(Math.max(window.scrollY + base, 0), 200);
      if (y === last) return;
      last = y;
      root.style.setProperty('--scroll-y', `${y}px`);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
      root.style.removeProperty('--scroll-y');
    };
  }, []);
}

/** How long the pointer can stray off the masthead before the links tuck away again. */
const UNTUCK_GRACE_MS = 450;

/**
 * Until when the next page's masthead should start with its row open: set when a link is clicked
 * under the mouse, since the new page's masthead appears in the same spot, still under it.
 */
let keepOpenUntil = 0;

/**
 * Home's masthead: the sign-in page's names, with the logo where its ampersand was, over its
 * divider with the menu as a row of links in the middle (phones use the dropdown instead).
 *
 * The row starts folded into a single button in the same spot, named for the current page
 * ("Home ▾"), so the band stays quiet but the menu is never hidden from view. Hovering the
 * masthead, clicking or tapping that button, or tabbing to it unfolds the row; moving away,
 * Escape or a click elsewhere folds it again. Choosing a link leaves it open (its underline moves
 * to the new page) until the mouse moves off.
 */
function Masthead({
  logo,
  entries,
  onSelect,
  onToggleMenu,
}: {
  logo: React.ReactNode;
  entries: MenuEntry[];
  onSelect: (entry: MenuEntry) => void;
  /** Opens or closes the phone dropdown. */
  onToggleMenu: () => void;
}) {
  const [expanded, setExpanded] = useState(() => performance.now() < keepOpenUntil);
  useScrollYVar();
  const mastheadRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const leaveTimerRef = useRef<number | undefined>(undefined);
  const showRow = expanded;
  /** Folded, the menu reads as the page the guest is on. */
  const currentLabel = entries.find((entry) => entry.active)?.label ?? 'Menu';

  // The slot is as wide as whichever of the row or the folded button is showing, and eases between
  // the two, so the divider's ends draw in around the button and out around the row.
  useLayoutEffect(() => {
    const slot = slotRef.current;
    if (!slot) return;
    const fit = () => {
      const nav = slot.querySelector<HTMLElement>('.home-masthead__nav');
      const toggle = toggleRef.current;
      const shown = showRow ? nav : toggle;
      slot.style.setProperty('--slot-w', `${shown?.offsetWidth ?? 0}px`);
      // How far the current page's link sits from the folded button's name: the name slides that
      // far out to the link as the row unfolds, and back to the middle as it folds. Both are
      // centred in the slot, so it holds whatever the slot's width.
      const link = nav?.querySelector<HTMLElement>('[aria-current="page"]');
      const label = toggle?.querySelector<HTMLElement>('.home-masthead__toggle-label');
      if (nav && toggle && link && label) {
        const linkMid = link.offsetLeft + link.offsetWidth / 2 - nav.offsetWidth / 2;
        const labelMid = label.offsetLeft + label.offsetWidth / 2 - toggle.offsetWidth / 2;
        slot.style.setProperty('--current-dx', `${linkMid - labelMid}px`);
      } else {
        slot.style.setProperty('--current-dx', '0px');
      }
    };
    fit();
    const frame = requestAnimationFrame(() => slot.setAttribute('data-ease', ''));
    // Fonts loading change the widths.
    const observer = new ResizeObserver(fit);
    slot.querySelectorAll('.home-masthead__nav, .home-masthead__toggle').forEach((el) => observer.observe(el));
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [showRow, currentLabel]);

  const cancelLeave = () => {
    window.clearTimeout(leaveTimerRef.current);
    leaveTimerRef.current = undefined;
  };
  useEffect(() => cancelLeave, []);

  // A click or tap anywhere else folds the row away, and so does the mouse moving off it. That is
  // watched on the whole page rather than with pointerleave, which never comes when the masthead
  // appeared under a still mouse (a new page opened from the row).
  useEffect(() => {
    if (!expanded) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!mastheadRef.current?.contains(event.target as Node)) setExpanded(false);
    };
    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      if (mastheadRef.current?.contains(event.target as Node)) {
        cancelLeave();
      } else if (leaveTimerRef.current === undefined) {
        leaveTimerRef.current = window.setTimeout(() => {
          leaveTimerRef.current = undefined;
          // Keyboard focus in the row keeps it open.
          if (!mastheadRef.current?.querySelector('.home-masthead__nav :focus-visible')) setExpanded(false);
        }, UNTUCK_GRACE_MS);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('pointermove', handlePointerMove);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('pointermove', handlePointerMove);
    };
  }, [expanded]);

  const openRow = (focusFirstLink: boolean) => {
    cancelLeave();
    setExpanded(true);
    if (focusFirstLink) {
      // Once the row is visible (it can't take focus while hidden).
      requestAnimationFrame(() =>
        mastheadRef.current?.querySelector<HTMLElement>('.home-masthead__link')?.focus(),
      );
    }
  };

  return (
    <div
      ref={mastheadRef}
      className="home-masthead"
      data-expanded={expanded ? '' : undefined}
      onPointerMove={(event) => {
        // Hover is for mice; a tap goes through the folded button. (A move rather than
        // pointerenter, which never comes if the masthead appeared under the mouse.)
        if (event.pointerType !== 'mouse' || expanded) return;
        openRow(false);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && expanded) {
          setExpanded(false);
          // Once the folded button is visible again (it can't take focus while hidden).
          requestAnimationFrame(() => toggleRef.current?.focus());
        }
      }}
      onBlur={(event) => {
        // Only when focus moves on to something else (tabbing out). Safari, iPads included, doesn't
        // focus a button that is tapped or clicked, so tapping a link in the row blurs with nowhere
        // to go, and folding then would take the row away before the tap lands. A tap or click
        // elsewhere folds it through the pointerdown listener instead.
        const next = event.relatedTarget;
        if (next && !event.currentTarget.contains(next)) setExpanded(false);
      }}
    >
      <div className="landing-names home-masthead__names">
        <h1 className="landing-names__row home-masthead__row" aria-label="Emily and Arden">
          <span aria-hidden="true">Emily</span>
          {logo}
          <span aria-hidden="true">Arden</span>
        </h1>
      </div>
      {/* The sign-in page's dotted-and-solid divider, with the menu in its middle. The row and the
          folded button share one slot, so folding never moves the page. */}
      <div className="home-masthead__rule">
        <span className="home-masthead__rule-end" aria-hidden="true">
          <span className="landing-names__dots" />
          <span className="landing-names__line" />
        </span>
        {/* Phones: just the current page's name, the dropdown being the ☰ beside it. */}
        {/* A tap on it opens the dropdown too; the ☰ remains the button for screen readers and
            keyboards, so this one stays out of their way. */}
        <button
          type="button"
          className="home-masthead__current"
          aria-hidden="true"
          tabIndex={-1}
          data-opens-menu=""
          onClick={onToggleMenu}
        >
          {currentLabel}
        </button>
        <div ref={slotRef} className="home-masthead__slot" data-show-row={showRow ? '' : undefined}>
          <button
            ref={toggleRef}
            type="button"
            className="home-masthead__toggle"
            aria-expanded={showRow}
            aria-controls="home-masthead-nav"
            aria-label={currentLabel === 'Menu' ? 'Menu' : `${currentLabel}, menu`}
            // Into the row only from the keyboard (a click or tap has a detail of 1 or more).
            onClick={(event) => (expanded ? setExpanded(false) : openRow(event.detail === 0))}
          >
            <span className="home-masthead__toggle-label">{currentLabel}</span>
            <svg viewBox="0 0 10 6" width="9" height="6" aria-hidden="true" focusable="false">
              <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.2" />
            </svg>
          </button>
          <MastheadNav
            entries={entries}
            onSelect={(entry) => {
              // Stays open under the mouse, here or on the page it leads to.
              // (:hover rather than pointerenter: the masthead may have appeared under the mouse.)
              if (mastheadRef.current?.matches(':hover')) keepOpenUntil = performance.now() + 1000;
              else setExpanded(false);
              onSelect(entry);
            }}
          />
        </div>
        <span className="home-masthead__rule-end" aria-hidden="true">
          <span className="landing-names__line" />
          <span className="landing-names__dots" />
        </span>
      </div>
    </div>
  );
}
