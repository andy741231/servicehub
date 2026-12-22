/**
 * EditorInspector — docked right-hand panel for the current selection.
 *
 *  Block selected   → Content (what it links to or shows; left out when
 *                     everything is edited on the page) · Design · Position
 *  Section selected → tabs: Design (width · height · spacing · grid) ·
 *                     Background (colour / image / video) · Colors (theme)
 *  Nothing selected → the Page (title; the address is changed on the Pages
 *                     screen)
 *
 * Text, images and button labels are still edited directly on the canvas;
 * this panel holds everything that has no on-canvas affordance.
 *
 * Number/text/color fields keep local state and commit on blur/Enter, so a
 * value typed as "120" is one undo step (and one autosave), not three.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, Fragment } from 'react';
import { siteColorPresets, resolveSiteTokens, SECTION_THEMES, siteThemeStyle } from '../../../site/siteTheme';
import { sectionWidth, CUSTOM_WIDTH_RANGE, sectionHeight, sectionHeightPatch, SECTION_HEIGHTS, SECTION_HEIGHT_RANGE } from '../../../site/SiteSections';
import { X, ChevronRight } from 'lucide-react';
import { BlockSettingsFields, blockTypeLabel, ImageField } from './BlockSettingsPanel';
import BlockDesign from './BlockDesign';
import { ColumnPosition, FreePosition } from './BlockPosition';
import { blockTabs, openingTab } from './blockPanelRules';
import { SiteLookContext, CommitInput, ColorField, Segmented, SliderField, Group, inputCls, labelCls } from './inspectorControls';
import { isTextEntryTarget, wantsFullSection, fullBleedPatch, sectionLabel } from './editorUtils';
import { COLUMN_OPTIONS, sectionColumns, applyColumns } from './fluid/columnLayout';

// The tab used last, for the next block you pick (see openingTab).
let lastBlockTab = null;
const TAB_LABELS = { content: 'Content', design: 'Design', layout: 'Position' };

// ── Overlay (darkening over a background photo/video) ─────────────────────
// Stored as a percentage; older pages store none/light/medium/dark, which
// read as the same darkness (SiteSections.SECTION_OVERLAYS: 0/25/45/65).
const OVERLAY_ENUM = { none: 0, light: 25, medium: 45, dark: 65 };
const overlayPercent = (v) => (typeof v === 'number' ? v : (OVERLAY_ENUM[v] ?? 0));
function OverlaySlider({ value, onCommit }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => { setDraft(value); }, [value]);
  const ref = useRef(null);
  // Commit when the slider is released (native "change"), so a drag is one
  // undo step / one save — not one per pixel.
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const onChange = () => onCommit(Number(el.value));
    el.addEventListener('change', onChange);
    return () => el.removeEventListener('change', onChange);
  }, [onCommit]);
  return (
    <div>
      <span className={labelCls}>Overlay</span>
      <div className="mt-1 flex items-center gap-3">
        <input
          ref={ref}
          type="range"
          min={0}
          max={80}
          step={5}
          value={draft}
          onChange={(e) => setDraft(Number(e.target.value))}
          aria-label="Overlay darkness"
          aria-valuetext={`${draft}%`}
          className="flex-1 h-2 accent-[hsl(var(--primary))] cursor-pointer"
        />
        <div className="w-20 -mt-1">
          <CommitInput type="number" min={0} max={80} value={draft} suffix="%" ariaLabel="Overlay percent" onCommit={(v) => onCommit(v ?? 0)} />
        </div>
      </div>
      <p className="mt-1 text-xs text-subtle">Darkens the background so text stays readable.</p>
    </div>
  );
}

// ── Section ────────────────────────────────────────────────────────────────
/**
 * Section width: Full (edge to edge) · Standard (the site's standard width,
 * set in Styles) · Custom (px). Older sections' Narrow/Medium read as Custom
 * 760/1100; choosing anything here writes the new fields and drops the old one.
 */
