/**
 * HeaderEditor — the header canvas: nearly everything edits in place.
 *
 * The header is ONE fixed structure (the `nav` chrome block) rendered by the
 * real public component inside the canvas iframe:
 *
 *   Logo        click the title/subtitle to type; click the image (or the
 *               dashed tile when unset) to upload / pick / remove
 *   Menu        hover outlines the nav; a click opens its color popover
 *   Dropdown    same, for the items under a menu item with children
 *   Button      click the label to type, the link icon for the URL, and the
 *               region for its color popover
 *   Bar         a click on the bar's own padding opens its colors
 *
 * The pattern (hover outline + label chip + anchored style popover) borrows
 * from Squarespace/Wix block editing. Colors are stored on the nav block's
 * `content.menu` / `content.dropdown` / `content.cta` and render through
 * --hf-* CSS vars (index.css .hf-nav), so the public site and this canvas
 * share one render path — empty values fall back to the theme look exactly.
 * Menu links come from pages, so they stay read-only.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Paintbrush } from 'lucide-react';
import { ChromeDataContext, NavBlock } from '../../site/ChromeBlocks.jsx';
import { resolveSiteTokens, siteThemeStyle, useSiteFonts, normalizeHex } from '../../site/siteTheme';
import CanvasFrame from './editor/CanvasFrame.jsx';
import { SiteEditProvider } from './editor/siteEditBridge.jsx';
import { makeDefaultBlockContent, createBlock } from './editor/editorUtils.js';
import { seedHeader } from './chromeSections.js';
import ColorPicker from '../../components/ColorPicker.jsx';
import useSiteColorPresets from './useSiteColorPresets.js';

// Regions: which part of the bar a click/hover belongs to, in priority order
// (a dropdown parent and the CTA live INSIDE the nav, so they test first).
const REGION_SEL = {
  cta: '.site-edit-link',
  dropdown: 'nav .group',
  menu: 'nav',
  logo: '.public-brand',
  bar: 'header',
};
const REGION_LABEL = { cta: 'Button', dropdown: 'Dropdown', menu: 'Menu', logo: 'Logo', bar: 'Header bar' };
// Regions with a style popover (logo is label-only — its content edits inline).
const REGION_POPOVER = new Set(['cta', 'dropdown', 'menu', 'bar']);

// Editor chrome inside the canvas (site themes can't be trusted to style it).
const HFE_CSS = `
  .hfe-hl { outline: 1.5px dashed rgba(59,130,246,.7); outline-offset: 1px; }
  .hfe-sel { outline: 1.5px solid rgba(59,130,246,.9); outline-offset: 1px; }
  .hfe-chip {
    position: fixed; z-index: 9990; display: inline-flex; align-items: center; gap: 4px;
    background: #181b22; color: #fff; font: 600 11px/1.4 system-ui, sans-serif;
    padding: 3px 7px; border: 0; border-radius: 6px; cursor: pointer;
    box-shadow: 0 2px 8px rgba(0,0,0,.3);
  }
  .hfe-chip:focus-visible { outline: 2px solid #7aa7f8; outline-offset: 1px; }
  .hfe-pop {
    position: fixed; z-index: 9991; width: 236px;
    background: #181b22; color: #fff; border-radius: 10px;
    box-shadow: 0 8px 30px rgba(0,0,0,.35); padding: 10px 12px;
  }
  .hfe-pop h4 { margin: 0 0 4px; font: 600 11px/1.4 system-ui, sans-serif;
    text-transform: uppercase; letter-spacing: .05em; color: rgba(255,255,255,.55); }
  .hfe-row { display: flex; align-items: center; justify-content: space-between;
    gap: 8px; padding: 4px 0; font: 500 12px/1.4 system-ui, sans-serif; }
  .hfe-row > span:first-child { color: rgba(255,255,255,.85); }
  .hfe-row-in { display: flex; align-items: center; gap: 6px; }
  .hfe-hex {
    width: 78px; padding: 3px 6px; border-radius: 5px;
    background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.15);
    color: #fff; font: 11px ui-monospace, monospace;
  }
  .hfe-hex:focus { outline: 2px solid #7aa7f8; border-color: transparent; }
`;

function PopRow({ label, value, onChange, fallback }) {
  const presets = useSiteColorPresets();
  // A stored hsl(var(--x)) reference is the theme default too — show the
  // "default" placeholder and the resolved fallback swatch, not the raw ref.
  const shown = /var\(/.test(value || '') ? '' : value;
  return (
    <div className="hfe-row">
      <span>{label}</span>
      <span className="hfe-row-in">
        <ColorPicker value={shown} onChange={onChange} label={label} allowAlpha={false} presets={presets} empty={!shown} fallback={fallback} />
        <input
          type="text"
          className="hfe-hex"
          aria-label={`${label} color value`}
          value={shown}
          onChange={(e) => onChange(e.target.value)}
          placeholder="default"
        />
      </span>
    </div>
  );
}

export default function HeaderEditor({ header, onChange, pageData, breakpoint = 'desktop', styles, onStyleChange }) {
  const [canvasDoc, setCanvasDoc] = useState(null);
  const [hover, setHover] = useState(null);     // hovered region id
  const [active, setActive] = useState(null);   // region whose popover is open
  const siteTokens = useMemo(() => resolveSiteTokens(pageData.siteStyle), [pageData.siteStyle]);
  useSiteFonts(siteTokens, !!pageData.siteStyle);

  // The nav block holds every editable header value. `header.sections` is
  // already migrated on load; if a draft somehow lost its nav block we
  // re-seed it on the first edit.
  const navAt = useMemo(() => {
    for (let s = 0; s < (header.sections || []).length; s++) {
      const b = (header.sections[s]?.blocks || []).findIndex((x) => x.type === 'nav');
      if (b >= 0) return { s, b };
    }
    return { s: 0, b: -1 };
  }, [header.sections]);

  const navContent = navAt.b >= 0 ? header.sections[navAt.s].blocks[navAt.b].content || {} : makeDefaultBlockContent('nav');

  const patchContent = useCallback((patch) => {
    // No sections yet → seed the canonical chrome section (its fluidConfig
    // matters to the public renderer), then patch its nav block.
    if (!(header.sections || []).length) {
      const seeded = seedHeader(header);
      const blk = seeded[0].blocks[0];
      seeded[0].blocks[0] = { ...blk, content: { ...blk.content, ...patch } };
      onChange({ ...header, sections: seeded });
      return;
    }
    const next = JSON.parse(JSON.stringify(header.sections));
    const sec = next[navAt.s] || next[0];
    if (navAt.b < 0) {
      sec.blocks = sec.blocks || [];
      sec.blocks.unshift({
        ...createBlock('nav'),
        content: { ...makeDefaultBlockContent('nav'), ...patch },
        fluid: { colStart: 1, colEnd: 25, rowStart: 1, rowEnd: 2, zIndex: 0 },
      });
    } else {
      const blk = sec.blocks[navAt.b];
      sec.blocks[navAt.b] = { ...blk, content: { ...(blk.content || {}), ...patch } };
    }
    onChange({ ...header, sections: next });
  }, [header, navAt, onChange]);

  const patchMenu = useCallback((patch) => patchContent({ menu: { ...(navContent.menu || {}), ...patch } }), [patchContent, navContent.menu]);
  const patchDropdown = useCallback((patch) => patchContent({ dropdown: { ...(navContent.dropdown || {}), ...patch } }), [patchContent, navContent.dropdown]);
  const patchCta = useCallback((patch) => patchContent({ cta: { ...(navContent.cta || {}), ...patch } }), [patchContent, navContent.cta]);

  const elFor = useCallback((r) => (canvasDoc && REGION_SEL[r] ? canvasDoc.querySelector(REGION_SEL[r]) : null), [canvasDoc]);

  const regionFor = useCallback((t) => {
    if (!t || t.nodeType !== 1) return null;
    // Editor UI (our chips/popovers, the link-URL dialog, a color popover,
    // the EditLink icon) isn't part of the header — leave regions alone.
    if (t.closest('[data-hfe-overlay], [role="dialog"], .site-edit-link-btn')) return 'overlay';
    if (t.closest('.site-edit-link')) return 'cta';
    if (t.closest('.hf-dd-panel') || t.closest('nav .group')) return 'dropdown';
    if (t.closest('nav')) return 'menu';
    if (t.closest('.public-brand')) return 'logo';
    if (t.closest('header')) return 'bar';
    return null;
  }, []);

  // Preview only: a nav-link click must never load the real site inside the
  // canvas (same guard ChromeEditor uses). React onClick still fires, so
  // region selection is unaffected.
  useEffect(() => {
    if (!canvasDoc) return undefined;
    const stopNav = (e) => { if (e.target?.closest?.('a[href]')) e.preventDefault(); };
    canvasDoc.addEventListener('click', stopNav, true);
    return () => canvasDoc.removeEventListener('click', stopNav, true);
  }, [canvasDoc]);

  // Region hover + click → style popover. A click on a contenteditable field
  // is inline text editing and never opens a popover; the logo has no colors,
  // so it only gets the outline/chip.
  useEffect(() => {
    if (!canvasDoc) return undefined;
    const doc = canvasDoc;
    const onOver = (e) => {
      const r = regionFor(e.target);
      if (r !== 'overlay') setHover((prev) => (prev === r ? prev : r));
    };
    const onClick = (e) => {
      const r = regionFor(e.target);
      if (r === 'overlay') return;
      if (e.target.closest?.('[contenteditable]')) { setActive(null); return; }
      setActive(r && REGION_POPOVER.has(r) ? r : null);
    };
    // Keyboard parity: focusing a nav control surfaces the same chip/popover
    // hover would (Tab can't reach the canvas without a mouse).
    const onFocus = (e) => {
      const r = regionFor(e.target);
      if (r === 'overlay') return;
      if (e.target.closest?.('[contenteditable]')) return;
      if (r && r !== 'logo' && r !== 'bar') {
        setHover(r);
        setActive(REGION_POPOVER.has(r) ? r : null);
      }
    };
    const onKey = (e) => { if (e.key === 'Escape') setActive(null); };
    doc.addEventListener('mouseover', onOver);
    doc.addEventListener('click', onClick);
    doc.addEventListener('focusin', onFocus);
    doc.addEventListener('keydown', onKey);
    return () => {
      doc.removeEventListener('mouseover', onOver);
      doc.removeEventListener('click', onClick);
      doc.removeEventListener('focusin', onFocus);
      doc.removeEventListener('keydown', onKey);
    };
  }, [canvasDoc, regionFor]);

  // Hover/selected outlines ride on real classes so they follow re-renders.
  useEffect(() => {
    if (!canvasDoc) return undefined;
    canvasDoc.querySelectorAll('.hfe-hl').forEach((el) => el.classList.remove('hfe-hl'));
    const el = hover && elFor(hover);
    el?.classList.add('hfe-hl');
    return () => el?.classList.remove('hfe-hl');
  }, [canvasDoc, hover, elFor]);
  useEffect(() => {
    if (!canvasDoc) return undefined;
    canvasDoc.querySelectorAll('.hfe-sel').forEach((el) => el.classList.remove('hfe-sel'));
    const el = active && elFor(active);
    el?.classList.add('hfe-sel');
    return () => el?.classList.remove('hfe-sel');
  }, [canvasDoc, active, elFor]);

  const isMobile = breakpoint === 'mobile';
  // Same conditional chrome as SiteHeader: a custom background replaces the
  // default translucent bar + bottom hairline entirely.
  const hasBg = !!styles?.backgroundColor;
  const chromeStyle = hasBg ? { backgroundColor: styles.backgroundColor, color: styles.textColor } : {};
  const menu = navContent.menu || {};
  const dropdown = navContent.dropdown || {};
  const cta = navContent.cta || {};

  // Resolved "default" color per row — the same fallbacks index.css uses for
  // the unset --hf-* vars (theme tokens on .public-site). --surface and
  // --primary-foreground are the fixed '#fffefa' siteThemeStyle emits.
  const fb = useMemo(() => {
    const c = siteTokens.colors;
    const surface = '#fffefa';
    return {
      menuText: normalizeHex(c.muted),
      menuBg: normalizeHex(styles?.backgroundColor) || surface,
      menuState: normalizeHex(c.text),
      ddText: normalizeHex(c.muted),
      ddBg: surface,
      ddState: normalizeHex(c.primary),
      ctaText: '#fffefa',
      ctaBg: normalizeHex(c.primary),
      barBg: surface,
      barText: normalizeHex(c.text),
    };
  }, [siteTokens, styles?.backgroundColor]);

  // Color rows per popover region. `bar` edits the chrome element's styles
  // (via onStyleChange); the rest patch the nav block's content.
  const rows = useMemo(() => ({
    menu: [
      ['Text', menu.text, (v) => patchMenu({ text: v }), fb.menuText],
      ['Background', menu.background, (v) => patchMenu({ background: v }), fb.menuBg],
      ['Active', menu.active, (v) => patchMenu({ active: v }), fb.menuState],
      ['Hover', menu.hover, (v) => patchMenu({ hover: v }), fb.menuState],
    ],
    dropdown: [
      ['Text', dropdown.text, (v) => patchDropdown({ text: v }), fb.ddText],
      ['Background', dropdown.background, (v) => patchDropdown({ background: v }), fb.ddBg],
      ['Active', dropdown.active, (v) => patchDropdown({ active: v }), fb.ddState],
      ['Hover', dropdown.hover, (v) => patchDropdown({ hover: v }), fb.ddState],
    ],
    cta: [
      ['Text color', cta.textColor, (v) => patchCta({ textColor: v }), fb.ctaText],
      ['Background', cta.backgroundColor, (v) => patchCta({ backgroundColor: v }), fb.ctaBg],
    ],
    bar: onStyleChange ? [
      ['Background', styles?.backgroundColor, (v) => onStyleChange({ backgroundColor: v }), fb.barBg],
      ['Text / Links', styles?.textColor, (v) => onStyleChange({ textColor: v }), fb.barText],
    ] : [],
  }), [menu, dropdown, cta, styles, onStyleChange, patchMenu, patchDropdown, patchCta, fb]);

  // ── Overlay positioning (rects are iframe-viewport coords → fixed) ─────────
  const view = canvasDoc?.defaultView;
  const chipRegion = hover && hover !== 'overlay' ? hover : null;
  const chipRect = chipRegion ? elFor(chipRegion)?.getBoundingClientRect() : null;
  const activeRect = active ? elFor(active)?.getBoundingClientRect() : null;
  // Zero-size rect = hidden region (e.g. the nav under the mobile hamburger)
  // — no chip, no popover.
  const chipVisible = chipRect && chipRect.width > 0 && chipRect.height > 0;
  const activeVisible = activeRect && activeRect.width > 0 && activeRect.height > 0;

  const chipStyle = chipRect ? {
    top: chipRect.top - 26 >= 4 ? chipRect.top - 26 : chipRect.top + 4,
    left: chipRect.left + 2,
  } : null;

  const POP_W = 236;
  const popStyle = activeVisible && view ? {
    top: Math.min(activeRect.bottom + 8, view.innerHeight - 190),
    left: Math.max(8, Math.min(activeRect.left, view.innerWidth - POP_W - 8)),
  } : null;

  return (
    <div>
      <CanvasFrame
        width={isMobile ? 375 : breakpoint === 'tablet' ? 768 : '100%'}
        // The canvas grows when a style popover opens so the popover isn't
        // clipped by the iframe edge; compact the rest of the time.
        minHeight={active && popStyle ? '340px' : '110px'}
        onDocument={setCanvasDoc}
        title="Header preview"
        className={isMobile || breakpoint === 'tablet' ? 'rounded-xl shadow-dropdown bg-surface' : 'bg-surface'}
      >
        <ChromeDataContext.Provider value={{ nav: pageData.nav || [], title: pageData.title || '', currentPath: '/' }}>
          {/* Same field bridge the page editor uses: logo text/subtitle, the
              logo image, and the CTA label/link become click-to-edit in place. */}
          <SiteEditProvider
            content={navContent}
            onUpdateContent={patchContent}
            onEditingStart={() => {}}
            onEditingEnd={() => {}}
          >
            <div className="public-site bg-surface text-text-base" style={siteThemeStyle(siteTokens)}>
              <style>{HFE_CSS}</style>
              <header className={`relative ${hasBg ? '' : 'bg-surface/80 backdrop-blur-sm border-b border-border-soft/60'}`} style={chromeStyle}>
                <NavBlock c={navContent} />
              </header>

              {/* Region hover chip — the Squarespace-style "what is this" label.
                  Regions with a popover get a paint icon and open it on click. */}
              {chipRegion && chipVisible && chipStyle && (
                <button
                  type="button"
                  data-hfe-overlay
                  className="hfe-chip"
                  style={chipStyle}
                  onClick={() => REGION_POPOVER.has(chipRegion) && setActive(chipRegion)}
                  aria-label={REGION_POPOVER.has(chipRegion) ? `Edit ${REGION_LABEL[chipRegion]} colors` : REGION_LABEL[chipRegion]}
                >
                  {REGION_LABEL[chipRegion]}
                  {REGION_POPOVER.has(chipRegion) && <Paintbrush size={10} aria-hidden="true" />}
                </button>
              )}

              {/* Anchored style popover for the active region */}
              {active && popStyle && rows[active]?.length > 0 && (
                <div data-hfe-overlay className="hfe-pop" role="dialog" aria-label={`${REGION_LABEL[active]} colors`} style={popStyle}>
                  <h4>{REGION_LABEL[active]}</h4>
                  {rows[active].map(([label, value, onChange2, fallback]) => (
                    <PopRow key={label} label={label} value={value || ''} onChange={onChange2} fallback={fallback} />
                  ))}
                </div>
              )}
            </div>
          </SiteEditProvider>
        </ChromeDataContext.Provider>
      </CanvasFrame>
    </div>
  );
}
