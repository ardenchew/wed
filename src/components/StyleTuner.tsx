/**
 * Palette and font tuner for admins (App renders it only for a signed-in admin).
 *
 * It only changes how the site looks in the admin's own browser, and saves the tweaks in that
 * browser's localStorage: guests and other admins never see them. To make a change real, copy the
 * list ("Copy changes") and edit index.css.
 *
 * Most of the site's colors and fonts are written straight into index.css rather than through a
 * few variables, so instead of overriding tokens this rewrites the live stylesheet: every rule
 * whose value mentions a palette color (as hex, rgb() or rgba() — alpha is kept) or a font family
 * is rewritten in place. Originals are remembered, so resetting restores them exactly.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';

type Swatch = { hex: string; name: string };
type FontRole = {
  id: string;
  name: string;
  match: RegExp;
  current: string;
  /** The family stack the site uses today, for the panel's sample line. */
  stack: string;
  sample: string;
};

const PALETTE: { group: string; swatches: Swatch[] }[] = [
  {
    group: 'Greens',
    swatches: [
      { hex: '#6f7d62', name: 'Sage accent' },
      { hex: '#56644a', name: 'Sage text' },
      { hex: '#56684c', name: 'Band (header)' },
      { hex: '#93a083', name: 'Seal light' },
      { hex: '#4a553f', name: 'Seal dark' },
      { hex: '#39422f', name: 'Seal ink' },
      { hex: '#467355', name: 'Green' },
      { hex: '#2f5a3c', name: 'Forest (RSVP yes)' },
    ],
  },
  {
    group: 'Papers',
    swatches: [
      { hex: '#f7f4ec', name: 'Parchment' },
      { hex: '#f3eee0', name: 'Parchment 2' },
      { hex: '#f6f1e3', name: 'Envelope' },
      { hex: '#e1e6d7', name: 'Envelope liner' },
      { hex: '#eef1e7', name: 'Liner highlight' },
      { hex: '#fbf8ef', name: 'Band ivory' },
      { hex: '#fafafa', name: 'Page' },
    ],
  },
  {
    group: 'Inks',
    swatches: [
      { hex: '#111111', name: 'Ink (incl. its tints)' },
      { hex: '#141414', name: 'Ink (home)' },
      { hex: '#000000', name: 'Black' },
      { hex: '#333333', name: 'Body text' },
      { hex: '#5c5650', name: 'Stone (RSVP no)' },
      { hex: '#ffffff', name: 'White' },
    ],
  },
];

const FONT_ROLES: FontRole[] = [
  {
    id: 'display',
    name: 'Display serif',
    match: /Bacasime Antique/i,
    current: 'Bacasime Antique',
    stack: "'Bacasime Antique', Georgia, serif",
    sample: 'Emily & Arden',
  },
  {
    id: 'hand',
    name: 'Handwriting',
    match: /Reenie Beanie/i,
    current: 'Reenie Beanie',
    stack: "'Reenie Beanie', cursive",
    sample: 'with love, E & A',
  },
  {
    id: 'digits',
    name: 'Polaroid date',
    match: /Digital Numbers/i,
    current: 'Digital Numbers',
    stack: "'Digital Numbers', 'Courier New', monospace",
    sample: '05 13 27',
  },
  {
    id: 'sans',
    name: 'Body sans',
    match: /-apple-system/i,
    current: 'System sans',
    stack: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    sample: 'RSVP by April 1',
  },
];

/** A starting shortlist from Google Fonts; any family name there works too. */
const FONT_SUGGESTIONS: { group: string; families: string[] }[] = [
  {
    group: 'Serif',
    families: [
      'Cormorant Garamond',
      'EB Garamond',
      'Playfair Display',
      'Bodoni Moda',
      'Fraunces',
      'Libre Caslon Text',
      'Gilda Display',
      'Italiana',
      'Marcellus',
      'Cinzel',
      'Prata',
      'Lora',
      'Crimson Pro',
      'DM Serif Display',
      'Young Serif',
      'Instrument Serif',
      'Newsreader',
      'Bacasime Antique',
    ],
  },
  {
    group: 'Script and handwriting',
    families: [
      'Homemade Apple',
      'La Belle Aurore',
      'Nothing You Could Do',
      'Caveat',
      'Mrs Saint Delafield',
      'Pinyon Script',
      'Great Vibes',
      'Sacramento',
      'Allura',
      'Dancing Script',
      'Reenie Beanie',
    ],
  },
  {
    group: 'Sans',
    families: ['Inter', 'DM Sans', 'Jost', 'Work Sans', 'Karla', 'Figtree', 'Manrope', 'Outfit'],
  },
  {
    group: 'Numbers and mono',
    families: ['Space Mono', 'IBM Plex Mono', 'VT323', 'Share Tech Mono', 'Courier Prime'],
  },
];

