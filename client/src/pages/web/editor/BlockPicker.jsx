/**
 * BlockPicker — docked "Add Block" panel (left of the canvas).
 *
 * Layout (UX plan 4.2): one scrolling, label-first list in two columns —
 * a small schematic glyph beside each block's name — under category
 * headings grouped by what you're making. Search stays on top and spans
 * every group; while searching, each result shows its one-line description
 * (otherwise it's the tooltip). Click a block to add it to the target
 * section, or drag it onto any section on the page to place it at that row.
 * Enter in search adds the first match; arrow keys move through the list.
 * The panel is not a modal and stays open after adding, so the canvas stays
 * usable as a drop target.
 *
 * With an `anchor` (page editor, UX plan 5.1) it is a popover beside the
 * "+ Block" that opened it: it floats over the page instead of pushing it
 * (the canvas keeps its desktop layout), closes on Esc or a click outside,
 * and fades out of the way while a block is dragged from it. Without one
 * (Header & Footer editor) it stays docked on the left.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { X, Search } from 'lucide-react';
import { BLOCK_TYPES, BLOCK_CATEGORIES, CHROME_CATEGORY } from './editorUtils';
import { BlockGlyph } from './blockGlyphs';

export const BLOCK_DRAG_TYPE = 'application/x-site-block';

function Item({ block, onAdd, target, showDescription, onDragState }) {
  const { id, name, description } = block;
  return (
    <button
      type="button"
      draggable
      data-block-item=""
      onDragStart={(e) => {
        e.dataTransfer.setData(BLOCK_DRAG_TYPE, id);
        e.dataTransfer.effectAllowed = 'copy';
        // After dragstart, or changing the source's styles can cancel it.
        setTimeout(() => onDragState?.(true), 0);
      }}
      onDragEnd={() => onDragState?.(false)}
      onClick={() => onAdd(id, target, null)}
      className="group w-full flex items-start gap-2.5 rounded-md px-2 py-2 min-h-[40px] text-left hover:bg-surface-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:bg-surface-raised cursor-grab active:cursor-grabbing"
      aria-label={`Add ${name} block`}
      title={`${description} — click to add, or drag onto the page`}
    >
      <BlockGlyph type={id} className="w-5 h-5 shrink-0 mt-px text-muted group-hover:text-text-base" />
      <span className="min-w-0">
        <span className="block text-[13px] leading-5 font-medium text-text-base">{name}</span>
        {showDescription && <span className="block text-[11px] leading-snug text-subtle">{description}</span>}
      </span>
    </button>
  );
}

export default function BlockPicker({ targetSectionIndex, sectionCount, targetLabel, lastAdded, onAdd, onClose, onDismiss, chrome = false, anchor = null, outsideDocs = [], topInset = 60, constrainToViewport = false }) {
  const [query, setQuery] = useState('');
  const [dragging, setDragging] = useState(false);
  const panelRef = useRef(null);
  const floating = !!anchor;

  // Popover placement: below the control that opened it, kept on screen.
  const [pos, setPos] = useState(null);
  useLayoutEffect(() => {
    if (!anchor) { setPos(null); return; }
    const vw = window.innerWidth; const vh = window.innerHeight;
    const margin = 12;
    // The prototype's taller chrome asks for its own inset and a width/height
    // that never overflows a phone viewport; the app keeps the old constants.
    const width = constrainToViewport ? Math.min(340, vw - margin * 2) : 340;
    const top0 = constrainToViewport ? topInset : 60;
    const available = constrainToViewport ? Math.max(0, vh - top0 - margin) : Infinity;
    // Below the control, shrinking to the room there; above it only when
    // there's clearly more room above (a control near the window's bottom).
    const below = vh - margin - (anchor.bottom + 8);
    const above = anchor.top - 8 - top0;
    let top; let height;
    if (below >= 320 || below >= above) {
      height = Math.max(240, Math.min(560, below));
      top = Math.min(anchor.bottom + 8, vh - margin - height);
    } else {
      height = Math.min(560, above);
      top = anchor.top - 8 - height;
    }
    if (constrainToViewport) {
      // Prototype: cap to the room under its taller chrome.
      height = Math.min(height, available);
      top = Math.min(Math.max(top0, top), Math.max(top0, vh - margin - height));
    } else {
      top = Math.max(top0, top);
    }
    const left = Math.min(Math.max(margin, anchor.left), vw - width - margin);
    setPos({ top, left, width, height });
  }, [anchor, topInset, constrainToViewport]);

  // Outside click (editor or canvas document) closes the popover.
  useEffect(() => {
    if (!floating) return undefined;
    const docs = [document, ...outsideDocs.filter(Boolean)];
    const onDown = (e) => { if (!panelRef.current?.contains(e.target)) onClose(); };
    // Next tick: the click that opened it must not close it.
    const t = setTimeout(() => docs.forEach((d) => d.addEventListener('mousedown', onDown, true)), 0);
    return () => { clearTimeout(t); docs.forEach((d) => d.removeEventListener('mousedown', onDown, true)); };
  }, [floating, onClose, ...outsideDocs]); // eslint-disable-line react-hooks/exhaustive-deps
  const searchRef = useRef(null);
  const listRef = useRef(null);
  // The floating panel mounts with visibility:hidden until `pos` lands —
  // focus() on a hidden element is a no-op, so wait for the position. The
  // docked variant is visible immediately and focuses on mount.
  useEffect(() => { if (pos || !floating) searchRef.current?.focus(); }, [floating, pos]);

  // `chrome` (Header & Footer editor) adds the chromeOnly block types under
  // their own heading, first; the page picker never sees them.
  const categories = chrome ? [CHROME_CATEGORY, ...BLOCK_CATEGORIES] : BLOCK_CATEGORIES;
  const types = chrome ? BLOCK_TYPES : BLOCK_TYPES.filter((b) => !b.chromeOnly);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return types;
    return types.filter((b) => `${b.name} ${b.description} ${b.keywords || ''}`.toLowerCase().includes(q));
  }, [query, types]);
  const searching = query.trim().length > 0;
  const groups = searching
    ? [[`Results (${matches.length})`, matches]]
    : categories.map((c) => [c, types.filter((b) => b.category === c)]).filter(([, list]) => list.length);

  const target = targetSectionIndex ?? sectionCount - 1;
  // Escape / the Close button dismiss (a dismiss may restore opener focus —
  // prototype); an outside click just closes, without stealing focus back.
  const dismiss = onDismiss ?? onClose;

  // Arrow keys move through the list in reading order (two columns:
  // ←/→ one step, ↑/↓ one row); ↓ from search enters the list.
  const items = () => [...(listRef.current?.querySelectorAll('[data-block-item]') || [])];
  const listKeys = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 2, ArrowUp: -2 }[e.key];
    if (!step) return;
    const all = items();
    const i = all.indexOf(e.target.ownerDocument.activeElement);
    if (i < 0) return;
    e.preventDefault();
    const next = i + step;
    if (next < 0) searchRef.current?.focus();
    else all[Math.min(next, all.length - 1)]?.focus();
  };

  return (
    <aside
      ref={panelRef}
      className={floating
        ? 'fixed z-[70] flex flex-col rounded-xl border border-border bg-surface shadow-[0_12px_40px_rgba(16,20,30,0.22)] transition-opacity'
        : 'w-[340px] shrink-0 border-r border-border bg-surface sticky top-[52px] self-start h-[calc(100vh-52px)] flex flex-col'}
      style={floating ? { ...(pos || { visibility: 'hidden' }), ...(dragging ? { opacity: 0.25, pointerEvents: 'none' } : {}) } : undefined}
      data-floating={floating ? '' : undefined}
      aria-label="Add block"
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); dismiss(); } }}
    >
      <div className="border-b border-border">
        <div className="flex items-center justify-between px-4 h-12">
          <h2 className="text-[15px] font-semibold text-text-base">Add Block</h2>
          <button type="button" onClick={dismiss} className="w-9 h-9 flex items-center justify-center rounded-md hover:bg-surface-raised text-muted" aria-label="Close add block panel" title="Close (Esc)"><X className="w-4 h-4" /></button>
        </div>
        <div className="px-4 pb-3">
          <label className="relative block">
            <span className="sr-only">Search blocks</span>
            <Search className="w-4 h-4 text-subtle absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && matches.length) { e.preventDefault(); onAdd(matches[0].id, target, null); }
                if (e.key === 'ArrowDown') { e.preventDefault(); items()[0]?.focus(); }
              }}
              placeholder="Search blocks…"
              className="w-full h-10 pl-9 pr-3 text-sm border border-border rounded-[8px] bg-surface text-text-base focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </label>
          {/* The target section is also outlined (dashed indigo) on the page. */}
          <p className="mt-2 text-xs text-subtle">
            Adding to <strong className="font-semibold" style={{ color: 'hsl(var(--editor-section-text))' }}>{targetLabel || (chrome ? 'this bar' : `Section ${target + 1}`)}</strong>. Click a block, or drag it onto any section.
          </p>
          <p className="mt-0.5 text-xs font-medium text-success min-h-[1rem]" role="status" aria-live="polite">
            {lastAdded ? `Added ${lastAdded} to ${targetLabel || `section ${target + 1}`}.` : ''}
          </p>
        </div>
      </div>

      <div ref={listRef} onKeyDown={listKeys} className="flex-1 min-h-0 overflow-y-auto px-2.5 pt-2 pb-6" aria-label="Blocks" role="region">
        {searching && matches.length === 0 && <p className="px-2 py-3 text-sm text-muted">No blocks match “{query}”.</p>}
        {groups.map(([heading, list]) => (list.length > 0 && (
          <section key={heading} aria-label={heading} className="mb-3">
            <h3 className="px-2 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-subtle">{heading}</h3>
            <ul className="grid grid-cols-2 gap-x-1">
              {list.map((b) => <li key={b.id}><Item block={b} onAdd={onAdd} target={target} showDescription={searching} onDragState={setDragging} /></li>)}
            </ul>
          </section>
        )))}
      </div>
    </aside>
  );
}
