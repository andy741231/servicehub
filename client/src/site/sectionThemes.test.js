// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { SECTION_THEMES, SECTION_THEME_VARS, siteThemeStyle, resolveSiteTokens } from './siteTheme';

// WCAG relative luminance of an "h s% l%" triplet.
const lum = (hsl) => {
  const [h, s, l] = hsl.split(' ').map(parseFloat);
  const S = s / 100; const L = l / 100;
  const k = (n) => (n + h / 30) % 12;
  const a = S * Math.min(L, 1 - L);
  const f = (n) => L - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(f(0)) + 0.7152 * lin(f(8)) + 0.0722 * lin(f(4));
};
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe('section colour themes (Squarespace comparison P2-7)', () => {
  const style = siteThemeStyle(resolveSiteTokens({}));
  it('emits every variable for every theme', () => {
    for (const t of SECTION_THEMES) for (const v of SECTION_THEME_VARS) expect(style[`--th-${t.id}-${v}`], `${t.id} ${v}`).toMatch(/^\d/);
  });
  it('keeps body text readable on each theme background (≥ 4.5:1)', () => {
    for (const t of SECTION_THEMES) {
      const c = contrast(style[`--th-${t.id}-text-base`], style[`--th-${t.id}-background`]);
      expect(c, `${t.id}: ${c.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('dark themes put light text on a dark background', () => {
    for (const id of ['dark', 'darkest']) {
      expect(lum(style[`--th-${id}-background`])).toBeLessThan(0.1);
      expect(lum(style[`--th-${id}-text-base`])).toBeGreaterThan(0.8);
    }
  });
});