/** A font that isn't from Google Fonts: a stylesheet link, or a file kept in this browser. */
type CustomFont = { family: string; kind: 'link' | 'file'; url?: string; fileName?: string };

type Overrides = {
  colors: Record<string, string>;
  /** Font role id → family name. */
  fonts: Record<string, string>;
  /** Fonts added from links or files; they stay listed after "Reset all". */
  custom: CustomFont[];
};
const STORAGE_KEY = 'wed-style-tuner';
const FILE_KEY_PREFIX = 'wed-style-tuner-file:';
const DOCK_KEY = 'wed-style-tuner-dock';
const EMPTY: Overrides = { colors: {}, fonts: {}, custom: [] };

function loadOverrides(): Overrides {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...EMPTY, ...JSON.parse(raw) };
  } catch {
    /* private mode or bad JSON: start clean */
  }
  return EMPTY;
}

// ---- Color parsing -------------------------------------------------------------------------

const COLOR_RE =
  /#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*(?:[,/]\s*([\d.]+%?))?\s*\)/gi;

const hex2 = (n: number) => n.toString(16).padStart(2, '0');

/** Normalizes one regex match to { key: '#rrggbb', alpha }. */
function parseMatch(m: RegExpExecArray): { key: string; alpha: string | null } {
  if (m[1]) {
    let h = m[1].toLowerCase();
    let alpha: string | null = null;
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
    if (h.length === 8) {
      alpha = (parseInt(h.slice(6), 16) / 255).toFixed(3);
      h = h.slice(0, 6);
    }
    return { key: `#${h}`, alpha };
  }
  const key = `#${hex2(+m[2])}${hex2(+m[3])}${hex2(+m[4])}`;
  return { key, alpha: m[5] ?? null };
}

