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
 * The pattern (thick hover outline + anchored style popover) borrows from
 * Squarespace/Wix block editing: hover a region for its outline, click it
 * for its settings — editable text always wins the click for typing. Up to
 * three optional CTA buttons live in `content.ctas` (each with its own
 * label/link/colors); the logo's title/subtitle carry font, size and color.
 * Colors render through --hf-* CSS vars (index.css .hf-nav), so the public
 * site and this canvas share one render path — empty values fall back to
 * the theme look exactly. Menu links are managed on the Menu page, so they stay
 * read-only, and nothing on the canvas is draggable.
 *
 * Editor chrome lives in TWO layers: outlines ride on the header elements
 * themselves inside the iframe (they follow re-renders and can't clip),
 * while the style popovers render in the admin document, anchored to the
 * region rects — nothing can be cropped by the iframe edge.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { ChromeDataContext, NavBlock } from '../../site/ChromeBlocks.jsx';
import { resolveSiteTokens, siteThemeStyle, useSiteFonts, normalizeHex } from '../../site/siteTheme';
import { dropdownColors } from '../../site/dropdownColors';
import CanvasFrame from './editor/CanvasFrame.jsx';
import { SiteEditProvider } from './editor/siteEditBridge.jsx';
import { ImageField } from './editor/BlockSettingsPanel.jsx';
import { makeDefaultBlockContent, createBlock } from './editor/editorUtils.js';
import { seedHeader } from './chromeSections.js';
import ColorPicker from '../../components/ColorPicker.jsx';
import useSiteColorPresets from './useSiteColorPresets.js';
import { placePopover } from './popoverPlacement.js';

// Regions: which part of the bar a click/hover belongs to, in priority order
// (a dropdown parent and the CTA live INSIDE the nav, so they test first).
const REGION_SEL = {
  cta: '.site-edit-link',
  dropdown: '[data-menu-item]',
  menu: 'nav',
  logo: '.public-brand',
  bar: 'header',
};
const REGION_LABEL = { cta: 'Button', dropdown: 'Dropdown', menu: 'Menu', logo: 'Logo', bar: 'Header bar' };
const sameReg = (a, b) => a?.r === b?.r && a?.i === b?.i;

// Outlines live inside the canvas on the elements themselves — they can't
// clip and they follow re-renders. Everything else is admin-doc overlay.
// Nothing on the canvas drags: imgs/links are natively draggable and would
// ghost-preview, so -webkit-user-drag plus a dragstart guard shut it off.
const HFE_CSS = `
  .hfe-hl { outline: 3px dashed rgba(59,130,246,.85); outline-offset: 2px; background: rgba(59,130,246,.06); }
  .hfe-sel { outline: 3px solid rgba(59,130,246,.95); outline-offset: 2px; }
  .public-site img, .public-site a { -webkit-user-drag: none; }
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

const selCls = 'w-[88px] px-1.5 py-[3px] rounded-md bg-white/10 border border-white/15 text-white text-[11px] focus:outline-none focus:ring-2 focus:ring-[#7aa7f8]';
const numCls = 'w-[56px] px-1.5 py-[3px] rounded-md bg-white/10 border border-white/15 text-white text-[11px] font-mono focus:outline-none focus:ring-2 focus:ring-[#7aa7f8] placeholder:text-white/35';

// Font family + size pair — family stores a theme key ('' = default),
// size stores px ('' = inherit).
function FontRow({ label, font, size, onFont, onSize }) {
  return (
    <div className="flex items-center justify-between gap-2 py-1 text-[12px]">
      <span className="text-white/85">{label}</span>
      <span className="flex items-center gap-1.5">
        <select value={font || ''} onChange={(e) => onFont(e.target.value)} className={selCls} aria-label={`${label} family`}>
          <option value="">Default</option>
          <option value="heading">Heading</option>
          <option value="body">Body</option>
          <option value="serif">Serif</option>
        </select>
        <input
          type="number" min="8" max="72"
          value={size || ''} placeholder="px"
          onChange={(e) => onSize(e.target.value)}
          className={numCls}
          aria-label={`${label} size (px)`}
        />
      </span>
    </div>
  );
}

export default function HeaderEditor({ header, onChange, pageData, breakpoint = 'desktop', styles, onStyleChange }) {
  const [canvasDoc, setCanvasDoc] = useState(null);
  // Regions are { r, i } — i is which button ('cta') or which menu item with a
  // dropdown ('dropdown'), unused elsewhere.
  const [hover, setHover] = useState(null);
  const [active, setActive] = useState(null);
  // How far down the open menu panel or in-canvas dialog reaches, in canvas px
  // (0 = none open). A new object each time, so the popover is placed again.
  const [overflow, setOverflow] = useState({ bottom: 0 });
  const wrapRef = useRef(null);
  // Desktop canvas lays out at the window's width and scales down when space
  // is tight (same rule as the Web Editor / footer) — the nav keeps its
  // desktop layout instead of collapsing to the hamburger on small windows.
  const [windowWidth, setWindowWidth] = useState(() => document.documentElement.clientWidth);
  useEffect(() => {
    const onResize = () => setWindowWidth(document.documentElement.clientWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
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
      const merged = { ...(blk.content || {}), ...patch };
      if (patch.ctas) delete merged.cta; // first ctas write retires the legacy single-button field
      sec.blocks[navAt.b] = { ...blk, content: merged };
    }
    onChange({ ...header, sections: next });
  }, [header, navAt, onChange]);

  const patchLogo = useCallback((patch) => patchContent({ logo: { ...(navContent.logo || {}), ...patch } }), [patchContent, navContent.logo]);
  const patchMenu = useCallback((patch) => patchContent({ menu: { ...(navContent.menu || {}), ...patch } }), [patchContent, navContent.menu]);
  const patchDropdown = useCallback((patch) => patchContent({ dropdown: { ...(navContent.dropdown || {}), ...patch } }), [patchContent, navContent.dropdown]);
  // Up to 3 header buttons; `cta` reads the pre-multi-button shape. The
  // provider gets the normalized array so its path updates (ctas.0.text,
  // the in-canvas "+ Add" tile) write the same shape the renderer reads.
  const ctas = useMemo(() => (navContent.ctas || (navContent.cta ? [navContent.cta] : [])).slice(0, 3), [navContent]);
  const providerContent = useMemo(() => ({ ...navContent, cta: undefined, ctas }), [navContent, ctas]);

  const patchCta = useCallback((i, patch) => {
    const next = ctas.slice();
    next[i] = { ...(next[i] || {}), ...patch };
    patchContent({ ctas: next });
  }, [ctas, patchContent]);
  const removeCta = useCallback((i) => {
    patchContent({ ctas: ctas.filter((_, j) => j !== i) });
    setActive(null);
  }, [ctas, patchContent]);

  const elFor = useCallback((reg) => {
    if (!canvasDoc || !reg) return null;
    if (reg.r === 'cta' || reg.r === 'dropdown') return canvasDoc.querySelectorAll(REGION_SEL[reg.r])[reg.i] || null;
    return canvasDoc.querySelector(REGION_SEL[reg.r]);
  }, [canvasDoc]);

  const regionFor = useCallback((t) => {
    if (!t || t.nodeType !== 1 || !canvasDoc) return null;
    // Editor UI inside the canvas (the link-URL dialog, its icon button,
    // the "+ Add" tile, in-canvas popovers) isn't part of the header.
    if (t.closest('[role="dialog"], .site-edit-link-btn, .site-editor-chrome')) return 'overlay';
    const link = t.closest('.site-edit-link');
    if (link) {
      const links = Array.from(canvasDoc.querySelectorAll('.site-edit-link'));
      return { r: 'cta', i: Math.max(0, links.indexOf(link)) };
    }
    const item = t.closest(REGION_SEL.dropdown);
    if (item) return { r: 'dropdown', i: Array.from(canvasDoc.querySelectorAll(REGION_SEL.dropdown)).indexOf(item) };
    if (t.closest('nav')) return { r: 'menu' };
    if (t.closest('.public-brand')) return { r: 'logo' };
    if (t.closest('header')) return { r: 'bar' };
    return null;
  }, [canvasDoc]);

  // Preview only: a nav-link click must never load the real site inside the
  // canvas (same guard ChromeEditor uses). React onClick still fires, so
  // region selection is unaffected.
  useEffect(() => {
    if (!canvasDoc) return undefined;
    const stopNav = (e) => { if (e.target?.closest?.('a[href]')) e.preventDefault(); };
    canvasDoc.addEventListener('click', stopNav, true);
    return () => canvasDoc.removeEventListener('click', stopNav, true);
  }, [canvasDoc]);

  // Nothing on the canvas drags — imgs and links are natively draggable and
  // would ghost-preview (and could drop a navigable URL into the preview).
  useEffect(() => {
    if (!canvasDoc) return undefined;
    const noDrag = (e) => e.preventDefault();
    canvasDoc.addEventListener('dragstart', noDrag, true);
    return () => canvasDoc.removeEventListener('dragstart', noDrag, true);
  }, [canvasDoc]);

  // An in-canvas dialog (the CTA link-URL popover) and the menu panels render
  // inside the iframe — grow the canvas to fit whichever is open.
  useEffect(() => {
    if (!canvasDoc) return undefined;
    const check = () => {
      const open = [...canvasDoc.querySelectorAll('[role="dialog"], [data-menu-open] .hf-dd-panel')];
      setOverflow({ bottom: Math.max(0, ...open.map((el) => Math.ceil(el.getBoundingClientRect().bottom))) });
    };
    const mo = new MutationObserver(check);
    mo.observe(canvasDoc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-menu-open'] });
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
      if (r !== 'overlay') setHover((prev) => (sameReg(prev, r) ? prev : r));
    };
    const onClick = (e) => {
      const r = regionFor(e.target);
      if (r === 'overlay') return;
      // Editable text and the logo image keep their own click behavior
      // (typing / image menu) — they never open a style popover.
      if (e.target.closest?.('[contenteditable], img[role="button"]')) { setActive(null); return; }
      setActive(r);
    };
    // Keyboard parity: focusing a nav control opens the same popover hover
    // would (Tab can't reach the canvas without a mouse).
    const onFocus = (e) => {
      const r = regionFor(e.target);
      if (r === 'overlay') return;
      if (e.target.closest?.('[contenteditable], img[role="button"]')) return;
      if (r && r.r !== 'bar') {
        setHover(r);
        setActive(r);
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
    const el = elFor(hover);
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
  const barUserText = styles?.textColor && !styles.textColor.includes('var(') && (typeof CSS === 'undefined' || CSS.supports('color', styles.textColor))
    ? styles.textColor
    : null;
  if (barUserText) chromeStyle['--hf-bar-text'] = barUserText;
  const logo = navContent.logo || {};
  const menu = navContent.menu || {};
  const dropdown = navContent.dropdown || {};
  const ctaAt = active?.r === 'cta' ? ctas[active.i] || {} : {};

  // Resolved "default" color per row — the same fallbacks index.css uses for
  // the unset --hf-* vars (theme tokens on .public-site). --surface and
  // --primary-foreground are the fixed '#fffefa' siteThemeStyle emits.
  const fb = useMemo(() => {
    const c = siteTokens.colors;
    const surface = '#fffefa';
    const dd = dropdownColors(dropdown);
    return {
      menuText: (barUserText ? normalizeHex(barUserText) || barUserText : null) || normalizeHex(c.muted),
      menuBg: normalizeHex(styles?.backgroundColor) || surface,
      menuState: normalizeHex(c.text),
      ddText: dd.text || normalizeHex(c.muted),
      ddBg: surface,
      ddState: dd.state || normalizeHex(c.primary),
      ctaText: '#fffefa',
      ctaBg: normalizeHex(c.primary),
      barBg: surface,
      barText: normalizeHex(c.text),
    };
  }, [siteTokens, styles?.backgroundColor, barUserText, dropdown]);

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
    bar: onStyleChange ? [
      ['Background', styles?.backgroundColor, (v) => onStyleChange({ backgroundColor: v }), fb.barBg],
      ['Text / Links', styles?.textColor, (v) => onStyleChange({ textColor: v }), fb.barText],
    ] : [],
  }), [menu, dropdown, styles, onStyleChange, patchMenu, patchDropdown, fb]);

  // ── Overlay geometry ─────────────────────────────────────────────────────
  // Element rects are iframe-viewport coords; convert to offsets inside
  // wrapRef so chips/popovers can render in the admin document (no clipping).
  // When the canvas is scaled down (layoutWidth), internal coordinates are
  // unscaled layout px — multiply by the canvas scale to land where the
  // element is actually painted.
  const wrapRect = wrapRef.current?.getBoundingClientRect();
  const iframeEl = wrapRef.current?.querySelector('iframe');
  const iframeRect = iframeEl?.getBoundingClientRect();
  const canvasScale = parseFloat(iframeEl?.dataset.canvasScale || '1') || 1;
  const off = iframeRect && wrapRect
    ? { top: iframeRect.top - wrapRect.top, left: iframeRect.left - wrapRect.left }
    : null;

  const paintedRect = (el) => {
    const r = el?.getBoundingClientRect();
    return r && Object.fromEntries(['top', 'bottom', 'left', 'right', 'width', 'height'].map((k) => [k, r[k] * canvasScale]));
  };
  const activeEl = active ? elFor(active) : null;
  const activeRect = paintedRect(activeEl);
  const panelRect = active?.r === 'dropdown' ? paintedRect(activeEl?.querySelector('[data-menu-open] .hf-dd-panel')) : null;
  // Zero-size rect = hidden region (e.g. the nav under the mobile hamburger)
  // — no popover.
  const activeVisible = !!(off && activeRect && activeRect.width > 0 && activeRect.height > 0);
  const popTitle = active ? `${REGION_LABEL[active.r]}${active.r === 'cta' && ctas.length > 1 ? ` ${active.i + 1}` : ''}` : '';

  const POP_W = 264;
  const popStyle = activeVisible && wrapRect ? (() => {
    const inWrap = (r) => r && { top: off.top + r.top, bottom: off.top + r.bottom, left: off.left + r.left, right: off.left + r.right };
    const { top, left } = placePopover(inWrap(activeRect), inWrap(panelRect), { width: POP_W, room: wrapRect.width });
    const viewportTop = wrapRect.top + top;
    return {
      top,
      left,
      maxHeight: Math.max(220, window.innerHeight - viewportTop - 16),
    };
  })() : null;

  return (
    <div ref={wrapRef} className="relative">
      <CanvasFrame
        width={isMobile ? 375 : breakpoint === 'tablet' ? 768 : '100%'}
        layoutWidth={isMobile || breakpoint === 'tablet' ? undefined : windowWidth}
        // Only grows while a dialog or menu panel is open inside the canvas —
        // admin-doc popovers need no extra room.
        minHeight={overflow.bottom ? `${Math.max(360, Math.ceil((overflow.bottom + 24) * canvasScale))}px` : '110px'}
        onDocument={setCanvasDoc}
        title="Header preview"
        className={isMobile || breakpoint === 'tablet' ? 'rounded-xl shadow-dropdown bg-surface' : 'bg-surface'}
      >
        <ChromeDataContext.Provider value={{ nav: pageData.nav || [], title: pageData.title || '', currentPath: '/', navSettings: pageData.navSettings }}>
          {/* Same field bridge the page editor uses: logo text/subtitle, the
              logo image, and the CTA label/link become click-to-edit in place. */}
          <SiteEditProvider
            content={providerContent}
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

      {/* Anchored style popover for the active region — admin document. */}
      {active && activeVisible && popStyle && (
        <div
          data-hfe-overlay
          role="dialog"
          aria-label={`${popTitle} settings`}
          className="absolute z-20 w-[264px] overflow-y-auto rounded-xl bg-[#181b22] text-white shadow-xl p-3"
          style={popStyle}
        >
          <div className="flex items-center justify-between mb-1">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-white/55">{popTitle}</h4>
            <button type="button" onClick={() => setActive(null)} aria-label={`Close ${popTitle} settings`} className="inline-flex p-1 rounded-md text-white/60 hover:text-white hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-[#7aa7f8]">
              <X size={13} />
            </button>
          </div>

          {active.r === 'logo' && (
            <>
              <div className="bg-white text-[#181b22] rounded-md p-2.5 mt-1">
                <ImageField label="Image" value={logo.imageUrl || ''} onChange={(v) => patchLogo({ imageUrl: v })} />
              </div>
              <TextInput label="Title" value={logo.text} onChange={(v) => patchLogo({ text: v })} placeholder="Site name" />
              <FontRow label="Title font" font={logo.titleFont} size={logo.titleSize} onFont={(v) => patchLogo({ titleFont: v })} onSize={(v) => patchLogo({ titleSize: v })} />
              <PopRow label="Title color" value={logo.titleColor || ''} onChange={(v) => patchLogo({ titleColor: v })} fallback={fb.barText} />
              <label className="flex items-center gap-2 py-1.5 text-[12px] text-white/85 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={logo.subtitleOn !== false}
                  onChange={(e) => patchLogo({ subtitleOn: e.target.checked })}
                  className="accent-[#7aa7f8]"
                />
                Show subtitle
              </label>
              {logo.subtitleOn !== false && (
                <>
                  <TextInput label="Subtitle" value={logo.subtitle} onChange={(v) => patchLogo({ subtitle: v })} placeholder="Your City, USA" />
                  <FontRow label="Subtitle font" font={logo.subtitleFont} size={logo.subtitleSize} onFont={(v) => patchLogo({ subtitleFont: v })} onSize={(v) => patchLogo({ subtitleSize: v })} />
                  <PopRow label="Subtitle color" value={logo.subtitleColor || ''} onChange={(v) => patchLogo({ subtitleColor: v })} fallback={fb.menuText} />
                </>
              )}
              <p className="text-[10px] text-white/40 mt-1">Or click the title on the bar to edit it in place.</p>
            </>
          )}

          {active.r === 'cta' && (
            <>
              <TextInput label="Text" value={ctaAt.text} onChange={(v) => patchCta(active.i, { text: v })} placeholder="Plan a visit" />
              <TextInput label="Link" value={ctaAt.href} onChange={(v) => patchCta(active.i, { href: v })} placeholder="/visit" />
              <PopRow label="Text color" value={ctaAt.textColor || ''} onChange={(v) => patchCta(active.i, { textColor: v })} fallback={fb.ctaText} />
              <PopRow label="Background" value={ctaAt.backgroundColor || ''} onChange={(v) => patchCta(active.i, { backgroundColor: v })} fallback={fb.ctaBg} />
              <button
                type="button"
                onClick={() => removeCta(active.i)}
                className="mt-2 w-full rounded-md border border-white/15 bg-white/5 px-2 py-1.5 text-[11px] font-medium text-red-300 hover:bg-red-500/15 hover:border-red-400/40 focus:outline-none focus:ring-2 focus:ring-[#7aa7f8]"
              >
                Remove button
              </button>
            </>
          )}

          {(colorRows[active.r] || []).map(([label, value, onChange2, fallback]) => (
            <PopRow key={label} label={label} value={value || ''} onChange={onChange2} fallback={fallback} />
          ))}
        </div>
      )}
    </div>
  );
}
