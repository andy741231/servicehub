/**
 * EditorInspector — docked right-hand panel for the current selection.
 *
 *  Block selected   → Content (non-inline settings) · Design (block.style) ·
 *                     Layout (grid position for the current device)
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
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import ColorPicker from '../../../components/ColorPicker';
import { siteColorPresets, resolveSiteTokens, SECTION_THEMES, siteThemeStyle } from '../../../site/siteTheme';
import { sectionWidth, CUSTOM_WIDTH_RANGE } from '../../../site/SiteSections';
import { X, AlertTriangle, ChevronDown, ChevronRight, ArrowUp, ArrowDown } from 'lucide-react';
import { BlockContentSettings, blockTypeLabel, ImageField } from './BlockSettingsPanel';
import { isTextEntryTarget, paintsOwnPhoto, wantsFullSection, fullBleedPatch, sectionLabel } from './editorUtils';
import { COLUMN_OPTIONS, sectionColumns, columnOf, applyColumns } from './fluid/columnLayout';

const inputCls = 'w-full h-9 px-2.5 text-sm border border-border rounded-md bg-surface text-text-base focus:outline-none focus:ring-2 focus:ring-primary';
const labelCls = 'block text-xs font-medium text-muted';

/** Text/number input that commits on blur or Enter. Empty → undefined. */
function CommitInput({ value, onCommit, type = 'text', placeholder, min, max, ariaLabel, suffix }) {
  const shown = value ?? '';
  const [text, setText] = useState(String(shown));
  useEffect(() => { setText(String(shown)); }, [shown]);
  const commit = () => {
    const raw = text.trim();
    if (raw === String(shown)) return;
    if (raw === '') return onCommit(undefined);
    if (type === 'number') {
      let n = Number(raw);
      if (!Number.isFinite(n)) { setText(String(shown)); return undefined; }
      if (min != null) n = Math.max(min, n);
      if (max != null) n = Math.min(max, n);
      return onCommit(n);
    }
    return onCommit(raw);
  };
  const input = (
    <input
      className={`${inputCls} mt-1 ${suffix ? 'pr-8' : ''}`}
      type={type === 'number' ? 'number' : 'text'}
      inputMode={type === 'number' ? 'numeric' : undefined}
      value={text}
      placeholder={placeholder}
      min={min}
      max={max}
      aria-label={ariaLabel}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
    />
  );
  if (!suffix) return input;
  return (
    <span className="relative block">
      {input}
      <span className="absolute right-2.5 top-1/2 -translate-y-1/4 text-xs text-subtle pointer-events-none" aria-hidden="true">{suffix}</span>
    </span>
  );
}

// Site color presets (theme colors + palette) for every ColorField in the
// inspector — provided once at the top instead of threaded through each panel.
const PresetsContext = createContext(null);

/**
 * Color: shared ColorPicker (with the site's colors as presets) + hex text
 * field. One change = one undo step / one autosave: a preset click commits at
 * once; dragging on the wheel or typing in the popover's hex field previews in
 * the swatch and commits once when the popover closes.
 */
function ColorField({ label, value, onCommit, placeholder = 'Default' }) {
  const presets = useContext(PresetsContext) || undefined;
  const isHex = /^#[0-9a-f]{6}$/i.test(value || '');
  const [draft, setDraft] = useState(null);
  const draftRef = useRef(null);
  const commitDraft = () => {
    const d = draftRef.current;
    draftRef.current = null;
    setDraft(null);
    if (d && d.toLowerCase() !== (value || '').toLowerCase()) onCommit(d);
  };
  return (
    <div>
      <span className={labelCls}>{label}</span>
      <div className="flex items-center gap-2">
        <div className="mt-1 shrink-0">
          <ColorPicker
            value={draft || (isHex ? value : '#ffffff')}
            empty={!draft && !isHex}
            label={label}
            allowAlpha={false}
            presets={presets}
            onChange={(v, meta) => {
              if (meta?.preset) {
                draftRef.current = null;
                setDraft(null);
                if (v.toLowerCase() !== (value || '').toLowerCase()) onCommit(v);
              } else {
                draftRef.current = v;
                setDraft(v);
              }
            }}
            onClose={commitDraft}
          />
        </div>
        <div className="flex-1"><CommitInput value={value} onCommit={onCommit} placeholder={placeholder} ariaLabel={label} /></div>
        {value && (
          <button type="button" onClick={() => onCommit(undefined)} className="mt-1 text-xs text-muted hover:text-text-base" aria-label={`Clear ${label}`}>Reset</button>
        )}
      </div>
    </div>
  );
}