function SectionWidthField({ cfg, standardWidth, onChange }) {
  const { mode, px } = sectionWidth(cfg);
  const pick = (v) => {
    if (v === mode && !cfg.contentWidth) return;
    onChange({ width: v, contentWidth: undefined, ...(v === 'custom' ? { customWidth: px || cfg.customWidth || standardWidth } : {}) });
  };
  const [draft, setDraft] = useState(px || standardWidth);
  useEffect(() => { setDraft(px || standardWidth); }, [px, standardWidth]);
  const slider = useRef(null);
  useEffect(() => {
    const el = slider.current;
    if (!el) return undefined;
    const commit = () => onChange({ width: 'custom', contentWidth: undefined, customWidth: Number(el.value) });
    el.addEventListener('change', commit); // on release: one undo step per drag
    return () => el.removeEventListener('change', commit);
  }, [onChange, mode]);
  return (
    <div className="space-y-2">
      <Segmented label="Width" value={mode} options={[['full', 'Full'], ['standard', 'Standard'], ['custom', 'Custom']]} onChange={pick} />
      {mode === 'custom' && (
        <div className="flex items-center gap-3">
          <input
            ref={slider}
            type="range"
            min={CUSTOM_WIDTH_RANGE.min}
            max={CUSTOM_WIDTH_RANGE.max}
            step={10}
            value={draft}
            onChange={(e) => setDraft(Number(e.target.value))}
            aria-label="Custom width"
            aria-valuetext={`${draft} pixels`}
            className="flex-1 h-2 accent-[hsl(var(--primary))] cursor-pointer"
          />
          <div className="w-24 -mt-1">
            <CommitInput type="number" min={CUSTOM_WIDTH_RANGE.min} max={CUSTOM_WIDTH_RANGE.max} value={draft} suffix="px" ariaLabel="Custom width in pixels" onCommit={(v) => onChange({ width: 'custom', contentWidth: undefined, customWidth: v ?? standardWidth })} />
          </div>
        </div>
      )}
      <p className="text-xs text-subtle">
        {mode === 'full' && 'Edge to edge — for photos, slideshows and colour bands.'}
        {mode === 'standard' && <>Lines up with the rest of the site: {standardWidth} px, set in <a className="text-primary hover:underline" href="/hub-admin/web/styles" target="_blank" rel="noreferrer">Styles</a>.</>}
        {mode === 'custom' && `Content is at most ${draft} px wide on large screens.`}
      </p>
    </div>
  );
}

/**
 * Section height: Auto · S / M / L / Screen (a share of the window) · Custom
 * (px — what dragging the section's bottom edge sets). In the phone view it
 * edits the phones' own height, which a custom height doesn't carry over to.
 *
 * `measure()` → { el, height, content }: the section as drawn on the canvas.
 */
