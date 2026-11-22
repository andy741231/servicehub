// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { copyBlocks, copyStyle, pasteBlocks } from './blockClipboard';

const blk = (id, colStart, colEnd, rowStart, rowEnd, extra = {}) => ({
  id, type: 'text', content: { content: id }, fluid: { colStart, colEnd, rowStart, rowEnd, zIndex: 0 }, ...extra,
});
const overlaps = (a, b) => a.colStart < b.colEnd && b.colStart < a.colEnd && a.rowStart < b.rowEnd && b.rowStart < a.rowEnd;
const noOverlap = (blocks) => blocks.every((a, i) => blocks.every((b, j) => i === j || !overlaps(a.fluid, b.fluid)));

describe('copyBlocks', () => {
  it('deep-clones type, content and style and keeps the size', () => {
    const src = blk('a', 5, 13, 2, 5, { style: { color: '#123456' } });
    const [item] = copyBlocks([src]);
    expect(item).toEqual({ type: 'text', content: { content: 'a' }, style: { color: '#123456' }, cols: 8, rows: 3 });
    src.content.content = 'changed';
    src.style.color = '#000000';
    expect(item.content.content).toBe('a');
    expect(item.style.color).toBe('#123456');
  });
  it('copyStyle is a deep copy, {} when the block has no style', () => {
    expect(copyStyle({})).toEqual({});
    const b = { style: { paddingTop: 12 } };
    const s = copyStyle(b);
    b.style.paddingTop = 99;
    expect(s).toEqual({ paddingTop: 12 });
  });
});

describe('pasteBlocks — freeform', () => {
  const section = { fluidConfig: { gridColumns: 24 }, blocks: [blk('a', 1, 13, 1, 3), blk('b', 13, 25, 1, 4), blk('c', 1, 25, 4, 6)] };
  const items = copyBlocks([blk('x', 1, 9, 1, 3, { style: { color: '#fff' } })]);

  it('after a block: below it, same left edge, rows below open up, nothing overlaps', () => {
    const { blocks, ids } = pasteBlocks(section, items, { afterIndex: 0 });
    const pasted = blocks.find((b) => b.id === ids[0]);
    // a ends at row 3 but b (beside it) runs to row 4 — don't split b.
    expect(pasted.fluid).toMatchObject({ colStart: 1, colEnd: 9, rowStart: 4, rowEnd: 6 });
    expect(pasted.style).toEqual({ color: '#fff' });
    expect(blocks.find((b) => b.id === 'c').fluid).toMatchObject({ rowStart: 6, rowEnd: 8 });
    expect(noOverlap(blocks)).toBe(true);
    expect(ids[0]).not.toBe('x');
  });

  it('no anchor: at the bottom of the section', () => {
    const { blocks, ids } = pasteBlocks(section, items);
    expect(blocks.find((b) => b.id === ids[0]).fluid).toMatchObject({ colStart: 1, colEnd: 9, rowStart: 6, rowEnd: 8 });
    expect(noOverlap(blocks)).toBe(true);
  });

  it('several blocks stack one below the other', () => {
    const two = copyBlocks([blk('x', 1, 25, 1, 3), blk('y', 1, 25, 3, 4)]);
    const { blocks, ids } = pasteBlocks(section, two, { afterIndex: 2 });
    const [p, q] = ids.map((id) => blocks.find((b) => b.id === id).fluid);
    expect(p).toMatchObject({ rowStart: 6, rowEnd: 8 });
    expect(q).toMatchObject({ rowStart: 8, rowEnd: 9 });
  });

  it('into an empty section', () => {
    const { blocks } = pasteBlocks({ fluidConfig: { gridColumns: 24 }, blocks: [] }, items);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].fluid).toMatchObject({ colStart: 1, colEnd: 9, rowStart: 1, rowEnd: 3 });
  });
});

describe('pasteBlocks — column mode', () => {
  // 3 columns of 8: column 0 has two blocks, column 1 one, column 2 empty.
  const section = {
    fluidConfig: { gridColumns: 24, columns: 3 },
    blocks: [blk('a', 1, 9, 1, 3), blk('b', 1, 9, 3, 5), blk('c', 9, 17, 1, 4)],
  };
  const items = copyBlocks([blk('x', 1, 25, 1, 3)]); // full width source

  it('no anchor: the shortest column, one column wide (even if the source was wider)', () => {
    let { blocks, ids } = pasteBlocks(section, copyBlocks([blk('x', 1, 9, 1, 3)]));
    expect(blocks.find((b) => b.id === ids[0]).fluid).toMatchObject({ colStart: 17, colEnd: 25, rowStart: 1, rowEnd: 3 });
    ({ blocks, ids } = pasteBlocks(section, items));
    expect(blocks.find((b) => b.id === ids[0]).fluid).toMatchObject({ colStart: 17, colEnd: 25 });
  });

  it('after a block: same column, directly below, the column below moves down', () => {
    const { blocks, ids } = pasteBlocks(section, copyBlocks([blk('x', 1, 9, 1, 2)]), { afterIndex: 0 });
    expect(blocks.find((b) => b.id === ids[0]).fluid).toMatchObject({ colStart: 1, colEnd: 9, rowStart: 3, rowEnd: 4 });
    expect(blocks.find((b) => b.id === 'b').fluid).toMatchObject({ rowStart: 4, rowEnd: 6 });
    expect(noOverlap(blocks)).toBe(true);
  });

  it('a wide block keeps whole columns and still fits the section', () => {
    const { blocks, ids } = pasteBlocks(section, items, { afterIndex: 2 });
    const f = blocks.find((b) => b.id === ids[0]).fluid;
    expect(f.colStart).toBe(9);
    expect(f.colEnd).toBe(25); // 3 columns wanted, 2 fit from column 1
    expect(noOverlap(blocks)).toBe(true);
  });
});
