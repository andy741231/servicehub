/**
 * HeaderEditor — the header canvas: one faded "Edit" button on the bar
 * (Squarespace-style), everything else is plain preview.
 *
 * Direct clicking on the header does nothing — no click-to-type, no hover
 * outlines or chips (the dashed outline collided visually with the page
 * editor's "editing" state). The single affordance is an "Edit" button
 * pinned to the bar, dimmed until hovered. Clicking it opens a dark
 * anchored panel holding every header setting in compact sections:
 *
 *   Logo        image upload / library / URL, title, subtitle
 *   Menu        link text · background · active · hover colors
 *   Dropdown    item text · panel background · active · hover colors
 *   Button      CTA label, link URL, text and background color
 *   Header bar  bar background + text/link tint
 *
 * The panel renders in the admin document beside the canvas (Squarespace's
 * own side-panel model) — nothing can be clipped by the iframe edge, and
 * the ColorPicker measures the admin viewport natively. Colors are stored
 * on the nav block's `content.menu` / `content.dropdown` / `content.cta`
 * and render through --hf-* CSS vars (index.css .hf-nav), so the public
 * site and this canvas share one render path — empty values fall back to
 * the theme look exactly. Menu links come from pages and stay read-only.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pencil, X } from 'lucide-react';
import { ChromeDataContext, NavBlock } from '../../site/ChromeBlocks.jsx';
import { resolveSiteTokens, siteThemeStyle, useSiteFonts, normalizeHex } from '../../site/siteTheme';
import CanvasFrame from './editor/CanvasFrame.jsx';
import { ImageField } from './editor/BlockSettingsPanel.jsx';
import { makeDefaultBlockContent, createBlock } from './editor/editorUtils.js';
import { seedHeader } from './chromeSections.js';
import ColorPicker from '../../components/ColorPicker.jsx';
import useSiteColorPresets from './useSiteColorPresets.js';

// The Edit button lives inside the canvas — site themes can't be trusted
// to style it, so it carries its own rules.
const HFE_CSS = `
  .hfe-edit {
    position: fixed; z-index: 9990; top: 6px; right: 10px;
    display: inline-flex; align-items: center; gap: 5px;
    background: #181b22; color: #fff; font: 600 11px/1 system-ui, sans-serif;
    padding: 6px 10px; border: 0; border-radius: 6px; cursor: pointer;
    opacity: .45; transition: opacity .15s; box-shadow: 0 2px 8px rgba(0,0,0,.3);
  }
  .public-site:hover .hfe-edit, .hfe-edit.on, .hfe-edit:focus-visible { opacity: 1; }
  .hfe-edit:focus-visible { outline: 2px solid #7aa7f8; outline-offset: 1px; }
`;

const hexCls = 'w-[78px] px-1.5 py-[3px] rounded-md bg-white/10 border border-white/15 text-white text-[11px] font-mono focus:outline-none focus:ring-2 focus:ring-[#7aa7f8]';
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

function PanelSection({ title, children }) {
  return (
    <div className="mt-2.5 first:mt-1">
      <h5 className="text-[10px] font-semibold uppercase tracking-wider text-white/45 mb-1">{title}</h5>
      {children}
    </div>
  );
}

export default function HeaderEditor({ header, onChange, pageData, breakpoint = 'desktop', styles, onStyleChange }) {
  const [canvasDoc, setCanvasDoc] = useState(null);
  const [open, setOpen] = useState(false); // the Edit panel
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

  // Preview only: a nav-link click must never load the real site inside the
  // canvas (same guard ChromeEditor uses).
  useEffect(() => {
    if (!canvasDoc) return undefined;
    const stopNav = (e) => { if (e.target?.closest?.('a[href]')) e.preventDefault(); };
    canvasDoc.addEventListener('click', stopNav, true);
    return () => canvasDoc.removeEventListener('click', stopNav, true);
  }, [canvasDoc]);

  // Panel dismissal: Escape anywhere (admin doc or focused canvas), or a
  // mousedown outside the panel. Clicks inside the canvas never reach the
  // admin document, so they can't accidentally close it; the color popover
  // (role="dialog") counts as inside.
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (!e.target?.closest?.('[data-hfe-panel], [role="dialog"]')) setOpen(false);
    };
    // While a color popover is open, let it consume the first Escape.
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (document.querySelector('[role="dialog"][aria-label="Color picker"]')) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey);
    canvasDoc?.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      canvasDoc?.removeEventListener('keydown', onKey);
    };
  }, [canvasDoc, open]);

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

  // Anchor the panel just under the canvas' right edge, beside the Edit
  // button — reads live rects so it follows the iframe on every breakpoint.
  // maxHeight is capped to the space below the anchor so it never runs off
  // the bottom of the viewport (it scrolls internally beyond that).
  const iframeEl = wrapRef.current?.querySelector('iframe');
  const wrapRect = wrapRef.current?.getBoundingClientRect();
  const iframeRect = iframeEl?.getBoundingClientRect();
  const popStyle = iframeRect && wrapRect ? {
    top: Math.max(4, iframeRect.bottom - wrapRect.top + 8),
    right: Math.max(8, wrapRect.right - iframeRect.right + 10),
    maxHeight: Math.max(240, window.innerHeight - iframeRect.bottom - 24),
  } : { top: 90, right: 10 };

  return (
    <div ref={wrapRef} className="relative">
      <CanvasFrame
        width={isMobile ? 375 : breakpoint === 'tablet' ? 768 : '100%'}
        minHeight="110px"
        onDocument={setCanvasDoc}
        title="Header preview"
        className={isMobile || breakpoint === 'tablet' ? 'rounded-xl shadow-dropdown bg-surface' : 'bg-surface'}
      >
        <ChromeDataContext.Provider value={{ nav: pageData.nav || [], title: pageData.title || '', currentPath: '/' }}>
          <div className="public-site bg-surface text-text-base" style={siteThemeStyle(siteTokens)}>
            <style>{HFE_CSS}</style>
            <header className={`relative ${hasBg ? '' : 'bg-surface/80 backdrop-blur-sm border-b border-border-soft/60'}`} style={chromeStyle}>
              <NavBlock c={navContent} />
            </header>

            {/* The single entry point — faded until the canvas is hovered */}
            <button
              type="button"
              className={`hfe-edit${open ? ' on' : ''}`}
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-label="Edit header"
            >
              <Pencil size={11} aria-hidden="true" /> Edit
            </button>
          </div>
        </ChromeDataContext.Provider>
      </CanvasFrame>

      {/* Settings panel — in the admin document so nothing can clip it.
          Anchored to the canvas' right edge, under the header bar. */}
      {open && (
        <div
          data-hfe-panel
          role="dialog"
          aria-label="Header settings"
          className="absolute z-20 w-[280px] overflow-y-auto rounded-xl bg-[#181b22] text-white shadow-xl p-3"
          style={popStyle}
        >
          <div className="flex items-center justify-between mb-1">
            <h4 className="text-xs font-semibold">Header</h4>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close header settings" className="inline-flex p-1 rounded-md text-white/60 hover:text-white hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-[#7aa7f8]">
              <X size={13} />
            </button>
          </div>

          <PanelSection title="Logo">
            <div className="bg-white text-[#181b22] rounded-md p-2.5 mt-1">
              <ImageField label="Image" value={logo.imageUrl || ''} onChange={(v) => patchLogo({ imageUrl: v })} />
            </div>
            <TextInput label="Title" value={logo.text} onChange={(v) => patchLogo({ text: v })} placeholder="Site name" />
            <TextInput label="Subtitle" value={logo.subtitle} onChange={(v) => patchLogo({ subtitle: v })} placeholder="Your City, USA" />
          </PanelSection>

          <PanelSection title="Menu">
            <PopRow label="Text" value={menu.text} onChange={(v) => patchMenu({ text: v })} fallback={fb.menuText} />
            <PopRow label="Background" value={menu.background} onChange={(v) => patchMenu({ background: v })} fallback={fb.menuBg} />
            <PopRow label="Active" value={menu.active} onChange={(v) => patchMenu({ active: v })} fallback={fb.menuState} />
            <PopRow label="Hover" value={menu.hover} onChange={(v) => patchMenu({ hover: v })} fallback={fb.menuState} />
          </PanelSection>

          <PanelSection title="Dropdown">
            <PopRow label="Text" value={dropdown.text} onChange={(v) => patchDropdown({ text: v })} fallback={fb.ddText} />
            <PopRow label="Background" value={dropdown.background} onChange={(v) => patchDropdown({ background: v })} fallback={fb.ddBg} />
            <PopRow label="Active" value={dropdown.active} onChange={(v) => patchDropdown({ active: v })} fallback={fb.ddState} />
            <PopRow label="Hover" value={dropdown.hover} onChange={(v) => patchDropdown({ hover: v })} fallback={fb.ddState} />
          </PanelSection>

          <PanelSection title="Button">
            <TextInput label="Text" value={cta.text} onChange={(v) => patchCta({ text: v })} placeholder="Plan a visit" />
            <TextInput label="Link" value={cta.href} onChange={(v) => patchCta({ href: v })} placeholder="/visit" />
            <PopRow label="Text color" value={cta.textColor} onChange={(v) => patchCta({ textColor: v })} fallback={fb.ctaText} />
            <PopRow label="Background" value={cta.backgroundColor} onChange={(v) => patchCta({ backgroundColor: v })} fallback={fb.ctaBg} />
          </PanelSection>

          {onStyleChange && (
            <PanelSection title="Header bar">
              <PopRow label="Background" value={styles?.backgroundColor} onChange={(v) => onStyleChange({ backgroundColor: v })} fallback={fb.barBg} />
              <PopRow label="Text / Links" value={styles?.textColor} onChange={(v) => onStyleChange({ textColor: v })} fallback={fb.barText} />
            </PanelSection>
          )}
        </div>
      )}
    </div>
  );
}