function SectionHeightField({ cfg, isMobile, measure, onChange }) {
  const { mode, px } = sectionHeight(cfg, { mobile: isMobile });
  const [box, setBox] = useState({ height: 0, content: 0 });
  useLayoutEffect(() => {
    const m = measure?.();
    if (m && (m.height !== box.height || m.content !== box.content)) setBox({ height: m.height, content: m.content });
  });
  const custom = mode === 'custom';
  const setPx = (v) => {
    // Never below the content: the section wouldn't get smaller anyway.
    const next = Math.max(Math.round(v ?? box.height), box.content);
    const el = measure?.()?.el;
    if (el) el.style.minHeight = `${next}px`; // where the slider's preview left it
    onChange(sectionHeightPatch(next, { mobile: isMobile }));
  };
  const pick = (v) => {
    if (v === 'custom') { if (!custom) setPx(box.height); return; } // starts at the height it has
    onChange(isMobile ? { heightMobile: undefined } : { height: v === 'auto' ? undefined : v, heightPx: undefined, fillScreen: false });
  };
  const phoneOwn = !isMobile && sectionHeight(cfg, { mobile: true }).mode === 'custom' && !!cfg.heightMobile;
  const share = SECTION_HEIGHTS[mode];
  const hint = custom
    ? `At least this tall — it grows if its content needs more room.${isMobile ? ' Only on phones.' : phoneOwn ? '' : ' Phones aren’t affected: set theirs in the phone view.'}`
    : share
      ? (share === 100 ? 'At least as tall as the visitor’s screen.' : `At least ${share}% of the visitor’s screen.`)
      : 'As tall as its content. To change it, drag the section’s bottom edge.';
  return (
    <div className="space-y-2">
      <Segmented
        label={isMobile ? 'Height on phones' : 'Height'}
        value={isMobile && !custom ? 'auto' : mode}
        fit={!isMobile}
        options={isMobile ? [['auto', 'Auto'], ['custom', 'Custom']] : [['auto', 'Auto'], ['s', 'S'], ['m', 'M'], ['l', 'L'], ['screen', 'Screen'], ['custom', 'Custom']]}
        onChange={pick}
      />
      {custom && (
        <SliderField
          label="Custom height"
          value={Math.max(px, box.content)}
          min={Math.max(SECTION_HEIGHT_RANGE.min, Math.floor(box.content / 10) * 10)}
          max={1600}
          numberMax={SECTION_HEIGHT_RANGE.max}
          step={10}
          resettable={false}
          onCommit={setPx}
          target={() => measure?.()?.el}
          preview={(el, v) => { el.style.minHeight = `${v}px`; }}
        />
      )}
      <p className="text-xs text-subtle">{hint}{phoneOwn && ' Phones have their own height (phone view).'}</p>
    </div>
  );
}

/**
 * Section colour theme (Squarespace comparison P2-7): tiles showing "Aa" in
 * each theme's own colours, computed from the site's tokens.
 */
function ThemePicker({ value, tokens, onChange, overridden, onClearOverride }) {
  const st = useMemo(() => siteThemeStyle(tokens), [tokens]);
  const tile = (id, name, bg, text, accent) => {
    const on = (value || '') === id;
    return (
      <button
        key={id || 'default'}
        type="button"
        role="radio"
        aria-checked={on}
        aria-label={`${name} theme`}
        onClick={() => onChange(id || undefined)}
        className={`flex flex-col items-stretch rounded-md border text-left overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${on ? 'border-primary ring-1 ring-primary' : 'border-border hover:border-border-strong'}`}
      >
        <span className="h-10 flex items-center justify-between px-2" style={{ background: `hsl(${bg})`, color: `hsl(${text})` }}>
          <span className="text-[15px] font-bold leading-none">Aa</span>
          <span className="w-3 h-3 rounded-full" style={{ background: `hsl(${accent})` }} aria-hidden="true" />
        </span>
        <span className="px-2 py-1 text-[11px] font-medium text-text-base bg-surface">{name}</span>
      </button>
    );
  };
  return (
    <div>
      <div className="text-xs font-medium text-muted mb-1.5">Color theme</div>
      <div role="radiogroup" aria-label="Color theme" className="grid grid-cols-3 gap-1.5">
        {tile('', 'Default', st['--background'], st['--text-base'], st['--primary'])}
        {SECTION_THEMES.map((t) => tile(t.id, t.name, st[`--th-${t.id}-background`], st[`--th-${t.id}-text-base`], st[`--th-${t.id}-primary`]))}
      </div>
      {overridden && (
        <p className="mt-1.5 text-[11px] text-subtle">
          This section's own background colour covers the theme's.{' '}
          <button type="button" onClick={onClearOverride} className="font-semibold text-primary hover:underline">Use the theme's</button>
        </p>
      )}
    </div>
  );
}

// Section settings in three tabs, as Squarespace's Edit Section: Design
// (size, spacing, grid), Background (colour / image / video) and Colors (the
// section's colour theme).
const SECTION_TABS = [['design', 'Design'], ['background', 'Background'], ['colors', 'Colors']];

