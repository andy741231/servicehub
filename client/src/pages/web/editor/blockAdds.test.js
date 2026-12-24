import { describe, expect, it, vi } from 'vitest';
import { createAdds } from './blockAdds';

describe('what a block can still get', () => {
  it('lists another card first, then the blank texts from top to bottom, each once', () => {
    const adds = createAdds();
    adds.offer({ path: 'items.0.buttonText', label: 'Link text' });
    adds.offer({ path: 'items.1.eyebrow', label: 'Line above the title' });
    adds.offer({ path: 'items.0.eyebrow', label: 'Line above the title' });
    adds.offer({ path: 'items', label: 'Add card', add: () => {} });
    expect(adds.list().map((o) => o.kind)).toEqual(['items', 'items.*.eyebrow', 'items.*.buttonText']);
  });

  it('keeps lists inside a list apart', () => {
    const adds = createAdds();
    adds.offer({ path: 'items.0.blocks', label: 'Block in column 1', add: () => {} });
    adds.offer({ path: 'items.1.blocks', label: 'Block in column 2', add: () => {} });
    expect(adds.list().map((o) => o.label)).toEqual(['Block in column 1', 'Block in column 2']);
  });

  it('opens a text on every card without one, and starts with the first card', () => {
    const adds = createAdds();
    adds.offer({ path: 'items.10.eyebrow', label: 'x' });
    adds.offer({ path: 'items.2.eyebrow', label: 'x' });
    adds.open('items.*.eyebrow');
    expect(adds.isOpen('items.2.eyebrow') && adds.isOpen('items.10.eyebrow')).toBe(true);
    expect([adds.isFirst('items.2.eyebrow'), adds.isFirst('items.10.eyebrow')]).toEqual([true, false]);
    expect(adds.list()).toEqual([]); // it is on the page now
    adds.leave('items.2.eyebrow'); // the other card still waits
    expect(adds.isOpen('items.10.eyebrow')).toBe(true);
    adds.close();
    expect(adds.isOpen('items.10.eyebrow')).toBe(false);
    expect(adds.list()).toHaveLength(1);
  });

  it('closes a single text when it is left', () => {
    const adds = createAdds();
    adds.offer({ path: 'buttonText', label: 'Button' });
    adds.open('buttonText');
    adds.leave('title');
    expect(adds.isOpen('buttonText')).toBe(true);
    adds.leave('buttonText');
    expect(adds.isOpen('buttonText')).toBe(false);
  });

  it('keeps a text on the page while somebody writes in it, also when it is emptied', () => {
    const adds = createAdds();
    adds.enter('items.1.buttonText');
    expect([adds.isOpen('items.1.buttonText'), adds.isOpen('items.2.buttonText')]).toEqual([true, false]);
    adds.leave('items.1.buttonText');
    expect(adds.isOpen('items.1.buttonText')).toBe(false);
  });

  it('tells the bar when something changes, and gives the same list otherwise', () => {
    const adds = createAdds();
    const seen = vi.fn();
    const stop = adds.subscribe(seen);
    const withdraw = adds.offer({ path: 'buttonText', label: 'Button' });
    expect(seen).toHaveBeenCalledTimes(1);
    expect(adds.list()).toBe(adds.list());
    withdraw();
    expect(adds.list()).toEqual([]);
    stop();
    adds.offer({ path: 'title', label: 'Title' });
    expect(seen).toHaveBeenCalledTimes(2);
  });
});
