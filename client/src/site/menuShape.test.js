import { describe, it, expect } from 'vitest';
import { containsActive, gridColumns, hasPanel, isActivePath, panelColumns, plainMenu } from './menuShape.js';
import { accentInk } from './siteTheme.js';

const links = (n) => Array.from({ length: n }, (_, i) => ({ id: `l${i}`, label: `L${i}`, href: `/l${i}` }));
const column = (id, count = 0, href = `/${id}`) => ({ id, type: 'links', heading: { id, label: id, href }, links: links(count) });
const promo = { id: 'p', type: 'promo', promo: { title: 'Visit' } };
const mega = (...columns) => ({ id: 'm', label: 'M', display: 'mega', mega: { columns } });

describe('current page', () => {
  it('matches whole path parts', () => {
    expect(isActivePath('/about', '/about')).toBe(true);
    expect(isActivePath('/about', '/about/')).toBe(true);
    expect(isActivePath('/about', '/about/team')).toBe(true);
    expect(isActivePath('/about', '/about-us')).toBe(false);
    expect(isActivePath('/', '/about')).toBe(false);
    expect(isActivePath('/', '/')).toBe(true);
    for (const href of [undefined, '', 'https://example.com/about', '#about', '/about#team']) expect(isActivePath(href, '/about')).toBe(false);
  });
  it('finds the current page anywhere below an item', () => {
    const on = (path) => (href) => isActivePath(href, path);
    const tabs = { display: 'tabs', tabs: [{ id: 't', href: '/kids', columns: [column('c', 2, null)] }] };
    expect(containsActive(mega(column('visit', 3)), on('/l2'))).toBe(true);
    expect(containsActive(tabs, on('/l1'))).toBe(true);
    expect(containsActive(tabs, on('/kids'))).toBe(true);
    expect(containsActive(tabs, on('/other'))).toBe(false);
  });
});

describe('panel layout', () => {
  it('puts at most five columns side by side and evens out the rows', () => {
    const per = (n) => gridColumns(Array.from({ length: n }, () => ({})));
    expect([1, 4, 5, 6, 7, 8, 9, 11].map(per)).toEqual([1, 4, 5, 3, 4, 4, 5, 4]);
  });
  it('shows sub-items without links as one list, with the promo card once', () => {
    const plain = plainMenu(mega(column('a'), column('b'), promo));
    expect(plain.items.map((x) => x.href)).toEqual(['/a', '/b']);
    expect(plain.promo.title).toBe('Visit');
    expect(panelColumns(mega(column('a'), column('b'), promo))).toBe(2);
    expect(plainMenu(mega(column('a'), column('b', 1)))).toBeNull();
    expect(plainMenu({ display: 'tabs', tabs: [{ id: 't', href: '/t', columns: [promo] }, { id: 'u', href: '/u', columns: [promo] }] })).toMatchObject({ items: [{ id: 't' }, { id: 'u' }], promo: { title: 'Visit' } });
  });
  it('has no panel when every heading is empty', () => {
    expect(hasPanel(mega(column('a', 0, null)))).toBe(false);
    expect(hasPanel(mega(column('a', 0, null), promo))).toBe(true);
    expect(hasPanel({ display: 'tabs', tabs: [{ id: 't', columns: [] }] })).toBe(false);
  });
});

describe('accentInk', () => {
  const lightness = (triplet) => parseFloat(triplet.split(' ')[2]);
  it('darkens a pale accent and leaves a dark one alone', () => {
    expect(lightness(accentInk('#b08a4a'))).toBeLessThan(45);
    expect(lightness(accentInk('#facc15'))).toBeLessThan(35);
    expect(accentInk('#152b45')).toBe('213 53% 18%');
    expect(accentInk('gold')).toBeNull();
  });
});