function hexToRgb(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function replaceColors(value: string, colors: Record<string, string>): string {
  return value.replace(COLOR_RE, (...args) => {
    const m = args as unknown as RegExpExecArray;
    const { key, alpha } = parseMatch(m);
    const next = colors[key];
    if (!next || next === key) return m[0];
    if (alpha === null || alpha === '1') return next;
    const [r, g, b] = hexToRgb(next);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  });
}

// ---- Stylesheet rewriting ------------------------------------------------------------------

type Entry = { style: CSSStyleDeclaration; prop: string; original: string; priority: string };
const originals = new WeakMap<CSSStyleDeclaration, Map<string, [string, string]>>();

function collectEntries(): { entries: Entry[]; counts: Map<string, number> } {
  const entries: Entry[] = [];
  const counts = new Map<string, number>();
  const visit = (rules: CSSRuleList) => {
    for (const rule of Array.from(rules)) {
      // @font-face rules carry a font-family too: that's a font's name, never something to swap.
      const style =
        rule instanceof CSSFontFaceRule
          ? undefined
          : ((rule as CSSStyleRule).style as CSSStyleDeclaration | undefined);
      if (style) {
        let saved = originals.get(style);
        if (!saved) {
          saved = new Map();
          for (let i = 0; i < style.length; i++) {
            const prop = style[i];
            saved.set(prop, [style.getPropertyValue(prop), style.getPropertyPriority(prop)]);
          }
          originals.set(style, saved);
        }
        for (const [prop, [original, priority]] of saved) {
          const hasColor = COLOR_RE.test(original);
          COLOR_RE.lastIndex = 0;
          if (!hasColor && prop !== 'font-family') continue;
          entries.push({ style, prop, original, priority });
          if (hasColor) {
            for (const m of original.matchAll(COLOR_RE)) {
              const { key } = parseMatch(m as RegExpExecArray);
              counts.set(key, (counts.get(key) ?? 0) + 1);
            }
          }
        }
      }
      const nested = (rule as CSSGroupingRule).cssRules;
      if (nested) visit(nested);
    }
  };
  for (const sheet of Array.from(document.styleSheets)) {
    // The tuner's own styles stay put, so the panel reads the same whatever fonts are picked.
    if ((sheet.ownerNode as HTMLElement | null)?.dataset?.styleTuner !== undefined) continue;
    try {
      visit(sheet.cssRules);
    } catch {
      /* cross-origin sheet (Google Fonts): nothing of ours in it */
    }
  }
  return { entries, counts };
}

// ---- Font loading --------------------------------------------------------------------------

const googleCss = (family: string, extra = '') =>
  `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}${extra}&display=swap`;

const loadedGoogle = new Set<string>();
function loadGoogleFont(family: string) {
  if (!family || loadedGoogle.has(family)) return;
  loadedGoogle.add(family);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = googleCss(family, ':ital,wght@0,400;0,500;0,700;1,400');
  // Single-weight families reject the axis list; retry with the default weight only.
  link.onerror = () => {
    link.onerror = null;
    link.href = googleCss(family);
  };
  document.head.appendChild(link);
}

const PREVIEW_PREFIX = 'st-preview ';
let previewsLoaded = false;
/**
 * Loads every suggested family, cut down to the letters of its own name, for the font browser.
 * They're renamed ("st-preview Lora") so these partial fonts never stand in for the real ones.
 */
function loadPreviewFonts() {
  if (previewsLoaded) return;
  previewsLoaded = true;
  for (const family of FONT_SUGGESTIONS.flatMap((g) => g.families)) {
    fetch(googleCss(family, `&text=${encodeURIComponent(family)}`))
      .then((r) => (r.ok ? r.text() : ''))
      .then((text) => {
        if (!text) return;
        const style = document.createElement('style');
        style.textContent = text.replace(
          /font-family:\s*'([^']+)'/g,
          `font-family: '${PREVIEW_PREFIX}$1'`,
        );
        document.head.appendChild(style);
      })
      .catch(() => {});
  }
}

