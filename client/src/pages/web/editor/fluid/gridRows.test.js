import { describe, expect, it } from 'vitest';
import { gridRows, sameHeights } from './gridRows';

describe('rows of the same height', () => {
  const rows = gridRows(null, 88, 8);
  it('are a step apart, also below the last one', () => {
    expect([1, 2, 5].map(rows.top)).toEqual([0, 88, 352]);
    expect([-20, 0, 43, 45, 400].map(rows.nearest).map((n) => Math.max(1, n))).toEqual([1, 1, 1, 2, 6]);
    expect([0, 87, 88, 400].map(rows.at)).toEqual([1, 1, 2, 5]);
  });
});

describe('a row that has grown', () => {
  const rows = gridRows([80, 200, 80], 88, 8); // lines at 0, 88, 296, 384
  it('moves everything below it', () => {
    expect([1, 2, 3, 4, 5].map(rows.top)).toEqual([0, 88, 296, 384, 472]);
  });
  it('takes a point to the closest line', () => {
    expect([-30, 40, 50, 180, 200, 300, 380, 430].map(rows.nearest)).toEqual([1, 1, 2, 2, 3, 3, 4, 5]);
  });
  it('knows which row a point is in', () => {
    expect([-5, 0, 87, 88, 295, 296, 384, 480].map(rows.at)).toEqual([1, 1, 1, 2, 2, 3, 4, 5]);
  });
});

it('tells whether anything changed', () => {
  expect(sameHeights(null, null)).toBe(true);
  expect(sameHeights(null, [80, 90])).toBe(false);
  expect(sameHeights([80, 90.2], [80, 90.4])).toBe(true);
  expect(sameHeights([80, 90], [80, 95])).toBe(false);
});
