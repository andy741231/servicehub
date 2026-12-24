/**
 * Where the rows of a section's grid lie. They are all as high as the section
 * says, except where the site lets the last row of a block grow with what is in
 * it: under an FAQ, and on screens narrower than a desktop (fluidGridMetrics and
 * growingRows in site/SiteSections.jsx). Whatever is laid over the page then
 * goes by the rows as they are.
 */

/** The heights of a grid's rows, or null when all of them are `rowHeight`. */
export function rowHeightsOf(grid, rowHeight) {
  const heights = grid.ownerDocument.defaultView.getComputedStyle(grid).gridTemplateRows.split(' ').map(parseFloat).filter(Number.isFinite);
  return heights.some((h) => Math.abs(h - rowHeight) > 0.5) ? heights : null;
}

export const sameHeights = (a, b) => a === b || (!!a && !!b && a.length === b.length && a.every((h, i) => Math.abs(h - b[i]) < 0.5));

/** `step`: from one row to the next, where they are as high as the section says. */
export function gridRows(heights, step, gap) {
  const lines = [0];
  (heights || []).forEach((h) => lines.push(lines[lines.length - 1] + h + gap));
  const last = lines.length - 1; // from there on, `step` by `step`
  return {
    /** How far down row line `n` is; 1 is the top of the grid. */
    top: (n) => (n - 1 <= last ? lines[Math.max(0, n - 1)] : lines[last] + (n - 1 - last) * step),
    /** The row line closest to `y`. */
    nearest: (y) => {
      if (y >= lines[last]) return last + 1 + Math.round((y - lines[last]) / step);
      const next = lines.findIndex((v) => v > y);
      if (next < 1) return 1; // above the grid
      return y - lines[next - 1] < lines[next] - y ? next : next + 1;
    },
    /** The row that `y` is in. */
    at: (y) => (y >= lines[last] ? last + 1 + Math.floor((y - lines[last]) / step) : Math.max(1, lines.findIndex((v) => v > y))),
  };
}

/** The same, read from a grid on the page. */
export function rowsOf(grid) {
  const step = Number(grid.dataset.rowStep) || 88;
  const gap = parseFloat(grid.ownerDocument.defaultView.getComputedStyle(grid).rowGap) || 0;
  return gridRows(rowHeightsOf(grid, step - gap), step, gap);
}
