/**
 * HeaderEditor — the simplified header surface.
 *
 * The header is ONE fixed structure (the `nav` chrome block): a live preview
 * of the real header bar on the canvas — no block chrome, picker, or column
 * controls — plus a focused form for the only things a header needs:
 *
 *   Logo        upload / update / remove the brand image (+ title, subtitle)
 *   Menu        nav link text · background · active · hover colors
 *   Dropdown    item text · panel background · active · hover colors
 *   Button      CTA label, link URL, text and background color
 *
 * Colors are stored on the nav block's `content.menu` / `content.dropdown` /
 * `content.cta` and render through --hf-* CSS vars (index.css .hf-nav), so the
 * public site and this preview share one render path — empty values fall back
 * to the theme look exactly.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Stamp, Menu, ChevronDown, MousePointerClick } from 'lucide-react';
import { ChromeDataContext, NavBlock } from '../../site/ChromeBlocks.jsx';
import { resolveSiteTokens, siteThemeStyle, useSiteFonts, normalizeHex } from '../../site/siteTheme';
import CanvasFrame from './editor/CanvasFrame.jsx';
import { SiteEditProvider } from './editor/siteEditBridge.jsx';
import { ImageField } from './editor/BlockSettingsPanel.jsx';
import { makeDefaultBlockContent, createBlock } from './editor/editorUtils.js';
import { seedHeader } from './chromeSections.js';
import ColorPicker from '../../components/ColorPicker.jsx';
import useSiteColorPresets from './useSiteColorPresets.js';

function ColorRow({ label, value, onChange, fallback }) {
  const presets = useSiteColorPresets();
  // A stored hsl(var(--x)) reference is the theme default too — show the
  // "default" placeholder and the resolved fallback swatch, not the raw ref.
  const shown = /var\(/.test(value || '') ? '' : value;
  return (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-sm text-text-base">{label}</span>
      <div className="flex items-center gap-2">
        <ColorPicker value={shown} onChange={onChange} label={label} allowAlpha={false} presets={presets} empty={!shown} fallback={fallback} />
        <input
          type="text"
          aria-label={`${label} color value`}
          value={shown}
          onChange={(e) => onChange(e.target.value)}
          placeholder="default"
          className="w-24 px-2 py-1 text-xs font-mono border border-border rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
        />
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      {children}
    </label>
  );
}

function Card({ icon: Icon, title, hint, children }) {
  return (
    <section className="bg-surface border border-border rounded-card">
      <div className="px-5 py-4 space-y-1">
        <div className="flex items-center gap-2 pb-1">
          <Icon className="w-3.5 h-3.5 text-subtle" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-text-base uppercase tracking-wide">{title}</h3>
        </div>
        {hint && <p className="text-[11px] text-subtle pb-1 -mt-0.5">{hint}</p>}
        {children}
      </div>
    </section>
  );
}

const inputCls = 'input-field w-full h-9 px-3 text-sm';

export default function HeaderEditor({ header, onChange, pageData, breakpoint = 'desktop', styles, onStyleChange }) {
  const [canvasDoc, setCanvasDoc] = useState(null);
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

  return (
    <div>
      <CanvasFrame
        width={isMobile ? 375 : breakpoint === 'tablet' ? 768 : '100%'}
        minHeight="110px"
        onDocument={setCanvasDoc}
        title="Header preview"
        className={isMobile || breakpoint === 'tablet' ? 'rounded-xl shadow-dropdown bg-surface' : 'bg-surface'}
      >
        <ChromeDataContext.Provider value={{ nav: pageData.nav || [], title: pageData.title || '', currentPath: '/' }}>
          {/* Same field bridge the page editor uses: logo text/subtitle, the
              logo image, and the CTA label/link become click-to-edit in place.
              Menu links come from pages, so they stay read-only. */}
          <SiteEditProvider
            content={navContent}
            onUpdateContent={patchContent}
            onEditingStart={() => {}}
            onEditingEnd={() => {}}
          >
            <div className="public-site bg-surface text-text-base" style={siteThemeStyle(siteTokens)}>
              <header className={`relative ${hasBg ? '' : 'bg-surface/80 backdrop-blur-sm border-b border-border-soft/60'}`} style={chromeStyle}>
                <NavBlock c={navContent} />
              </header>
            </div>
          </SiteEditProvider>
        </ChromeDataContext.Provider>
      </CanvasFrame>

      {/* Bar colors — tint the whole bar; element colors live in the cards
          below. Sits right under the preview it affects. */}
      {onStyleChange && (
        <div className="bg-surface border border-border rounded-card px-5 py-3 mt-3">
          <div className="flex items-baseline justify-between pb-1">
            <h3 className="text-sm font-semibold text-text-base uppercase tracking-wide">Header bar</h3>
            <span className="text-[11px] text-subtle">Tints the whole header</span>
          </div>
          <div className="grid sm:grid-cols-2 sm:gap-x-8">
            <ColorRow
              label="Background"
              value={styles?.backgroundColor || ''}
              onChange={(v) => onStyleChange({ backgroundColor: v })}
              fallback={fb.barBg}
            />
            <ColorRow
              label="Text / Links"
              value={styles?.textColor || ''}
              onChange={(v) => onStyleChange({ textColor: v })}
              fallback={fb.barText}
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 mt-3">
        {/* Logo */}
        <Card icon={Stamp} title="Logo" hint="Brand mark at the left of the bar">
          <ImageField label="Image" value={logo.imageUrl || ''} onChange={(v) => patchLogo({ imageUrl: v })} />
          <div className="space-y-2 mt-3">
            <Field label="Title">
              <input className={inputCls} value={logo.text || ''} placeholder="Site name" onChange={(e) => patchLogo({ text: e.target.value })} />
            </Field>
            <Field label="Subtitle">
              <input className={inputCls} value={logo.subtitle || ''} placeholder="Your City, USA" onChange={(e) => patchLogo({ subtitle: e.target.value })} />
            </Field>
          </div>
        </Card>

        {/* Menu links */}
        <Card icon={Menu} title="Menu" hint="Links come from your pages">
          <ColorRow label="Text" value={menu.text || ''} onChange={(v) => patchMenu({ text: v })} fallback={fb.menuText} />
          <ColorRow label="Background" value={menu.background || ''} onChange={(v) => patchMenu({ background: v })} fallback={fb.menuBg} />
          <ColorRow label="Active" value={menu.active || ''} onChange={(v) => patchMenu({ active: v })} fallback={fb.menuState} />
          <ColorRow label="Hover" value={menu.hover || ''} onChange={(v) => patchMenu({ hover: v })} fallback={fb.menuState} />
        </Card>

        {/* Dropdown */}
        <Card icon={ChevronDown} title="Dropdown" hint="Shown under menu items with children">
          <ColorRow label="Text" value={dropdown.text || ''} onChange={(v) => patchDropdown({ text: v })} fallback={fb.ddText} />
          <ColorRow label="Background" value={dropdown.background || ''} onChange={(v) => patchDropdown({ background: v })} fallback={fb.ddBg} />
          <ColorRow label="Active" value={dropdown.active || ''} onChange={(v) => patchDropdown({ active: v })} fallback={fb.ddState} />
          <ColorRow label="Hover" value={dropdown.hover || ''} onChange={(v) => patchDropdown({ hover: v })} fallback={fb.ddState} />
        </Card>

        {/* CTA button */}
        <Card icon={MousePointerClick} title="Button" hint="Optional call-to-action at the right">
          <div className="space-y-2">
            <Field label="Text">
              <input className={inputCls} value={cta.text || ''} placeholder="Plan a visit" onChange={(e) => patchCta({ text: e.target.value })} />
            </Field>
            <Field label="Link">
              <input className={inputCls} value={cta.href || ''} placeholder="/visit" onChange={(e) => patchCta({ href: e.target.value })} />
            </Field>
          </div>
          <ColorRow label="Text color" value={cta.textColor || ''} onChange={(v) => patchCta({ textColor: v })} fallback={fb.ctaText} />
          <ColorRow label="Background" value={cta.backgroundColor || ''} onChange={(v) => patchCta({ backgroundColor: v })} fallback={fb.ctaBg} />
        </Card>
      </div>
    </div>
  );
}
