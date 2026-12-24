/**
 * Site theme — turns a page's `siteStyle` into the CSS variables that the
 * `.public-site` styles (index.css) read. Shared by the public renderer and
 * the editor canvas so both show the same fonts and colors.
 */
import { useEffect } from 'react';
import { contrastOf } from './textTone.js';

export const DEFAULT_SITE_TOKENS = {
  colors: {
    primary: '#152b45', secondary: '#54738e', accent: '#b08a4a',
    background: '#f8f6f1', text: '#152b45', muted: '#647384',
  },
  fonts: {
    heading: 'DM Sans, sans-serif', body: 'DM Sans, sans-serif',
    serif: 'Libre Baskerville, Georgia, serif',
  },
  spacing: { base: 16 },
  borderRadius: { default: 5 },
  // Page layout (Styles → Layout). standardWidth caps "Standard" sections —
  // 1152px is what most blocks and the footer already used. siteMargin is the
  // largest side gutter (px) for Standard/Custom sections; it shrinks to 16px
  // on narrow screens. (Squarespace: Page Width (Max) / Site Margin.)
  layout: { standardWidth: 1152, siteMargin: 32 },
  // Site color palette: extra brand colors offered as presets in every site
  // color picker (after the six theme colors above, which aren't repeated).
  // Picker metadata only — no CSS variables; content stores the literal hex.
  // Keep in sync with Styles.jsx DEFAULT_TOKENS and server webStyles.js.
  palette: [
    { name: 'White', value: '#ffffff' },
    { name: 'Ink', value: '#0f1c2e' },
    { name: 'Soft Blue', value: '#eaf0f4' },
    { name: 'Sand', value: '#eadfc9' },
    { name: 'Sage', value: '#8aa39b' },
    { name: 'Warm Gray', value: '#8c857b' },
    { name: 'Terracotta', value: '#b55d4c' },
    { name: 'Deep Teal', value: '#2f5d62' },
  ],
};

/** #rgb / #rrggbb / rgb(r,g,b) → '#rrggbb' (lowercase), or null. */
export function normalizeHex(input) {
  const v = String(input || '').trim();
  let m = v.match(/^#?([0-9a-f]{3})$/i);
  if (m) return `#${m[1].split('').map((c) => c + c).join('')}`.toLowerCase();
  m = v.match(/^#?([0-9a-f]{6})$/i);
  if (m) return `#${m[1]}`.toLowerCase();
  m = v.match(/^rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*(?:[,/]\s*[\d.]+\s*)?\)$/i);
  if (m) return `#${[m[1], m[2], m[3]].map((n) => Math.min(255, Number(n)).toString(16).padStart(2, '0')).join('')}`;
  return null;
}

/** Palette entries with a name and a valid 6-digit hex (others dropped). */
export function cleanPalette(palette) {
  return (Array.isArray(palette) ? palette : [])
    .map((e) => ({ name: String(e?.name || '').trim(), value: normalizeHex(e?.value) }))
    .filter((e) => e.name && e.value);
}

const SEMANTIC_PRESETS = [
  ['primary', 'Primary'], ['secondary', 'Secondary'], ['accent', 'Accent'],
  ['background', 'Background'], ['text', 'Body Text'], ['muted', 'Muted Text'],
];
/**
 * Presets for site color pickers: the six theme colors first, then the
 * palette. Accepts raw or resolved tokens.
 */
export function siteColorPresets(tokens) {
  const t = resolveSiteTokens({ tokens: tokens || {} });
  const semantic = SEMANTIC_PRESETS
    .map(([key, name]) => ({ name, value: normalizeHex(t.colors[key]) }))
    .filter((e) => e.value);
  return [...semantic, ...cleanPalette(t.palette)];
}

export const hexToHsl = (hex) => {
  const value = String(hex || '').replace('#', '').trim();
  if (!/^[0-9a-f]{6}$/i.test(value)) return null;
  const [r, g, b] = [0, 2, 4].map(i => parseInt(value.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4;
    }
    h /= 6;
  }
  return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
};

/** Same hue, new lightness (and optionally capped saturation): an HSL triplet. */
export const shade = (hex, lightness, maxSat = 100) => {
  const hsl = hexToHsl(hex);
  if (!hsl) return null;
  const [h, sat, l] = hsl.split(' ').map(parseFloat);
  const L = typeof lightness === 'function' ? lightness(l) : lightness;
  return `${h} ${Math.min(sat, maxSat)}% ${Math.max(0, Math.min(100, Math.round(L)))}%`;
};

const hslToRgb = (triplet) => {
  const [h, s, l] = triplet.split(' ').map(parseFloat);
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  return [0, 8, 4].map((n) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  });
};
const SURFACE_RGB = [255, 254, 250]; // --surface
/** The accent as small text (menu badges, eyebrows): the same hue, darkened
 *  until it reads (4.5:1) on the surface and on a pale tint of itself. */
