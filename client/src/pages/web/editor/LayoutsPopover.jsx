/**
 * View Layouts popover (Squarespace comparison §10 P3-18): opened from
 * "Layouts" in the section toolbar. Shows each generated arrangement of the
 * section's blocks (fluid/layoutVariants.js) as a small schematic — one box
 * per block, the selected-colour teal — and applies one on click. Undo
 * (Ctrl+Z) brings the previous arrangement back. Esc / outside click closes.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { generateLayouts } from './fluid/layoutVariants';
import { blockTypeLabel } from './editorUtils';

function Schematic({ blocks, placements, gridColumns }) {
  const rows = Math.max(...placements.map((p) => p.rowEnd)) - 1;
  const W = 120; const H = Math.max(36, Math.min(90, rows * 9));
  const cw = W / gridColumns; const rh = H / rows;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true" className="block">
      <rect x="0" y="0" width={W} height={H} rx="3" fill="hsl(var(--surface-raised))" />
      {placements.map((p, i) => (
        <rect
          key={blocks[i].id || i}
          x={(p.colStart - 1) * cw + 1.5}
          y={(p.rowStart - 1) * rh + 1.5}
          width={Math.max(2, (p.colEnd - p.colStart) * cw - 3)}
          height={Math.max(2, (p.rowEnd - p.rowStart) * rh - 3)}
          rx="2"
          fill="hsl(var(--editor-block) / 0.18)"
          stroke="hsl(var(--editor-block))"
          strokeWidth="1"
        />
      ))}
    </svg>
  );
}

export default function LayoutsPopover({ section, sectionLabel, anchor, onApply, onClose, outsideDocs = [], topInset = 60, rightInset = 0 }) {
  const ref = useRef(null);
  const [pos, setPos] = useState(null);
  const blocks = section?.blocks || [];
  const G = section?.fluidConfig?.gridColumns || 24;
  const layouts = generateLayouts(blocks, G);

  useLayoutEffect(() => {
    const w = 300; const vw = window.innerWidth; const vh = window.innerHeight;
    const left = Math.min(Math.max(12, anchor?.left ?? 64), vw - rightInset - w - 12);
    const top = Math.min(Math.max(topInset, (anchor?.bottom ?? topInset) + 8), vh - 200);
    setPos({ left, top, maxHeight: vh - top - 12 });
  }, [anchor?.left, anchor?.bottom, topInset, rightInset]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const docs = [document, ...outsideDocs.filter(Boolean)];
    const onDown = (e) => { if (!ref.current?.contains(e.target)) onClose(); };
    const t = setTimeout(() => docs.forEach((d) => d.addEventListener('mousedown', onDown, true)), 0);
    return () => { clearTimeout(t); docs.forEach((d) => d.removeEventListener('mousedown', onDown, true)); };
  }, [onClose, ...outsideDocs]); // eslint-disable-line react-hooks/exhaustive-deps
  // Once it has its place: until then it is hidden, and can't take the keyboard.
  useEffect(() => { if (pos) ref.current?.querySelector('button[data-layout]')?.focus(); }, [!pos]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={`Layouts for ${sectionLabel}`}
      className="fixed z-[70] w-[300px] overflow-y-auto rounded-xl border border-border bg-surface p-3 shadow-[0_12px_40px_rgba(16,20,30,0.22)]"
      style={pos ? { left: pos.left, top: pos.top, maxHeight: pos.maxHeight } : { visibility: 'hidden' }}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}
    >
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-[13px] font-semibold text-text-base">Layouts</h2>
        <button type="button" onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-surface-raised text-muted" aria-label="Close layouts"><X className="w-4 h-4" /></button>
      </div>
      <p className="mb-3 text-[11px] text-subtle">
        Re-arrange this section’s {blocks.length} block{blocks.length === 1 ? '' : 's'} ({blocks.slice(0, 3).map((b) => blockTypeLabel(b.type)).join(', ')}{blocks.length > 3 ? '…' : ''}). Undo brings the old one back.
      </p>
      {layouts.length === 0 ? (
        <p className="text-xs text-muted">Add a block to this section to see layouts.</p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {layouts.map((l) => (
            <button
              key={l.id}
              type="button"
              data-layout={l.id}
              onClick={() => onApply(l.placements, l.name, l.id)}
              className="flex flex-col items-center gap-1.5 rounded-lg border border-border p-2 hover:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              aria-label={`Use the "${l.name}" layout`}
            >
              <Schematic blocks={blocks} placements={l.placements} gridColumns={G} />
              <span className="text-[11px] font-medium text-text-base">{l.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
