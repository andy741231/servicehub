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
 *
 * Editor chrome lives in TWO layers: outlines ride on the header elements
 * themselves inside the iframe (they follow re-renders and can't clip),
 * while the label chips and style popovers render in the admin document,
 * anchored to the region rects — nothing can be cropped by the iframe edge.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Paintbrush, X } from 'lucide-react';
import { ChromeDataContext, NavBlock } from '../../site/ChromeBlocks.jsx';
import { resolveSiteTokens, siteThemeStyle, useSiteFonts, normalizeHex } from '../../site/siteTheme';
import CanvasFrame from './editor/CanvasFrame.jsx';
import { SiteEditProvider } from './editor/siteEditBridge.jsx';
import { ImageField } from './editor/BlockSettingsPanel.jsx';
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
// Regions whose elements open their popover on click (logo is label-only —
// its content edits inline; its popover opens via the chip).
const REGION_POPOVER = new Set(['cta', 'dropdown', 'menu', 'bar']);

// Outlines live inside the canvas on the elements themselves — they can't
// clip and they follow re-renders. Everything else is admin-doc overlay.
const HFE_CSS = `
  .hfe-hl { outline: 1.5px dashed rgba(59,130,246,.7); outline-offset: 1px; }
  .hfe-sel { outline: 1.5px solid rgba(59,130,246,.9); outline-offset: 1px; }
`;

const hexCls = 'w-[74px] px-1.5 py-[3px] rounded-md bg-white/10 border border-white/15 text-white text-[11px] font-mono focus:outline-none focus:ring-2 focus:ring-[#7aa7f8]';
const inputCls = 'w-full px-2 py-1.5 mt-0.5 mb-1 rounded-md bg-white/10 border border-white/15 text-white text-xs focus:outline-none focus:ring-2 focus:ring-[#7aa7f8] placeholder:text-white/35';

