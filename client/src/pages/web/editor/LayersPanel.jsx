/**
 * LayersPanel.jsx — the page Outline (UX plan 5.5).
 *
 * Every section and its blocks, under the same names as the section rail and
 * the settings panel ("Section 2 · Welcome"). Supports:
 * - Selection (click, or Enter / Space)
 * - Rename a section in place: double-click its name, or F2
 * - Reorder sections: drag a row (or Move up / Move down for keyboard users)
 * - Duplicate and delete
 * The selected row is highlighted (indigo section / teal block — the canvas
 * colours) and keeps its actions visible; other rows show them on hover/focus.
 *
 * Accessibility: role="tree" / "treeitem" with aria-level, aria-expanded and
 * aria-selected; all actions are labelled buttons.
 */

import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown, ChevronRight, Copy, Trash2,
  ArrowUp, ArrowDown, X, GripVertical,
} from 'lucide-react';
import { blockTypeLabel } from './BlockSettingsPanel';
import { sectionLabel, sectionName } from './editorUtils';

const SECTION_DRAG_TYPE = 'application/x-outline-section';

function RenameInput({ initial, onDone }) {
  const [value, setValue] = useState(initial);
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);
  return (
    <input
      ref={ref}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') onDone(value);
        if (e.key === 'Escape') onDone(null);
      }}
      onBlur={() => onDone(value)}
      aria-label="Section name"
      placeholder="Name (shown only in the editor)"
      className="flex-1 min-w-0 h-7 px-2 text-sm border border-border rounded bg-surface text-text-base focus:outline-none focus:ring-2"
      style={{ '--tw-ring-color': 'hsl(var(--editor-section))' }}
    />
  );
}

