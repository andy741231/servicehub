/**
 * CornerChip — the control in the bottom-left corner of a section (or of a
 * Parallax block): "Add photo" while a photo is still to be chosen
 * (PhotoPrompt), from then on "Edit background". Same corner, same look: the
 * photo is changed where it was added.
 *
 * On something taller than the window it stays at the window's bottom edge, so
 * it is always in reach. It stands above the toolbar of a block selected at the
 * top of the next section, and beside "+ Add block" where there is no room for a
 * second row of controls: in a low section, or in what is left in view of one.
 */
import { useRef } from 'react';
import { Image as ImageIcon, PaintBucket } from 'lucide-react';
import { CARD, EDGE, TEXT_BUTTON, barColor, coveredTop, slidDown, useFollowPage, visibleBottom } from './pageControls.js';

const GAP = 8;

function stayInView(el) {
  const chip = el.firstElementChild.getBoundingClientRect();
  const box = el.offsetParent?.getBoundingClientRect();
  if (!box) return;
  const rest = box.bottom - parseFloat(el.ownerDocument.defaultView.getComputedStyle(el).bottom); // its lower edge, in its corner
  // The section's own controls: this one never goes higher than below them.
  const own = box.top + EDGE + slidDown(box, EDGE + el.firstElementChild.offsetHeight, coveredTop(el));
  const highest = own + chip.height + GAP;
  let end = Math.min(rest, Math.max(highest + chip.height, visibleBottom(el) - EDGE));
  const blockBar = el.ownerDocument.querySelector('[data-block-bar]')?.getBoundingClientRect();
  if (blockBar && blockBar.top < end + GAP && blockBar.bottom > end - chip.height - GAP) end = blockBar.top - GAP;
  const tight = end - chip.height < highest;
  let x = 0;
  if (tight) {
    const addBlock = el.offsetParent.querySelector(':scope > [data-toolbar-for] > *')?.getBoundingClientRect();
    if (addBlock) x = addBlock.right + GAP - (box.left + el.offsetLeft);
    end = own + chip.height;
  }
  const y = end - rest;
  el.toggleAttribute('data-tight', tight);
  el.style.transform = x || y ? `translate(${Math.round(x)}px, ${Math.round(y)}px)` : '';
}

/**
 * `tone`: 'section' (indigo) or 'block' (teal), like their outlines on the page.
 * `beside`: the section's own controls show.
 */
export default function CornerChip({ tone = 'section', bottom = `${EDGE}px`, zIndex = 1999, compact = false, beside = false, children }) {
  const ref = useRef(null);
  useFollowPage(ref, stayInView, [bottom, compact, beside]);
  const stop = (e) => e.stopPropagation();
  return (
    <div
      ref={ref}
      className="group/chip web-editor-actions site-editor-chrome pointer-events-none absolute left-3"
      data-compact={compact ? '' : undefined}
      style={{ bottom, zIndex, ...barColor(tone) }}
    >
      <div className={`${CARD} site-editor-ui`} style={{ transformOrigin: 'bottom left' }} onMouseDown={stop} onClick={stop}>
        {children}
      </div>
    </div>
  );
}

/**
 * The button itself: it opens what lies behind a section (BackgroundPopover).
 * `colorsOnly`: behind the header or the footer, which have no photo there
 * (HeaderFooterPopover).
 */
export function BackgroundTrigger({ open, onOpen, compact = false, colorsOnly = false, buttonRef }) {
  const Icon = colorsOnly ? PaintBucket : ImageIcon;
  return (
    <button
      ref={buttonRef}
      type="button"
      className={TEXT_BUTTON}
      onClick={(e) => onOpen(e.currentTarget)}
      aria-label="Edit background"
      aria-haspopup="dialog"
      aria-expanded={open}
      title={colorsOnly ? 'The color behind it, and of its text' : 'Photo, video and colors behind the blocks'}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span className="group-data-[compact]/chip:group-data-[tight]/chip:hidden">{compact ? 'Background' : 'Edit background'}</span>
    </button>
  );
}

/** … in the section's corner. `takeFocus`: it takes the place of "Add photo", which had the keyboard. */
export function BackgroundButton({ open, onOpen, colorsOnly, takeFocus = false, ...chip }) {
  const focusOnce = useRef(takeFocus);
  return (
    <CornerChip {...chip}>
      <BackgroundTrigger
        open={open}
        onOpen={onOpen}
        compact={chip.compact}
        colorsOnly={colorsOnly}
        buttonRef={(el) => { if (el && focusOnce.current) { focusOnce.current = false; el.focus({ preventScroll: true }); } }}
      />
    </CornerChip>
  );
}
