/**
 * BlockPicker — "Add a block": the block list.
 *
 * Pictures first: a tile per block, its drawing over its name, four across (two
 * where it's narrow) and grouped by what you're making. At the foot, a few whole sections that arrive
 * with blocks in them, as live pictures ("See all" opens the section list).
 * Search finds both; Enter adds the best match, which is outlined.
 *
 * Click a block to add it to the target section, or drag it onto any section
 * on the page to place it at that row. The panel is not a modal and stays open
 * after adding a block, so the page stays usable and takes the drop; adding a
 * whole section closes it.
 *
 * With an `anchor` (page editor, UX plan 5.1) it floats next to the control
 * that opened it, to the left where it covers the least of the page; it closes
 * on Esc or a click outside, and fades out of the way while a block is dragged
 * from it. Without one (Header & Footer editor) it stays docked on the left,
 * with the header and footer's own blocks and no sections.
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { X, Search, Check } from 'lucide-react';
import { BLOCK_CATEGORIES, CHROME_CATEGORY, offeredBlocks, searchRank } from './editorUtils';
import { BlockGlyph } from './blockGlyphs';
import { QUICK_SECTIONS, findSections } from './sectionTemplates';
import { siteThemeStyle } from '../../../site/siteTheme';
import SectionPicture, { PICTURE_BUTTON } from './SectionPicture';
import { arrowKeys } from './pictureKeys';

export const BLOCK_DRAG_TYPE = 'application/x-site-block';

const indigo = (alpha = 1) => `hsl(var(--editor-section) / ${alpha})`;
const cardCls = 'relative w-full rounded-[10px] border border-border bg-surface text-center transition-colors';
const WIDTH = 440;
const TALLEST = 788; // the whole list, without a scrollbar

function Tile({ block, best, added, onAdd, onDragState }) {
  const { id, name, description } = block;
  return (
    <button
      type="button"
      draggable
      data-pick=""
      data-block-item=""
      data-best={best || undefined}
      onDragStart={(e) => {
        e.dataTransfer.setData(BLOCK_DRAG_TYPE, id);
        e.dataTransfer.effectAllowed = 'copy';
        // After dragstart, or changing the source's styles can cancel it.
        setTimeout(() => onDragState(true), 0);
      }}
      onDragEnd={() => onDragState(false)}
      // A double-click (also the one that opened this list) adds it once.
      onClick={(e) => { if (e.detail < 2) onAdd(id); }}
      className={`${cardCls} flex h-[70px] flex-col items-center justify-center gap-1 px-1 hover:border-primary hover:bg-primary-light/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-grab active:cursor-grabbing ${best ? 'border-primary bg-primary-light/50' : ''}`}
      aria-label={`Add ${name} block`}
      title={`${description} — click to add, or drag onto the page`}
    >
      <BlockGlyph type={id} className="h-7 w-7 text-primary" />
      <span data-block-name="" className="text-[13px] font-medium leading-tight text-text-base">{name}</span>
      {added && (
        <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-success text-white" aria-hidden="true"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>
      )}
    </button>
  );
}

function SectionCard({ template, name = template.name, best, themeStyle, onAdd }) {
  return (
    <div className={`${cardCls} p-[5px] hover:border-[hsl(var(--editor-section))]`} style={best ? { borderColor: indigo() } : undefined}>
      <div className="overflow-hidden rounded-[6px]"><SectionPicture template={template} themeStyle={themeStyle} /></div>
      <div className="mt-1 px-0.5 pb-0.5 text-[13px] font-medium leading-tight text-text-base">{name}</div>
      <button
        type="button"
        data-pick=""
        data-best={best || undefined}
        onClick={(e) => { if (e.detail < 2) onAdd(template); }}
        className={`${PICTURE_BUTTON} rounded-[10px]`}
        aria-label={`Add ${name} section`}
        title={`${template.description} — a whole section, with its blocks`}
      />
    </div>
  );
}

/** Beside the control that opened it, on its left as far as the window goes:
 *  new blocks land to the right of there. As tall as fits. */
function placeBeside(anchor, ceiling) {
  const vw = window.innerWidth; const vh = window.innerHeight;
  const margin = 12;
  const width = Math.min(WIDTH, vw - margin * 2);
  const height = Math.max(240, Math.min(TALLEST, vh - ceiling - margin));
  return {
    width, height,
    left: Math.max(margin, Math.min(anchor.left - 10 - width, vw - width - margin)),
    top: Math.max(ceiling, Math.min(anchor.top - margin, vh - margin - height)),
  };
}

