// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { generateLayouts, noOverlaps, readingOrder } from './layoutVariants.js';

const b = (colStart, colEnd, rowStart, rowEnd) => ({ fluid: { colStart, colEnd, rowStart, rowEnd, zIndex: 0 } });

describe('View Layouts (Squarespace comparison P3-18)', () => {
  const blocks = [b(1, 25, 1, 4), b(1, 13, 4, 6), b(13, 25, 4, 7), b(1, 25, 7, 9)];
  const layouts = generateLayouts(blocks, 24);

  it('offers several arrangements for several blocks', () => {
    expect(layouts.map((l) => l.id)).toEqual(['stack', 'centered', 'two', 'three', 'feature-left', 'feature-top']);
  });
  it('keeps every block, its height, inside the grid, with no overlaps', () => {
    for (const l of layouts) {
      expect(l.placements).toHaveLength(blocks.length);
      l.placements.forEach((p, i) => {
        expect(p.colStart).toBeGreaterThanOrEqual(1);
        expect(p.colEnd).toBeLessThanOrEqual(25);
        expect(p.colEnd).toBeGreaterThan(p.colStart);
        if (l.id !== 'feature-left') expect(p.rowEnd - p.rowStart).toBe(blocks[i].fluid.rowEnd - blocks[i].fluid.rowStart);
      });
      expect(noOverlaps(l.placements), l.id).toBe(true);
    }
  });
  it('drops the arrangement the section already has', () => {
    const stacked = [b(1, 25, 1, 3), b(1, 25, 3, 5)];
    expect(generateLayouts(stacked).map((l) => l.id)).not.toContain('stack');
  });
  it('reads blocks top-to-bottom, then left-to-right', () => {
    expect(readingOrder([b(13, 25, 1, 2), b(1, 13, 1, 2), b(1, 25, 2, 3)])).toEqual([1, 0, 2]);
  });
  it('two blocks: none twice ("Feature on top" would be "Stacked")', () => {
    expect(generateLayouts([b(1, 12, 1, 6), b(13, 25, 1, 5)]).map((l) => l.id)).toEqual(['stack', 'centered', 'two', 'feature-left']);
  });
  it('one block: only the full-width and centered options', () => {
    expect(generateLayouts([b(1, 9, 1, 3)]).map((l) => l.id)).toEqual(['stack', 'centered']);
  });
});
