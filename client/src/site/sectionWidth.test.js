// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { sectionWidth, sectionContentWidthStyle, sectionWidthAttr } from './SiteSections';
import { siteLayoutVars, resolveSiteTokens } from './siteTheme';

describe('section width (Full / Standard / Custom)', () => {
  it('reads older sections exactly as before', () => {
    // No setting = full width, no styles at all (published pages unchanged).
    expect(sectionWidth({})).toMatchObject({ mode: 'full' });
    expect(sectionContentWidthStyle({})).toEqual({});
    // Old Narrow / Medium = Custom 760 / 1100 with the old style (no gutter).
    expect(sectionWidth({ contentWidth: 'medium' })).toEqual({ mode: 'custom', px: 1100, legacy: true });
    expect(sectionContentWidthStyle({ contentWidth: 'narrow' })).toEqual({ maxWidth: 760, marginLeft: 'auto', marginRight: 'auto' });
  });

  it('caps Standard at the site width and keeps the site margin', () => {
    const st = sectionContentWidthStyle({ width: 'standard' });
    expect(st.maxWidth).toBe('min(var(--site-standard-width, 1152px), calc(100% - 2 * var(--site-margin, 24px)))');
    expect(st.marginLeft).toBe('auto');
  });

  it('clamps Custom widths and lets the new field win over the old one', () => {
    expect(sectionWidth({ width: 'custom', customWidth: 900 }).px).toBe(900);
    expect(sectionWidth({ width: 'custom', customWidth: 99999 }).px).toBe(1920);
    expect(sectionWidth({ width: 'custom', customWidth: 'x' }).px).toBe(1100);
    expect(sectionWidth({ width: 'full', contentWidth: 'medium' }).mode).toBe('full');
    expect(sectionContentWidthStyle({ width: 'full' })).toEqual({});
  });

  it('emits the layout variables from Styles', () => {
    expect(siteLayoutVars(resolveSiteTokens({}).layout)).toEqual({ '--site-standard-width': '1152px', '--site-margin': 'clamp(16px, 4 * var(--canvas-vw, 1vw), 32px)' });
    expect(siteLayoutVars({ standardWidth: 1200, siteMargin: 8 })).toEqual({ '--site-standard-width': '1200px', '--site-margin': '8px' });
  });
});

describe('blocks fill Standard / Custom sections (3.6)', () => {
  it('marks only new-model Standard / Custom sections', () => {
    expect(sectionWidthAttr({})).toBeUndefined();
    expect(sectionWidthAttr({ width: 'full' })).toBeUndefined();
    expect(sectionWidthAttr({ contentWidth: 'medium' })).toBeUndefined();
    expect(sectionWidthAttr({ width: 'standard' })).toBe('standard');
    expect(sectionWidthAttr({ width: 'custom', customWidth: 900 })).toBe('custom');
  });
});
