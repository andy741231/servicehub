const GAP = 8;

/**
 * Where a settings popover goes for the region it belongs to, in the editor's
 * own pixels: under the region, or, when that region has a menu panel open,
 * beside the panel (right, then left) so both can be seen. A panel too wide
 * for that gets the popover underneath.
 *
 * @param region { top, bottom, left }          the clicked part of the header
 * @param panel  { top, bottom, left, right }   its open menu panel, or null
 * @param size   { width, room }                popover width, width to place it in
 */
export function placePopover(region, panel, { width, room }) {
  const inside = (left) => Math.max(GAP, Math.min(left, room - width - GAP));
  if (!panel) return { top: region.bottom + GAP, left: inside(region.left) };
  if (panel.right + GAP + width + GAP <= room) return { top: panel.top, left: panel.right + GAP };
  if (panel.left - GAP - width >= GAP) return { top: panel.top, left: panel.left - GAP - width };
  return { top: panel.bottom + GAP, left: inside(region.left) };
}