export default function BlockPicker({
  targetSectionIndex, sectionCount, targetLabel, lastAdded, onAdd,
  onAddSection, onAllSections, siteTokens, // ready-made sections (page editor)
  onClose, onDismiss, chrome = false, anchor = null, outsideDocs = [], topInset = 60,
}) {
  const [query, setQuery] = useState('');
  const [dragging, setDragging] = useState(false);
  const panelRef = useRef(null);
  const searchRef = useRef(null);
  const floating = !!anchor;
  const withSections = !chrome && !!onAddSection && !!siteTokens;
  const themeStyle = useMemo(() => (withSections ? siteThemeStyle(siteTokens) : null), [withSections, siteTokens]);

  // Placed from the start, never hidden first: a hidden list can't take the
  // keyboard, and with reduced motion it still counts as hidden once placed.
  const pos = anchor ? placeBeside(anchor, topInset) : null;
  const [, windowResized] = useReducer((n) => n + 1, 0);
  useEffect(() => {
    if (!floating) return undefined;
    window.addEventListener('resize', windowResized);
    return () => window.removeEventListener('resize', windowResized);
  }, [floating]);
  useEffect(() => { searchRef.current?.focus(); }, []);

  // Outside click (editor or canvas document) closes the popover.
  useEffect(() => {
    if (!floating) return undefined;
    const docs = [document, ...outsideDocs.filter(Boolean)];
    const onDown = (e) => { if (!panelRef.current?.contains(e.target)) onClose(); };
    // Next tick: the click that opened it must not close it.
    const t = setTimeout(() => docs.forEach((d) => d.addEventListener('mousedown', onDown, true)), 0);
    return () => { clearTimeout(t); docs.forEach((d) => d.removeEventListener('mousedown', onDown, true)); };
  }, [floating, onClose, ...outsideDocs]); // eslint-disable-line react-hooks/exhaustive-deps

  // `chrome` (Header & Footer editor) adds the header and footer's own blocks
  // under their own heading, first; the page's list never has them.
  const categories = chrome ? [CHROME_CATEGORY, ...BLOCK_CATEGORIES] : BLOCK_CATEGORIES;
  const blocks = useMemo(() => offeredBlocks({ chrome }), [chrome]);
  const searching = query.trim().length > 0;
  const found = useMemo(() => {
    if (!searching) return null;
    const list = blocks.map((block) => ({ block, rank: searchRank(query, block) })).filter((m) => m.rank != null).sort((a, b) => a.rank - b.rank);
    const sections = withSections ? findSections(query) : [];
    // What Enter adds: the closest name; a block when a block and a section tie.
    const best = !sections.length || (list.length && list[0].rank <= sections[0].rank) ? list[0] : sections[0];
    return { blocks: list.map((m) => m.block), sections: sections.map((m) => m.template), best };
  }, [searching, query, blocks, withSections]);

  const target = targetSectionIndex ?? sectionCount - 1;
  const where = targetLabel || (chrome ? 'this bar' : `Section ${target + 1}`);
  // Esc and the × give the keyboard back to the button that opened the list
  // (onDismiss); a click outside just closes it, the keyboard goes with it.
  const dismiss = onDismiss ?? onClose;

  // The tile just used shows a tick for a moment.
  const [ticked, setTicked] = useState(null);
  useEffect(() => {
    if (!ticked) return undefined;
    const t = setTimeout(() => setTicked(null), 1600);
    return () => clearTimeout(t);
  }, [ticked]);
  const addBlock = useCallback((id) => { onAdd(id, target, null); setTicked({ id }); }, [onAdd, target]);
  const addSection = (template) => onAddSection(template, target);

  const picks = () => [...(panelRef.current?.querySelectorAll('[data-pick]') || [])];
  const tiles = (list) => (
    // Groups have four each: a row of four, or two of two where it's narrow.
    <ul className="grid grid-cols-2 gap-2 @min-[360px]:grid-cols-4">
      {list.map((b) => <li key={b.id}><Tile block={b} best={found?.best?.block === b} added={ticked?.id === b.id} onAdd={addBlock} onDragState={setDragging} /></li>)}
    </ul>
  );
  const groupTitle = 'mb-1 text-[13px] font-medium leading-5 text-muted';

  const strip = withSections && !searching && (
    <section aria-label="Ready-made sections" className="mt-3.5 rounded-xl p-3 pt-2.5" style={{ background: indigo(0.08) }}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-medium leading-5" style={{ color: 'hsl(var(--editor-section-text))' }}>Or a whole section, ready-made</h3>
        {onAllSections && (
          <button type="button" onClick={() => onAllSections(target)} className="-my-1 shrink-0 rounded-md px-2 py-1 text-[13px] font-semibold hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--editor-section))]" style={{ color: 'hsl(var(--editor-section-text))' }}>See all</button>
        )}
      </div>
      <ul className="grid grid-cols-3 gap-2">
        {QUICK_SECTIONS.map(({ template, name }) => (
          <li key={template.id} className="min-w-0"><SectionCard template={template} name={name} themeStyle={themeStyle} onAdd={addSection} /></li>
        ))}
      </ul>
    </section>
  );

  return (
    <aside
      ref={panelRef}
      className={floating
        ? 'fixed z-[70] flex flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_12px_40px_rgba(16,20,30,0.22)] transition-opacity'
        : 'w-[340px] shrink-0 border-r border-border bg-surface sticky top-[52px] self-start h-[calc(100vh-52px)] flex flex-col'}
      style={floating ? { ...pos, ...(dragging ? { opacity: 0.25, pointerEvents: 'none' } : {}) } : undefined}
      data-floating={floating ? '' : undefined}
      aria-label="Add block"
      onKeyDown={(e) => {
        if (e.key === 'Escape') { e.stopPropagation(); dismiss(); } else arrowKeys(e, picks(), { onLeave: () => searchRef.current?.focus() });
      }}
    >
      <div className="border-b border-border px-4 pb-3 pt-1.5">
        <div className="mb-0.5 flex h-10 items-center gap-2.5">
          <h2 className="shrink-0 text-base font-semibold text-text-base">Add a block</h2>
          {!chrome && (
            // The target section is also outlined (dashed indigo) on the page.
            <p className="min-w-0 truncate rounded-full px-2.5 py-0.5 text-xs font-medium" style={{ background: indigo(0.1), color: 'hsl(var(--editor-section-text))' }} title={`Blocks go into ${where}`}>
              <span className="sr-only">Adding to </span>{where}
            </p>
          )}
          <button type="button" onClick={dismiss} className="-mr-2 ml-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label="Close add block panel" title="Close (Esc)"><X className="h-4 w-4" /></button>
        </div>
        <label className="relative block">
          <span className="sr-only">{withSections ? 'Find a block or a section' : 'Find a block'}</span>
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && found?.best) { e.preventDefault(); if (found.best.block) addBlock(found.best.block.id); else addSection(found.best.template); }
              if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); picks()[0]?.focus(); }
            }}
            placeholder={withSections ? 'Find a block or a section' : 'Find a block'}
            className="h-10 w-full rounded-[10px] border border-border bg-surface pl-9 pr-3 text-sm text-text-base focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </label>
        <p className="sr-only" role="status" aria-live="polite">{lastAdded ? `Added ${lastAdded} to ${where}.` : ''}</p>
      </div>

      <div className="@container min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-2.5" aria-label="Blocks" role="region">
        {found ? (
          <>
            {!found.best && <p className="py-3 text-sm text-muted">Nothing fits “{query.trim()}”. Try another word.</p>}
            {found.blocks.length > 0 && (
              <section aria-label="Blocks found" className="mb-3">
                <h3 className={groupTitle}>Blocks</h3>
                {tiles(found.blocks)}
              </section>
            )}
            {found.sections.length > 0 && (
              <section aria-label="Sections found" className="mb-3">
                <h3 className={groupTitle}>Ready-made sections</h3>
                <ul className="grid grid-cols-3 gap-2">
                  {found.sections.map((t) => (
                    <li key={t.id} className="min-w-0"><SectionCard template={t} best={found.best.template === t} themeStyle={themeStyle} onAdd={addSection} /></li>
                  ))}
                </ul>
              </section>
            )}
          </>
        ) : categories.map((c) => (
          <section key={c} aria-label={c} className="mb-2 last:mb-0">
            <h3 className={groupTitle}>{c}</h3>
            {tiles(blocks.filter((b) => b.category === c))}
          </section>
        ))}
        {strip}
      </div>
    </aside>
  );
}
