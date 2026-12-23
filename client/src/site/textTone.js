/**
 * Which text colour reads on an explicitly chosen background colour.
 *
 * Rich text (Text blocks) uses the typography plugin's fixed greys, which
 * vanish on a dark section. A section colour theme swaps them through the
 * theme's own variables; a plain background colour has no theme, so its tone
 * is worked out here and written as `data-text-tone` (rules in index.css):
 *   'light' — light text, 'dark' — the normal dark greys, undefined — the
 *   colour can't be judged (none, translucent, unknown format): change nothing.
 */
const parse = (color) => {
  const s = String(color || '').trim();
  let m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (m) {
    const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  m = s.match(/^rgba?\(([^)]+)\)$/i);
  if (!m) return null;
  const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
  return [r, g, b, a].every(Number.isFinite) && a > 0.9 ? [r, g, b] : null;
};

const luminance = (rgb) => {
  const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG contrast between two [r, g, b] colours. */
export const contrastOf = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

/** The same for two colours as written (#hex or rgb()), or null when one can't be read. */
export const contrastBetween = (a, b) => {
  const [x, y] = [parse(a), parse(b)];
  return x && y ? contrastOf(x, y) : null;
};

const DARK_TEXT = luminance([55, 65, 81]); // the typography plugin's body grey

export function textToneFor(color) {
  const rgb = parse(color);
  if (!rgb) return undefined;
  const bg = luminance(rgb);
  const dark = (Math.max(bg, DARK_TEXT) + 0.05) / (Math.min(bg, DARK_TEXT) + 0.05);
  const light = 1.05 / (bg + 0.05);
  // Dark text stays wherever it reads (4.5:1) or beats light text.
  return dark < 4.5 && light > dark ? 'light' : 'dark';
}

/** Tone for a section's own background colour; a photo or video hides it. */
export function sectionTextTone(section) {
  const cfg = section?.fluidConfig || {};
  if (cfg.backgroundImage || cfg.backgroundVideo) return undefined;
  return textToneFor(section?.backgroundColor);
}