export default function LayersPanel({
  sections = [],
  selectedBlockIds = new Set(),
  selectedSectionIndex = null,
  onSelectSection,
  onSelectBlock,
  onMoveSection,
  onMoveSectionTo,
  onRenameSection,
  onDuplicateSection,
  onDeleteSection,
  onDuplicateBlock,
  onDeleteBlock,
  onClose,
  prototype = false,
  onAddSection,
  onAddBlock,
}) {
  // Collapsed sections by id (default: all open — new sections too, and the
  // state survives reordering).
  const [collapsed, setCollapsed] = useState(() => new Set());
  const keyOf = (section, i) => section.id || `i${i}`;
  const toggleSection = (key) => setCollapsed((prev) => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });

  const [renaming, setRenaming] = useState(null); // section index
  const [dragFrom, setDragFrom] = useState(null);
  const [dropAt, setDropAt] = useState(null); // insertion index 0…n

  const stripMarkup = (value) => String(value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const getBlockLabel = (block, bIdx) => {
    if (!prototype) return `${blockTypeLabel(block?.type)} ${bIdx + 1}`;
    const content = block?.content || {};
    const label = [
      content.title,
      content.content,
      content.alt,
      content.caption,
      content.subtitle,
    ].map(stripMarkup).find(Boolean);
    return label || blockTypeLabel(block?.type) || `Block ${bIdx + 1}`;
  };
  const iconBtn = 'w-7 h-7 flex items-center justify-center hover:bg-surface rounded transition-colors disabled:opacity-30';

  const endDrag = () => { setDragFrom(null); setDropAt(null); };
  const onRowDragOver = (e, sIdx) => {
    if (dragFrom == null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const r = e.currentTarget.getBoundingClientRect();
    setDropAt(e.clientY < r.top + r.height / 2 ? sIdx : sIdx + 1);
  };
  const onDrop = (e) => {
    if (dragFrom == null || dropAt == null) return;
    e.preventDefault();
    // Dropping below itself: the list shrinks by one before inserting.
    const to = dropAt > dragFrom ? dropAt - 1 : dropAt;
    if (to !== dragFrom) onMoveSectionTo?.(dragFrom, to);
    endDrag();
  };
  const dropLine = (i) => dragFrom != null && dropAt === i && dropAt !== dragFrom && dropAt !== dragFrom + 1 && (
    <div className="h-0.5 my-0.5 rounded-full" style={{ background: 'hsl(var(--editor-section))' }} data-drop-line="" aria-hidden="true" />
  );

  return (
    <aside
      className={prototype
        ? 'prototype-panel prototype-outline-panel flex flex-col'
        : 'w-72 shrink-0 bg-surface border-r border-border flex flex-col sticky top-[52px] self-start h-[calc(100vh-52px)]'}
      aria-label="Outline panel"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-surface-raised">
        <div>
          <h2 className="text-sm font-semibold text-text-base">{prototype ? 'Page outline' : 'Outline'}</h2>
          {!prototype && <p className="text-[11px] text-subtle">Drag to reorder · double-click to rename</p>}
        </div>
        <button
          onClick={onClose}
          className="w-9 h-9 flex items-center justify-center hover:bg-surface rounded-md transition-colors"
          aria-label="Close outline panel"
          title="Close"
        >
          <X className="w-4 h-4 text-muted" />
        </button>
      </div>

      {/* Tree */}
      <div className="flex-1 overflow-y-auto p-2" role="tree" aria-label="Page structure" onDragOver={(e) => { if (dragFrom != null) e.preventDefault(); }} onDrop={onDrop}>
        {sections.length === 0 && (
          <p className="text-sm text-muted p-4 text-center">No sections yet. Add a section to get started.</p>
        )}
        {sections.map((section, sIdx) => {
          const key = keyOf(section, sIdx);
          const isExpanded = !collapsed.has(key);
          const sectionBlocks = section.blocks || [];
          const isSelected = selectedSectionIndex === sIdx;
          const label = sectionLabel(section, sIdx);
          return (
            <div key={key} className="mb-1" role="treeitem" aria-level={1} aria-expanded={isExpanded} aria-selected={isSelected} aria-label={label}>
              {dropLine(sIdx)}
              {/* Section row */}
              <div
                draggable={renaming !== sIdx}
                onDragStart={(e) => { setDragFrom(sIdx); e.dataTransfer.setData(SECTION_DRAG_TYPE, String(sIdx)); e.dataTransfer.effectAllowed = 'move'; }}
                onDragEnd={endDrag}
                onDragOver={(e) => onRowDragOver(e, sIdx)}
                className={`flex items-center gap-1 pl-0.5 pr-1 py-1 rounded group cursor-pointer min-h-[36px] ${isSelected ? '' : 'hover:bg-surface-raised'} ${dragFrom === sIdx ? 'opacity-40' : ''} ${prototype ? 'prototype-outline-section-row' : ''}`}
                style={isSelected ? { background: 'hsl(var(--editor-section) / 0.1)', boxShadow: 'inset 2px 0 0 hsl(var(--editor-section))' } : undefined}
                data-section-row={sIdx}
                data-selected={isSelected ? 'true' : undefined}
                onClick={() => onSelectSection?.(sIdx)}
                onDoubleClick={() => setRenaming(sIdx)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelectSection?.(sIdx); }
                  if (e.key === 'F2') { e.preventDefault(); setRenaming(sIdx); }
                }}
                tabIndex={0}
                title="Click to select · double-click (or F2) to rename · drag to reorder"
              >
                <GripVertical className="w-3.5 h-3.5 text-subtle shrink-0 cursor-grab" aria-hidden="true" />
                <button
                  onClick={(e) => { e.stopPropagation(); toggleSection(key); }}
                  className="p-1 hover:bg-surface rounded transition-colors flex-shrink-0"
                  aria-label={isExpanded ? 'Collapse section' : 'Expand section'}
                >
                  {isExpanded ? <ChevronDown className="w-3.5 h-3.5 text-muted" /> : <ChevronRight className="w-3.5 h-3.5 text-muted" />}
                </button>
                {renaming === sIdx ? (
                  <RenameInput
                    initial={sectionName(section)}
                    onDone={(v) => { setRenaming(null); if (v != null) onRenameSection?.(sIdx, v); }}
                  />
                ) : (
                  <span className="flex-1 min-w-0 text-sm truncate" style={isSelected ? { color: 'hsl(var(--editor-section-text))', fontWeight: 600 } : undefined}>
                    {/* Same name as the section rail and settings panel. The
                        prototype row shows just the section's own name so the
                        actions can wrap onto their own line. */}
                    <span className={isSelected ? '' : 'text-text-base'}>{prototype ? (sectionName(section) || `Section ${sIdx + 1}`) : label}</span>
                    {!prototype && <span className="text-muted font-normal">{sectionBlocks.length > 0 ? ` · ${sectionBlocks.length} block${sectionBlocks.length !== 1 ? 's' : ''}` : ' · empty'}</span>}
                  </span>
                )}
                {/* Section actions: always shown on the selected row. In the
                    prototype they wrap onto their own line (see prototype.css). */}
                <div className={prototype ? 'prototype-outline-section-actions flex items-center' : `flex items-center transition-opacity ${isSelected ? '' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'}`} data-row-actions="">
                  <button onClick={(e) => { e.stopPropagation(); onMoveSection?.(sIdx, -1); }} disabled={sIdx === 0} className={iconBtn} aria-label="Move section up" title="Move up">
                    <ArrowUp className="w-3.5 h-3.5 text-muted" />
                  </button>
                  <button onClick={(e) => { e.stopPropagation(); onMoveSection?.(sIdx, 1); }} disabled={sIdx === sections.length - 1} className={iconBtn} aria-label="Move section down" title="Move down">
                    <ArrowDown className="w-3.5 h-3.5 text-muted" />
                  </button>
                  <button onClick={(e) => { e.stopPropagation(); onDuplicateSection?.(sIdx); }} className={iconBtn} aria-label="Duplicate section" title="Duplicate">
                    <Copy className="w-3.5 h-3.5 text-muted" />
                  </button>
                  <button onClick={(e) => { e.stopPropagation(); onDeleteSection?.(sIdx); }} className={iconBtn} aria-label="Delete section" title="Delete">
                    <Trash2 className="w-3.5 h-3.5 text-danger" />
                  </button>
                </div>
              </div>

              {/* Block rows */}
              {isExpanded && sectionBlocks.map((block, bIdx) => {
                const blockSelected = selectedBlockIds.has(block.id);
                return (
                  <div
                    key={block.id || bIdx}
                    className={`flex items-center gap-1 px-2 py-1 rounded group cursor-pointer min-h-[34px] ${blockSelected ? '' : 'hover:bg-surface-raised'}`}
                    style={{ marginLeft: 28, ...(blockSelected ? { background: 'hsl(var(--editor-block) / 0.1)', boxShadow: 'inset 2px 0 0 hsl(var(--editor-block))' } : {}) }}
                    onClick={() => onSelectBlock?.(sIdx, bIdx)}
                    onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onSelectBlock?.(sIdx, bIdx); } }}
                    tabIndex={0}
                    role="treeitem"
                    aria-level={2}
                    aria-selected={blockSelected}
                  >
                    <span className="flex-1 text-sm truncate" style={blockSelected ? { color: 'hsl(var(--editor-block-text))', fontWeight: 600 } : { color: 'hsl(var(--text-base))' }}>
                      {getBlockLabel(block, bIdx)}
                    </span>
                    {/* No move up/down: block order is the grid position (drag on the
                        canvas or the Position tab), so reordering the list did nothing. */}
                    <div className={`flex items-center transition-opacity ${blockSelected ? '' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'}`} data-row-actions="">
                      <button onClick={(e) => { e.stopPropagation(); onDuplicateBlock?.(sIdx, bIdx); }} className={iconBtn} aria-label="Duplicate block" title="Duplicate">
                        <Copy className="w-3.5 h-3.5 text-muted" />
                      </button>
                      <button onClick={(e) => { e.stopPropagation(); onDeleteBlock?.(sIdx, bIdx); }} className={iconBtn} aria-label="Delete block" title="Delete">
                        <Trash2 className="w-3.5 h-3.5 text-danger" />
                      </button>
                    </div>
                  </div>
                );
              })}
              {isExpanded && sectionBlocks.length === 0 && (
                <p className="text-xs text-muted px-2 py-1" style={{ marginLeft: 28 }}>No blocks in this section</p>
              )}
            </div>
          );
        })}
        {dropLine(sections.length)}
        {/* Drop zone below the last section */}
        {dragFrom != null && (
          <div className="h-8" onDragOver={(e) => { e.preventDefault(); setDropAt(sections.length); }} aria-hidden="true" />
        )}
      </div>
      {prototype && (
        <div className="prototype-outline-footer">
          <div className="flex gap-2">
            {onAddBlock && (
              <button type="button" className="prototype-add-block" onClick={(e) => onAddBlock(e.currentTarget)}>
                + Block
              </button>
            )}
            <button type="button" className="prototype-add-section" onClick={onAddSection}>
              + Section
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
