// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
  makeCell as c, tableRect, tableMerge, tableSplit, tableInsertRow, tableInsertCol,
  tableDeleteRow, tableDeleteCol, tableHeaderSet, tableTheadCount, tableShiftHeaderIdx,
  isStructuredCellHtml, innerTableHtml, normalizeTableRows,
} from './tableHelpers';
import { hasNestedTableInTable } from './siteRichText';

describe('table merge/split helpers', () => {
  it('selects, merges, splits and restores covered content', () => {
    const rows = [[c('A'), c('B'), c('D')], [c('E'), c('F'), c('G')], [c('H'), c('I'), c('J')]];
    const rect = tableRect(rows, { r: 0, c: 0 }, { r: 1, c: 1 });
    expect([rect.r1, rect.c1, rect.r2, rect.c2]).toEqual([0, 0, 1, 1]);
    const merged = tableMerge(rows, rect);
    expect(merged[0][0].rowSpan).toBe(2);
    expect(merged[0][0].colSpan).toBe(2);
    expect(merged[1][1].hidden).toBe(true);
    expect(merged[0][0].content).toBe('A');
    const split = tableSplit(merged, 1, 1);
    expect(split[0][0].rowSpan).toBe(1);
    expect(split[1][1].hidden).toBe(false);
    expect(split[0][1].content).toBe('B');
  });

  it('expands covered-cell selections to the whole merge', () => {
    let rows = [[c('A'), c('B')], [c('E'), c('F')]];
    rows = tableMerge(rows, tableRect(rows, { r: 0, c: 0 }, { r: 1, c: 1 }));
    const rect = tableRect(rows, { r: 1, c: 1 }, { r: 1, c: 1 });
    expect([rect.r1, rect.c1, rect.r2, rect.c2]).toEqual([0, 0, 1, 1]);
  });

  it('normalizes ragged rows rectangularly', () => {
    const rows = normalizeTableRows([[c('a'), c('b')], [c('c')]]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveLength(2);
    expect(rows[1]).toHaveLength(2);
    expect(rows[1][1].hidden).toBe(false);
  });
});

describe('row and column insertion/deletion', () => {
  it('extends vertical merges when inserting rows inside them', () => {
    let rows = [[c('x')], [c('y')], [c('z')]];
    rows = tableMerge(rows, tableRect(rows, { r: 0, c: 0 }, { r: 2, c: 0 }));
    const inserted = tableInsertRow(rows, 1);
    expect(inserted).toHaveLength(4);
    expect(inserted[0][0].rowSpan).toBe(4);
    expect(inserted[1][0].hidden).toBe(true);
    const below = tableInsertRow(rows, 3);
    expect(below[0][0].rowSpan).toBe(3);
    expect(below[3][0].hidden).toBe(false);
  });

  it('extends horizontal merges when inserting columns inside them', () => {
    let rows = [[c('a'), c('b'), c('c')]];
    rows = tableMerge(rows, tableRect(rows, { r: 0, c: 0 }, { r: 0, c: 2 }));
    const inserted = tableInsertCol(rows, 1);
    expect(inserted[0]).toHaveLength(4);
    expect(inserted[0][0].colSpan).toBe(4);
    expect(inserted[0][1].hidden).toBe(true);
  });

  it('promotes merge content when deleting its root row or column', () => {
    const rowMerged = [
      [{ content: 'root', colSpan: 1, rowSpan: 2, hidden: false }],
      [{ content: '', colSpan: 1, rowSpan: 1, hidden: true }],
      [c('tail')],
    ];
    const rowOut = tableDeleteRow(rowMerged, 0);
    expect(rowOut).toHaveLength(2);
    expect(rowOut[0][0].hidden).toBe(false);
    expect(rowOut[0][0].content).toBe('root');

    const colMerged = [[{ content: 'root', colSpan: 2, rowSpan: 1, hidden: false }, { content: '', hidden: true }, c('tail')]];
    const colOut = tableDeleteCol(colMerged, 0);
    expect(colOut[0]).toHaveLength(2);
    expect(colOut[0][0].hidden).toBe(false);
    expect(colOut[0][0].content).toBe('root');
  });

  it('shrinks crossing merges and guards against deleting the last row/column', () => {
    const vertical = [[{ content: 'r', colSpan: 1, rowSpan: 3, hidden: false }], [{ hidden: true }], [{ hidden: true }]];
    expect(tableDeleteRow(vertical, 1)[0][0].rowSpan).toBe(2);
    const horizontal = [[{ content: 'r', colSpan: 3, rowSpan: 1, hidden: false }, { hidden: true }, { hidden: true }]];
    const out = tableDeleteCol(horizontal, 1);
    expect(out[0][0].colSpan).toBe(2);
    expect(out[0][1].hidden).toBe(true);
    const one = [[c('only')]];
    expect(tableDeleteRow(one, 0)).toHaveLength(1);
    expect(tableDeleteCol(one, 0)[0]).toHaveLength(1);
  });

  it('keeps colspan when promoting a 2x2 merge downward', () => {
    const rows = [
      [{ content: 'r', colSpan: 2, rowSpan: 2, hidden: false }, { hidden: true }],
      [{ hidden: true }, { hidden: true }],
    ];
    const out = tableDeleteRow(rows, 0);
    expect(out[0][0].hidden).toBe(false);
    expect(out[0][0].colSpan).toBe(2);
    expect(out[0][0].rowSpan).toBe(1);
    expect(out[0][1].hidden).toBe(true);
  });
});

describe('header index helpers', () => {
  it('normalizes legacy and new header row forms', () => {
    expect(tableHeaderSet({ hasHeader: true, headerRows: 2 }, 4)).toEqual([0, 1]);
    expect(tableHeaderSet({ hasHeader: false }, 4)).toEqual([]);
    expect(tableHeaderSet({ headerRowIdx: [3, 0, 9, -1] }, 4)).toEqual([0, 3]);
    expect(tableTheadCount([0, 1, 3])).toBe(2);
    expect(tableTheadCount([1, 3])).toBe(0);
    expect(tableShiftHeaderIdx([0, 2], 1, null)).toEqual([0, 3]);
    expect(tableShiftHeaderIdx([0, 2, 3], null, 2)).toEqual([0, 2]);
    expect(tableShiftHeaderIdx([1], 0, null)).toEqual([2]);
  });
});

describe('structured/nested table helpers', () => {
  it('detects structured cell html', () => {
    expect(isStructuredCellHtml('<ul><li>a</li></ul>')).toBe(true);
    expect(isStructuredCellHtml('<ol><li>a</li></ol>')).toBe(true);
    expect(isStructuredCellHtml('<table><tr><td>x</td></tr></table>')).toBe(true);
    expect(isStructuredCellHtml('<p>x</p>')).toBe(true);
    expect(isStructuredCellHtml('<div>x</div>')).toBe(true);
    expect(isStructuredCellHtml('plain <strong>x</strong> <a href="/y">z</a>')).toBe(false);
    expect(isStructuredCellHtml('')).toBe(false);
  });

  it('builds inner tables with correct row accounting and escaped captions', () => {
    const withHeader = innerTableHtml({ rows: 3, cols: 2, hasHeader: true, caption: 'C' });
    expect((withHeader.match(/<tr>/g) || [])).toHaveLength(3);
    expect((withHeader.match(/<th scope="col">/g) || [])).toHaveLength(2);
    expect(withHeader).toContain('<caption>C</caption>');
    expect(withHeader).toContain('rcmi-cell-table');
    const headerOnly = innerTableHtml({ rows: 1, cols: 2, hasHeader: true });
    expect((headerOnly.match(/<tr>/g) || [])).toHaveLength(1);
    expect(headerOnly).not.toContain('<tbody>');
    const noHeader = innerTableHtml({ rows: 3, cols: 2, hasHeader: false });
    expect((noHeader.match(/<tr>/g) || [])).toHaveLength(3);
    expect(noHeader).not.toContain('<thead>');
    expect(innerTableHtml({ rows: 1, cols: 1, hasHeader: false, caption: 'a<b"' })).toContain('&lt;');
  });


  it('detects nested tables and distinguishes a single table level', () => {
    expect(hasNestedTableInTable('<p>plain</p>')).toBe(false);
    expect(hasNestedTableInTable('<table><tr><td>x</td></tr></table>')).toBe(false);
    expect(hasNestedTableInTable('<table><tr><td><table><tr><td>x</td></tr></table></td></tr></table>')).toBe(true);
    expect(hasNestedTableInTable('<table><tr><td>open<table><tr><td>x</td></tr></table></td></tr></table><table><tr><td>later</td></tr></table>')).toBe(true);
    expect(hasNestedTableInTable('<table class="a"><thead><tr><th>h</th></tr></thead><tbody><tr><td>flat</td></tr></tbody></table>')).toBe(false);
  });

  it('preserves structured content through grid operations', () => {
    const html = '<ul><li>alpha</li><li><em>beta</em></li></ul>';
    let rows = [[c(html), c('B')], [c('E'), c('F')]];
    rows = tableMerge(rows, tableRect(rows, { r: 0, c: 0 }, { r: 1, c: 1 }));
    expect(rows[0][0].content).toBe(html);
    expect(tableSplit(rows, 1, 1)[0][0].content).toBe(html);
  });
});