export const accentInk = (hex) => {
  const start = hexToHsl(hex);
  if (!start) return null;
  const tint = hslToRgb(start).map((v, i) => v * 0.14 + SURFACE_RGB[i] * 0.86);
  let l = parseFloat(start.split(' ')[2]);
  while (l > 0 && contrastOf(hslToRgb(shade(hex, l)), tint) < 4.6) l -= 1;
  return shade(hex, l);
};

const fontFamilyUrl = (font) => {
  const family = String(font || '').split(',')[0].trim();
  return family ? family.replace(/ /g, '+') : '';
};

/** Merge a page's siteStyle tokens over the defaults. */
export function resolveSiteTokens(siteStyle) {
  const t = siteStyle?.tokens || {};
  return {
    colors: { ...DEFAULT_SITE_TOKENS.colors, ...(t.colors || {}) },
    fonts: { ...DEFAULT_SITE_TOKENS.fonts, ...(t.fonts || {}) },
    spacing: { ...DEFAULT_SITE_TOKENS.spacing, ...(t.spacing || {}) },
    borderRadius: { ...DEFAULT_SITE_TOKENS.borderRadius, ...(t.borderRadius || {}) },
    layout: { ...DEFAULT_SITE_TOKENS.layout, ...(t.layout || {}) },
    // An array: the stored palette when there is one (even if emptied on
    // purpose), otherwise the default.
    palette: Array.isArray(t.palette) ? t.palette : DEFAULT_SITE_TOKENS.palette,
  };
}

/**
 * Section colour themes (Squarespace comparison §10 P2-7): a section picks
 * one, and its background, text, cards, buttons and links recolour together.
 * Palettes are computed from the site's colour tokens, so they follow Styles.
 * "Default" (no theme) = the site's own colours.
 */
export const SECTION_THEMES = [
  { id: 'lightest', name: 'Lightest' },
  { id: 'tint', name: 'Tint' },
  { id: 'accent', name: 'Accent' },
  { id: 'dark', name: 'Dark' },
  { id: 'darkest', name: 'Darkest' },
];
export const SECTION_THEME_VARS = ["background","surface","surface-raised","surface-tertiary","text-base","text-muted","text-subtle","primary","primary-hover","primary-foreground","primary-light","accent","border","border-soft","border-strong"];

/** { themeId: { var: 'h s% l%' } } — every var in SECTION_THEME_VARS, per theme. */
export function sectionThemePalettes(siteTokens, defaults) {
  const c = siteTokens.colors;
  const H = (hex) => hexToHsl(hex) || hex;
  const light = '40 100% 99%'; // #fffefa — the site's card / light-text colour
  const on = (bgHex, overrides) => ({ ...defaults, ...overrides });
  const darkOn = (bg, surfaceStep) => ({
    background: bg,
    surface: shade(c.primary, (l) => l + surfaceStep) || bg,
    'surface-raised': bg,
    'surface-tertiary': shade(c.primary, (l) => l + surfaceStep + 4) || bg,
    'text-base': light,
    'text-muted': shade(c.primary, 80, 22) || light,
    'text-subtle': shade(c.primary, 72, 22) || light,
    primary: H(c.accent),
    'primary-hover': shade(c.accent, (l) => l - 8) || H(c.accent),
    'primary-foreground': H(c.primary),
    'primary-light': shade(c.primary, (l) => l + 14) || bg,
    accent: H(c.accent),
    border: shade(c.primary, (l) => l + 16) || bg,
    'border-soft': shade(c.primary, (l) => l + 10) || bg,
    'border-strong': shade(c.primary, (l) => l + 24) || bg,
  });
  const darkestBg = shade(c.text, (l) => Math.max(5, l - 5)) || '220 25% 8%';
  return {
    lightest: on(null, { background: '0 0% 100%', 'surface-raised': '0 0% 100%', surface: H(c.background), 'surface-tertiary': shade(c.background, (l) => l - 4) || H(c.background) }),
    tint: on(null, { background: shade(c.primary, 95, 40) || H(c.background), 'surface-raised': shade(c.primary, 95, 40) || H(c.background), surface: light, 'surface-tertiary': shade(c.primary, 90, 35) || H(c.background) }),
    accent: on(null, {
      // A touch lighter than the accent itself, so body text clears 4.5:1.
      background: shade(c.accent, (l) => Math.min(88, l + 6)) || H(c.accent), 'surface-raised': shade(c.accent, (l) => Math.min(88, l + 6)) || H(c.accent),
      surface: shade(c.accent, (l) => Math.min(96, l + 30)) || light,
      'surface-tertiary': shade(c.accent, (l) => l - 6) || H(c.accent),
      'text-base': H(c.text), 'text-muted': shade(c.text, (l) => l + 12) || H(c.text), 'text-subtle': shade(c.text, (l) => l + 18) || H(c.text),
      accent: H(c.primary), // gold-on-gold buttons / eyebrows → primary
      border: shade(c.accent, (l) => l - 12) || H(c.accent), 'border-soft': shade(c.accent, (l) => l - 6) || H(c.accent), 'border-strong': shade(c.accent, (l) => l - 18) || H(c.accent),
    }),
    dark: darkOn(H(c.primary), 7),
    darkest: { ...darkOn(darkestBg, 4), surface: shade(c.text, (l) => Math.max(10, l + 2)) || darkestBg },
  };
}

