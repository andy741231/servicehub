/**
 * SectionControls — a section's controls, on the section itself (the
 * Squarespace model, replacing the section rail). They show on the section
 * under the pointer; with the pointer elsewhere, on the selected section.
 *
 *   top-left:  "+ Add block"
 *   top-right: [Section 2 ▾] Edit section · Layouts · ↑ ↓ · Duplicate · Remove
 *
 * Rendered inside the canvas (FluidSection), so menus use the element's own
 * document. `site-editor-ui` keeps them at their real size on a scaled canvas.
 * The whole set is one toolbar ("Section tools") for keyboard / screen-reader
 * users; the two clusters are just placed apart.
 */
import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown, Plus, ArrowUp, ArrowDown, Copy, EyeOff, Eye, BookmarkPlus, ClipboardPaste, PencilLine,
} from 'lucide-react';
import { sectionLabel } from '../editorUtils.js';

const indigo = (a = 1) => (a === 1 ? 'hsl(var(--editor-section))' : `hsl(var(--editor-section) / ${a})`);
const card = 'max-w-full flex-wrap bg-white rounded-md shadow-[0_4px_18px_rgba(16,20,30,0.16),0_1px_2px_rgba(16,20,30,0.08)] flex items-center gap-0.5 p-1 pointer-events-auto';
const textBtn = 'inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[4px] text-[11px] font-bold uppercase tracking-[0.05em] text-text-base hover:bg-surface-raised focus:outline-none focus-visible:ring-2 whitespace-nowrap';
const iconBtn = 'w-8 h-8 inline-flex items-center justify-center rounded-[4px] text-text-base hover:bg-surface-raised disabled:opacity-30 disabled:hover:bg-transparent focus:outline-none focus-visible:ring-2';

function SectionMenu({ label, items }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const doc = boxRef.current?.ownerDocument;
    boxRef.current?.querySelector('[role="menuitem"]:not([disabled])')?.focus();
    const onDown = (e) => { if (!boxRef.current?.contains(e.target)) setOpen(false); };
    doc?.addEventListener('mousedown', onDown, true);
    return () => doc?.removeEventListener('mousedown', onDown, true);
  }, [open]);
  const onKeyDown = (e) => {
    if (!open) return;
    const list = [...(boxRef.current?.querySelectorAll('[role="menuitem"]:not([disabled])') || [])];
    const i = list.indexOf(e.target.ownerDocument.activeElement);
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
        className="inline-flex items-center gap-1.5 h-8 pl-2.5 pr-2 rounded-[4px] text-[12px] font-semibold text-white max-w-[200px]"
        style={{ background: indigo() }}
      >
        <span className="truncate">{label}</span>
        <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" aria-label="Section menu" className="absolute right-0 top-full mt-1 min-w-[210px] rounded-md bg-surface text-text-base border border-border p-1 shadow-[0_6px_20px_rgba(16,20,30,0.18)] z-10">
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

export default function SectionControls({
  section, index, isLast, stepAside = false,
  onAddBlock, onOpenSettings, onLayouts, onMove, onDuplicate, onDelete,
  onSave, onRename, onToggleHidden, onPaste, canPaste,
}) {
  const label = sectionLabel(section, index);
  const hidden = !!section.fluidConfig?.hidden;
  const hasBlocks = (section.blocks || []).length > 0;
  const stop = (e) => e.stopPropagation();
  return (
    <div
      role="toolbar"
      aria-label="Section tools"
      data-toolbar-for={index}
      className="site-editor-chrome absolute inset-x-0 top-0 z-[2001] flex flex-wrap items-start justify-between gap-2 px-3 pt-3 pointer-events-none"
      // Steps aside while a block is dragged in, so a drop on the section's
      // top edge reaches the section.
      style={{ '--tw-ring-color': indigo(), ...(stepAside ? { opacity: 0.25 } : {}) }}
      onMouseDown={stop}
    >
      <div className={`${card} site-editor-ui`} style={{ transformOrigin: 'top left', ...(stepAside ? { pointerEvents: 'none' } : {}) }}>
        <button type="button" className={textBtn} style={{ color: 'hsl(var(--editor-block))' }} onClick={(e) => onAddBlock(index, e.currentTarget)} aria-label="Add Block" title="Add a block to this section">
          <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add block
        </button>
      </div>
      <div className={`${card} site-editor-ui ml-auto justify-end`} style={{ transformOrigin: 'top right', ...(stepAside ? { pointerEvents: 'none' } : {}) }}>
        <SectionMenu
          label={label}
          items={[
            { label: 'Rename section…', Icon: PencilLine, onSelect: () => onRename(index) },
            { label: hidden ? 'Show on the site' : 'Hide on the site', Icon: hidden ? Eye : EyeOff, onSelect: () => onToggleHidden(index) },
            ...(onSave ? [{ label: 'Save section for reuse', Icon: BookmarkPlus, onSelect: () => onSave(index) }] : []),
            ...(onPaste ? [{ label: 'Paste block here', Icon: ClipboardPaste, onSelect: () => onPaste(index), disabled: !canPaste }] : []),
          ]}
        />
        <button type="button" className={textBtn} onClick={() => onOpenSettings(index)} aria-label="Section settings" title="Design, background and colors">
          Edit section
        </button>
        {onLayouts && hasBlocks && (
          <button type="button" className={textBtn} onClick={(e) => onLayouts(index, e.currentTarget)} aria-label="Layouts" title="Re-arrange this section's blocks">
            Layouts
          </button>
        )}
        <span className="w-px h-5 bg-border mx-0.5" aria-hidden="true" />
        <button type="button" className={iconBtn} onClick={() => onMove(index, -1)} disabled={index === 0} aria-label="Move section up" title="Move up"><ArrowUp className="w-4 h-4" /></button>
        <button type="button" className={iconBtn} onClick={() => onMove(index, 1)} disabled={isLast} aria-label="Move section down" title="Move down"><ArrowDown className="w-4 h-4" /></button>
        <button type="button" className={iconBtn} onClick={() => onDuplicate(index)} aria-label="Duplicate section" title="Duplicate section"><Copy className="w-4 h-4" /></button>
        <button type="button" className={textBtn} onClick={() => onDelete(index)} aria-label="Remove section" title="Remove section" style={{ color: 'hsl(var(--danger, 0 84% 60%))' }}>
          Remove
        </button>
      </div>
    </div>
  );
}
