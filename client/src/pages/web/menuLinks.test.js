import { describe, it, expect } from 'vitest';
import { linkProblem } from './menuLinks.js';
import { placePopover } from './popoverPlacement.js';

describe('linkProblem', () => {
  it('accepts addresses visitors can open', () => {
    for (const href of ['/visit', '#top', 'https://example.com/a?b=1', 'mailto:hello@example.com', 'tel:+15551234']) expect(linkProblem(href)).toBeNull();
  });
  it('says how to fix the usual slips', () => {
    expect(linkProblem('hth')).toContain('/hth');
    expect(linkProblem('example.com/give')).toContain('Did you mean https://example.com/give?');
    expect(linkProblem('javascript:alert(1)')).toMatch(/can’t be used/);
    expect(linkProblem('//example.com')).toMatch(/can’t be used/);
  });
});

describe('placePopover', () => {
  const region = { top: 10, bottom: 50, left: 400 };
  const size = { width: 264, room: 1100 };
  it('sits under the region, inside the editor', () => {
    expect(placePopover(region, null, size)).toEqual({ top: 58, left: 400 });
    expect(placePopover({ ...region, left: 1000 }, null, size).left).toBe(828);
  });
  it('keeps clear of an open panel: right, then left, then underneath', () => {
    expect(placePopover(region, { top: 54, bottom: 300, left: 400, right: 600 }, size)).toEqual({ top: 54, left: 608 });
    expect(placePopover(region, { top: 54, bottom: 300, left: 800, right: 1000 }, size)).toEqual({ top: 54, left: 528 });
    expect(placePopover(region, { top: 54, bottom: 300, left: 60, right: 1040 }, size)).toEqual({ top: 308, left: 400 });
  });
});