/** Inline style (CSS custom properties) for the `.public-site` wrapper. */
export function siteThemeStyle(siteTokens) {
  const colorVars = Object.fromEntries([
    ['--primary', siteTokens.colors.primary],
    // Hover: the primary a little darker (or lighter when it is already very dark).
    ['--primary-hover', shade(siteTokens.colors.primary, l => (l < 20 ? l + 8 : l - 8)) || siteTokens.colors.primary],
    ['--accent', siteTokens.colors.accent],
    // A pale tint of the primary (icon circles, active nav pill). It used to be the
    // secondary colour, which put primary-coloured icons on a mid-tone circle.
    ['--primary-light', shade(siteTokens.colors.primary, 94, 45) || siteTokens.colors.secondary],
    ['--primary-foreground', '#fffefa'],
    ['--background', siteTokens.colors.background],
    ['--surface', '#fffefa'],
    ['--surface-raised', siteTokens.colors.background],
    // One step darker than the page background (placeholders, skeletons).
    ['--surface-tertiary', shade(siteTokens.colors.background, l => l - 6) || siteTokens.colors.secondary],
    ['--border', '#d9dde0'],
    ['--border-soft', '#edf0f1'],
    ['--border-strong', '#cbd1d6'],
    ['--text-base', siteTokens.colors.text],
    ['--text-muted', siteTokens.colors.muted],
    ['--text-subtle', siteTokens.colors.muted],
    ['--text-inverse', '#fffefa'],
  ].map(([key, value]) => [key, hexToHsl(value) || value]));
  // Section themes: every theme's palette as --th-<theme>-<var>; the
  // [data-section-theme] rules in index.css map a section onto its set.
  const defaults = Object.fromEntries(SECTION_THEME_VARS.map((v) => [v, colorVars[`--${v}`]]));
  const themeVars = {};
  for (const [id, pal] of Object.entries(sectionThemePalettes(siteTokens, defaults))) {
    for (const v of SECTION_THEME_VARS) if (pal[v]) themeVars[`--th-${id}-${v}`] = pal[v];
  }
  return {
    ...colorVars,
    '--accent-ink': accentInk(siteTokens.colors.accent) || colorVars['--accent'],
    ...themeVars,
    '--font-heading': siteTokens.fonts.heading,
    '--font-body': siteTokens.fonts.body,
    '--font-serif': siteTokens.fonts.serif,
    '--space-base': `${siteTokens.spacing.base}px`,
    '--radius-base-value': `${siteTokens.borderRadius.default}px`,
    '--radius-card-value': `${siteTokens.borderRadius.default}px`,
    ...siteLayoutVars(siteTokens.layout),
  };
}

/** --site-standard-width / --site-margin from the layout tokens. (--canvas-vw: the editor's canvas, CanvasFrame.jsx.) */
export function siteLayoutVars(layout = {}) {
  const width = Number(layout.standardWidth) || DEFAULT_SITE_TOKENS.layout.standardWidth;
  const margin = Math.max(0, Number(layout.siteMargin ?? DEFAULT_SITE_TOKENS.layout.siteMargin));
  return {
    '--site-standard-width': `${width}px`,
    '--site-margin': margin > 16 ? `clamp(16px, 4 * var(--canvas-vw, 1vw), ${margin}px)` : `${margin}px`,
  };
}

/** Load the site's Google Fonts once a page is available. */
export function useSiteFonts(siteTokens, enabled = true) {
  const { heading, body, serif } = siteTokens.fonts;
  useEffect(() => {
    if (!enabled) return;
    const families = [...new Set([heading, body, serif].map(fontFamilyUrl).filter(Boolean))];
    if (!families.length) return;
    const id = 'public-site-fonts';
    let link = document.getElementById(id);
    if (!link) {
      link = document.createElement('link');
      link.id = id;
      link.rel = 'stylesheet';
      document.head.appendChild(link);
    }
    link.href = `https://fonts.googleapis.com/css2?${families.map(f => `family=${f}:ital,wght@0,400;0,500;0,600;0,700;1,400`).join('&')}&display=swap`;
  }, [enabled, heading, body, serif]);
}
