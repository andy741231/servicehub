/**
 * EditorInspector — the Settings panel, for what is selected:
 *
 *  a block   → Content (what it links to or shows; left out when everything is
 *              edited on the page) · Design · Position
 *  a section → width · height · bottom edge · columns · spacing. Not its
 *              background: that has its own button on the section
 *              (BackgroundPopover).
 *  nothing   → the Page (title; the address is changed on the Pages screen)
 *
 * With the header and footer of the site (no `page`) it is for the footer: its
 * blocks, and its own width, columns and spacing. The header has everything on
 * the page (HeaderOnPage).
 *
 * Text, images and button labels are still edited directly on the canvas;
 * this panel holds everything that has no on-canvas affordance.
 *
 * Number/text/color fields keep local state and commit on blur/Enter, so a
 * value typed as "120" is one undo step (and one autosave), not three.
 */
import { useLayoutEffect, useMemo, useState, Fragment } from 'react';
import { siteColorPresets, resolveSiteTokens } from '../../../site/siteTheme';
import { sectionWidth, CUSTOM_WIDTH_RANGE, sectionHeight, sectionHeightPatch, SECTION_HEIGHTS, SECTION_HEIGHT_RANGE } from '../../../site/SiteSections';
import { AlignVerticalJustifyCenter, AlignVerticalJustifyEnd, AlignVerticalJustifyStart, X, ChevronRight, EyeOff, FileText, Move, Palette, PencilLine, Rows3 } from 'lucide-react';
import HeaderFooterIcon from '../HeaderFooterIcon';
import { BlockSettingsFields } from './BlockSettingsPanel';
import BlockDesign from './BlockDesign';
import { BlockGlyph } from './blockGlyphs';
import BlockPosition from './BlockPosition';
import { blockTabs, openingTab } from './blockPanelRules';
import { SiteLookContext, ChoiceField, CommitInput, Segmented, SliderField, StylesLink, Group, labelCls } from './inspectorControls';
import { blockTypeLabel, isTextEntryTarget, wantsFullSection, fullBleedPatch, sectionLabel } from './editorUtils';
import { COLUMN_OPTIONS, sectionColumns, applyColumns } from './fluid/columnLayout';

// The tab used last, for the next block you pick (see openingTab).
let lastBlockTab = null;
const BLOCK_TABS = { content: ['Content', PencilLine], design: ['Design', Palette], layout: ['Position', Move] };

