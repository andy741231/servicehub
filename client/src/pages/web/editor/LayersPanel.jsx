/**
 * LayersPanel.jsx — the Outline: every section of the page and its blocks.
 *
 * A block shows its picture (blockGlyphs) and what it says, or its kind when it
 * has no words. Click a row (or Enter / Space) to select it on the page.
 * Sections: drag a row to another place, double-click (or F2) to rename; the
 * rest is in the row's ⋯ menu. The selected row has the colour its outline has
 * on the page: indigo for a section, teal for a block.
 *
 * Accessibility: role="tree" / "treeitem" with aria-level, aria-expanded and
 * aria-selected; all actions are labelled buttons.
 */

import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown, ChevronRight, Copy, Trash2, ArrowUp, ArrowDown, X, GripVertical, MoreHorizontal, PencilLine,
} from 'lucide-react';
import { BlockGlyph } from './blockGlyphs';
import EditorMenu from './EditorMenu';
import { blockTypeLabel, sectionLabel, sectionName } from './editorUtils';
import useRowDrag from './useRowDrag';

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
  const drag = useRowDrag((from, to) => onMoveSectionTo?.(from, to));

  const stripMarkup = (value) => String(value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const getBlockLabel = (block) => {
    const content = block?.content || {};
    const label = [
      content.title,
      content.content,
      content.alt,
      content.caption,
      content.subtitle,
      content.buttonText,
    ].map(stripMarkup).find(Boolean);
    return label || blockTypeLabel(block?.type);
  };
  const rowMenu = (label, items) => (
    <span className="web-editor-row-menu">
      <EditorMenu label={label} title="More" items={items} className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-surface-tertiary hover:text-text-base">
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
      </EditorMenu>
    </span>
  );

  const dropLine = (i) => drag.gap === i && (
    <div className="h-0.5 my-0.5 rounded-full" style={{ background: 'hsl(var(--editor-section))' }} data-drop-line="" aria-hidden="true" />
  );

  return (
    <aside className="web-editor-panel web-editor-outline" aria-label="Outline panel">
      <div className="web-editor-panel-head">
        <h2 className="flex-1 text-sm font-semibold text-text-base">Outline</h2>
        <button
          type="button"
          onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-surface-raised"
          aria-label="Close outline panel"
          title="Close"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tree */}
      <div className="web-editor-panel-body p-2" role="tree" aria-label="Page structure" {...drag.list}>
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
                {...(renaming !== sIdx && drag.grip(sIdx))}
                {...drag.row(sIdx)}
                className={`web-editor-row flex items-center gap-1 pl-0.5 pr-1 rounded-md cursor-pointer min-h-[36px] ${isSelected ? '' : 'hover:bg-surface-raised'} ${drag.from === sIdx ? 'opacity-40' : ''}`}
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
                  type="button"
                  onClick={(e) => { e.stopPropagation(); toggleSection(key); }}
                  className="p-1 hover:bg-surface-tertiary rounded transition-colors flex-shrink-0"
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
                  <span className={`flex-1 min-w-0 truncate text-[13px] font-semibold ${isSelected ? '' : 'text-text-base'}`} style={isSelected ? { color: 'hsl(var(--editor-section-text))' } : undefined}>
                    {sectionName(section) || `Section ${sIdx + 1}`}
                  </span>
                )}
                {renaming !== sIdx && rowMenu(`Section actions: ${label}`, [
                  { label: 'Rename', Icon: PencilLine, onSelect: () => setRenaming(sIdx), shortcut: 'F2' },
                  { label: 'Move up', Icon: ArrowUp, onSelect: () => onMoveSection?.(sIdx, -1), disabled: sIdx === 0 },
                  { label: 'Move down', Icon: ArrowDown, onSelect: () => onMoveSection?.(sIdx, 1), disabled: sIdx === sections.length - 1 },
                  { label: 'Duplicate section', Icon: Copy, onSelect: () => onDuplicateSection?.(sIdx) },
                  { separator: true },
                  { label: 'Delete section', Icon: Trash2, onSelect: () => onDeleteSection?.(sIdx), danger: true },
                ])}
              </div>

              {/* Block rows */}
              {isExpanded && sectionBlocks.map((block, bIdx) => {
                const blockSelected = selectedBlockIds.has(block.id);
                return (
                  <div
                    key={block.id || bIdx}
                    className={`web-editor-row flex items-center gap-2 pl-2 pr-1 rounded-md cursor-pointer min-h-[34px] ${blockSelected ? '' : 'hover:bg-surface-raised'}`}
                    data-selected={blockSelected ? 'true' : undefined}
                    style={{ marginLeft: 26, ...(blockSelected ? { background: 'hsl(var(--editor-block) / 0.1)', boxShadow: 'inset 2px 0 0 hsl(var(--editor-block))' } : {}) }}
                    onClick={() => onSelectBlock?.(sIdx, bIdx)}
                    onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onSelectBlock?.(sIdx, bIdx); } }}
                    tabIndex={0}
                    role="treeitem"
                    aria-level={2}
                    aria-selected={blockSelected}
                  >
                    <span className={blockSelected ? '' : 'text-muted'} style={blockSelected ? { color: 'hsl(var(--editor-block-text))' } : undefined} title={blockTypeLabel(block.type)}>
                      <BlockGlyph type={block.type} className="h-[18px] w-[18px]" />
                    </span>
                    <span className={`flex-1 min-w-0 truncate text-[13px] ${blockSelected ? 'font-semibold' : 'text-text-base'}`} style={blockSelected ? { color: 'hsl(var(--editor-block-text))' } : undefined}>
                      {getBlockLabel(block)}
                    </span>
                    {/* No move up/down: a block's place is where it lies on the page. */}
                    {rowMenu(`Block actions: ${getBlockLabel(block)}`, [
                      { label: 'Duplicate block', Icon: Copy, onSelect: () => onDuplicateBlock?.(sIdx, bIdx) },
                      { separator: true },
                      { label: 'Delete block', Icon: Trash2, onSelect: () => onDeleteBlock?.(sIdx, bIdx), danger: true },
                    ])}
                  </div>
                );
              })}
              {isExpanded && sectionBlocks.length === 0 && (
                <p className="text-xs text-subtle px-2 py-1" style={{ marginLeft: 26 }}>Nothing in it yet</p>
              )}
            </div>
          );
        })}
        {dropLine(sections.length)}
        {/* Drop zone below the last section */}
        {drag.from != null && <div className="h-8" {...drag.end(sections.length)} aria-hidden="true" />}
      </div>
      <div className="flex gap-2 border-t border-border p-2.5">
        {onAddBlock && (
          <button type="button" className="h-10 flex-1 rounded-[9px] border text-[13px] font-semibold hover:bg-surface-raised" style={{ borderColor: 'hsl(var(--editor-block) / .5)', color: 'hsl(var(--editor-block-text))' }} onClick={(e) => onAddBlock(e.currentTarget)}>
            + Block
          </button>
        )}
        <button type="button" className="h-10 flex-1 rounded-[9px] text-[13px] font-semibold text-white hover:brightness-95" style={{ background: 'hsl(var(--editor-section))' }} onClick={onAddSection}>
          + Section
        </button>
      </div>
    </aside>
  );
}
