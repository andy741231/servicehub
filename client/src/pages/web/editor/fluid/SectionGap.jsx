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
  // Section-level, so section colours (UX plan Phase 1): an indigo hairline
  // across the page at the boundary with a square-cornered "+ Section" tab —
  // never the teal "+ Block" look, which belongs to blocks.
  const top = first ? 0 : -1;
  return (
    <div className="site-editor-chrome relative h-0" style={{ zIndex: 10 }} data-section-gap={index}>
      <div
        className="absolute left-0 right-0 pointer-events-none transition-opacity duration-100"
        style={{ top, height: 2, background: 'hsl(var(--editor-section))', opacity: active ? 1 : 0 }}
        aria-hidden="true"
      />
      <div
        className="site-editor-ui absolute left-1/2 -translate-x-1/2 transition-opacity duration-100"
        // Above the first section the tab hangs just inside it (the shared
        // header is directly above); elsewhere it's centred on the boundary.
        style={{ top: first ? 0 : -14, transformOrigin: first ? 'top center' : 'center', opacity: active ? 1 : 0, pointerEvents: active ? 'auto' : 'none', visibility: active ? 'visible' : 'hidden' }}
        onMouseEnter={() => onHoverChange(index, true)}
        onMouseLeave={() => onHoverChange(index, false)}
      >
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onAdd(index); }}
          className="inline-flex items-center gap-1.5 h-7 px-3 rounded-[4px] text-[12px] font-semibold text-white shadow-[0_2px_8px_rgba(16,20,30,0.18)]"
          style={{ background: 'hsl(var(--editor-section))' }}
          title={first ? 'Add a section above' : 'Add a section here'}
          aria-label="Add Section"
          tabIndex={active ? 0 : -1}
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Section
        </button>
      </div>
    </div>
  );
}
