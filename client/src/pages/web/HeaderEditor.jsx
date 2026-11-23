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
 * Colors are stored on the nav block's `content.menu` / `content.dropdown` /
 * `content.cta` and render through --hf-* CSS vars (index.css .hf-nav), so
 * the public site and this canvas share one render path — empty values fall
 * back to the theme look exactly. Menu links come from pages and stay
 * read-only. The ImageField sits on a light "well" so its admin styling
 * reads correctly inside the dark panel.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, X } from 'lucide-react';
import { ChromeDataContext, NavBlock } from '../../site/ChromeBlocks.jsx';
import { resolveSiteTokens, siteThemeStyle, useSiteFonts, normalizeHex } from '../../site/siteTheme';
import CanvasFrame from './editor/CanvasFrame.jsx';
import { ImageField } from './editor/BlockSettingsPanel.jsx';
import { makeDefaultBlockContent, createBlock } from './editor/editorUtils.js';
import { seedHeader } from './chromeSections.js';
import ColorPicker from '../../components/ColorPicker.jsx';
import useSiteColorPresets from './useSiteColorPresets.js';

// Editor chrome inside the canvas — site themes can't be trusted to style
// it, so everything carries its own .hfe-* rules.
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
  .hfe-pop {
    position: fixed; z-index: 9991; width: 264px; max-height: 70vh; overflow-y: auto;
    background: #181b22; color: #fff; border-radius: 10px;
    box-shadow: 0 8px 30px rgba(0,0,0,.35); padding: 10px 12px;
  }
  .hfe-pop > header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 2px; }
  .hfe-pop h4 { margin: 0; font: 600 12px/1.4 system-ui, sans-serif; }
  .hfe-x { display: inline-flex; padding: 3px; border: 0; border-radius: 5px;
    background: transparent; color: rgba(255,255,255,.6); cursor: pointer; }
  .hfe-x:hover, .hfe-x:focus-visible { color: #fff; background: rgba(255,255,255,.12); outline: none; }
  .hfe-sec { margin-top: 10px; }
  .hfe-sec > h5 { margin: 0 0 3px; font: 600 10px/1.4 system-ui, sans-serif;
    text-transform: uppercase; letter-spacing: .06em; color: rgba(255,255,255,.45); }
  .hfe-lbl { display: block; font: 500 11px/1.4 system-ui, sans-serif;
    color: rgba(255,255,255,.65); margin: 5px 0 2px; }
  .hfe-input {
    width: 100%; padding: 5px 7px; box-sizing: border-box;
    background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.15);
    color: #fff; border-radius: 5px; font: 12px/1.4 system-ui, sans-serif;
  }
  .hfe-input:focus { outline: 2px solid #7aa7f8; border-color: transparent; }
  .hfe-input::placeholder { color: rgba(255,255,255,.35); }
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
  /* The ImageField ships light admin styling — give it a light well so its
     labels/buttons stay readable inside the dark panel. */
  .hfe-well { background: #fff; color: #181b22; border-radius: 7px; padding: 9px; margin-top: 5px; }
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

function TextInput({ label, value, onChange, placeholder }) {
  return (
    <>
      <span className="hfe-lbl">{label}</span>
      <input
        type="text"
        className="hfe-input"
        aria-label={label}
        value={value || ''}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </>
  );
}

export default function HeaderEditor({ header, onChange, pageData, breakpoint = 'desktop', styles, onStyleChange }) {
  const [canvasDoc, setCanvasDoc] = useState(null);
  const [open, setOpen] = useState(false); // the Edit panel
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

  // Panel dismissal: clicks outside the panel/Edit button, or Escape. The
  // color popover portals to the iframe body (role="dialog") — count it as
  // inside or it would close the panel mid-pick.
  useEffect(() => {
    if (!canvasDoc || !open) return undefined;
    const doc = canvasDoc;
    const onDown = (e) => {
      if (!e.target?.closest?.('[data-hfe-overlay], [role="dialog"]')) setOpen(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    doc.addEventListener('mousedown', onDown, true);
    doc.addEventListener('keydown', onKey);
    return () => {
      doc.removeEventListener('mousedown', onDown);
      doc.removeEventListener('keydown', onKey);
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

  // Panel anchored under the Edit button (top-right of the bar), clamped to
  // the canvas viewport. The canvas grows while open so nothing clips.
  const view = canvasDoc?.defaultView;
  const POP_W = 264;
  const popStyle = open && view ? {
    top: Math.min((canvasDoc.querySelector('header')?.getBoundingClientRect().bottom ?? 40) + 8, view.innerHeight - 420),
    left: Math.max(8, view.innerWidth - POP_W - 10),
  } : null;

  return (
    <div>
      <CanvasFrame
        width={isMobile ? 375 : breakpoint === 'tablet' ? 768 : '100%'}
        minHeight={open ? '480px' : '110px'}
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
              data-hfe-overlay
              className={`hfe-edit${open ? ' on' : ''}`}
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-label="Edit header"
            >
              <Pencil size={11} aria-hidden="true" /> Edit
            </button>

            {open && popStyle && (
              <div data-hfe-overlay className="hfe-pop" role="dialog" aria-label="Header settings" style={popStyle}>
                <header>
                  <h4>Header</h4>
                  <button type="button" className="hfe-x" onClick={() => setOpen(false)} aria-label="Close header settings"><X size={13} /></button>
                </header>

                <div className="hfe-sec">
                  <h5>Logo</h5>
                  <div className="hfe-well">
                    <ImageField label="Image" value={logo.imageUrl || ''} onChange={(v) => patchLogo({ imageUrl: v })} />
                  </div>
                  <TextInput label="Title" value={logo.text} onChange={(v) => patchLogo({ text: v })} placeholder="Site name" />
                  <TextInput label="Subtitle" value={logo.subtitle} onChange={(v) => patchLogo({ subtitle: v })} placeholder="Your City, USA" />
                </div>

                <div className="hfe-sec">
                  <h5>Menu</h5>
                  <PopRow label="Text" value={menu.text} onChange={(v) => patchMenu({ text: v })} fallback={fb.menuText} />
                  <PopRow label="Background" value={menu.background} onChange={(v) => patchMenu({ background: v })} fallback={fb.menuBg} />
                  <PopRow label="Active" value={menu.active} onChange={(v) => patchMenu({ active: v })} fallback={fb.menuState} />
                  <PopRow label="Hover" value={menu.hover} onChange={(v) => patchMenu({ hover: v })} fallback={fb.menuState} />
                </div>

                <div className="hfe-sec">
                  <h5>Dropdown</h5>
                  <PopRow label="Text" value={dropdown.text} onChange={(v) => patchDropdown({ text: v })} fallback={fb.ddText} />
                  <PopRow label="Background" value={dropdown.background} onChange={(v) => patchDropdown({ background: v })} fallback={fb.ddBg} />
                  <PopRow label="Active" value={dropdown.active} onChange={(v) => patchDropdown({ active: v })} fallback={fb.ddState} />
                  <PopRow label="Hover" value={dropdown.hover} onChange={(v) => patchDropdown({ hover: v })} fallback={fb.ddState} />
                </div>

                <div className="hfe-sec">
                  <h5>Button</h5>
                  <TextInput label="Text" value={cta.text} onChange={(v) => patchCta({ text: v })} placeholder="Plan a visit" />
                  <TextInput label="Link" value={cta.href} onChange={(v) => patchCta({ href: v })} placeholder="/visit" />
                  <PopRow label="Text color" value={cta.textColor} onChange={(v) => patchCta({ textColor: v })} fallback={fb.ctaText} />
                  <PopRow label="Background" value={cta.backgroundColor} onChange={(v) => patchCta({ backgroundColor: v })} fallback={fb.ctaBg} />
                </div>

                {onStyleChange && (
                  <div className="hfe-sec">
                    <h5>Header bar</h5>
                    <PopRow label="Background" value={styles?.backgroundColor} onChange={(v) => onStyleChange({ backgroundColor: v })} fallback={fb.barBg} />
                    <PopRow label="Text / Links" value={styles?.textColor} onChange={(v) => onStyleChange({ textColor: v })} fallback={fb.barText} />
                  </div>
                )}
              </div>
            )}
          </div>
        </ChromeDataContext.Provider>
      </CanvasFrame>
    </div>
  );
}
