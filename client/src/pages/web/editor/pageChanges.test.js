// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { changeBlock, changeContent, changeItem, changeSection, changeStyle, nudge, takeBack, whereIs } from './pageChanges';

const at = (colStart, colEnd, rowStart, rowEnd) => ({ colStart, colEnd, rowStart, rowEnd, zIndex: 0 });
const block = (id, fluid, content = {}) => ({ id, type: 'text', content, fluid });
const section = (id, blocks, columns) => ({ id, fluidConfig: { gridColumns: 24, columns }, blocks });
const spots = (s) => Object.fromEntries(s.blocks.map((b) => [b.id, [b.fluid.colStart, b.fluid.rowStart]]));
/** Three columns: a over b in the first, c in the second. */
const page = () => [section('s', [block('a', at(1, 9, 1, 3)), block('b', at(1, 9, 3, 5)), block('c', at(9, 17, 1, 3))], 3), section('t', [block('z', at(1, 9, 1, 3))])];
const without = (sections, ...ids) => sections.map((s) => ({ ...s, blocks: s.blocks.filter((b) => !ids.includes(b.id)) }));

describe('changing what is there now', () => {
  it('finds a block by its id, also in another section, and leaves a missing one alone', () => {
    const now = page();
    expect(changeContent(now, 's', 'z', { content: 'new' })[1].blocks[0].content).toEqual({ content: 'new' });
    expect(changeBlock(now, 's', 'gone', { x: 1 })).toBe(now);
    expect(changeSection(now, 'gone', { x: 1 })).toBe(now);
  });

  it('works from the content of now, not of when it began', () => {
    const typed = changeContent(page(), 's', 'a', { content: 'typed' });
    const later = changeContent(typed, 's', 'a', (c) => ({ url: `${c.content}.jpg` }));
    expect(later[0].blocks[0].content).toEqual({ content: 'typed', url: 'typed.jpg' });
  });

  it('leaves empty styles out', () => {
    const styled = changeStyle(page(), 's', 'a', { color: 'red', padding: 4 });
    expect(changeStyle(styled, 's', 'a', { color: '' })[0].blocks[0].style).toEqual({ padding: 4 });
  });

  it('a new button style drops the colors picked before', () => {
    const now = [section('s', [{ ...block('a', at(1, 9, 1, 3)), type: 'button', style: { buttonBg: 'red', opacity: 0.5 } }])];
    expect(changeContent(now, 's', 'a', { buttonVariant: 'outline' })[0].blocks[0].style).toEqual({ opacity: 0.5 });
  });
});

describe('items of a list', () => {
  const [one, two, three] = [{ t: 1, u: 'x' }, { t: 2, u: 'y' }, { t: 3, u: 'z' }];
  const before = [one, two, three];
  it('follows an item that moved', () => expect(whereIs(before, [two, one, three], 1)).toBe(0));
  it('knows one that changed where it is', () => expect(whereIs(before, [one, { t: 9, u: 'q' }, three], 1)).toBe(1));
  it('knows one that changed and moved, beside others that changed', () => {
    expect(whereIs(before, [{ t: 2, u: 'new' }, one, { t: 8, u: 'z' }], 1)).toBe(0);
  });
  it('says so when it is gone', () => {
    expect(whereIs(before, [one, three], 1)).toBe(-1);
    expect(changeItem(before, 1, { t: 5 })([one, three])).toEqual([one, three]);
  });
  it('several of the same words stay apart', () => expect(whereIs(['', '', ''], ['', 'a', ''], 1)).toBe(1));
});

describe('arrow keys', () => {
  const go = (key, ...ids) => nudge(page(), new Set(ids), key)[0];
  it('in columns: past the neighbour, or to the next column', () => {
    expect(spots(go('ArrowDown', 'a'))).toEqual({ b: [1, 1], a: [1, 3], c: [9, 1] });
    expect(spots(go('ArrowRight', 'a'))).toEqual({ b: [1, 1], a: [9, 1], c: [9, 3] });
  });
  it('does nothing at the edge', () => {
    const now = page();
    for (const [key, id] of [['ArrowUp', 'a'], ['ArrowDown', 'b'], ['ArrowLeft', 'a']]) expect(nudge(now, new Set([id]), key)).toBe(now);
  });
  it('keeps two selected blocks in order', () => {
    const now = page();
    expect(nudge(now, new Set(['a', 'b']), 'ArrowDown')).toBe(now);
    expect(spots(go('ArrowRight', 'a', 'b'))).toEqual({ a: [9, 1], c: [9, 3], b: [9, 5] });
  });
  it('without columns: cell by cell, and not over the edge', () => {
    const now = page();
    expect(nudge(now, new Set(['z']), 'ArrowRight', 3)[1].blocks[0].fluid).toEqual(at(4, 12, 1, 3));
    expect(nudge(now, new Set(['z']), 'ArrowLeft', 3)).toBe(now);
  });
});

describe('taking one change back', () => {
  it('puts deleted blocks back in their places, and keeps what was typed since', () => {
    const before = page();
    const [s, t] = without(before, 'a');
    const after = [{ ...s, blocks: s.blocks.map((b) => (b.id === 'b' ? { ...b, fluid: at(1, 9, 1, 3) } : b)) }, t];
    const now = changeContent(after, 't', 'z', { content: 'typed' });
    const back = takeBack(now, before, after);
    expect(spots(back[0])).toEqual(spots(before[0]));
    expect(back[1].blocks[0].content.content).toBe('typed');
    expect(takeBack(back, before, after)[0].blocks).toHaveLength(3); // not a second time
  });

  it('leaves a block where it was moved since', () => {
    const before = page();
    const after = without(before, 'a');
    const now = changeBlock(after, 's', 'b', { fluid: at(17, 25, 1, 3) });
    expect(spots(takeBack(now, before, after)[0])).toMatchObject({ a: [1, 1], b: [17, 1] });
  });

  it('puts a deleted section back after the one it followed, also when those have moved', () => {
    const [s, t] = page();
    const u = section('u', []);
    const ids = (list) => list.map((x) => x.id);
    expect(ids(takeBack([u, s], [s, t, u], [s, u]))).toEqual(['u', 's', 't']);
    expect(ids(takeBack([t], [s, t], [t]))).toEqual(['s', 't']);
  });

  it('a layout: every block back, with the columns', () => {
    const before = page();
    const after = [{ ...before[0], fluidConfig: { gridColumns: 24, columns: 1 }, blocks: before[0].blocks.map((b, i) => ({ ...b, fluid: at(1, 25, 1 + i * 2, 3 + i * 2) })) }, before[1]];
    const back = takeBack(after, before, after, { layout: 's' });
    expect(back[0].fluidConfig.columns).toBe(3);
    expect(spots(back[0])).toEqual(spots(before[0]));
  });
});
