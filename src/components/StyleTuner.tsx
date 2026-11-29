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
type FontRole = { id: string; name: string; match: RegExp; current: string };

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
  { id: 'display', name: 'Display serif', match: /Bacasime Antique/i, current: 'Bacasime Antique' },
  { id: 'hand', name: 'Handwriting', match: /Reenie Beanie/i, current: 'Reenie Beanie' },
  { id: 'digits', name: 'Polaroid date', match: /Digital Numbers/i, current: 'Digital Numbers' },
  { id: 'sans', name: 'Body sans', match: /-apple-system/i, current: 'System sans' },
];

/** A starting shortlist; any Google Fonts family name works (see fonts.google.com). */
const FONT_SUGGESTIONS = [
  'Cormorant Garamond', 'Cormorant', 'EB Garamond', 'Playfair Display', 'Bodoni Moda', 'Fraunces',
  'Libre Caslon Text', 'Gilda Display', 'Italiana', 'Marcellus', 'Cinzel', 'Prata', 'Lora',
  'Crimson Pro', 'DM Serif Display', 'Young Serif', 'Instrument Serif', 'Newsreader',
  'Homemade Apple', 'La Belle Aurore', 'Nothing You Could Do', 'Caveat', 'Mrs Saint Delafield',
  'Pinyon Script', 'Great Vibes', 'Sacramento', 'Allura', 'Dancing Script', 'Reenie Beanie',
  'Inter', 'DM Sans', 'Jost', 'Work Sans', 'Karla', 'Figtree', 'Manrope', 'Outfit',
  'Space Mono', 'IBM Plex Mono', 'VT323', 'Share Tech Mono', 'Courier Prime',
];

type Overrides = { colors: Record<string, string>; fonts: Record<string, string> };
const STORAGE_KEY = 'wed-style-tuner';
const EMPTY: Overrides = { colors: {}, fonts: {} };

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
      const style = (rule as CSSStyleRule).style as CSSStyleDeclaration | undefined;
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
    try {
      visit(sheet.cssRules);
    } catch {
      /* cross-origin sheet (Google Fonts): nothing of ours in it */
    }
  }
  return { entries, counts };
}

const loadedFonts = new Set<string>();
function loadGoogleFont(family: string) {
  if (!family || loadedFonts.has(family)) return;
  loadedFonts.add(family);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.dataset.styleTuner = '';
  link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}:ital,wght@0,400;0,500;0,700;1,400&display=swap`;
  // Single-weight families reject the axis list; retry with the default weight only.
  link.onerror = () => {
    link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}&display=swap`;
    link.onerror = null;
  };
  document.head.appendChild(link);
}

