/**
 * SectionControls — a section's controls, on the section itself (the
 * Squarespace model, replacing the section rail). They show on the section
 * under the pointer; with the pointer elsewhere, on the selected section.
 *
 *   left:  "+ Add block"          right: Edit section · Layouts · [Section 2 ▾]
 *
 * The rest (rename, hide, move, copy …) is in the menu under the section's
 * name. `compact` (a phone, or the phone view): shorter words, and Layouts in
 * the menu too.
 *
 * Rendered inside the canvas (FluidSection). `site-editor-ui` keeps them at
 * their real size on a scaled canvas. The whole set is one toolbar ("Section
 * tools") for keyboard / screen-reader users; the two halves just lie apart.
 */
import { useRef } from 'react';
import {
  ChevronDown, Plus, ArrowUp, ArrowDown, Copy, EyeOff, Eye, BookmarkPlus, ClipboardPaste, LayoutGrid, PencilLine, SlidersHorizontal, Trash2,
} from 'lucide-react';
import EditorMenu from '../EditorMenu.jsx';
import { CARD, TEXT_BUTTON, coveredTop, useFollowPage } from './pageControls.js';
import { sectionLabel } from '../editorUtils.js';

/**
 * In view while a tall section scrolls: they slide down the section, just below
 * the editor's top bar, and stop at its bottom edge.
 */
function stayInSection(el) {
  const box = el.closest('[data-section-index]').getBoundingClientRect();
  const room = Math.max(0, box.height - el.offsetHeight - 12);
  const y = Math.round(Math.max(0, Math.min(room, coveredTop(el) - box.top)));
  el.style.transform = y ? `translateY(${y}px)` : '';
}

export default function SectionControls({
  section, index, isLast, stepAside = false,
  onAddBlock, onOpenSettings, onLayouts, onMove, onDuplicate, onDelete,
  onSave, onRename, onToggleHidden, onPaste, canPaste,
  compact = false,
}) {
  const label = sectionLabel(section, index);
  const hidden = !!section.fluidConfig?.hidden;
  const hasBlocks = (section.blocks || []).length > 0;
  const stop = (e) => e.stopPropagation();
  const barRef = useRef(null);
  useFollowPage(barRef, stayInSection, []);
  const layouts = onLayouts && hasBlocks;
  const openLayouts = (e) => onLayouts(index, e?.currentTarget || barRef.current);
  const fade = stepAside ? { pointerEvents: 'none' } : {};
  return (
    <div
      ref={barRef}
      role="toolbar"
      aria-label="Section tools"
      data-toolbar-for={index}
      data-compact={compact ? '' : undefined}
      className="web-editor-actions site-editor-chrome pointer-events-none absolute inset-x-0 top-0 z-[2001] flex items-start justify-between gap-2 px-3 pt-3"
      // Steps aside while a block is dragged in, so a drop on the section's
      // top edge reaches the section.
      style={{ '--tw-ring-color': 'hsl(var(--editor-section))', ...(stepAside ? { opacity: 0.25 } : {}) }}
      onMouseDown={stop}
    >
      <div className={`${CARD} site-editor-ui`} style={{ transformOrigin: 'top left', ...fade }}>
        <button type="button" className={TEXT_BUTTON} style={{ color: 'hsl(var(--editor-block-text))' }} onClick={(e) => onAddBlock(index, e.currentTarget)} aria-label="Add Block" title="Add a block to this section">
          <Plus className="h-4 w-4" aria-hidden="true" /> {compact ? 'Block' : 'Add block'}
        </button>
      </div>
      <div className={`${CARD} site-editor-ui min-w-0`} style={{ transformOrigin: 'top right', ...fade }}>
        <button type="button" className={TEXT_BUTTON} onClick={() => onOpenSettings(index)} aria-label="Section settings" title="Size, background and colors">
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" /> {compact ? 'Edit' : 'Edit section'}
        </button>
        {layouts && !compact && (
          <button type="button" className={TEXT_BUTTON} onClick={openLayouts} aria-label="Layouts" title="Arrange this section's blocks another way">
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" /> Layouts
          </button>
        )}
        <EditorMenu
          label={`Section menu: ${label}`}
          title="Rename, hide, move, copy"
          className="inline-flex h-8 min-w-0 max-w-[180px] items-center gap-1 rounded-md pl-2.5 pr-1.5 text-[12.5px] font-semibold text-white"
          style={{ background: 'hsl(var(--editor-section))' }}
          items={[
            { label: 'Rename section…', Icon: PencilLine, onSelect: () => onRename(index) },
            { label: hidden ? 'Show on the site' : 'Hide on the site', Icon: hidden ? Eye : EyeOff, onSelect: () => onToggleHidden(index) },
            ...(layouts && compact ? [{ label: 'Layouts', Icon: LayoutGrid, onSelect: () => openLayouts() }] : []),
            ...(onSave ? [{ label: 'Save section for reuse', Icon: BookmarkPlus, onSelect: () => onSave(index) }] : []),
            ...(onPaste ? [{ label: 'Paste block here', Icon: ClipboardPaste, onSelect: () => onPaste(index), disabled: !canPaste }] : []),
            { separator: true },
            { label: 'Move section up', Icon: ArrowUp, onSelect: () => onMove(index, -1), disabled: index === 0 },
            { label: 'Move section down', Icon: ArrowDown, onSelect: () => onMove(index, 1), disabled: isLast },
            { label: 'Duplicate section', Icon: Copy, onSelect: () => onDuplicate(index) },
            { separator: true },
            { label: 'Remove section', Icon: Trash2, onSelect: () => onDelete(index), danger: true },
          ]}
        >
          <span className="truncate">{label}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
        </EditorMenu>
      </div>
    </div>
  );
}
