// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { snapToColumns, restack, applyColumns, shortestColumn, fitColumns, isColumnMode, newBlockColumns, shortenBlock } from './columnLayout';

const f = (colStart, colEnd, rowStart, rowEnd) => ({ colStart, colEnd, rowStart, rowEnd, zIndex: 0 });

describe('columnLayout', () => {
  it('snaps left edges to the nearest column and widths to whole columns', () => {
    expect(snapToColumns(f(3, 10, 1, 2), 3)).toEqual({ colStart: 1, colEnd: 9 }); // 3 cols of 8
    expect(snapToColumns(f(14, 25, 1, 2), 3)).toEqual({ colStart: 17, colEnd: 25 }); // 13 → col 2, span 11 → 1
    expect(snapToColumns(f(1, 25, 1, 2), 6)).toEqual({ colStart: 1, colEnd: 25 }); // full width kept
    expect(snapToColumns(f(22, 25, 1, 2), 4)).toEqual({ colStart: 19, colEnd: 25 }); // clamped inside
  });

  it('stacks each column top-down, keeping heights, removing gaps and overlap', () => {
    const out = restack([f(1, 9, 1, 3), f(1, 9, 7, 9), f(9, 17, 2, 4)], 3);
    expect(out[0]).toMatchObject({ rowStart: 1, rowEnd: 3 });
    expect(out[1]).toMatchObject({ rowStart: 3, rowEnd: 5 }); // gap closed under block 0
    expect(out[2]).toMatchObject({ colStart: 9, rowStart: 1, rowEnd: 3 }); // its own column
  });

  it('a block spanning columns starts below the deepest of them', () => {
    const out = restack([f(1, 9, 1, 4), f(9, 17, 1, 2), f(1, 17, 5, 6)], 3);
    expect(out[2]).toMatchObject({ colStart: 1, colEnd: 17, rowStart: 4, rowEnd: 5 });
  });

  it('a dropped block is inserted at its row and pushes the column down', () => {
    // A at rows 1-3, B at 3-5; drop C onto row 3 of the same column.
    const out = restack([f(1, 9, 1, 3), f(1, 9, 3, 5), f(1, 9, 3, 4)], 3, 24, { movedIndex: 2 });
    expect(out[2]).toMatchObject({ rowStart: 3, rowEnd: 4 });
    expect(out[1]).toMatchObject({ rowStart: 4, rowEnd: 6 });
  });

  it('converts a freeform section and back', () => {
    const section = { fluidConfig: { gridColumns: 24 }, blocks: [{ fluid: f(2, 12, 2, 4) }, { fluid: f(13, 25, 6, 7) }] };
    expect(isColumnMode(section)).toBe(false);
    const patch = applyColumns(section, 2);
    expect(patch.fluidConfig.columns).toBe(2);
    expect(patch.blocks.map((b) => b.fluid)).toEqual([f(1, 13, 1, 3), f(13, 25, 1, 2)]);
    expect(applyColumns({ ...section, ...patch }, null).fluidConfig.columns).toBeUndefined();
  });

  it('finds the shortest column and the column count that fits a template', () => {
    expect(shortestColumn([f(1, 9, 1, 5), f(9, 17, 1, 2)], 3)).toEqual({ col: 2, row: 1 });
    expect(fitColumns([f(1, 25, 1, 5)])).toBe(3);
    expect(fitColumns([f(1, 13, 1, 5), f(13, 25, 1, 5)])).toBe(2);
    expect(fitColumns([f(1, 11, 1, 5)])).toBeNull();
  });

  it('places a new block across the free columns (full width by default)', () => {
    // Clicked Add: every column, whatever is there.
    expect(newBlockColumns([f(1, 9, 1, 3)], 3)).toEqual({ col: 0, span: 3 });
    // Dropped on an empty row: the whole row.
    expect(newBlockColumns([f(1, 9, 1, 3)], 3, 24, { col: 1, row: 5 })).toEqual({ col: 0, span: 3 });
    // Dropped beside a block in column 1: the rest of the row.
    expect(newBlockColumns([f(1, 9, 1, 3)], 3, 24, { col: 2, row: 1 })).toEqual({ col: 1, span: 2 });
    // Dropped onto a taken column: that column (restack pushes the stack down).
    expect(newBlockColumns([f(9, 17, 1, 3)], 3, 24, { col: 1, row: 2 })).toEqual({ col: 1, span: 1 });
    // Free columns on both sides of the drop column.
    expect(newBlockColumns([f(1, 5, 1, 3)], 6, 24, { col: 3, row: 1 })).toEqual({ col: 1, span: 5 });
  });
});