/** The tabs of the panel: [id, name, Icon]. */
function Tabs({ label, tabs, value, onChange }) {
  return (
    <div className="flex shrink-0 border-b border-border px-2" role="tablist" aria-label={label}>
      {tabs.map(([id, name, Icon]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={value === id}
          onClick={() => onChange(id)}
          className={`-mb-px flex min-h-[44px] flex-1 items-center justify-center gap-1.5 border-b-2 px-1.5 text-[13px] font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${value === id ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-text-base'}`}
        >
          <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {name}
        </button>
      ))}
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
  return (
    <div className="space-y-2">
      <Segmented label="Width" value={mode} options={[['full', 'Full'], ['standard', 'Standard'], ['custom', 'Custom']]} onChange={pick} />
      {mode === 'custom' && (
        <SliderField
          label="Custom width"
          value={px || standardWidth}
          min={CUSTOM_WIDTH_RANGE.min}
          max={CUSTOM_WIDTH_RANGE.max}
          step={10}
          resettable={false}
          onCommit={(v) => onChange({ width: 'custom', contentWidth: undefined, customWidth: v ?? standardWidth })}
        />
      )}
      {mode === 'standard' && (
        <p className="text-xs text-subtle">As wide as the rest of the site: {standardWidth} px, set in <StylesLink />.</p>
      )}
    </div>
  );
}

/** The space around a section's content, on a picture of it. */
function SpaceAround({ section, onUpdate }) {
  const field = (key, label, max) => (
    <CommitInput type="number" min={0} max={max} value={section[key] ?? 0} suffix="px" ariaLabel={`${label} (px)`} flat className="no-spin !pl-2 !pr-6 tabular-nums" onCommit={(v) => onUpdate({ [key]: v ?? 0 })} />
  );
  return (
    <div role="group" aria-label="Space around the content" className="grid grid-cols-[68px_1fr_68px] items-center gap-1.5">
      <span className="col-start-2 mx-auto w-[68px]">{field('paddingTop', 'Space above', 600)}</span>
      <span className="col-start-1">{field('paddingLeft', 'Space on the left', 400)}</span>
      <span className="flex h-14 flex-col items-center justify-center gap-1.5 rounded-[8px] bg-[hsl(var(--editor-section)/0.1)] outline-dashed outline-1 outline-[hsl(var(--editor-section)/0.45)]" aria-hidden="true">
        <i className="h-1 w-3/5 rounded-full bg-[hsl(var(--editor-section)/0.55)]" /><i className="h-1 w-2/5 rounded-full bg-[hsl(var(--editor-section)/0.3)]" /><i className="h-1 w-1/2 rounded-full bg-[hsl(var(--editor-section)/0.3)]" />
      </span>
      <span>{field('paddingRight', 'Space on the right', 400)}</span>
      <span className="col-start-2 mx-auto w-[68px]">{field('paddingBottom', 'Space below', 600)}</span>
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
    ? `Taller if its content needs it.${isMobile ? ' Only on phones.' : phoneOwn ? '' : ' Phones have their own: see the phone view.'}`
    : share
      ? (share === 100 ? 'As tall as the visitor’s screen.' : `${share}% of the visitor’s screen.`)
      : 'As tall as its content. Or drag its bottom edge.';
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
      <p className="text-xs text-subtle">{hint}{phoneOwn && ' Phones have their own: see the phone view.'}</p>
    </div>
  );
}

function SectionSettings({ section, onUpdate, standardWidth, isMobile = false, measure }) {
  const cfg = section.fluidConfig || {};
  const setCfg = (patch) => onUpdate((now) => ({ fluidConfig: { ...now.fluidConfig, ...patch } }));
  return (
    <div className="web-editor-panel-body p-4">
      {cfg.hidden && <p className="mb-4 flex items-center gap-1.5 text-xs font-medium text-warning"><EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> Hidden on the site</p>}
      <div className="pb-4 space-y-3">
        <SectionWidthField cfg={cfg} standardWidth={standardWidth} onChange={setCfg} />
        {/* The footer is as high as what is in it, and ends the page. */}
        {!section.part && <>
        <SectionHeightField cfg={cfg} isMobile={isMobile} measure={measure} onChange={setCfg} />
        {/* Where the content sits in a section taller than it — so only then
            (Squarespace: under Fill Screen). */}
        {(sectionHeight(cfg, { mobile: isMobile }).mode !== 'auto' || (cfg.verticalAlignment || 'top') !== 'top') && (
          <Segmented
            label="Vertical alignment"
            value={cfg.verticalAlignment || 'top'}
            options={[['top', 'Top', AlignVerticalJustifyStart], ['center', 'Middle', AlignVerticalJustifyCenter], ['bottom', 'Bottom', AlignVerticalJustifyEnd]]}
            onChange={(v) => setCfg({ verticalAlignment: v })}
          />
        )}
        {/* Section divider (Squarespace comparison P3-19) */}
        <ChoiceField
          label="Bottom edge"
          value={cfg.divider || ''}
          options={[['', 'Straight', 'edge-straight'], ['slant', 'Slant', 'edge-slant'], ['curve', 'Curve', 'edge-curve'], ['wave', 'Wave', 'edge-wave'], ['zigzag', 'Zigzag', 'edge-zigzag']]}
          onChange={(v) => setCfg({ divider: v || undefined })}
        />
        {cfg.divider && <SliderField label="Edge height" value={cfg.dividerHeight ?? 60} min={16} max={240} step={4} resettable={false} onCommit={(v) => setCfg({ dividerHeight: v ?? 60 })} />}
        </>}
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

      <Group title="Columns">
        <Segmented
          label="Columns"
          hideLabel
          value={sectionColumns(section)}
          options={[[null, 'Free'], ...COLUMN_OPTIONS.map((n) => [n, String(n)])]}
          onChange={(v) => onUpdate(applyColumns(section, v))}
        />
        <p className="text-xs text-subtle">
          {sectionColumns(section)
            ? 'Blocks line up in the columns, one under the other.'
            : 'Blocks stay where you put them, also over each other.'}
        </p>
      </Group>

      <Group title="Spacing">
        <SpaceAround section={section} onUpdate={onUpdate} />
      </Group>

      {!section.part && <Group title="Advanced" defaultOpen={false}>
        <p className="text-xs text-subtle">The grid blocks snap to, in px.</p>
        <div className="grid grid-cols-3 gap-3">
          <label className={labelCls}>Row height
            <CommitInput type="number" min={20} max={400} value={cfg.rowHeight ?? 80} onCommit={(v) => setCfg({ rowHeight: v ?? 80 })} />
          </label>
          <label className={labelCls}>Column gap
            <CommitInput type="number" min={0} max={120} value={cfg.gap?.horizontal ?? 8} onCommit={(v) => setCfg({ gap: { ...cfg.gap, horizontal: v ?? 8 } })} />
          </label>
          <label className={labelCls}>Row gap
            <CommitInput type="number" min={0} max={120} value={cfg.gap?.vertical ?? 8} onCommit={(v) => setCfg({ gap: { ...cfg.gap, vertical: v ?? 8 } })} />
          </label>
        </div>
      </Group>}
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────
// Saved straight away (page details, not page content: no undo / autosave).
// The address isn't editable here: it stays on the Pages screen, next to the
// addresses of the other pages. (No SEO description: WebPage has no column for
// it yet — adding one needs a database migration.)
function PageSettings({ page, onUpdatePageMeta, demo = false }) {
  return (
    <div className="space-y-4">
      <label className={labelCls}>Page title
        <CommitInput value={page.title} placeholder="Page title" onCommit={(v) => v && onUpdatePageMeta({ title: v })} />
      </label>
      <div>
        <span className={labelCls}>Page address</span>
        <p className="mt-1 text-sm font-mono text-text-base break-all">/{page.slug === 'home' ? '' : page.slug}</p>
        {demo ? (
          <p className="mt-1 text-xs text-subtle">Sample address in this demo. It is not connected to Pages.</p>
        ) : (
          <p className="mt-1 text-xs text-subtle">Change it on the <a className="text-primary hover:underline" href="/hub-admin/web/pages" target="_blank" rel="noreferrer">Pages</a> screen. Links to the old address keep working.</p>
        )}
      </div>
    </div>
  );
}

/**
 * What these settings are for: its picture and name, under the way up to it
 * (Page › Section 2). Each step up selects that level. A section is indigo and
 * a block teal, like their outlines on the page.
 */
function PanelHead({ icon, colour, parents, name, onRename, onClose }) {
  const iconButton = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-raised hover:text-text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-primary';
  return (
    <div className="web-editor-panel-head">
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${colour ? '' : 'bg-surface-raised text-muted'}`}
        style={colour ? { background: `hsl(var(${colour}) / .12)`, color: `hsl(var(${colour}-text))` } : undefined}
        aria-hidden="true"
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        {parents?.length > 0 && (
          <nav aria-label="Selection" className="flex min-w-0 items-center text-[11.5px] font-medium leading-4 text-muted">
            {parents.map((parent, i) => (
              <Fragment key={parent.label}>
                {i > 0 && <ChevronRight className="mx-0.5 h-3 w-3 shrink-0 text-subtle" aria-hidden="true" />}
                <button type="button" onClick={parent.onSelect} title={`Select ${parent.label}`} className="truncate rounded hover:text-text-base hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">{parent.label}</button>
              </Fragment>
            ))}
          </nav>
        )}
        <h2 className="truncate text-[15px] font-semibold leading-5 text-text-base" aria-current="location" title={name}>{name}</h2>
      </div>
      <span className="flex shrink-0">
        {onRename && <button type="button" onClick={onRename} className={iconButton} aria-label="Rename" title="Rename this section"><PencilLine className="h-4 w-4" aria-hidden="true" /></button>}
        <button type="button" onClick={onClose} className={iconButton} aria-label="Close inspector" title="Close"><X className="h-4 w-4" aria-hidden="true" /></button>
      </span>
    </div>
  );
}

export default function EditorInspector({
  selection, // { kind: 'block', sIdx, bIdx, block, placement, columns, mobileAuto } | { kind: 'section', sIdx, section }
  isMobile,
  onUpdateBlockContent,
  onPlaceBlock, // (sIdx, bIdx, placement)
  onUpdateStyle,
  onUpdateSection,
  onClose,
  page, // { id, title, slug }; null: the header and footer
  onUpdatePageMeta,
  onPlaceInColumns,
  onPreviewPlace, // (sIdx, placement | null): shown on the page while it is being chosen
  onLayerBlock, // (sIdx, bIdx, 'front' | 'back')
  siteTokens, // the site theme (tokens) — its colors are offered as presets
  onSelectSection, // (sIdx) — one level up
  onSelectPage, // () — all the way up: clear the selection (the Page)
  onRenameSection, // (sIdx)
  measureSection, // (sIdx) → { el, height, content } on the canvas
  demo = false, // the standalone demo: its page address leads nowhere
}) {
  const presets = useMemo(() => siteColorPresets(siteTokens), [siteTokens]);
  const lookContext = useMemo(() => ({ presets, tokens: siteTokens }), [presets, siteTokens]);
  const blockId = selection?.kind === 'block' ? selection.block.id : null;
  const blockRef = blockId ?? selection?.bIdx; // finds the block wherever it is by then
  // Chosen when the selection changes and kept from then on: filling in a
  // block's picture mustn't switch tabs under the pointer.
  const [kept, setOpened] = useState({ id: null, tab: null });
  const opened = blockId && kept.id !== blockId ? { id: blockId, tab: openingTab(selection.block, lastBlockTab) } : kept;
  if (opened !== kept) setOpened(opened);
  const tab = opened.tab;
  const setTab = (id) => { lastBlockTab = id; setOpened({ id: blockId, tab: id }); };

  // Nothing selected → the Page (the top of the hierarchy). The column stays:
  // the canvas used to zoom in and out every time a block was selected or
  // deselected.
  if (!selection) {
    return (
      <aside className="web-editor-panel web-editor-settings" aria-label="Inspector">
        <PanelHead icon={page ? <FileText className="h-[18px] w-[18px]" /> : <HeaderFooterIcon className="h-[18px] w-[18px]" />} name={page ? 'Page' : 'Header & footer'} onClose={onClose} />
        {page ? (
          <div className="web-editor-panel-body space-y-5 p-4">
            <PageSettings page={page} onUpdatePageMeta={onUpdatePageMeta} demo={demo} />
            <p className="border-t border-border pt-4 text-xs text-subtle">Select a block or a section on the page to see its settings here.</p>
          </div>
        ) : (
          <div className="web-editor-panel-body space-y-2 p-4 text-[13px] leading-relaxed text-muted">
            <p>Select a block in the footer to see its settings here.</p>
            <p>The logo, the menu and the buttons in the header are changed right there: click one.</p>
          </div>
        )}
      </aside>
    );
  }

  const secLabel = sectionLabel(selection.section, selection.sIdx);
  const above = page ? [{ label: 'Page', onSelect: () => onSelectPage?.() }] : [];

  return (
    <SiteLookContext.Provider value={lookContext}>
    <aside
      className="web-editor-panel web-editor-settings"
      aria-label="Inspector"
      // Esc in a text field just leaves the field (so a half-typed value isn't
      // lost to a selection change); anywhere else it walks the selection up
      // like on the canvas — the panel used to swallow it entirely.
      onKeyDown={(e) => { if (e.key === 'Escape' && isTextEntryTarget(e.target)) { e.stopPropagation(); e.target.blur(); } }}
    >
      {selection.kind === 'block' ? (
        <PanelHead
          icon={<BlockGlyph type={selection.block.type} className="h-5 w-5" />}
          colour="--editor-block"
          parents={[...above, { label: secLabel, onSelect: () => onSelectSection?.(selection.sIdx) }]}
          name={blockTypeLabel(selection.block.type)}
          onClose={onClose}
        />
      ) : (
        <PanelHead
          icon={<Rows3 className="h-[18px] w-[18px]" />}
          colour="--editor-section"
          parents={above}
          name={secLabel}
          onRename={onRenameSection && (() => onRenameSection(selection.sIdx))}
          onClose={onClose}
        />
      )}

      {selection.kind === 'block' ? (
        <>
          <Tabs label="Block settings" tabs={blockTabs(selection.block.type).map((id) => [id, ...BLOCK_TABS[id]])} value={tab} onChange={setTab} />
          {/* A new block (or tab) starts at the top. */}
          <div key={`${blockId}|${tab}`} className="web-editor-panel-body p-4" role="tabpanel" aria-label={BLOCK_TABS[tab][0]}>
            {tab === 'content' && (
              <BlockSettingsFields
                key={blockId}
                tab="content"
                block={selection.block}
                onUpdateContent={(u) => onUpdateBlockContent(selection.sIdx, blockRef, u)}
              />
            )}
            {tab === 'design' && (
              <BlockDesign
                key={blockId}
                block={selection.block}
                onUpdateContent={(u) => onUpdateBlockContent(selection.sIdx, blockRef, u)}
                onStyle={(patch) => onUpdateStyle(selection.sIdx, blockRef, patch)}
              />
            )}
            {tab === 'layout' && (
              <BlockPosition
                section={selection.section}
                block={selection.block}
                bIdx={selection.bIdx}
                placement={selection.placement}
                columns={selection.columns}
                mobileAuto={selection.mobileAuto}
                isMobile={isMobile}
                onPlace={(patch) => onPlaceBlock(selection.sIdx, selection.bIdx, { ...selection.placement, ...patch })}
                onPlaceInColumns={(change) => onPlaceInColumns?.(selection.sIdx, selection.bIdx, change)}
                onLayer={(action) => onLayerBlock?.(selection.sIdx, selection.bIdx, action)}
                onPreview={(placement) => onPreviewPlace?.(selection.sIdx, placement)}
                onSelectSection={() => onSelectSection?.(selection.sIdx)}
              />
            )}
          </div>
        </>
      ) : (
        <SectionSettings
          section={selection.section}
          onUpdate={(u) => onUpdateSection(selection.section.id ?? selection.sIdx, u)}
          standardWidth={resolveSiteTokens({ tokens: siteTokens }).layout.standardWidth}
          isMobile={isMobile}
          measure={() => measureSection?.(selection.sIdx)}
        />
      )}
    </aside>
    </SiteLookContext.Provider>
  );
}
