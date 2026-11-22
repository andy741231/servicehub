import { Plus } from 'lucide-react';

/**
 * SectionGap — the single "Add Section" pill for one boundary between
 * sections (index g = the gap below section g; -1 = above the first section).
 *
 * It used to be two pills — the upper section's "add below" and the lower
 * section's "add above" — which painted on top of each other when one
 * neighbour was selected and the other hovered. Now WebEditor renders one
 * gap element between each pair of sections and decides when it shows
 * (`active`): a neighbour is hovered or selected, and neither neighbour has
 * a selected block (the block's chrome owns that area).
 *
 * The wrapper has no height, so it doesn't change the page layout, and sits
 * above both sections (z-index), so the pill is never covered by either.
 * Hovering the pill itself keeps it showing (`onHoverChange`): leaving a
 * section for the pill doesn't make it flicker away. While a block is being
 * dragged in from the Add Block panel the pill lets the drop through to the
 * section underneath (index.css, [data-block-drag] — set by WebEditor).
 */
export default function SectionGap({ index, active, onAdd, onHoverChange }) {
  const first = index < 0;
  return (
    <div className="site-editor-chrome relative h-0" style={{ zIndex: 10 }} data-section-gap={index}>
      <div
        className="site-editor-ui absolute left-1/2 -translate-x-1/2 transition-opacity duration-100"
        // Above the first section the pill sits just inside it (the shared
        // header is directly above); elsewhere it's centred on the boundary.
        style={{ top: first ? 8 : -16, transformOrigin: first ? 'top center' : 'center', opacity: active ? 1 : 0, pointerEvents: active ? 'auto' : 'none' }}
        onMouseEnter={() => onHoverChange(index, true)}
        onMouseLeave={() => onHoverChange(index, false)}
      >
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onAdd(index); }}
          className="inline-flex items-center gap-1.5 h-8 px-4 rounded-full bg-white text-[12px] font-semibold border shadow-[0_2px_8px_rgba(16,20,30,0.15),0_1px_2px_rgba(16,20,30,0.08)]"
          style={{ color: 'hsl(var(--admin-primary))', borderColor: 'hsl(var(--admin-primary))' }}
          title={first ? 'Add section above' : 'Add section here'}
          tabIndex={active ? 0 : -1}
        >
          <Plus className="w-3 h-3" /> Add Section
        </button>
      </div>
    </div>
  );
}