function applyOverrides(o: Overrides) {
  const { entries } = collectEntries();
  const fontSwaps = FONT_ROLES.filter((r) => o.fonts[r.id]?.trim());
  fontSwaps.forEach((r) => loadGoogleFont(o.fonts[r.id].trim()));
  for (const { style, prop, original, priority } of entries) {
    let next = original;
    if (prop === 'font-family') {
      const role = fontSwaps.find((r) => r.match.test(original));
      if (role) next = `'${o.fonts[role.id].trim()}', ${original}`;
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
.st-toggle{position:fixed;left:12px;bottom:12px;z-index:10001;font:500 12px/1 -apple-system,sans-serif;padding:9px 12px;border-radius:999px;border:1px solid rgba(0,0,0,.2);background:#fff;color:#222;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.15)}
.st-panel{position:fixed;top:0;right:0;bottom:0;width:min(340px,100vw);z-index:10001;overflow:auto;background:#fff;color:#222;font:13px/1.4 -apple-system,sans-serif;border-left:1px solid #ddd;box-shadow:-4px 0 20px rgba(0,0,0,.12);padding:14px 14px 80px}
.st-panel h3{font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:#777;margin:18px 0 8px}
.st-row{display:grid;grid-template-columns:34px 1fr 78px 22px;gap:8px;align-items:center;padding:3px 4px;border-radius:6px}
.st-row.st-hit{background:#fff3c4}
.st-row input[type=color]{width:34px;height:26px;border:1px solid #ccc;border-radius:5px;padding:0;background:none;cursor:pointer}
.st-row input[type=text],.st-font input{width:100%;font:12px ui-monospace,monospace;padding:4px 6px;border:1px solid #ccc;border-radius:5px}
.st-name small{display:block;color:#999;font-size:11px}
.st-x{border:0;background:none;color:#999;cursor:pointer;font-size:14px;padding:0}
.st-x:hover{color:#c00}
.st-bar{display:flex;gap:6px;flex-wrap:wrap}
.st-bar button{font:12px -apple-system,sans-serif;padding:6px 9px;border:1px solid #ccc;border-radius:6px;background:#f7f7f7;cursor:pointer}
.st-bar button:hover{background:#eee}
.st-font{display:grid;grid-template-columns:1fr;gap:4px;margin-bottom:10px}
.st-font label{display:flex;justify-content:space-between;color:#555}
.st-panel a{color:#2b6cb0}
.st-changed{color:#b7791f;font-weight:600}
`;

type EyeDropperCtor = new () => { open: () => Promise<{ sRGBHex: string }> };

export default function StyleTuner() {
  const [open, setOpen] = useState(false);
  const [o, setO] = useState<Overrides>(loadOverrides);
  const [extras, setExtras] = useState<{ hex: string; count: number }[]>([]);
  const [hit, setHit] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const knownHexes = useMemo(() => PALETTE.flatMap((g) => g.swatches.map((s) => s.hex)), []);

  // Apply now and whenever Vite hot-swaps a stylesheet.
  useEffect(() => {
    let frame = 0;
    const run = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => applyOverrides(o));
    };
    run();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(o));
    } catch {
      /* not persisted; fine for a prototype */
    }
    const observer = new MutationObserver(run);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [o]);

  // Signing out unmounts the tuner: put the real styles back for whoever uses this browser next.
  useEffect(() => () => applyOverrides(EMPTY), []);

  /** Counts come from the original values, so a scan after edits still finds every color. */
  const toggle = () => {
    if (!open) {
      const { counts } = collectEntries();
      const known = new Set(knownHexes);
      setExtras(
        [...counts]
          .filter(([hex]) => !known.has(hex))
          .map(([hex, count]) => ({ hex, count }))
          .sort((a, b) => b.count - a.count),
      );
    }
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
        if (!family.trim()) delete fonts[id];
        else fonts[id] = family;
        return { ...prev, fonts };
      }),
    [],
  );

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
      document.getElementById(`st-${target}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    } catch {
      /* cancelled */
    }
  };

  const summary = () => {
    const names = new Map(PALETTE.flatMap((g) => g.swatches.map((s) => [s.hex, s.name] as const)));
    const lines = Object.entries(o.colors).map(
      ([from, to]) => `${names.get(from) ?? 'Color'}: ${from} → ${to}`,
    );
    for (const r of FONT_ROLES) if (o.fonts[r.id]) lines.push(`${r.name}: ${r.current} → ${o.fonts[r.id]}`);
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
          <small>{changed ? `was ${hex}` : sub ?? hex}</small>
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

  return (
    <>
      <style>{css}</style>
      <button className="st-toggle" onClick={toggle}>
        {open ? 'Close tuner' : 'Palette & fonts'}
      </button>
      {open && (
        <aside className="st-panel" aria-label="Palette and font tuner">
          <div className="st-bar">
            {eyeDropper && <button onClick={pickFromPage}>Pick color on page</button>}
            <button
              onClick={() => {
                navigator.clipboard.writeText(summary());
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? 'Copied' : 'Copy changes'}
            </button>
            <button onClick={() => setO(EMPTY)}>Reset all</button>
          </div>

          <h3>Fonts</h3>
          <datalist id="st-font-list">
            {FONT_SUGGESTIONS.map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
          {FONT_ROLES.map((r) => (
            <div key={r.id} className="st-font">
              <label>
                <span className={o.fonts[r.id] ? 'st-changed' : undefined}>{r.name}</span>
                <small style={{ color: '#999' }}>now {r.current}</small>
              </label>
              <input
                list="st-font-list"
                placeholder="Any Google Fonts family"
                defaultValue={o.fonts[r.id] ?? ''}
                key={o.fonts[r.id] ?? 'empty'}
                onBlur={(e) => setFont(r.id, e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              />
            </div>
          ))}
          <small style={{ color: '#777' }}>
            Browse every family at{' '}
            <a href="https://fonts.google.com" target="_blank" rel="noreferrer">
              fonts.google.com
            </a>{' '}
            and type its exact name. Press Enter to apply.
          </small>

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
