import { describe, it, expect } from 'vitest';
import { linkProblem } from './menuLinks.js';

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
