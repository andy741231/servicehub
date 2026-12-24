/**
 * Column layout model — a constraint layer on the 24-column fluid grid.
 *
 * A section with `fluidConfig.columns` = n (1, 2, 3, 4 or 6) is n equal
 * columns of 24/n grid columns each. Every block starts on a column boundary
 * and spans whole columns; each column is a vertical stack, so a block's
 * rowStart is the bottom of whatever sits above it in the columns it spans.
 * No overlap, no layers.
 *
 * Storage is unchanged: the derived colStart/colEnd/rowStart/rowEnd are
 * written to each block's `fluid` like any other placement, so the public
 * renderer needs no new logic. Sections without `columns` keep their stored
 * freeform coordinates untouched (nothing on existing pages changes).
 * Desktop only — phones use the existing single-column auto-stack.
 */
export const COLUMN_OPTIONS = [1, 2, 3, 4, 6];
export const DEFAULT_COLUMNS = 3;

export const sectionColumns = (section) => {
  const n = section?.fluidConfig?.columns;
  return COLUMN_OPTIONS.includes(n) ? n : null;
};
export const isColumnMode = (section) => sectionColumns(section) != null;

/** Width of one column in grid columns. */
export const columnSpan = (n, gridColumns = 24) => gridColumns / n;

/** Snap a placement's columns: left edge to the nearest column, width to whole columns. */
export function snapToColumns(fluid, n, gridColumns = 24) {
  const w = columnSpan(n, gridColumns);
  const start = Math.min(n - 1, Math.max(0, Math.round(((fluid.colStart ?? 1) - 1) / w)));
  const span = Math.min(n - start, Math.max(1, Math.round(((fluid.colEnd ?? gridColumns + 1) - (fluid.colStart ?? 1)) / w)));
  return { colStart: start * w + 1, colEnd: (start + span) * w + 1 };
}

/** Column index (0-based) and span (in columns) of a placement. */
export function columnOf(fluid, n, gridColumns = 24) {
  const w = columnSpan(n, gridColumns);
  return { col: Math.round((fluid.colStart - 1) / w), span: Math.max(1, Math.round((fluid.colEnd - fluid.colStart) / w)) };
}

/**
 * Re-derive every block's placement: snap to columns, then stack in reading
 * order (rowStart, then column). `movedIndex` marks the block that was just
 * placed: it goes *before* a block starting on the same row, so dropping it
 * onto an occupied spot inserts it there and pushes the rest down. (A Set marks
 * several.)
 * Heights (row spans) are kept. Returns new placements (one per block).
 */
export function restack(placements, n, gridColumns = 24, { movedIndex = null } = {}) {
  const w = columnSpan(n, gridColumns);
  const items = placements.map((f, i) => {
    const s = snapToColumns(f, n, gridColumns);
    const rows = Math.max(1, (f.rowEnd ?? (f.rowStart ?? 1) + 2) - (f.rowStart ?? 1));
    return { i, ...s, rows, key: (f.rowStart ?? 1) - (i === movedIndex || movedIndex?.has?.(i) ? 0.5 : 0) };
  });
  items.sort((a, b) => (a.key - b.key) || (a.colStart - b.colStart) || (a.i - b.i));
  const bottom = new Array(n).fill(1); // next free row in each column
  const out = new Array(placements.length);
  for (const it of items) {
    const c0 = (it.colStart - 1) / w;
    const c1 = (it.colEnd - 1) / w;
    let start = 1;
    for (let c = c0; c < c1; c++) start = Math.max(start, bottom[c]);
    for (let c = c0; c < c1; c++) bottom[c] = start + it.rows;
    out[it.i] = { ...placements[it.i], colStart: it.colStart, colEnd: it.colEnd, rowStart: start, rowEnd: start + it.rows, zIndex: 0 };
  }
  return out;
}

/** Blocks of a section with their desktop placements re-derived (column mode only). */
export function restackSection(section, opts = {}) {
  const n = sectionColumns(section);
  const blocks = section.blocks || [];
  if (!n || !blocks.length) return blocks;
  const grid = section.fluidConfig?.gridColumns || 24;
  const next = restack(blocks.map((b) => b.fluid || { colStart: 1, colEnd: grid + 1, rowStart: 1, rowEnd: 3 }), n, grid, opts);
  return blocks.map((b, i) => ({ ...b, fluid: next[i] }));
}