// ─── Fitting a block that was just added, in a freeform section ─────────
describe('shortenBlock', () => {
  const rowsOf = (list) => list.map((p) => `${p.rowStart}-${p.rowEnd}`);
  it('pulls up what stands right under it, and nothing else', () => {
    // A heading with a button under it, beside a photo; a line further down.
    const at = [f(3, 13, 2, 5), f(3, 13, 5, 6), f(13, 25, 1, 7), f(1, 25, 8, 9)];
    expect(rowsOf(shortenBlock(at, 0, 4))).toEqual(['2-4', '4-5', '1-7', '8-9']);
    expect(rowsOf(at)).toEqual(['2-5', '5-6', '1-7', '8-9']); // the list itself is left alone
  });
  it('moves a whole stack, up to the first gap', () => {
    const at = [f(1, 13, 1, 5), f(1, 13, 5, 6), f(1, 7, 6, 8), f(1, 13, 9, 10)];
    expect(rowsOf(shortenBlock(at, 0, 3))).toEqual(['1-3', '3-4', '4-6', '9-10']);
  });
  it('leaves everything where it is when a block would run into another one', () => {
    // Wider than the shortened block: beside it there is a photo.
    const wide = [f(1, 13, 1, 5), f(1, 25, 5, 6), f(13, 25, 1, 5)];
    expect(rowsOf(shortenBlock(wide, 0, 3))).toEqual(['1-3', '5-6', '1-5']);
    // E would follow B up, into Z.
    const [target, b, z, e] = [f(1, 13, 1, 5), f(5, 8, 5, 9), f(10, 25, 5, 9), f(10, 13, 9, 10)];
    expect(rowsOf(shortenBlock([target, b, z, e], 0, 3))).toEqual(['1-3', '5-9', '5-9', '9-10']);
  });
});

// ─── Natural-size insertion (Squarespace comparison P1-2) ──────────────
import { naturalSlot } from './columnLayout.js';
import { naturalCols } from '../editorUtils.js';

describe('natural-size insertion', () => {
  it('sizes only the small blocks', () => {
    expect(naturalCols('button')).toBe(6);
    expect(naturalCols('text')).toBe(14);
    expect(naturalCols('hero')).toBe(16);
    expect(naturalCols('parallax-hero')).toBeNull(); // runs edge to edge
    expect(naturalCols('carousel')).toBeNull();
    expect(naturalCols('button', 12)).toBe(3); // scaled to the grid
  });
  it('fills the empty section from the top-left, then sits beside the bottom row', () => {
    const a = naturalSlot([], 6, 1);
    expect(a).toMatchObject({ colStart: 1, colEnd: 7, rowStart: 1, rowEnd: 2 });
    const b = naturalSlot([a], 6, 1);
    expect(b).toMatchObject({ colStart: 7, colEnd: 13, rowStart: 1 });
  });
  it('goes on a new row when the bottom row is full, and never overlaps', () => {
    const wide = { colStart: 1, colEnd: 25, rowStart: 1, rowEnd: 4 };
    expect(naturalSlot([wide], 8, 2)).toMatchObject({ colStart: 1, rowStart: 4, rowEnd: 6 });
    const left = { colStart: 1, colEnd: 20, rowStart: 4, rowEnd: 6 };
    expect(naturalSlot([wide, left], 8, 2)).toMatchObject({ colStart: 1, rowStart: 6 }); // 5 free cols < 8
  });
  it('starts a new row under a taller block instead of filling the gap beside it', () => {
    const text = { colStart: 5, colEnd: 19, rowStart: 1, rowEnd: 4 };
    expect(naturalSlot([text], 6, 1)).toMatchObject({ colStart: 5, colEnd: 11, rowStart: 4 });
  });
  it('centres a drop on the pointer column when the spot is free', () => {
    expect(naturalSlot([], 6, 1, 24, { row: 3, col: 12 })).toMatchObject({ colStart: 10, colEnd: 16, rowStart: 3 });
    // Taken → falls back to the next free spot.
    const taken = { colStart: 1, colEnd: 25, rowStart: 3, rowEnd: 5 };
    expect(naturalSlot([taken], 6, 1, 24, { row: 3, col: 12 })).toMatchObject({ rowStart: 5 });
  });
  it('column mode picks the shortest column', () => {
    const p = [{ colStart: 1, colEnd: 9, rowStart: 1, rowEnd: 6 }, { colStart: 9, colEnd: 17, rowStart: 1, rowEnd: 3 }];
    expect(shortestColumn(p, 3, 24).col).toBe(2);
    expect(shortestColumn([...p, { colStart: 17, colEnd: 25, rowStart: 1, rowEnd: 9 }], 3, 24).col).toBe(1);
  });
});
