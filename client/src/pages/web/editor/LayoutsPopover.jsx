/**
 * Layouts (Squarespace comparison §10 P3-18): opened from "Layouts" in a
 * section's controls. Every arrangement of the section's blocks
 * (fluid/layoutVariants.js) as a picture of the section itself — its own words,
 * photos and colors, drawn small as in the section list — and a click arranges
 * the section that way. Undo (Ctrl+Z) brings the old one back.
 */
import { useMemo } from 'react';
import PagePopover from './PagePopover';
import SectionPicture, { PICTURE_BUTTON, PICTURE_SHAPE } from './SectionPicture';
import { generateLayouts } from './fluid/layoutVariants';

const PAGE = 1200; // the page they are drawn on, px wide

/** One shape for all of them (height / width): high enough for the highest, within reason. */
function shapeOf(layouts, { rowHeight = 80, gap } = {}) {
  const rows = Math.max(...layouts.map((l) => Math.max(...l.placements.map((p) => p.rowEnd)) - 1));
  return Math.max(PICTURE_SHAPE, Math.min(0.8, (rows * (rowHeight + (gap?.vertical ?? 8)) + 40) / PAGE));
}

export default function LayoutsPopover({ section, sectionLabel, themeStyle, onApply, ...place }) {
  const { layouts, shape } = useMemo(() => {
    const blocks = section.blocks || [];
    const list = generateLayouts(blocks, section.fluidConfig?.gridColumns || 24).map((l) => ({
      ...l,
      // As it will be: the section's own look, its blocks in their new places.
      template: { saved: true, section, pictureWidth: PAGE, blocks: blocks.map((b, i) => ({ ...b, fluid: { ...b.fluid, ...l.placements[i] } })) },
    }));
    return { layouts: list, shape: list.length ? shapeOf(list, section.fluidConfig) : PICTURE_SHAPE };
  }, [section]);
  return (
    <PagePopover {...place} label={`Layouts for ${sectionLabel}`} title="Layouts" width={420}>
      {layouts.length === 0 ? (
        <p className="text-[13px] text-muted">Add a block to this section to see layouts.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-2.5" aria-label="Arrangements of this section">
          {layouts.map((l, i) => (
            <li key={l.id} className="group/card relative min-w-0">
              <div className="overflow-hidden rounded-lg border border-border transition-shadow group-hover/card:border-[hsl(var(--editor-section))] group-hover/card:shadow-[0_0_0_1px_hsl(var(--editor-section))]">
                <SectionPicture template={l.template} themeStyle={themeStyle} shape={shape} widest={2800} />
              </div>
              <div className="mt-1.5 truncate px-1 text-center text-[13px] font-medium leading-5 text-text-base">{l.name}</div>
              <button
                type="button"
                data-layout={l.id}
                data-first={i === 0 ? '' : undefined}
                onClick={() => onApply(l.placements, l.name, l.id)}
                className={`${PICTURE_BUTTON} rounded-lg`}
                aria-label={`Use the "${l.name}" layout`}
              />
            </li>
          ))}
        </ul>
      )}
    </PagePopover>
  );
}
