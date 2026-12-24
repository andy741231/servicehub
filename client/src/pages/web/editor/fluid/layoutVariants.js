/**
 * View Layouts (Squarespace comparison §10 P3-18): alternative arrangements
 * of a section's existing blocks, generated on the 24-column grid. Each keeps
 * every block, its height in rows and its reading order; none overlap.
 *
 * generateLayouts(blocks, gridColumns) → [{ id, name, placements }] where
 * `placements[i]` is the new { colStart, colEnd, rowStart, rowEnd, zIndex }
 * for blocks[i]. Only arrangements that differ from the current one and from
 * each other, and make sense for the block count, are returned.
 */

const rowsOf = (b) => Math.max(1, (b.fluid?.rowEnd ?? 3) - (b.fluid?.rowStart ?? 1));

/** Reading order: top to bottom, then left to right. */
export function readingOrder(blocks) {
  return blocks
    .map((b, i) => ({ b, i }))
    .sort((x, y) => (x.b.fluid?.rowStart ?? 0) - (y.b.fluid?.rowStart ?? 0) || (x.b.fluid?.colStart ?? 0) - (y.b.fluid?.colStart ?? 0))
    .map((x) => x.i);
}

const place = (colStart, colEnd, rowStart, rows) => ({ colStart, colEnd, rowStart, rowEnd: rowStart + rows, zIndex: 0 });

/** Columns: blocks dealt into n equal columns, each column stacking downward. */
function columns(blocks, order, n, G) {
  const w = Math.floor(G / n);
  const tops = new Array(n).fill(1);
  const out = [];
  order.forEach((idx, k) => {
    // Next block goes into the shortest column (keeps columns balanced).
    let c = 0;
    for (let j = 1; j < n; j += 1) if (tops[j] < tops[c]) c = j;
    if (k < n) c = k; // the first row fills left to right
    const r = rowsOf(blocks[idx]);
    out[idx] = place(c * w + 1, c === n - 1 ? G + 1 : (c + 1) * w + 1, tops[c], r);
    tops[c] += r;
  });
  return out;
}

export function generateLayouts(blocks, gridColumns = 24) {
  const G = gridColumns;
  const n = blocks.length;
  if (!n) return [];
  const order = readingOrder(blocks);
  const variants = [];

  // 1. Stack: full width, one under another.
  { let top = 1; const out = []; order.forEach((idx) => { const r = rowsOf(blocks[idx]); out[idx] = place(1, G + 1, top, r); top += r; }); variants.push({ id: 'stack', name: 'Stacked', placements: out }); }

  // 2. Centred: a narrower centred column (2/3 width).
  { const w = Math.round((G * 2) / 3); const c0 = Math.floor((G - w) / 2) + 1; let top = 1; const out = []; order.forEach((idx) => { const r = rowsOf(blocks[idx]); out[idx] = place(c0, c0 + w, top, r); top += r; }); variants.push({ id: 'centered', name: 'Centered', placements: out }); }

  if (n >= 2) variants.push({ id: 'two', name: 'Two columns', placements: columns(blocks, order, 2, G) });
  if (n >= 3) variants.push({ id: 'three', name: 'Three columns', placements: columns(blocks, order, 3, G) });

  if (n >= 2) {
    // 5. Feature left: the first block takes 2/3 on the left; the rest stack on the right.
    const split = Math.round((G * 2) / 3) + 1;
    const out = [];
    const [first, ...rest] = order;
    let top = 1;
    rest.forEach((idx) => { const r = rowsOf(blocks[idx]); out[idx] = place(split, G + 1, top, r); top += r; });
    out[first] = place(1, split, 1, Math.max(rowsOf(blocks[first]), top - 1));
    variants.push({ id: 'feature-left', name: 'Feature on the left', placements: out });

    // 6. Feature top: the first block full width, the rest side by side below.
    const k = Math.min(rest.length, 3);
    const below = columns(blocks, rest, k, G);
    const firstRows = rowsOf(blocks[first]);
    const out2 = [];
    out2[first] = place(1, G + 1, 1, firstRows);
    rest.forEach((idx) => { const p = below[idx]; out2[idx] = { ...p, rowStart: p.rowStart + firstRows, rowEnd: p.rowEnd + firstRows }; });
    variants.push({ id: 'feature-top', name: 'Feature on top', placements: out2 });
  }

  // Drop the arrangement it already has, and one that comes out like another
  // (two blocks: "Feature on top" is "Stacked").
  const spots = (list) => JSON.stringify(list.map((p) => ['colStart', 'colEnd', 'rowStart', 'rowEnd'].map((k) => p?.[k] ?? null)));
  const seen = new Set([spots(blocks.map((b) => b.fluid))]);
  return variants.filter((v) => { const at = spots(v.placements); return !seen.has(at) && seen.add(at); });
}

/** True when no two placements overlap (unit tests). */
export function noOverlaps(placements) {
  for (let i = 0; i < placements.length; i += 1) {
    for (let j = i + 1; j < placements.length; j += 1) {
      const a = placements[i]; const b = placements[j];
      if (a.colStart < b.colEnd && b.colStart < a.colEnd && a.rowStart < b.rowEnd && b.rowStart < a.rowEnd) return false;
    }
  }
  return true;
}