function SectionSettings({ section, onUpdate, standardWidth, tokens, underlineTab, header = null, isMobile = false, measure }) {
  const cfg = section.fluidConfig || {};
  const setCfg = (patch) => onUpdate({ fluidConfig: { ...cfg, ...patch } });
  const initialTab = cfg.backgroundVideo ? 'video' : cfg.backgroundImage ? 'image' : 'color';
  const [bgTab, setBgTab] = useState(initialTab);
  const [tab, setTab] = useState('design');
  useEffect(() => { setBgTab(initialTab); setTab('design'); }, [section.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const overlay = overlayPercent(cfg.backgroundOverlay);
  return (
    <div>
      <div className="flex items-stretch border-b border-border px-2" role="tablist" aria-label="Section settings">
        {SECTION_TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={underlineTab(tab === id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="p-4" role="tabpanel" aria-label={SECTION_TABS.find(([id]) => id === tab)[1]}>
      {header}
      {tab === 'colors' && (
        <div className="space-y-3">
          {tokens && (
            <ThemePicker
              value={cfg.theme}
              tokens={tokens}
              onChange={(theme) => setCfg({ theme })}
              overridden={!!cfg.theme && !!section.backgroundColor}
              onClearOverride={() => onUpdate({ backgroundColor: null })}
            />
          )}
          <p className="text-xs text-subtle">A theme sets the section's background, text, heading and button colours from the site palette. A colour picked on the Background tab overrides its background.</p>
        </div>
      )}

      {tab === 'background' && (
      <div className="space-y-3">
        <Segmented label="Background" value={bgTab} options={[['color', 'Color'], ['image', 'Image'], ['video', 'Video']]} onChange={setBgTab} />
        {bgTab === 'color' && (
          <ColorField label="Color" value={section.backgroundColor || undefined} onCommit={(v) => onUpdate({ backgroundColor: v || null })} />
        )}
        {bgTab === 'image' && (
          <>
            <ImageField label="Image" value={cfg.backgroundImage} onChange={(v) => setCfg({ backgroundImage: v })} />
            {cfg.backgroundImage && <OverlaySlider value={overlay} onCommit={(v) => setCfg({ backgroundOverlay: v })} />}
          </>
        )}
        {bgTab === 'video' && (
          <>
            <ImageField kind="video" label="Video (MP4 or WebM, plays muted on a loop)" value={cfg.backgroundVideo} onChange={(v) => setCfg({ backgroundVideo: v })} />
            <p className="text-xs text-subtle">The Image tab's photo shows while the video loads, and instead of it for people who prefer reduced motion. Keep videos short and small.</p>
            {cfg.backgroundVideo && <OverlaySlider value={overlay} onCommit={(v) => setCfg({ backgroundOverlay: v })} />}
          </>
        )}
      </div>
      )}

      {tab === 'design' && (
      <>
      <div className="pb-4 space-y-3">
        <SectionWidthField cfg={cfg} standardWidth={standardWidth} onChange={setCfg} />
        <SectionHeightField cfg={cfg} isMobile={isMobile} measure={measure} onChange={setCfg} />
        {/* Where the content sits in a section taller than it — so only then
            (Squarespace: under Fill Screen). */}
        {(sectionHeight(cfg, { mobile: isMobile }).mode !== 'auto' || (cfg.verticalAlignment || 'top') !== 'top') && (
          <Segmented
            label="Vertical alignment"
            value={cfg.verticalAlignment || 'top'}
            options={[['top', 'Top'], ['center', 'Middle'], ['bottom', 'Bottom']]}
            onChange={(v) => setCfg({ verticalAlignment: v })}
          />
        )}
        {/* Section divider (Squarespace comparison P3-19) */}
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>Bottom edge
            <select className="mt-1 w-full px-2 py-1.5 text-sm border border-border rounded-md bg-surface text-text-base" value={cfg.divider || ''} onChange={(e) => setCfg({ divider: e.target.value || undefined })}>
              <option value="">Straight</option>
              <option value="slant">Slant</option>
              <option value="curve">Curve</option>
              <option value="wave">Wave</option>
              <option value="zigzag">Zigzag</option>
            </select>
          </label>
          {cfg.divider && (
            <label className={labelCls}>Edge height (px)
              <CommitInput type="number" min={16} max={240} value={cfg.dividerHeight ?? 60} onCommit={(v) => setCfg({ dividerHeight: v ?? 60 })} />
            </label>
          )}
        </div>
        {(() => {
          // A Parallax hero / Slideshow alone in a section that still has a
          // width cap or padding (e.g. made before Full width existed): offer
          // to make it run edge to edge in one step.
          const only = (section.blocks || []).length === 1 ? section.blocks[0] : null;
          if (!only || !wantsFullSection(only.type)) return null;
          const edgeToEdge = sectionWidth(cfg).mode === 'full'
            && !section.paddingTop && !section.paddingBottom && !section.paddingLeft && !section.paddingRight;
          if (edgeToEdge) return null;
          return (
            <div className="rounded-md border border-border bg-surface-raised px-3 py-2.5 text-xs text-text-base space-y-2">
              <p>This {blockTypeLabel(only.type)} is made to run edge to edge, but the section has a width limit or padding around it.</p>
              <button type="button" onClick={() => onUpdate(fullBleedPatch(section))} className="inline-flex items-center h-8 px-3 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary-hover">
                Make edge-to-edge
              </button>
            </div>
          );
        })()}
      </div>

      <Group title="Grid">
        <Segmented
          label="Columns"
          value={sectionColumns(section)}
          options={[[null, 'Free'], ...COLUMN_OPTIONS.map((n) => [n, String(n)])]}
          onChange={(v) => onUpdate(applyColumns(section, v))}
        />
        <p className="text-xs text-subtle">
          {sectionColumns(section)
            ? 'Blocks snap to the columns and stack inside them — no overlapping.'
            : 'Freeform: blocks stay exactly where you put them and may overlap. Pick a column count to line them up in columns.'}
        </p>
      </Group>

      <Group title="Spacing">
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>Top
            <CommitInput type="number" min={0} max={600} suffix="px" value={section.paddingTop ?? 0} onCommit={(v) => onUpdate({ paddingTop: v ?? 0 })} />
          </label>
          <label className={labelCls}>Bottom
            <CommitInput type="number" min={0} max={600} suffix="px" value={section.paddingBottom ?? 0} onCommit={(v) => onUpdate({ paddingBottom: v ?? 0 })} />
          </label>
          <label className={labelCls}>Left
            <CommitInput type="number" min={0} max={400} suffix="px" value={section.paddingLeft ?? 0} onCommit={(v) => onUpdate({ paddingLeft: v ?? 0 })} />
          </label>
          <label className={labelCls}>Right
            <CommitInput type="number" min={0} max={400} suffix="px" value={section.paddingRight ?? 0} onCommit={(v) => onUpdate({ paddingRight: v ?? 0 })} />
          </label>
        </div>
      </Group>

      <Group title="Advanced" defaultOpen={false}>
        <p className="text-xs text-subtle">Layout grid — blocks snap to these rows and gaps.</p>
        <div className="grid grid-cols-3 gap-3">
          <label className={labelCls}>Row height
            <CommitInput type="number" min={20} max={400} value={cfg.rowHeight ?? 80} onCommit={(v) => setCfg({ rowHeight: v ?? 80 })} />
          </label>
          <label className={labelCls}>Col gap
            <CommitInput type="number" min={0} max={120} value={cfg.gap?.horizontal ?? 8} onCommit={(v) => setCfg({ gap: { ...cfg.gap, horizontal: v ?? 8 } })} />
          </label>
          <label className={labelCls}>Row gap
            <CommitInput type="number" min={0} max={120} value={cfg.gap?.vertical ?? 8} onCommit={(v) => setCfg({ gap: { ...cfg.gap, vertical: v ?? 8 } })} />
          </label>
        </div>
      </Group>
      </>
      )}
      </div>
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────
// Saved straight away (page details, not page content: no undo / autosave).
// The address isn't editable here: it stays on the Pages screen, next to the
// addresses of the other pages. (No SEO description: WebPage has no column for
// it yet — adding one needs a database migration.)
function PageSettings({ page, onUpdatePageMeta, prototype = false }) {
  if (!page) return null;
  return (
    <div className="space-y-4">
      <label className={labelCls}>Page title
        <CommitInput value={page.title} placeholder="Page title" onCommit={(v) => v && onUpdatePageMeta({ title: v })} />
      </label>
      <div>
        <span className={labelCls}>Page address</span>
        <p className="mt-1 text-sm font-mono text-text-base break-all">/{page.slug === 'home' ? '' : page.slug}</p>
        {prototype ? (
          <p className="mt-1 text-xs text-subtle">Sample address in this local demo. It is not connected to Pages.</p>
        ) : (
          <p className="mt-1 text-xs text-subtle">Change it on the <a className="text-primary hover:underline" href="/hub-admin/web/pages" target="_blank" rel="noreferrer">Pages</a> screen. Links to the old address keep working.</p>
        )}
      </div>
    </div>
  );
}

/**
 * Where you are: Page › Section 2 · Welcome › Text. Each crumb selects its
 * level — the visible way up from a block to its section (it used to be
 * hidden behind Esc or the block's ⋯ menu). Section crumbs are indigo,
 * block crumbs teal, matching their chrome on the canvas.
 */
function Breadcrumb({ crumbs, onClose, pin, prototype = false }) {
  if (prototype) {
    const parents = crumbs.slice(0, -1);
    const current = crumbs[crumbs.length - 1];
    return (
      <div className="prototype-inspector-breadcrumb">
        <div className="min-w-0 flex-1">
          <nav aria-label="Selection" className="prototype-inspector-crumbs">
            {parents.length === 0 ? <span>Page settings</span> : parents.map((c, i) => (
              <Fragment key={c.key}>
                {i > 0 && <span aria-hidden="true"> / </span>}
                <button type="button" onClick={c.onSelect} title={`Select ${c.label}`}>{c.label}</button>
              </Fragment>
            ))}
          </nav>
          <h2 className="prototype-inspector-heading" style={current?.colour ? { color: current.colour } : undefined} aria-current="location" title={current?.label}>
            {current?.label}
          </h2>
        </div>
        <button type="button" onClick={onClose} className="prototype-inspector-close" aria-label="Close inspector" title="Close settings"><X className="w-4 h-4" /></button>
      </div>
    );
  }
  return (
    <div className="flex items-center justify-between gap-2 pl-3 pr-2 h-12 border-b border-border sticky top-0 bg-surface z-10">
      <nav aria-label="Selection" className="min-w-0">
        <ol className="flex items-center gap-1 text-[13px] min-w-0">
          {crumbs.map((c, i) => {
            const last = i === crumbs.length - 1;
            return (
              <li key={c.key} className={`flex items-center gap-1 min-w-0 ${last ? '' : 'shrink-0'}`}>
                {i > 0 && <ChevronRight className="w-3.5 h-3.5 text-subtle shrink-0" aria-hidden="true" />}
                {last ? (
                  <h2 className="font-semibold truncate" style={c.colour ? { color: c.colour } : undefined} aria-current="location" title={c.label}>{c.label}</h2>
                ) : (
                  <button type="button" onClick={c.onSelect} className="font-medium text-muted hover:text-text-base hover:underline truncate max-w-[130px] rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-primary" title={`Select ${c.label}`}>
                    {c.label}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
      {pin && (
        <button type="button" onClick={pin.onToggle} className="shrink-0 h-8 px-2 rounded-md text-[12px] font-semibold text-muted hover:text-text-base hover:bg-surface-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label={pin.pinned ? 'Float settings' : 'Dock settings'} title={pin.pinned ? 'Float: open settings beside what you select' : 'Dock: keep settings open on the right'}>
          {pin.pinned ? 'Float' : 'Dock'}
        </button>
      )}
      <button type="button" onClick={onClose} className="shrink-0 w-9 h-9 flex items-center justify-center rounded-md hover:bg-surface-raised text-muted" aria-label="Close inspector" title="Close (more room for the page)"><X className="w-4 h-4" /></button>
    </div>
  );
}

export default function EditorInspector({
  selection, // { kind: 'block', sIdx, bIdx, block, placement, columns, mobileAuto } | { kind: 'section', sIdx, section }
  isMobile,
  onUpdateBlockContent,
  onUpdateBlock,
  onUpdateSection,
  onClose,
  page, // { id, title, slug }
  onUpdatePageMeta,
  onPlaceInColumns,
  onLayerBlock, // (sIdx, bIdx, 'forward' | 'backward')
  siteTokens, // the site theme (tokens) — its colors are offered as presets
  onSelectSection, // (sIdx) — breadcrumb
  onSelectPage, // () — breadcrumb: clear the selection (the Page)
  onRenameSection, // (sIdx)
  measureSection, // (sIdx) → { el, height, content } on the canvas
  // Squarespace comparison P1-1: floating = inside InspectorPopover (fills
  // it); otherwise the docked column. pin = { pinned, onToggle } (Dock/Float).
  floating = false,
  pin = null,
  prototype = false,
  // sandbox = the standalone demo only (drives demo-only wording, e.g. the
  // fake page address note); prototype is the new-layout styling flag.
  sandbox = false,
}) {
  const presets = useMemo(() => siteColorPresets(siteTokens), [siteTokens]);
  const lookContext = useMemo(() => ({ presets, tokens: siteTokens }), [presets, siteTokens]);
  const blockId = selection?.kind === 'block' ? selection.block.id : null;
  // Chosen when the selection changes and kept from then on: filling in a
  // block's picture mustn't switch tabs under the pointer.
  const [opened, setOpened] = useState({ id: null, tab: null });
  if (blockId && opened.id !== blockId) setOpened({ id: blockId, tab: openingTab(selection.block, lastBlockTab) });
  const tab = opened.tab;
  const setTab = (id) => { lastBlockTab = id; setOpened({ id: blockId, tab: id }); };
  const shell = floating
    ? 'w-full h-full overflow-y-auto bg-surface'
    : prototype
      ? 'prototype-panel prototype-inspector-panel'
      : 'w-80 shrink-0 border-l border-border bg-surface sticky top-[52px] self-start h-[calc(100vh-52px)] overflow-y-auto';

  // Nothing selected → the Page (the top of the hierarchy): its settings and
  // a hint. The column stays (the canvas used to zoom in and out every time a
  // block was selected or deselected).
  if (!selection) {
    return (
      <aside className={shell} aria-label="Inspector">
        <Breadcrumb crumbs={[{ key: 'page', label: 'Page' }]} onClose={onClose} pin={pin} prototype={prototype} />
        <div className="p-4 space-y-5">
          <PageSettings page={page} onUpdatePageMeta={onUpdatePageMeta} prototype={sandbox} />
          <p className="text-xs text-subtle border-t border-border pt-4">Click a block on the page for its content, design and position. Point at a section and click Edit section for its design, background and colors.</p>
        </div>
      </aside>
    );
  }

  const secLabel = sectionLabel(selection.section, selection.sIdx);
  const crumbs = [
    { key: 'page', label: 'Page', onSelect: () => onSelectPage?.() },
    { key: 'section', label: secLabel, onSelect: () => onSelectSection?.(selection.sIdx), colour: 'hsl(var(--editor-section-text))' },
    ...(selection.kind === 'block' ? [{ key: 'block', label: blockTypeLabel(selection.block.type), colour: 'hsl(var(--editor-block-text))' }] : []),
  ];
  const underlineTab = (active) => `px-3 h-full min-h-[44px] text-[13px] font-semibold border-b-2 -mb-px focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${active ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-text-base'}`;

  return (
    <SiteLookContext.Provider value={lookContext}>
    <aside
      className={shell}
      aria-label="Inspector"
      // Esc in a text field just leaves the field (so a half-typed value isn't
      // lost to a selection change); anywhere else it walks the selection up
      // like on the canvas — the panel used to swallow it entirely.
      onKeyDown={(e) => { if (e.key === 'Escape' && isTextEntryTarget(e.target)) { e.stopPropagation(); e.target.blur(); } }}
    >
      <Breadcrumb crumbs={crumbs} onClose={onClose} pin={pin} prototype={prototype} />

      {selection.kind === 'block' ? (
        <>
          <div className="flex items-stretch border-b border-border px-2" role="tablist" aria-label="Block settings">
            {blockTabs(selection.block.type).map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={underlineTab(tab === id)}
              >
                {TAB_LABELS[id]}
              </button>
            ))}
          </div>
          <div className="p-4" role="tabpanel">
            {tab === 'content' && (
              <BlockSettingsFields
                key={blockId}
                tab="content"
                block={selection.block}
                onUpdateContent={(u) => onUpdateBlockContent(selection.sIdx, selection.bIdx, u)}
                presets={presets}
              />
            )}
            {tab === 'design' && (
              <BlockDesign
                key={blockId}
                block={selection.block}
                onUpdateContent={(u) => onUpdateBlockContent(selection.sIdx, selection.bIdx, u)}
                presets={presets}
                onStyle={(patch) => {
                  const next = { ...(selection.block.style || {}), ...patch };
                  Object.keys(next).forEach((k) => (next[k] === undefined || next[k] === '') && delete next[k]);
                  onUpdateBlock(selection.sIdx, selection.bIdx, { style: next });
                }}
              />
            )}
            {tab === 'layout' && !isMobile && sectionColumns(selection.section) && (
              <ColumnPosition section={selection.section} bIdx={selection.bIdx} onPlace={(change) => onPlaceInColumns?.(selection.sIdx, selection.bIdx, change)} />
            )}
            {tab === 'layout' && (isMobile || !sectionColumns(selection.section)) && (
              <FreePosition
                block={selection.block}
                blocks={selection.section.blocks || []}
                bIdx={selection.bIdx}
                onLayer={(action) => onLayerBlock?.(selection.sIdx, selection.bIdx, action)}
                placement={selection.placement}
                columns={selection.columns}
                mobileAuto={selection.mobileAuto}
                isMobile={isMobile}
                onPlace={(patch) => {
                  const key = isMobile ? 'fluidMobile' : 'fluid';
                  onUpdateBlock(selection.sIdx, selection.bIdx, { [key]: { ...selection.placement, ...patch } });
                }}
              />
            )}
          </div>
        </>
      ) : (
        <SectionSettings
          section={selection.section}
          onUpdate={(u) => onUpdateSection(selection.sIdx, u)}
          standardWidth={resolveSiteTokens({ tokens: siteTokens }).layout.standardWidth}
          tokens={resolveSiteTokens({ tokens: siteTokens })}
          underlineTab={underlineTab}
          isMobile={isMobile}
          measure={() => measureSection?.(selection.sIdx)}
          header={(
            <div className="flex items-center justify-between gap-2 mb-4">
              <p className="text-xs text-muted">{(selection.section.blocks || []).length} block{(selection.section.blocks || []).length === 1 ? '' : 's'}{selection.section.fluidConfig?.hidden ? ' · hidden on the site' : ''}</p>
              {onRenameSection && (
                <button type="button" onClick={() => onRenameSection(selection.sIdx)} className="text-xs font-medium text-primary hover:underline">Rename</button>
              )}
            </div>
          )}
        />
      )}
    </aside>
    </SiteLookContext.Provider>
  );
}
