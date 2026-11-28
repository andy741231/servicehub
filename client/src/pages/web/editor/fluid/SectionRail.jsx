/**
 * SectionRail — the page's sections, drawn in a gutter left of the canvas
 * (UX plan Phase 1). Each section gets a bar as tall as the section with its
 * number; the selected section gets its toolbar here, worded and indigo.
 *
 * Why outside the canvas: section and block controls used to share the
 * canvas, the same white pills, the same teal and the same corners, and a
 * section was named after its first block — users mixed the two up. Section
 * chrome now lives on the page edge (indigo, square), block chrome on the
 * block (teal, floating), and neither can cover the other.
 *
 * The rail is an overlay in the editor window (not inside the canvas
 * iframe): it measures `[data-section-index]` in the canvas document and
 * maps those rects through the canvas scale (CanvasFrame `data-canvas-scale`).
 * It scrolls with the canvas because both sit in the editor's scroll area.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ChevronDown, Plus, ArrowUp, ArrowDown, Copy, Trash2, EyeOff, Eye, BookmarkPlus,
  ClipboardPaste, PencilLine, ExternalLink,
} from 'lucide-react';
import { sectionLabel } from '../editorUtils.js';

export const RAIL_WIDTH = 44;
const TOOLBAR_TOP_BAR = 52; // the editor's sticky top bar

const indigo = (a = 1) => (a === 1 ? 'hsl(var(--editor-section))' : `hsl(var(--editor-section) / ${a})`);

/** The section ▾ menu (rename, hide, save, paste). Keyboard: arrows, Esc. */
function SectionMenu({ label, items }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    boxRef.current?.querySelector('[role="menuitem"]:not([disabled])')?.focus();
    const onDown = (e) => { if (!boxRef.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDown, true);
    return () => document.removeEventListener('mousedown', onDown, true);
  }, [open]);
  const onKeyDown = (e) => {
    if (!open) return;
    const list = [...(boxRef.current?.querySelectorAll('[role="menuitem"]:not([disabled])') || [])];
    const i = list.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); boxRef.current?.querySelector('[aria-haspopup]')?.focus(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); list[(i + 1) % list.length]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); list[(i - 1 + list.length) % list.length]?.focus(); }
  };
  return (
    <div className="relative" ref={boxRef} onKeyDown={onKeyDown}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Section menu: ${label}`}
        title="Rename, hide, save or paste into this section"
        className="inline-flex items-center gap-1.5 h-8 pl-2.5 pr-2 rounded-[4px] text-[12px] font-semibold text-white max-w-[240px]"
        style={{ background: indigo() }}
      >
        <span className="truncate">{label}</span>
        <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" aria-label="Section menu" className="absolute left-0 top-full mt-1 min-w-[210px] rounded-md bg-surface text-text-base border border-border p-1 shadow-[0_6px_20px_rgba(16,20,30,0.18)] z-10">
          {items.map(({ label: l, Icon, onSelect, disabled }) => (
            <button
              key={l}
              type="button"
              role="menuitem"
              disabled={disabled}
              onClick={() => { setOpen(false); onSelect(); }}
              className="w-full flex items-center gap-2 px-2.5 min-h-[34px] rounded text-xs font-medium text-left hover:bg-surface-raised focus:bg-surface-raised focus:outline-none disabled:opacity-40"
            >
              <Icon className="w-4 h-4 text-muted" aria-hidden="true" /> {l}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Measure sections (and the shared header/footer) in the canvas, in rail coordinates. */
function useRailGeometry({ canvasDoc, overlayRef, deps }) {
  const [geo, setGeo] = useState(null);
  const frameRef = useRef(0);
  const measure = useCallback(() => {
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => {
      const overlay = overlayRef.current;
      const iframe = canvasDoc?.defaultView?.frameElement;
      if (!overlay || !iframe) return;
      const scale = parseFloat(iframe.dataset.canvasScale) || 1;
      const o = overlay.getBoundingClientRect();
      const f = iframe.getBoundingClientRect();
      const top0 = f.top - o.top;
      const left = f.left - o.left;
      const rect = (el) => {
        const r = el.getBoundingClientRect();
        return { top: top0 + r.top * scale, height: r.height * scale };
      };
      const sections = [...canvasDoc.querySelectorAll('[data-section-index]')]
        .map((el) => ({ index: Number(el.dataset.sectionIndex), ...rect(el) }))
        .sort((a, b) => a.index - b.index);
      const frames = [...canvasDoc.querySelectorAll('.site-editor-frame')].map(rect);
      // Scroll container (editor) — for keeping the toolbar under the top bar.
      let sc = overlay.parentElement;
      while (sc && sc !== document.body && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
      const visibleTop = (sc ? sc.getBoundingClientRect().top : 0) + TOOLBAR_TOP_BAR + 8 - o.top;
      setGeo({ left, canvasWidth: f.width, sections, header: frames[0] || null, footer: frames.length > 1 ? frames[frames.length - 1] : null, visibleTop });
    });
  }, [canvasDoc, overlayRef]);

  useLayoutEffect(() => {
    measure();
    if (!canvasDoc) return undefined;
    const win = canvasDoc.defaultView;
    const RO = win?.ResizeObserver || ResizeObserver;
    const ro = new RO(measure);
    ro.observe(canvasDoc.body);
    const outer = new ResizeObserver(measure);
    if (overlayRef.current) outer.observe(overlayRef.current);
    // The editor scrolls (not the canvas): keep the selected toolbar in view.
    let sc = overlayRef.current?.parentElement;
    while (sc && sc !== document.body && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
    sc?.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      outer.disconnect();
      sc?.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
      cancelAnimationFrame(frameRef.current);
    };
  }, [canvasDoc, measure]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { measure(); }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return geo;
}

export default function SectionRail({
  canvasDoc,
  sections,
  selectedSectionIndex,
  hoveredSectionIndex,
  blockSelectedIn, // (i) => true when a block of section i is selected
  readOnly = false,
  onSelect,
  onHover,
  onOpenSettings,
  onLayouts, // (i, anchorRect) — View Layouts (Squarespace comparison P3-18)
  onAddBlock,
  onMove,
  onDuplicate,
  onDelete,
  onToggleHidden,
  onRename,
  onSave,
  onPaste,
  canPaste,
  layoutKey, // anything whose change moves the canvas (device, panels…)
}) {
  const overlayRef = useRef(null);
  const geo = useRailGeometry({ canvasDoc, overlayRef, deps: [sections, selectedSectionIndex, layoutKey] });
  const [railHover, setRailHover] = useState(null);
  // Section controls on hover (Squarespace comparison P1-5): with no section
  // selected, the toolbar follows the hovered section — its rail bar or its
  // own area, never a block (hover isolation, UX plan 1.5). It lingers a
  // moment after the pointer leaves, and while the pointer is on it, so it
  // can be reached.
  const hoverIdx = railHover ?? hoveredSectionIndex ?? null;
  const [shownHover, setShownHover] = useState(null);
  const [overToolbar, setOverToolbar] = useState(false);
  useEffect(() => {
    if (hoverIdx != null) { setShownHover(hoverIdx); return undefined; }
    if (overToolbar) return undefined;
    const t = setTimeout(() => setShownHover(null), 350);
    return () => clearTimeout(t);
  }, [hoverIdx, overToolbar]);
  // While a block is dragged in from the Add Block panel the section toolbar
  // (which overlaps the section's top-left) steps aside, so a drop there
  // reaches the section instead of landing on the toolbar.
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    const on = (e) => { if (Array.from(e.dataTransfer?.types || []).includes('application/x-site-block')) setDragging(true); };
    const off = () => setDragging(false);
    const docs = [document, canvasDoc].filter(Boolean);
    document.addEventListener('dragstart', on);
    docs.forEach((d) => { d.addEventListener('dragend', off); d.addEventListener('drop', off); });
    return () => {
      document.removeEventListener('dragstart', on);
      docs.forEach((d) => { d.removeEventListener('dragend', off); d.removeEventListener('drop', off); });
    };
  }, [canvasDoc]);

  const barX = geo ? geo.left - RAIL_WIDTH + 14 : 0;
  const tag = (top, text, colour) => (
    <span
      className="absolute pointer-events-none whitespace-nowrap rounded-[4px] px-2 h-6 inline-flex items-center text-[11px] font-semibold text-white shadow-sm"
      style={{ top, left: (geo?.left ?? 0) + 6, background: colour, zIndex: 3 }}
      aria-hidden="true"
    >
      {text}
    </span>
  );

  return (
    <div ref={overlayRef} className="absolute inset-0 pointer-events-none" style={{ zIndex: 30 }} data-section-rail="">
      {geo && !readOnly && (
        <>
          {/* Shared header / footer: not page sections — a quiet bar that links
              to where they're edited. */}
          {[['Header', geo.header], ['Footer', geo.footer]].map(([name, r]) => r && (
            <a
              key={name}
              href="/hub-admin/web/header-footer"
              target="_blank"
              rel="noreferrer"
              className="group absolute pointer-events-auto flex justify-center"
              style={{ top: r.top + 4, height: Math.max(12, r.height - 8), left: barX - 10, width: 24 }}
              title={`${name} — shared by every page. Edit it on the Header & Footer screen (opens in a new tab).`}
              aria-label={`${name}, shared by every page: edit on the Header & Footer screen`}
            >
              <span className="block w-[2px] h-full rounded-full bg-border group-hover:bg-text-subtle" />
              <span className="absolute top-0 left-6 hidden group-hover:inline-flex items-center gap-1 whitespace-nowrap rounded-[4px] px-2 h-6 text-[11px] font-semibold bg-surface text-muted border border-border shadow-sm">
                {name} (shared) <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </span>
            </a>
          ))}

          {geo.sections.map(({ index: i, top, height }) => {
            const section = sections[i];
            if (!section) return null;
            const label = sectionLabel(section, i);
            const selected = selectedSectionIndex === i && !blockSelectedIn(i);
            const hovered = !selected && (railHover === i || hoveredSectionIndex === i);
            const hidden = !!section.fluidConfig?.hidden;
            const colour = selected ? indigo() : hovered ? indigo(0.75) : 'hsl(var(--border-strong))';
            return (
              <div key={section.id || i}>
                <button
                  type="button"
                  className="absolute pointer-events-auto flex flex-col items-center focus:outline-none focus-visible:ring-2 rounded"
                  style={{ top: top + 4, height: Math.max(24, height - 8), left: barX - 10, width: 24, '--tw-ring-color': indigo() }}
                  onClick={() => onSelect(i)}
                  data-rail-bar={i}
                  // ↑ / ↓ move between rail bars (UX plan 1.2); Enter selects.
                  onKeyDown={(e) => {
                    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
                    e.preventDefault();
                    const next = i + (e.key === 'ArrowDown' ? 1 : -1);
                    e.currentTarget.ownerDocument.querySelector(`[data-rail-bar="${next}"]`)?.focus();
                  }}
                  onMouseEnter={() => { setRailHover(i); onHover?.(i, true); }}
                  onMouseLeave={() => { setRailHover((c) => (c === i ? null : c)); onHover?.(i, false); }}
                  aria-label={`Select ${label}${hidden ? ' (hidden on the site)' : ''}`}
                  aria-pressed={selected}
                  title={`${label}${hidden ? ' — hidden on the site' : ''}`}
                >
                  <span
                    className="w-6 h-6 shrink-0 rounded-[4px] flex items-center justify-center text-[11px] font-bold tabular-nums transition-colors"
                    style={selected || hovered ? { background: colour, color: '#fff' } : { background: 'hsl(var(--surface))', color: 'hsl(var(--text-muted))', boxShadow: 'inset 0 0 0 1px hsl(var(--border-strong))' }}
                  >
                    {i + 1}
                  </span>
                  {hidden && <EyeOff className="w-3.5 h-3.5 mt-1 shrink-0 text-warning" aria-hidden="true" />}
                  <span className="mt-1 flex-1 rounded-full transition-all" style={{ width: selected ? 3 : 2, background: colour }} />
                </button>
                {hovered && tag(Math.max(top + 4, geo.visibleTop), label, indigo())}
              </div>
            );
          })}

          {/* The section toolbar — the selected section's, else the hovered
              one's: starts in the rail, reads left to right, stays under the
              top bar while you scroll the section. */}
          {(() => {
            const sel = selectedSectionIndex != null && sections[selectedSectionIndex] && !blockSelectedIn(selectedSectionIndex) ? selectedSectionIndex : null;
            const i = sel ?? (shownHover != null && sections[shownHover] && !blockSelectedIn(shownHover) ? shownHover : null);
            const s = i == null ? null : geo.sections.find((x) => x.index === i);
            if (!s) return null;
            const section = sections[i];
            const label = sectionLabel(section, i);
            const hidden = !!section.fluidConfig?.hidden;
            const top = Math.min(Math.max(s.top + 6, geo.visibleTop), s.top + Math.max(6, s.height - 46));
            const btn = 'inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[4px] text-[12px] font-semibold text-text-base hover:bg-surface-raised focus:outline-none focus-visible:ring-2';
            const icon = 'w-8 h-8 inline-flex items-center justify-center rounded-[4px] text-text-base hover:bg-surface-raised disabled:opacity-30 disabled:hover:bg-transparent focus:outline-none focus-visible:ring-2';
            const last = i === sections.length - 1;
            return (
              <div
                className="absolute pointer-events-auto flex items-center gap-0.5 p-1 rounded-md bg-surface border shadow-[0_4px_14px_rgba(16,20,30,0.16)]"
                style={{ top, left: barX - 12, borderColor: indigo(0.35), zIndex: 4, '--tw-ring-color': indigo(), ...(dragging ? { opacity: 0.25, pointerEvents: 'none' } : {}) }}
                role="toolbar"
                aria-label="Section tools"
                data-toolbar-for={i}
                data-toolbar-by={sel != null ? 'selection' : 'hover'}
                onMouseEnter={() => setOverToolbar(true)}
                onMouseLeave={() => setOverToolbar(false)}
              >
                <SectionMenu
                  label={label}
                  items={[
                    { label: 'Rename section…', Icon: PencilLine, onSelect: () => onRename(i) },
                    { label: hidden ? 'Show on the site' : 'Hide on the site', Icon: hidden ? Eye : EyeOff, onSelect: () => onToggleHidden(i) },
                    ...(onSave ? [{ label: 'Save section for reuse', Icon: BookmarkPlus, onSelect: () => onSave(i) }] : []),
                    ...(onPaste ? [{ label: 'Paste block here', Icon: ClipboardPaste, onSelect: () => onPaste(i), disabled: !canPaste }] : []),
                  ]}
                />
                <button type="button" className={btn} onClick={() => onOpenSettings(i)} aria-label="Section settings" title="Background, width, spacing and grid">
                  Background &amp; layout
                </button>
                {onLayouts && (section.blocks || []).length > 0 && (
                  <button type="button" className={btn} onClick={(e) => onLayouts(i, e.currentTarget.getBoundingClientRect())} aria-label="Layouts" title="Re-arrange this section's blocks">
                    Layouts
                  </button>
                )}
                <button type="button" className={btn} style={{ color: 'hsl(var(--editor-block))' }} onClick={(e) => onAddBlock(i, e.currentTarget.getBoundingClientRect())} aria-label="Add Block" title="Add a block to this section">
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Block
                </button>
                <span className="w-px h-5 bg-border mx-1" aria-hidden="true" />
                <button type="button" className={icon} onClick={() => onMove(i, -1)} disabled={i === 0} aria-label="Move section up" title="Move up"><ArrowUp className="w-4 h-4" /></button>
                <button type="button" className={icon} onClick={() => onMove(i, 1)} disabled={last} aria-label="Move section down" title="Move down"><ArrowDown className="w-4 h-4" /></button>
                <button type="button" className={icon} onClick={() => onDuplicate(i)} aria-label="Duplicate section" title="Duplicate section"><Copy className="w-4 h-4" /></button>
                <button type="button" className={icon} onClick={() => onDelete(i)} aria-label="Remove section" title="Remove section" style={{ color: 'hsl(var(--danger, 0 84% 60%))' }}><Trash2 className="w-4 h-4" /></button>
              </div>
            );
          })()}
        </>
      )}
    </div>
  );
}