/**
 * Switch a section to n columns (or back to freeform with n = null). Returns
 * the section patch. Converting snaps each block's left edge and width to the
 * columns and stacks them top-down in reading order.
 */
export function applyColumns(section, n) {
  const fluidConfig = { ...(section.fluidConfig || {}), columns: n ?? undefined };
  if (!n) return { fluidConfig };
  const blocks = restackSection({ ...section, fluidConfig });
  return { fluidConfig, blocks };
}

/**
 * Freeform sections: placements with block `i` made shorter (it now ends at
 * `rowEnd`) and what stands right under it, within its width, pulled up by as
 * much — a button under a heading stays right under it. Nothing moves when that
 * would run a block into one beside it.
 */
export function shortenBlock(placements, i, rowEnd) {
  const from = placements[i].rowEnd;
  const by = from - rowEnd;
  const next = placements.map((p, j) => (j === i ? { ...p, rowEnd } : p));
  if (by <= 0) return next;
  const { colStart, colEnd } = placements[i];
  const moved = new Set();
  let edge = from; // where the unbroken stack under the block ends
  placements.map((p, j) => [p, j]).sort((a, b) => a[0].rowStart - b[0].rowStart).forEach(([p, j]) => {
    if (j === i || p.rowStart < from || p.rowStart > edge || p.colStart < colStart || p.colEnd > colEnd) return;
    moved.add(j);
    edge = Math.max(edge, p.rowEnd);
  });
  const up = next.map((p, j) => (moved.has(j) ? { ...p, rowStart: p.rowStart - by, rowEnd: p.rowEnd - by } : p));
  const meet = (a, b) => a.colStart < b.colEnd && b.colStart < a.colEnd && a.rowStart < b.rowEnd && b.rowStart < a.rowEnd;
  const clash = [...moved].some((j) => placements.some((p, k) => k !== i && !moved.has(k) && meet(up[j], p) && !meet(placements[j], p)));
  return clash ? next : up;
}

/** The column whose stack ends highest (where a new block fits best), 0-based. */
export function shortestColumn(placements, n, gridColumns = 24) {
  const w = columnSpan(n, gridColumns);
  const bottom = new Array(n).fill(1);
  for (const f of placements) {
    const c0 = Math.round((f.colStart - 1) / w);
    const c1 = Math.round((f.colEnd - 1) / w);
    for (let c = c0; c < c1 && c < n; c++) bottom[c] = Math.max(bottom[c], f.rowEnd);
  }
  let best = 0;
  for (let c = 1; c < n; c++) if (bottom[c] < bottom[best]) best = c;
  return { col: best, row: bottom[best] };
}

/**
 * Where a new block goes in a column section: { col, span } (0-based column,
 * width in columns).
 *  - No drop column (clicked "Add"): the full content width — every column.
 *  - Dropped on a column: that column, widened left and right over every
 *    neighbouring column that is free on the drop row. An empty row therefore
 *    gives the full width; a row with one block beside the drop spot gives the
 *    rest of the row. If the drop column itself is taken on that row, one
 *    column (restack inserts it there and pushes the column down).
 */
export function newBlockColumns(placements, n, gridColumns = 24, { col = null, row = null } = {}) {
  if (col == null) return { col: 0, span: n };
  const w = columnSpan(n, gridColumns);
  const c = Math.min(n - 1, Math.max(0, col));
  if (row == null) return { col: c, span: 1 };
  const busy = new Array(n).fill(false);
  for (const f of placements) {
    if (!(f.rowStart <= row && row < f.rowEnd)) continue;
    const c0 = Math.round((f.colStart - 1) / w);
    const c1 = Math.round((f.colEnd - 1) / w);
    for (let k = Math.max(0, c0); k < Math.min(n, c1); k++) busy[k] = true;
  }
  if (busy[c]) return { col: c, span: 1 };
  let lo = c;
  let hi = c;
  while (lo > 0 && !busy[lo - 1]) lo -= 1;
  while (hi < n - 1 && !busy[hi + 1]) hi += 1;
  return { col: lo, span: hi - lo + 1 };
}

