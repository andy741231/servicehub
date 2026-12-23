import { describe, it, expect } from 'vitest';
import { buildNav } from 'shared/webNav.js';
import { menuWithItem, menuWithSettings } from './unsavedMenu.js';

const page = (id, parentId = null, extra = {}) => ({ id, slug: id.toLowerCase(), title: id, navLabel: id, href: null, parentId, order: 0, isPublished: true, hideFromNav: false, navConfig: null, ...extra });
const pages = [
  page('Explore', null, { navConfig: { display: 'flyout' } }), page('Visit', 'Explore'), page('Plan', 'Visit'), page('Kids', 'Explore', { order: 1, isPublished: false }),
  page('Give', null, { order: 1 }),
];
const byId = (id) => pages.find((item) => item.id === id);
const labels = (nav) => nav.map((item) => item.label);

describe('menuWithItem', () => {
  it('without changes is exactly the live menu, and touches nothing', () => {
    const copy = structuredClone(pages);
    const result = menuWithItem(pages, byId('Give'), { showViewAll: false });
    expect(result.nav).toEqual(buildNav(pages, { showViewAll: false }));
    expect(result).toMatchObject({ openId: 'Give', note: null, leftOut: 0 });
    expect(pages).toEqual(copy);
  });
  it('shows changes to an item, and opens the menu it is in', () => {
    const mega = menuWithItem(pages, { ...byId('Explore'), navLabel: 'Discover', navConfig: { display: 'mega', promo: { title: 'Welcome' } } });
    expect(mega.nav[0]).toMatchObject({ label: 'Discover', display: 'mega' });
    expect(mega.nav[0].mega.columns.map((column) => column.heading?.label || column.promo.title)).toEqual(['Visit', 'Welcome']);
    expect(mega).toMatchObject({ openId: 'Explore', leftOut: 1 }); // Kids is a draft
    expect(menuWithItem(pages, { ...byId('Plan'), navLabel: 'Plan it' }).openId).toBe('Explore');
  });
  it('adds a new item, or a moved one, at the end of its list', () => {
    expect(labels(menuWithItem(pages, { navLabel: 'News', slug: 'news', isPublished: true }).nav)).toEqual(['Explore', 'Give', 'News']);
    const moved = menuWithItem(pages, { ...byId('Give'), parentId: 'Explore' });
    expect(labels(moved.nav)).toEqual(['Explore']);
    expect(labels(moved.nav[0].children)).toEqual(['Visit', 'Give']);
  });
  it('knows the tab an item is in, and the page it stands for', () => {
    expect(menuWithItem(pages, byId('Plan'))).toMatchObject({ openId: 'Explore', tabId: 'Visit', path: '/plan' });
    expect(menuWithItem(pages, { ...byId('Give'), slug: '__heading_1' })).toMatchObject({ openId: 'Give', tabId: undefined, path: '-' });
  });
  it('shows a draft with the reason visitors do not see it, and leaves out what is not in the menu', () => {
    const draft = menuWithItem(pages, { ...byId('Kids'), navLabel: 'Children' });
    expect(labels(draft.nav[0].children)).toEqual(['Visit', 'Children']);
    expect(draft.note).toBe('It’s a draft.');
    const out = menuWithItem(pages, { ...byId('Give'), hideFromNav: true });
    expect(labels(out.nav)).toEqual(['Explore']);
    expect(out).toMatchObject({ note: 'It’s not in your menu.', path: '-' });
    expect(out.openId).toBeUndefined();
    const quiet = pages.map((item) => (item.id === 'Visit' ? { ...item, hideFromNav: true } : item));
    expect(menuWithItem(quiet, quiet[0]).leftOut).toBe(1); // Kids, a draft; Visit has its own place on the screen
    const offline = pages.map((item) => (item.id === 'Explore' ? { ...item, isPublished: false } : item));
    const under = menuWithItem(offline, byId('Visit'));
    expect(labels(under.nav)).toEqual(['Explore', 'Give']);
    expect(under.note).toContain('“Explore” is a draft');
  });
  it('keeps only what saving would keep', () => {
    const sub = menuWithItem(pages, { ...byId('Visit'), navConfig: { display: 'mega', promo: { title: 'No' }, description: 'Hello' } });
    expect(sub.nav[0].children[0]).toMatchObject({ label: 'Visit', description: 'Hello' });
    expect(sub.nav[0].children[0].display).toBeUndefined();
    const unsafe = menuWithItem(pages, { ...byId('Explore'), navConfig: { display: 'mega', promo: { title: 'Hi', href: 'javascript:alert(1)' } } });
    expect(unsafe.nav[0].mega.columns.at(-1).promo).toMatchObject({ title: 'Hi', href: '' });
  });
});

describe('menuWithSettings', () => {
  const settings = { openOn: 'click', panelWidth: 'full', showViewAll: true };
  const as = (display, list = pages) => list.map((item) => (item.id === 'Explore' ? { ...item, navConfig: { display } } : item));

  it('is the live menu with the new settings, with a menu open that shows them', () => {
    const mega = menuWithSettings(as('mega'), settings);
    expect(mega.nav).toEqual(buildNav(as('mega'), settings));
    expect(mega.nav[0].mega.width).toBe('full');
    expect(mega).toMatchObject({ openId: 'Explore', note: null });
    // A menu with the width in it, and a "View …" link, over one without.
    const more = [...as('mega'), page('Next', null, { order: 2, href: '/next', navConfig: { display: 'tabs' } }), page('Soon', 'Next')];
    expect(menuWithSettings(more, settings).openId).toBe('Explore');
    expect(menuWithSettings(more.map((item) => (item.id === 'Explore' ? { ...item, slug: '__heading_1' } : item)), settings).openId).toBe('Next');
    expect(menuWithSettings([...more.filter((item) => item.id !== 'Explore'), ...as('flyout').slice(0, 1)], settings).openId).toBe('Next');
  });
  it('says when a setting has nothing to change', () => {
    expect(menuWithSettings(as('flyout'), settings)).toMatchObject({ openId: 'Explore', note: expect.stringContaining('the width doesn’t change') });
    expect(menuWithSettings(as('flyout'), { ...settings, panelWidth: 'container' }).note).toBe(null);
    expect(menuWithSettings([page('Give')], settings)).toMatchObject({ openId: undefined, note: expect.stringContaining('has sub-items yet') });
  });
});