function Segmented({ label, value, options, onChange }) {
  return (
    <div>
      <span className={labelCls}>{label}</span>
      <div className="mt-1 flex gap-0.5 rounded-lg bg-surface-raised p-0.5" role="radiogroup" aria-label={label}>
        {options.map(([v, l]) => (
          <button
            key={String(v)}
            type="button"
            role="radio"
            aria-checked={value === v}
            onClick={() => onChange(v)}
            className={`flex-1 min-h-[32px] py-1.5 rounded-md text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${value === v ? 'bg-surface text-primary font-semibold shadow-sm ring-1 ring-primary/40' : 'text-muted hover:text-text-base'}`}
          >
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Contrast check ─────────────────────────────────────────────────────────
// Reads the rendered block on the canvas: its text colour against the first
// solid background behind it (block, section or page). Stays quiet when a
// photo is behind the text — that can't be measured reliably.
const parseRgb = (c) => {
  const m = String(c || '').match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
  return { r, g, b, a };
};
const luminance = ({ r, g, b }) => {
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};
export const contrastRatio = (fg, bg) => {
  const [hi, lo] = [luminance(fg), luminance(bg)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
function measureBlockContrast(blockId) {
  const doc = document.querySelector('iframe[title="Page canvas"]')?.contentDocument;
  const root = doc?.querySelector(`[data-block-id="${blockId}"] .site-block`);
  if (!root) return null;
  const win = doc.defaultView;
  const fg = parseRgb(win.getComputedStyle(root).color);
  for (let el = root; el && el.nodeType === 1; el = el.parentElement) {
    const cs = win.getComputedStyle(el);
    if (cs.backgroundImage && cs.backgroundImage !== 'none') return null; // photo / gradient
    const bg = parseRgb(cs.backgroundColor);
    if (bg && bg.a > 0.9) return fg ? contrastRatio(fg, bg) : null;
  }
  return null;
}
function ContrastCheck({ blockId, deps }) {
  const [ratio, setRatio] = useState(null);
  useEffect(() => {
    // After the canvas re-renders with the new style.
    const t = setTimeout(() => setRatio(measureBlockContrast(blockId)), 150);
    return () => clearTimeout(t);
  }, [blockId, deps]); // eslint-disable-line react-hooks/exhaustive-deps
  if (ratio == null || ratio >= 4.5) return null;
  return (
    <p className="flex items-start gap-1.5 rounded-md bg-warning-light px-2.5 py-2 text-xs text-text-base" role="status">
      <AlertTriangle className="w-3.5 h-3.5 mt-px shrink-0 text-warning" aria-hidden="true" />
      <span>
        Hard to read: the text and background contrast is {ratio.toFixed(1)}:1 (aim for at least 4.5:1).
        Change the text colour or the background{ratio < 1.6 ? ' — the text is nearly invisible' : ''}.
      </span>
    </p>
  );
}

// Blocks with a section heading (h2) that the Design tab's Heading group styles.
const HEADING_BLOCKS = new Set(['intro', 'features', 'highlights', 'gallery', 'testimonials', 'contact', 'video', 'events', 'split-banner', 'text', 'feature-cards', 'parallax-hero']);

// ── Block: Design tab ──────────────────────────────────────────────────────
function BlockDesign({ block, onStyle }) {
  const st = block.style || {};
  return (
    <div className="space-y-4">
      <ColorField label="Background" value={st.backgroundColor} onCommit={(v) => onStyle({ backgroundColor: v })} />
      <ColorField label="Text color" value={st.color} onCommit={(v) => onStyle({ color: v })} />
      {!paintsOwnPhoto(block) && <ContrastCheck blockId={block.id} deps={`${st.color}|${st.backgroundColor}`} />}
      <div className="grid grid-cols-2 gap-3">
        <label className={labelCls}>Space above (px)
          <CommitInput type="number" min={0} max={400} value={st.paddingTop} placeholder="Default" onCommit={(v) => onStyle({ paddingTop: v })} />
        </label>
        <label className={labelCls}>Space below (px)
          <CommitInput type="number" min={0} max={400} value={st.paddingBottom} placeholder="Default" onCommit={(v) => onStyle({ paddingBottom: v })} />
        </label>
      </div>
      {/* Effects on every block (Squarespace comparison P2-8). */}
      <div className="space-y-3 border-t border-border pt-4" role="group" aria-label="Effects">
        <div className="text-xs font-semibold text-text-base">Effects</div>
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>Corner radius (px)
            <CommitInput type="number" min={0} max={64} value={st.borderRadius} placeholder="0" onCommit={(v) => onStyle({ borderRadius: v })} />
          </label>
          <label className={labelCls}>Opacity (%)
            <CommitInput type="number" min={10} max={100} value={st.opacity} placeholder="100" onCommit={(v) => onStyle({ opacity: v })} />
          </label>
          <label className={labelCls}>Border (px)
            <CommitInput type="number" min={0} max={12} value={st.borderWidth} placeholder="0" onCommit={(v) => onStyle({ borderWidth: v })} />
          </label>
          <label className={labelCls}>Border style
            <select className="mt-1 w-full px-2 py-1.5 text-sm border border-border rounded-md bg-surface text-text-base" value={st.borderStyle || 'solid'} onChange={(e) => onStyle({ borderStyle: e.target.value })}>
              <option value="solid">Solid</option>
              <option value="dashed">Dashed</option>
              <option value="dotted">Dotted</option>
            </select>
          </label>
        </div>
        {st.borderWidth > 0 && <ColorField label="Border color" value={st.borderColor} onCommit={(v) => onStyle({ borderColor: v })} />}
        <label className={labelCls}>Shadow
          <select className="mt-1 w-full px-2 py-1.5 text-sm border border-border rounded-md bg-surface text-text-base" value={st.shadow || ''} onChange={(e) => onStyle({ shadow: e.target.value || undefined })}>
            <option value="">None</option>
            <option value="soft">Soft</option>
            <option value="medium">Medium</option>
            <option value="strong">Strong</option>
          </select>
        </label>
      </div>
      {/* Animation (Squarespace comparison P2-9). Plays on the site and in
          Preview — the canvas keeps blocks still while you edit. */}
      <div className="space-y-3 border-t border-border pt-4" role="group" aria-label="Animation">
        <div className="text-xs font-semibold text-text-base">Animation</div>
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>On appear
            <select className="mt-1 w-full px-2 py-1.5 text-sm border border-border rounded-md bg-surface text-text-base" value={st.appear || ''} onChange={(e) => onStyle({ appear: e.target.value || undefined })}>
              <option value="">Fade up</option>
              <option value="fade">Fade</option>
              <option value="zoom">Zoom in</option>
              <option value="slide">Slide in</option>
              <option value="none">None</option>
            </select>
          </label>
          <label className={labelCls}>On hover
            <select className="mt-1 w-full px-2 py-1.5 text-sm border border-border rounded-md bg-surface text-text-base" value={st.hover || ''} onChange={(e) => onStyle({ hover: e.target.value || undefined })}>
              <option value="">None</option>
              <option value="grow">Grow</option>
              <option value="lift">Lift</option>
              <option value="glow">Glow</option>
              <option value="dim">Dim</option>
            </select>
          </label>
        </div>
        <p className="text-[11px] text-subtle">Plays on the site and in Preview; blocks stay still while you edit.</p>
      </div>
      <Segmented
        label="Text alignment"
        value={st.textAlign}
        options={[[undefined, 'Default'], ['left', 'Left'], ['center', 'Center'], ['right', 'Right']]}
        onChange={(v) => onStyle({ textAlign: v })}
      />
      {HEADING_BLOCKS.has(block.type) && (
        <div className="pt-2 border-t border-border space-y-3">
          <div className="text-xs font-semibold text-text-base">Heading</div>
          <div className="grid grid-cols-2 gap-3">
            <label className={labelCls}>Size (px)
              <CommitInput type="number" min={12} max={120} value={st.headingFontSize} placeholder="Default" onCommit={(v) => onStyle({ headingFontSize: v })} />
            </label>
            <label className={labelCls}>Weight
              <select className={`${inputCls} mt-1`} value={st.headingFontWeight || ''} onChange={(e) => onStyle({ headingFontWeight: e.target.value || undefined })}>
                <option value="">Default</option>
                <option value="400">Regular</option>
                <option value="500">Medium</option>
                <option value="600">Semibold</option>
                <option value="700">Bold</option>
                <option value="800">Extra bold</option>
              </select>
            </label>
          </div>
          <label className={`${labelCls} block`}>Font
            <select className={`${inputCls} mt-1`} value={st.headingFont || ''} onChange={(e) => onStyle({ headingFont: e.target.value || undefined })}>
              <option value="">Default</option>
              <option value="heading">Site heading font</option>
              <option value="body">Site body font</option>
              <option value="serif">Site serif font</option>
            </select>
          </label>
        </div>
      )}
      {block.type === 'hero' && (
        <div className="pt-2 border-t border-border space-y-3">
          <div className="text-xs font-semibold text-text-base">Title</div>
          <div className="grid grid-cols-2 gap-3">
            <label className={labelCls}>Size (px)
              <CommitInput type="number" min={12} max={160} value={st.titleFontSize} placeholder="Default" onCommit={(v) => onStyle({ titleFontSize: v })} />
            </label>
            <label className={labelCls}>Weight
              <select className={`${inputCls} mt-1`} value={st.titleFontWeight || ''} onChange={(e) => onStyle({ titleFontWeight: e.target.value || undefined })}>
                <option value="">Default</option>
                <option value="400">Regular</option>
                <option value="500">Medium</option>
                <option value="600">Semibold</option>
                <option value="700">Bold</option>
                <option value="800">Extra bold</option>
              </select>
            </label>
          </div>
          <Segmented
            label="Title alignment"
            value={st.titleTextAlign}
            options={[[undefined, 'Default'], ['left', 'Left'], ['center', 'Center'], ['right', 'Right']]}
            onChange={(v) => onStyle({ titleTextAlign: v })}
          />
        </div>
      )}
    </div>
  );
}

// ── Block: Layout tab in a column section ───────────────────────────────────
// Column, width (in columns) and position in the column's stack — not raw
// grid numbers. Changes are re-stacked by WebEditor.placeInColumns.
function ColumnLayout({ section, bIdx, onPlace }) {
  const n = sectionColumns(section);
  const grid = section.fluidConfig?.gridColumns || 24;
  const blocks = section.blocks || [];
  const f = blocks[bIdx]?.fluid;
  if (!f) return null;
  const { col, span } = columnOf(f, n, grid);
  const shares = (g) => g && g.colStart < f.colEnd && g.colEnd > f.colStart;
  const stack = blocks.map((b, i) => ({ g: b.fluid, i })).filter(({ g }) => shares(g)).sort((a, b) => a.g.rowStart - b.g.rowStart);
  const pos = stack.findIndex(({ i }) => i === bIdx) + 1;
  const btn = 'inline-flex items-center gap-1 h-9 px-2.5 rounded-md border border-border text-xs font-medium text-text-base hover:bg-surface-raised disabled:opacity-40 disabled:hover:bg-transparent';
  return (
    <div className="space-y-4">
      <p className="text-xs text-subtle">This section has {n} column{n > 1 ? 's' : ''}. Blocks stack inside their columns — drag a block to another column or section, or set it here.</p>
      <div className="grid grid-cols-2 gap-3">
        <label className={labelCls}>Column
          <select className={`${inputCls} mt-1`} value={col} onChange={(e) => onPlace({ col: Number(e.target.value) })}>
            {Array.from({ length: n }, (_, c) => <option key={c} value={c}>{c + 1} of {n}</option>)}
          </select>
        </label>
        <label className={labelCls}>Width
          <select className={`${inputCls} mt-1`} value={span} onChange={(e) => onPlace({ span: Number(e.target.value) })}>
            {Array.from({ length: n - col }, (_, k) => <option key={k} value={k + 1}>{k + 1} column{k ? 's' : ''}</option>)}
          </select>
        </label>
      </div>
      <div>
        <span className={labelCls}>Position in the column</span>
        <div className="mt-1 flex items-center gap-2">
          <span className="text-sm text-text-base flex-1">{pos} of {stack.length}</span>
          <button type="button" className={btn} disabled={pos <= 1} onClick={() => onPlace({ move: -1 })}><ArrowUp className="w-3.5 h-3.5" /> Move up</button>
          <button type="button" className={btn} disabled={pos >= stack.length} onClick={() => onPlace({ move: 1 })}><ArrowDown className="w-3.5 h-3.5" /> Move down</button>
        </div>
      </div>
      <label className={labelCls}>Height (rows)
        <CommitInput type="number" min={1} max={60} value={f.rowEnd - f.rowStart} onCommit={(v) => v && onPlace({ rows: v })} />
      </label>
    </div>
  );
}

// ── Block: Layout tab ──────────────────────────────────────────────────────
function BlockLayout({ placement, columns, mobileAuto, isMobile, onPlace }) {
  if (mobileAuto) {
    return (
      <div className="space-y-2 text-sm text-muted">
        <p><strong className="text-text-base">Auto layout on phones.</strong> Blocks in this section stack in reading order, full width, and grow with their content.</p>
        <p>To position blocks yourself, select the section (its number in the rail on the left) and choose <em>Auto layout · Customize</em>.</p>
      </div>
    );
  }
  const p = placement;
  const width = p.colEnd - p.colStart;
  const height = p.rowEnd - p.rowStart;
  return (
    <div className="space-y-4">
      <p className="text-xs text-subtle">{isMobile ? 'Phone layout' : 'Desktop layout'} · {columns}-column grid. You can also drag and resize the block on the page.</p>
      <div className="grid grid-cols-2 gap-3">
        <label className={labelCls}>Column
          <CommitInput type="number" min={1} max={columns} value={p.colStart}
            onCommit={(v) => { const s = Math.min(v ?? 1, columns); onPlace({ colStart: s, colEnd: Math.min(columns + 1, s + width) }); }} />
        </label>
        <label className={labelCls}>Width (columns)
          <CommitInput type="number" min={1} max={columns} value={width}
            onCommit={(v) => onPlace({ colEnd: Math.min(columns + 1, p.colStart + (v ?? width)) })} />
        </label>
        <label className={labelCls}>Row
          <CommitInput type="number" min={1} max={200} value={p.rowStart}
            onCommit={(v) => { const s = v ?? 1; onPlace({ rowStart: s, rowEnd: s + height }); }} />
        </label>
        <label className={labelCls}>Height (rows)
          <CommitInput type="number" min={1} max={200} value={height}
            onCommit={(v) => onPlace({ rowEnd: p.rowStart + (v ?? height) })} />
        </label>
      </div>
      <label className={labelCls}>Layer (higher = in front)
        <CommitInput type="number" min={0} max={1000} value={Math.max(0, p.zIndex ?? 0)} onCommit={(v) => onPlace({ zIndex: Math.max(0, v ?? 0) })} />
      </label>
    </div>
  );
}

// ── Collapsible group ──────────────────────────────────────────────────────
function Group({ title, defaultOpen = true, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-t border-border">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between py-3 min-h-[44px] text-[13px] font-semibold text-text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
      >
        {title}
        {open ? <ChevronDown className="w-4 h-4 text-muted" /> : <ChevronRight className="w-4 h-4 text-muted" />}
      </button>
      {open && <div className="pb-4 space-y-4">{children}</div>}
    </div>
  );
}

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

function SectionSettings({ section, onUpdate, standardWidth, tokens, underlineTab, header = null }) {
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
        {/* Height presets + vertical alignment (Squarespace comparison
            P2-11) — they used to hide in a collapsed "Design" group. */}
        <Segmented
          label="Height"
          value={cfg.height || (cfg.fillScreen ? 'custom' : 'auto')}
          options={[['auto', 'Auto'], ['s', 'S'], ['m', 'M'], ['l', 'L'], ['screen', 'Screen'], ...(cfg.fillScreen && !cfg.height ? [['custom', 'Custom']] : [])]}
          onChange={(v) => { if (v !== 'custom') setCfg({ height: v === 'auto' ? undefined : v, fillScreen: false }); }}
        />
        {cfg.fillScreen && !cfg.height && (
          <label className={labelCls}>Minimum height
            <CommitInput type="number" min={100} max={2000} suffix="px" value={cfg.minHeight ?? 320} onCommit={(v) => setCfg({ minHeight: v ?? 320 })} />
          </label>
        )}
        <Segmented
          label="Vertical alignment"
          value={cfg.verticalAlignment || 'top'}
          options={[['top', 'Top'], ['center', 'Middle'], ['bottom', 'Bottom']]}
          onChange={(v) => setCfg({ verticalAlignment: v })}
        />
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
// The address isn't editable here — a new one breaks existing links, so it
// stays on the Pages screen. (No SEO description: WebPage has no column for
// it yet — adding one needs a database migration.)
function PageSettings({ page, onUpdatePageMeta }) {
  if (!page) return null;
  return (
    <div className="space-y-4">
      <label className={labelCls}>Page title
        <CommitInput value={page.title} placeholder="Page title" onCommit={(v) => v && onUpdatePageMeta({ title: v })} />
      </label>
      <div>
        <span className={labelCls}>Page address</span>
        <p className="mt-1 text-sm font-mono text-text-base break-all">/{page.slug === 'home' ? '' : page.slug}</p>
        <p className="mt-1 text-xs text-subtle">Change it on the <a className="text-primary hover:underline" href="/hub-admin/web/pages" target="_blank" rel="noreferrer">Pages</a> screen — a new address breaks existing links to this page.</p>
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
function Breadcrumb({ crumbs, onClose, pin }) {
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
  siteTokens, // the site theme (tokens) — its colors are offered as presets
  onSelectSection, // (sIdx) — breadcrumb
  onSelectPage, // () — breadcrumb: clear the selection (the Page)
  onRenameSection, // (sIdx)
  // Squarespace comparison P1-1: floating = inside InspectorPopover (fills
  // it); otherwise the docked column. pin = { pinned, onToggle } (Dock/Float).
  floating = false,
  pin = null,
}) {
  const [tab, setTab] = useState('content');
  const presets = useMemo(() => siteColorPresets(siteTokens), [siteTokens]);
  const blockId = selection?.kind === 'block' ? selection.block.id : null;
  const shell = floating ? 'w-full h-full overflow-y-auto bg-surface' : 'w-80 shrink-0 border-l border-border bg-surface sticky top-[52px] self-start h-[calc(100vh-52px)] overflow-y-auto';
  useEffect(() => { setTab('content'); }, [blockId]);

  // Nothing selected → the Page (the top of the hierarchy): its settings and
  // a hint. The column stays (the canvas used to zoom in and out every time a
  // block was selected or deselected).
  if (!selection) {
    return (
      <aside className={shell} aria-label="Inspector">
        <Breadcrumb crumbs={[{ key: 'page', label: 'Page' }]} onClose={onClose} pin={pin} />
        <div className="p-4 space-y-5">
          <PageSettings page={page} onUpdatePageMeta={onUpdatePageMeta} />
          <p className="text-xs text-subtle border-t border-border pt-4">Click a block on the page for its content, design and position. Point at a section and click Edit section for its design, background and colors.</p>
        </div>
      </aside>
    );
  }

  const secLabel = sectionLabel(selection.section, selection.sIdx);
  const crumbs = [
    { key: 'page', label: 'Page', onSelect: () => onSelectPage?.() },
    { key: 'section', label: secLabel, onSelect: () => onSelectSection?.(selection.sIdx), colour: 'hsl(var(--editor-section))' },
    ...(selection.kind === 'block' ? [{ key: 'block', label: blockTypeLabel(selection.block.type), colour: 'hsl(var(--editor-block))' }] : []),
  ];
  const underlineTab = (active) => `px-3 h-full min-h-[44px] text-[13px] font-semibold border-b-2 -mb-px focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${active ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-text-base'}`;

  return (
    <PresetsContext.Provider value={presets}>
    <aside
      className={shell}
      aria-label="Inspector"
      // Esc in a text field just leaves the field (so a half-typed value isn't
      // lost to a selection change); anywhere else it walks the selection up
      // like on the canvas — the panel used to swallow it entirely.
      onKeyDown={(e) => { if (e.key === 'Escape' && isTextEntryTarget(e.target)) { e.stopPropagation(); e.target.blur(); } }}
    >
      <Breadcrumb crumbs={crumbs} onClose={onClose} pin={pin} />

      {selection.kind === 'block' ? (
        <>
          <div className="flex items-stretch border-b border-border px-2" role="tablist" aria-label="Block settings">
            {[['content', 'Content'], ['design', 'Design'], ['layout', 'Position']].map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={underlineTab(tab === id)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="p-4" role="tabpanel">
            {tab === 'content' && (
              <BlockContentSettings
                block={selection.block}
                onUpdateContent={(u) => onUpdateBlockContent(selection.sIdx, selection.bIdx, u)}
                presets={presets}
              />
            )}
            {tab === 'design' && (
              <BlockDesign
                block={selection.block}
                onStyle={(patch) => {
                  const next = { ...(selection.block.style || {}), ...patch };
                  Object.keys(next).forEach((k) => (next[k] === undefined || next[k] === '') && delete next[k]);
                  onUpdateBlock(selection.sIdx, selection.bIdx, { style: next });
                }}
              />
            )}
            {tab === 'layout' && !isMobile && sectionColumns(selection.section) && (
              <ColumnLayout section={selection.section} bIdx={selection.bIdx} onPlace={(change) => onPlaceInColumns?.(selection.sIdx, selection.bIdx, change)} />
            )}
            {tab === 'layout' && (isMobile || !sectionColumns(selection.section)) && (
              <BlockLayout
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
    </PresetsContext.Provider>
  );
}