/**
 * Column count that represents a template's layout exactly (all block edges
 * on column boundaries), preferring the default; null when none does (the
 * section stays freeform).
 */
export function fitColumns(placements, gridColumns = 24) {
  for (const n of [DEFAULT_COLUMNS, 1, 2, 4, 6]) {
    const w = columnSpan(n, gridColumns);
    if (placements.every((f) => ((f.colStart ?? 1) - 1) % w === 0 && ((f.colEnd ?? gridColumns + 1) - 1) % w === 0)) return n;
  }
  return null;
}

/**
 * Where a natural-size block goes in a freeform section (Squarespace
 * comparison §10 P1-2): next to the last block when the two make a row —
 * same height, side by side, like two buttons — else on a new row below
 * everything, lined up with the left edge of what's above it. (Filling any
 * gap in the bottom row put a Button at the far right, beside a tall block's
 * last line.) Never overlaps.
 * `placements`: existing blocks' {colStart, colEnd, rowStart, rowEnd}.
 * With `at` ({ row, col }, 1-based row, 0-based grid col from a drop), the
 * block centres on that column at that row when the spot is free.
 */
export function naturalSlot(placements, width, rows, gridColumns = 24, at = null) {
  const w = Math.max(1, Math.min(width, gridColumns));
  const fits = (c, r) => c >= 1 && c + w <= gridColumns + 1
    && placements.every((f) => f.colEnd <= c || f.colStart >= c + w || f.rowEnd <= r || f.rowStart >= r + rows);
  const slot = (c, r) => ({ colStart: c, colEnd: c + w, rowStart: r, rowEnd: r + rows, zIndex: 0 });
  if (at && at.row != null) {
    const c = Math.max(1, Math.min(gridColumns + 1 - w, (at.col ?? 0) + 1 - Math.floor(w / 2)));
    if (fits(c, at.row)) return slot(c, at.row);
  }
  if (!placements.length) return slot(1, 1);
  const bottom = Math.max(...placements.map((f) => f.rowEnd));
  const last = placements.filter((f) => f.rowEnd === bottom);
  const row = last.filter((f) => f.rowStart === bottom - rows);
  if (row.length === last.length) {
    const c = Math.max(...row.map((f) => f.colEnd));
    if (fits(c, bottom - rows)) return slot(c, bottom - rows);
  }
  return slot(Math.max(1, Math.min(gridColumns + 1 - w, ...last.map((f) => f.colStart))), bottom);
}

/**
 * Puts block `i` somewhere else: { col, span } (0-based column, width in
 * columns), { rows } (height) or { move: -1 | 1 } (past the block above or
 * below it in its columns, unless that is one of `keep`). Everything is stacked
 * again afterwards. Null when there is nowhere to go.
 */
export function placeInColumns(placements, i, change, n, gridColumns = 24, keep = new Set()) {
  const w = columnSpan(n, gridColumns);
  const f = { ...placements[i] };
  const rows = f.rowEnd - f.rowStart;
  const { col, span } = columnOf(f, n, gridColumns);
  if (change.col != null || change.span != null) {
    const c = Math.min(n - 1, change.col ?? col);
    f.colStart = c * w + 1;
    f.colEnd = (c + Math.max(1, Math.min(n - c, change.span ?? span))) * w + 1;
  }
  if (change.rows != null) f.rowEnd = f.rowStart + Math.max(1, change.rows);
  if (change.move) {
    const above = change.move < 0;
    const past = placements.map((g, at) => ({ g, at }))
      .filter(({ g, at }) => at !== i && g.colStart < f.colEnd && g.colEnd > f.colStart && (above ? g.rowStart < f.rowStart : g.rowStart > f.rowStart))
      .sort((a, b) => (above ? b.g.rowStart - a.g.rowStart : a.g.rowStart - b.g.rowStart))[0];
    if (!past || keep.has(past.at)) return null;
    f.rowStart = above ? past.g.rowStart : past.g.rowEnd;
    f.rowEnd = f.rowStart + rows;
  }
  return restack(placements.map((g, at) => (at === i ? f : g)), n, gridColumns, { movedIndex: i });
}