const fontFamilies = () =>
  new Set(Array.from(document.fonts, (f) => f.family.replace(/^["']|["']$/g, '')));

const loadedLinks = new Map<string, Promise<string[]>>();
/** Adds a font stylesheet (Fontshare, CDNFonts, Adobe Fonts…) and resolves to the families it adds. */
function loadFontLink(url: string): Promise<string[]> {
  let pending = loadedLinks.get(url);
  if (!pending) {
    pending = new Promise((resolve, reject) => {
      const before = fontFamilies();
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = url;
      link.onload = () => resolve([...fontFamilies()].filter((f) => !before.has(f)));
      link.onerror = () => {
        loadedLinks.delete(url);
        link.remove();
        reject(new Error('That link did not load.'));
      };
      document.head.appendChild(link);
    });
    loadedLinks.set(url, pending);
  }
  return pending;
}

function toBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function fromBase64(data: string) {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

const loadedFiles = new Set<string>();
async function registerFontData(family: string, data: ArrayBuffer) {
  const face = new FontFace(family, data);
  await face.load();
  document.fonts.add(face);
  loadedFiles.add(family);
}

/** Re-adds a font file saved in this browser; false when it wasn't saved (too big to keep). */
async function restoreFontFile(family: string) {
  if (loadedFiles.has(family)) return true;
  try {
    const data = localStorage.getItem(FILE_KEY_PREFIX + family);
    if (!data) return false;
    await registerFontData(family, fromBase64(data));
    return true;
  } catch {
    return false;
  }
}

type Preview = { role: string; family: string } | null;

function applyOverrides(o: Overrides, preview: Preview = null) {
  const fonts = preview ? { ...o.fonts, [preview.role]: preview.family } : o.fonts;
  const custom = new Set(o.custom.map((f) => f.family));
  const fontSwaps = FONT_ROLES.filter((r) => fonts[r.id]?.trim());
  fontSwaps.forEach((r) => {
    const family = fonts[r.id].trim();
    if (!custom.has(family)) loadGoogleFont(family);
  });
  const { entries } = collectEntries();
  for (const { style, prop, original, priority } of entries) {
    let next = original;
    if (prop === 'font-family') {
      const role = fontSwaps.find((r) => r.match.test(original));
      if (role) next = `'${fonts[role.id].trim()}', ${original}`;
    } else {
      next = replaceColors(original, o.colors);
    }
    if (style.getPropertyValue(prop) !== next) style.setProperty(prop, next, priority);
  }
}

function nearestKnown(hex: string, known: string[]): string {
  const [r, g, b] = hexToRgb(hex);
  let best = known[0];
  let bestD = Infinity;
  for (const k of known) {
    const [r2, g2, b2] = hexToRgb(k);
    const d = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2;
    if (d < bestD) [best, bestD] = [k, d];
  }
  return best;
}

// ---- UI ------------------------------------------------------------------------------------

const css = `
.st-toggle{position:fixed;left:12px;bottom:12px;z-index:10002;font:500 12px/1 -apple-system,sans-serif;padding:9px 12px;border-radius:999px;border:1px solid rgba(0,0,0,.2);background:#fff;color:#222;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.15)}
.st-toggle.st-on-right{left:auto;right:12px}
.st-panel{position:fixed;z-index:10001;overflow:auto;background:#fff;color:#222;font:13px/1.4 system-ui,-apple-system,sans-serif;box-shadow:0 0 20px rgba(0,0,0,.14);padding:14px 14px 64px}
.st-dock-right{top:0;right:0;bottom:0;width:min(360px,100vw);border-left:1px solid #ddd}
.st-dock-left{top:0;left:0;bottom:0;width:min(360px,100vw);border-right:1px solid #ddd}
.st-dock-bottom{left:0;right:0;bottom:0;height:46vh;border-top:1px solid #ddd}
.st-panel h3{font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:#777;margin:18px 0 8px}
.st-panel h4{font-size:12px;font-weight:600;color:#888;margin:12px 0 4px}
.st-row{display:grid;grid-template-columns:34px 1fr 78px 22px;gap:8px;align-items:center;padding:3px 4px;border-radius:6px}
.st-row.st-hit{background:#fff3c4}
.st-row input[type=color]{width:34px;height:26px;border:1px solid #ccc;border-radius:5px;padding:0;background:none;cursor:pointer}
.st-panel input[type=text],.st-panel input[type=url],.st-panel input[type=search]{width:100%;font:12px ui-monospace,monospace;padding:5px 7px;border:1px solid #ccc;border-radius:5px}
.st-name small{display:block;color:#999;font-size:11px}
.st-x{border:0;background:none;color:#999;cursor:pointer;font-size:14px;padding:0 2px}
.st-x:hover{color:#c00}
.st-bar{display:flex;gap:6px;flex-wrap:wrap}
.st-panel button.st-btn{font:12px -apple-system,sans-serif;padding:6px 9px;border:1px solid #ccc;border-radius:6px;background:#f7f7f7;color:#222;cursor:pointer}
.st-panel button.st-btn:hover{background:#eee}
.st-roles{display:grid;gap:6px}
.st-role{display:block;width:100%;text-align:left;border:1px solid #ddd;border-radius:8px;background:#fff;padding:7px 10px;cursor:pointer;color:#222}
.st-role.st-active{border-color:#6f7d62;box-shadow:0 0 0 2px rgba(111,125,98,.25)}
.st-role-head{display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:11px;color:#888}
.st-role-sample{display:block;font-size:24px;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#111}
.st-fonts{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:4px}
.st-browser{border:1px solid #ddd;border-top:0;border-radius:0 0 8px 8px;margin:-8px 0 4px;padding:10px 8px 8px;background:#fcfcfb;max-height:420px;overflow:auto}
.st-browser-head{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px}
.st-font-opt{border:1px solid transparent;border-radius:6px;background:#faf9f6;padding:5px 8px;text-align:left;cursor:pointer;color:#111;font-size:17px;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.st-font-opt:hover{border-color:#bbb}
.st-font-opt.st-chosen{border-color:#6f7d62;background:#eef1e7}
.st-font-opt small{display:block;font:11px -apple-system,sans-serif;color:#999}
.st-add{display:grid;gap:6px;margin-top:8px}
.st-add-row{display:flex;gap:6px}
.st-note{color:#777;font-size:12px}
.st-error{color:#c00;font-size:12px}
.st-panel a{color:#2b6cb0}
.st-changed{color:#b7791f;font-weight:600}
`;

type EyeDropperCtor = new () => { open: () => Promise<{ sRGBHex: string }> };
type Dock = 'right' | 'bottom' | 'left';
const DOCKS: Dock[] = ['right', 'bottom', 'left'];

function loadDock(): Dock {
  try {
    const d = localStorage.getItem(DOCK_KEY) as Dock | null;
    if (d && DOCKS.includes(d)) return d;
  } catch {
    /* default */
  }
  return window.innerWidth < 700 ? 'bottom' : 'right';
}

export default function StyleTuner() {
  const [open, setOpen] = useState(false);
  const [o, setO] = useState<Overrides>(loadOverrides);
  const [preview, setPreview] = useState<Preview>(null);
  /** The font role being chosen; the font list only shows while one is open. */
  const [activeRole, setActiveRole] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [fontError, setFontError] = useState('');
  const [fontNote, setFontNote] = useState('');
  const [dock, setDock] = useState<Dock>(loadDock);
  const [extras, setExtras] = useState<{ hex: string; count: number }[]>([]);
  const [hit, setHit] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const knownHexes = useMemo(() => PALETTE.flatMap((g) => g.swatches.map((s) => s.hex)), []);

  // Apply now (and while hovering a font, its preview) and whenever Vite hot-swaps a stylesheet.
  useEffect(() => {
    let frame = 0;
    const run = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => applyOverrides(o, preview));
    };
    run();
    const observer = new MutationObserver(run);
    observer.observe(document.head, { childList: true });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [o, preview]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(o));
    } catch {
      /* not persisted; fine for a prototype */
    }
  }, [o]);

  // Bring back fonts added from links and files in an earlier visit.
  const [missingFiles, setMissingFiles] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    Promise.all(
      o.custom.map(async (f) => {
        if (f.kind === 'link' && f.url) {
          await loadFontLink(f.url).catch(() => {});
          return null;
        }
        return (await restoreFontFile(f.family)) ? null : f.family;
      }),
    ).then((missing) => {
      if (!cancelled) setMissingFiles(missing.filter((m): m is string => m !== null));
    });
    return () => {
      cancelled = true;
    };
  }, [o.custom]);

  // Signing out unmounts the tuner: put the real styles back for whoever uses this browser next.
  useEffect(() => () => applyOverrides(EMPTY), []);

  useEffect(() => {
    try {
      localStorage.setItem(DOCK_KEY, dock);
    } catch {
      /* default next time */
    }
  }, [dock]);

  /** Counts come from the original values, so a scan after edits still finds every color. */
  const toggle = () => {
    if (!open) {
      loadPreviewFonts();
      const { counts } = collectEntries();
      const known = new Set(knownHexes);
      setExtras(
        [...counts]
          .filter(([hex]) => !known.has(hex))
          .map(([hex, count]) => ({ hex, count }))
          .sort((a, b) => b.count - a.count),
      );
    }
    setPreview(null);
    setOpen((v) => !v);
  };

  const setColor = useCallback(
    (from: string, to: string) =>
      setO((prev) => {
        const colors = { ...prev.colors };
        if (!to || to.toLowerCase() === from) delete colors[from];
        else colors[from] = to.toLowerCase();
        return { ...prev, colors };
      }),
    [],
  );
  const setFont = useCallback(
    (id: string, family: string) =>
      setO((prev) => {
        const fonts = { ...prev.fonts };
        const role = FONT_ROLES.find((r) => r.id === id);
        if (!family.trim() || family === role?.current) delete fonts[id];
        else fonts[id] = family.trim();
        return { ...prev, fonts };
      }),
    [],
  );

  const addCustom = (fonts: CustomFont[]) =>
    setO((prev) => {
      const known = new Set(prev.custom.map((f) => f.family));
      return { ...prev, custom: [...prev.custom, ...fonts.filter((f) => !known.has(f.family))] };
    });

  const removeCustom = (family: string) => {
    try {
      localStorage.removeItem(FILE_KEY_PREFIX + family);
    } catch {
      /* nothing saved */
    }
    setO((prev) => ({
      ...prev,
      custom: prev.custom.filter((f) => f.family !== family),
      fonts: Object.fromEntries(Object.entries(prev.fonts).filter(([, fam]) => fam !== family)),
    }));
  };

  const addLink = async () => {
    const url = linkUrl.trim();
    setFontError('');
    setFontNote('');
    if (!/^https:\/\//i.test(url)) {
      setFontError('Paste the stylesheet link, starting with https://');
      return;
    }
    try {
      const families = await loadFontLink(url);
      if (!families.length) {
        setFontError(
          'That link loaded, but no new fonts were in it. Is it a font stylesheet link?',
        );
        return;
      }
      // Some links bring extra families along: use the one the link names, keep the rest listed.
      const plainUrl = decodeURIComponent(url)
        .toLowerCase()
        .replace(/[\s+_-]/g, '');
      const named = families.find((f) => plainUrl.includes(f.toLowerCase().replace(/\s/g, '')));
      const main = named ?? families[0];
      addCustom(families.map((family) => ({ family, kind: 'link', url })));
      setFont(activeRole ?? FONT_ROLES[0].id, main);
      setLinkUrl('');
      const others = families.filter((f) => f !== main);
      setFontNote(
        `Added ${main}${others.length ? `, plus ${others.join(', ')} from the same link` : ''}.`,
      );
    } catch (e) {
      setFontError((e as Error).message);
    }
  };

  const addFile = async (file: File | undefined) => {
    if (!file) return;
    setFontError('');
    setFontNote('');
    const family = file.name
      .replace(/\.(woff2?|otf|ttf)$/i, '')
      .replace(/[-_]+/g, ' ')
      .trim();
    try {
      const data = await file.arrayBuffer();
      await registerFontData(family, data);
      let saved = true;
      try {
        localStorage.setItem(FILE_KEY_PREFIX + family, toBase64(data));
      } catch {
        saved = false;
      }
      addCustom([{ family, kind: 'file', fileName: file.name }]);
      setFont(activeRole ?? FONT_ROLES[0].id, family);
      setFontNote(
        saved
          ? `Added ${family}. It's kept in this browser only.`
          : `Added ${family}, but the file is too big to keep: add it again after a reload.`,
      );
    } catch {
      setFontError("That file couldn't be read as a font. Try a .woff2, .woff, .otf or .ttf file.");
    }
  };

  const eyeDropper = (window as unknown as { EyeDropper?: EyeDropperCtor }).EyeDropper;
  const pickFromPage = async () => {
    if (!eyeDropper) return;
    try {
      const { sRGBHex } = await new eyeDropper().open();
      // The picked pixel shows the current (possibly already changed) color: map back to its source.
      const picked = sRGBHex.toLowerCase();
      const reverse = Object.entries(o.colors).find(([, to]) => to === picked)?.[0];
      const all = [...knownHexes, ...extras.map((e) => e.hex)];
      const target = reverse ?? (all.includes(picked) ? picked : nearestKnown(picked, all));
      setHit(target);
      document
        .getElementById(`st-${target}`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    } catch {
      /* cancelled */
    }
  };

  const summary = () => {
    const names = new Map(PALETTE.flatMap((g) => g.swatches.map((s) => [s.hex, s.name] as const)));
    const lines = Object.entries(o.colors).map(
      ([from, to]) => `${names.get(from) ?? 'Color'}: ${from} → ${to}`,
    );
    for (const r of FONT_ROLES) {
      const family = o.fonts[r.id];
      if (!family) continue;
      const custom = o.custom.find((f) => f.family === family);
      const source = !custom
        ? 'Google Fonts'
        : custom.kind === 'link'
          ? `from ${custom.url}`
          : `from the file ${custom.fileName} (send it along)`;
      lines.push(`${r.name}: ${r.current} → ${family} (${source})`);
    }
    return lines.length ? lines.join('\n') : 'No changes';
  };

  const row = (hex: string, name: string, sub?: string) => {
    const value = o.colors[hex] ?? hex;
    const changed = value !== hex;
    return (
      <div key={hex} id={`st-${hex}`} className={`st-row${hit === hex ? ' st-hit' : ''}`}>
        <input type="color" value={value} onChange={(e) => setColor(hex, e.target.value)} />
        <span className="st-name">
          <span className={changed ? 'st-changed' : undefined}>{name}</span>
          <small>{changed ? `was ${hex}` : (sub ?? hex)}</small>
        </span>
        <input
          type="text"
          defaultValue={value}
          key={value}
          onBlur={(e) => /^#[0-9a-f]{6}$/i.test(e.target.value) && setColor(hex, e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
        <button className="st-x" title="Reset" onClick={() => setColor(hex, hex)} hidden={!changed}>
          ×
        </button>
      </div>
    );
  };

  const role = FONT_ROLES.find((r) => r.id === activeRole) ?? FONT_ROLES[0];
  const chosen = o.fonts[role.id] ?? role.current;
  const q = query.trim().toLowerCase();
  const matches = (family: string) => !q || family.toLowerCase().includes(q);
  const suggested = FONT_SUGGESTIONS.flatMap((g) => g.families);
  // Nothing listed matches: offer the typed name straight from Google Fonts (Enter works too).
  const exactGoogle = q && !suggested.some(matches) && !o.custom.some((f) => matches(f.family));

  /** One clickable font: shown in its own typeface; hovering previews it on the page. */
  const fontOption = (
    family: string,
    previewFamily: string,
    note?: string,
    onRemove?: () => void,
  ) => (
    <button
      key={family}
      type="button"
      className={`st-font-opt${chosen === family ? ' st-chosen' : ''}`}
      style={{ fontFamily: `'${previewFamily}', '${family}', serif` }}
      title={`Use ${family} for ${role.name.toLowerCase()}`}
      onMouseEnter={() => setPreview({ role: role.id, family })}
      onMouseLeave={() => setPreview(null)}
      onClick={() => {
        setPreview(null);
        setFont(role.id, family);
      }}
    >
      {family}
      {(note || onRemove) && (
        <small>
          {note}
          {onRemove && (
            <span
              role="button"
              className="st-x"
              style={{ float: 'right' }}
              title="Remove this font"
              onClick={(e) => {
                e.stopPropagation();
                onRemove();
              }}
            >
              ×
            </span>
          )}
        </small>
      )}
    </button>
  );

  const fontBrowser = (
    <div className="st-browser">
      <div className="st-browser-head">
        <span className="st-note">Hover to try a font on the page, click to keep it.</span>
        <button className="st-btn" onClick={() => setActiveRole(null)}>
          Done
        </button>
      </div>
      <input
        type="search"
        placeholder="Search, or type any Google Fonts name"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && query.trim()) setFont(role.id, query.trim());
        }}
      />
      {exactGoogle && (
        <div style={{ marginTop: 6 }}>
          {fontOption(query.trim(), query.trim(), 'From Google Fonts')}
        </div>
      )}

      {o.custom.some((f) => matches(f.family)) && (
        <>
          <h4>Your fonts</h4>
          <div className="st-fonts">
            {o.custom
              .filter((f) => matches(f.family))
              .map((f) =>
                fontOption(
                  f.family,
                  f.family,
                  missingFiles.includes(f.family)
                    ? 'File not saved: add it again'
                    : f.kind === 'link'
                      ? new URL(f.url ?? '', location.href).hostname
                      : 'From a file',
                  () => removeCustom(f.family),
                ),
              )}
          </div>
        </>
      )}

      {FONT_SUGGESTIONS.map((g) => {
        const families = g.families.filter(matches);
        if (!families.length) return null;
        return (
          <section key={g.group}>
            <h4>{g.group}</h4>
            <div className="st-fonts">{families.map((f) => fontOption(f, PREVIEW_PREFIX + f))}</div>
          </section>
        );
      })}

      <h4>Add a font from somewhere else</h4>
      <div className="st-add">
        <div className="st-add-row">
          <input
            type="url"
            placeholder="Stylesheet link, e.g. from Fontshare or Adobe Fonts"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addLink()}
          />
          <button className="st-btn" onClick={addLink}>
            Add
          </button>
        </div>
        <label className="st-add-row st-note" style={{ alignItems: 'center' }}>
          <span>Or a font file:</span>
          <input
            type="file"
            accept=".woff2,.woff,.otf,.ttf"
            onChange={(e) => {
              addFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
        {fontError && <span className="st-error">{fontError}</span>}
        {fontNote && <span className="st-note">{fontNote}</span>}
        <span className="st-note">
          Browse more at{' '}
          <a href="https://fonts.google.com" target="_blank" rel="noreferrer">
            Google Fonts
          </a>
          ,{' '}
          <a href="https://www.fontshare.com" target="_blank" rel="noreferrer">
            Fontshare
          </a>{' '}
          and{' '}
          <a href="https://www.cdnfonts.com" target="_blank" rel="noreferrer">
            CDNFonts
          </a>
          . A new font goes onto {role.name.toLowerCase()}.
        </span>
      </div>
    </div>
  );

  const nextDock = DOCKS[(DOCKS.indexOf(dock) + 1) % DOCKS.length];

  return (
    <>
      <style data-style-tuner="">{css}</style>
      <button
        className={`st-toggle${open && dock === 'left' ? ' st-on-right' : ''}`}
        onClick={toggle}
      >
        {open ? 'Close tuner' : 'Palette & fonts'}
      </button>
      {open && (
        <aside className={`st-panel st-dock-${dock}`} aria-label="Palette and font tuner">
          <div className="st-bar">
            <button className="st-btn" onClick={() => setDock(nextDock)}>
              Move panel to {nextDock}
            </button>
            {eyeDropper && (
              <button className="st-btn" onClick={pickFromPage}>
                Pick color on page
              </button>
            )}
            <button
              className="st-btn"
              onClick={() => {
                navigator.clipboard.writeText(summary());
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? 'Copied' : 'Copy changes'}
            </button>
            <button
              className="st-btn"
              onClick={() => setO((prev) => ({ ...EMPTY, custom: prev.custom }))}
            >
              Reset all
            </button>
          </div>

          <h3>Fonts</h3>
          <div className="st-roles">
            {FONT_ROLES.map((r) => {
              const family = o.fonts[r.id];
              return (
                <div key={r.id}>
                  <button
                    type="button"
                    className={`st-role${r.id === activeRole ? ' st-active' : ''}`}
                    onClick={() => {
                      setQuery('');
                      setFontError('');
                      setFontNote('');
                      setActiveRole(r.id === activeRole ? null : r.id);
                    }}
                  >
                    <span className="st-role-head">
                      <span className={family ? 'st-changed' : undefined}>{r.name}</span>
                      <span>
                        {family ? `${family} (was ${r.current})` : r.current}
                        {family && (
                          <span
                            role="button"
                            className="st-x"
                            title="Back to the current font"
                            onClick={(e) => {
                              e.stopPropagation();
                              setFont(r.id, '');
                            }}
                          >
                            {' '}
                            ×
                          </span>
                        )}
                      </span>
                    </span>
                    <span
                      className="st-role-sample"
                      style={{ fontFamily: family ? `'${family}', ${r.stack}` : r.stack }}
                    >
                      {r.sample}
                    </span>
                  </button>
                  {r.id === activeRole && fontBrowser}
                </div>
              );
            })}
          </div>

          {PALETTE.map((g) => (
            <section key={g.group}>
              <h3>{g.group}</h3>
              {g.swatches.map((s) => row(s.hex, s.name))}
            </section>
          ))}

          {extras.length > 0 && (
            <details>
              <summary style={{ marginTop: 18, cursor: 'pointer', color: '#555' }}>
                Other colors in the stylesheet ({extras.length})
              </summary>
              {extras.map((e) => row(e.hex, e.hex, `${e.count} uses`))}
            </details>
          )}
        </aside>
      )}
    </>
  );
}