function PopRow({ label, value, onChange, fallback }) {
  const presets = useSiteColorPresets();
  // A stored hsl(var(--x)) reference is the theme default too — show the
  // "default" placeholder and the resolved fallback swatch, not the raw ref.
  const shown = /var\(/.test(value || '') ? '' : value;
  return (
    <div className="flex items-center justify-between gap-2 py-1 text-[12px]">
      <span className="text-white/85">{label}</span>
      <span className="flex items-center gap-1.5">
        <ColorPicker value={shown} onChange={onChange} label={label} allowAlpha={false} presets={presets} empty={!shown} fallback={fallback} />
        <input
          type="text"
          className={hexCls}
          aria-label={`${label} color value`}
          value={shown}
          onChange={(e) => onChange(e.target.value)}
          placeholder="default"
        />
      </span>
    </div>
  );
}

function TextInput({ label, value, onChange, placeholder }) {
  return (
    <label className="block text-[11px] font-medium text-white/65 mt-1">
      {label}
      <input
        type="text"
        className={inputCls}
        value={value || ''}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

export default function HeaderEditor({ header, onChange, pageData, breakpoint = 'desktop', styles, onStyleChange }) {
  const [canvasDoc, setCanvasDoc] = useState(null);
  const [hover, setHover] = useState(null);       // hovered region id
  const [active, setActive] = useState(null);     // region whose popover is open
  const [canvasBusy, setCanvasBusy] = useState(false); // a dialog is open inside the canvas
  const wrapRef = useRef(null);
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

  const patchLogo = useCallback((patch) => patchContent({ logo: { ...(navContent.logo || {}), ...patch } }), [patchContent, navContent.logo]);
  const patchMenu = useCallback((patch) => patchContent({ menu: { ...(navContent.menu || {}), ...patch } }), [patchContent, navContent.menu]);
  const patchDropdown = useCallback((patch) => patchContent({ dropdown: { ...(navContent.dropdown || {}), ...patch } }), [patchContent, navContent.dropdown]);
  const patchCta = useCallback((patch) => patchContent({ cta: { ...(navContent.cta || {}), ...patch } }), [patchContent, navContent.cta]);

  const elFor = useCallback((r) => (canvasDoc && REGION_SEL[r] ? canvasDoc.querySelector(REGION_SEL[r]) : null), [canvasDoc]);

  const regionFor = useCallback((t) => {
    if (!t || t.nodeType !== 1) return null;
    // Editor UI inside the canvas (the link-URL dialog, its icon button,
    // any in-canvas popover) isn't part of the header — leave regions alone.
    if (t.closest('[role="dialog"], .site-edit-link-btn, .site-editor-chrome')) return 'overlay';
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

  // An in-canvas dialog (the CTA link-URL popover) renders inside the iframe
  // — grow the canvas while one is open so it can't clip at the bottom edge.
  useEffect(() => {
    if (!canvasDoc) return undefined;
    const check = () => setCanvasBusy(!!canvasDoc.querySelector('[role="dialog"]'));
    const mo = new MutationObserver(check);
    mo.observe(canvasDoc.body, { childList: true, subtree: true });
    check();
    return () => mo.disconnect();
  }, [canvasDoc]);

  // Region hover + click → style popover. A click on a contenteditable field
  // is inline text editing and never opens a popover.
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

  // The popovers live in the admin document — outside-mousedown there must
  // close them (canvas clicks can't reach it; region clicks handle their own
  // switching). The ColorPicker popover (role="dialog") counts as inside.
  useEffect(() => {
    if (!active) return undefined;
    const onDown = (e) => {
      if (!e.target?.closest?.('[data-hfe-overlay], [role="dialog"]')) setActive(null);
    };
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (document.querySelector('[role="dialog"][aria-label="Color picker"]')) return;
      setActive(null);
    };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [active]);

  // Hover/selected outlines ride on real classes inside the canvas.
  useEffect(() => {
    if (!canvasDoc) return undefined;
    canvasDoc.querySelectorAll('.hfe-hl').forEach((el) => el.classList.remove('hfe-hl'));
    const el = hover && hover !== 'overlay' ? elFor(hover) : null;
    el?.classList.add('hfe-hl');
    return () => el?.classList.remove('hfe-hl');
  }, [canvasDoc, hover, elFor]);
  useEffect(() => {
    if (!canvasDoc) return undefined;
    canvasDoc.querySelectorAll('.hfe-sel').forEach((el) => el.classList.remove('hfe-sel'));
    const el = active ? elFor(active) : null;
    el?.classList.add('hfe-sel');
    return () => el?.classList.remove('hfe-sel');
  }, [canvasDoc, active, elFor]);

  const isMobile = breakpoint === 'mobile';
  // Same conditional chrome as SiteHeader: a custom background replaces the
  // default translucent bar + bottom hairline entirely.
  const hasBg = !!styles?.backgroundColor;
  const chromeStyle = hasBg ? { backgroundColor: styles.backgroundColor, color: styles.textColor } : {};
  const logo = navContent.logo || {};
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

  // Popover content per region. `bar` edits the chrome element's styles (via
  // onStyleChange); logo/cta carry text+image fields; the rest are colors.
  const colorRows = useMemo(() => ({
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

  // ── Overlay geometry ─────────────────────────────────────────────────────
  // Element rects are iframe-viewport coords; convert to offsets inside
  // wrapRef so chips/popovers can render in the admin document (no clipping).
  const wrapRect = wrapRef.current?.getBoundingClientRect();
  const iframeEl = wrapRef.current?.querySelector('iframe');
  const iframeRect = iframeEl?.getBoundingClientRect();
  const off = iframeRect && wrapRect
    ? { top: iframeRect.top - wrapRect.top, left: iframeRect.left - wrapRect.left }
    : null;

  const chipRegion = hover && hover !== 'overlay' ? hover : null;
  const chipRect = chipRegion ? elFor(chipRegion)?.getBoundingClientRect() : null;
  const activeRect = active ? elFor(active)?.getBoundingClientRect() : null;
  // Zero-size rect = hidden region (e.g. the nav under the mobile hamburger)
  // — no chip, no popover.
  const chipVisible = !!(off && chipRect && chipRect.width > 0 && chipRect.height > 0);
  const activeVisible = !!(off && activeRect && activeRect.width > 0 && activeRect.height > 0);

  const chipStyle = chipVisible ? (() => {
    const above = off.top + chipRect.top - 26;
    return {
      top: above >= 4 ? above : off.top + chipRect.top + 4,
      left: off.left + chipRect.left + 2,
    };
  })() : null;

  const POP_W = 264;
  const popStyle = activeVisible && wrapRect ? (() => {
    const top = off.top + activeRect.bottom + 8;
    const viewportTop = wrapRect.top + top;
    return {
      top,
      left: Math.max(8, Math.min(off.left + activeRect.left, wrapRect.width - POP_W - 8)),
      maxHeight: Math.max(220, window.innerHeight - viewportTop - 16),
    };
  })() : null;

  return (
    <div ref={wrapRef} className="relative">
      <CanvasFrame
        width={isMobile ? 375 : breakpoint === 'tablet' ? 768 : '100%'}
        // Only grows while a dialog renders inside the canvas (the CTA
        // link-URL popover) — admin-doc popovers need no extra room.
        minHeight={canvasBusy ? '360px' : '110px'}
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
            </div>
          </SiteEditProvider>
        </ChromeDataContext.Provider>
      </CanvasFrame>

      {/* Region hover chip — the Squarespace-style "what is this" label,
          rendered in the admin document so it can't clip at the iframe edge.
          Clicking it opens that region's popover. */}
      {chipRegion && chipVisible && chipStyle && (
        <button
          type="button"
          data-hfe-overlay
          className="absolute z-20 inline-flex items-center gap-1 rounded-md bg-[#181b22] px-[7px] py-[3px] text-[11px] font-semibold leading-[1.4] text-white shadow-md hover:bg-[#232733] focus:outline-none focus:ring-2 focus:ring-[#7aa7f8]"
          style={chipStyle}
          onClick={() => setActive(chipRegion)}
          aria-label={`Edit ${REGION_LABEL[chipRegion]}`}
        >
          {REGION_LABEL[chipRegion]}
          <Paintbrush size={10} aria-hidden="true" />
        </button>
      )}

      {/* Anchored style popover for the active region — admin document. */}
      {active && activeVisible && popStyle && (
        <div
          data-hfe-overlay
          role="dialog"
          aria-label={`${REGION_LABEL[active]} settings`}
          className="absolute z-20 w-[264px] overflow-y-auto rounded-xl bg-[#181b22] text-white shadow-xl p-3"
          style={popStyle}
        >
          <div className="flex items-center justify-between mb-1">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-white/55">{REGION_LABEL[active]}</h4>
            <button type="button" onClick={() => setActive(null)} aria-label={`Close ${REGION_LABEL[active]} settings`} className="inline-flex p-1 rounded-md text-white/60 hover:text-white hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-[#7aa7f8]">
              <X size={13} />
            </button>
          </div>

          {active === 'logo' && (
            <>
              <div className="bg-white text-[#181b22] rounded-md p-2.5 mt-1">
                <ImageField label="Image" value={logo.imageUrl || ''} onChange={(v) => patchLogo({ imageUrl: v })} />
              </div>
              <TextInput label="Title" value={logo.text} onChange={(v) => patchLogo({ text: v })} placeholder="Site name" />
              <TextInput label="Subtitle" value={logo.subtitle} onChange={(v) => patchLogo({ subtitle: v })} placeholder="Your City, USA" />
              <p className="text-[10px] text-white/40 mt-1">Or click the title on the bar to edit it in place.</p>
            </>
          )}

          {active === 'cta' && (
            <>
              <TextInput label="Text" value={cta.text} onChange={(v) => patchCta({ text: v })} placeholder="Plan a visit" />
              <TextInput label="Link" value={cta.href} onChange={(v) => patchCta({ href: v })} placeholder="/visit" />
            </>
          )}

          {(colorRows[active] || []).map(([label, value, onChange2, fallback]) => (
            <PopRow key={label} label={label} value={value || ''} onChange={onChange2} fallback={fallback} />
          ))}
        </div>
      )}
    </div>
  );
}
