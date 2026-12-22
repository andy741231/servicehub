import { describe, it, expect } from 'vitest';
import { SHOW, findItems, foldable, withParents } from './pageList.js';

const page = (id, parentId = null, extra = {}) => ({ id, slug: id, title: id, navLabel: null, parentId, isPublished: true, hideFromNav: false, ...extra });
const pages = [
  page('home', null, { title: 'Home' }),
  page('explore', null, { title: 'Explore' }),
  page('h1', 'explore', { slug: '__heading_1', title: 'Visit' }),
  page('plan', 'h1', { title: 'Plan a visit' }),
  page('cafe', 'h1', { title: 'Coffee shop', navLabel: 'Café', isPublished: false }),
  page('l1', null, { slug: '__link_1', title: 'Podcast', href: 'https://example.com/show' }),
  page('old', null, { title: 'Old', hideFromNav: true }),
  page('news', null, { title: 'News', hasUnpublishedChanges: true }),
];
const found = (text, show) => [...findItems(pages, text, show).found];

describe('findItems', () => {
  it('is off until something is typed or chosen', () => {
    expect(findItems(pages, '   ')).toBeNull();
    expect(findItems(pages, '', 'all')).toBeNull();
  });
  it('looks in names, titles and addresses, for every word, whatever the accents', () => {
    expect(found('visit')).toEqual(['h1', 'plan']);
    expect(found('VISIT plan')).toEqual(['plan']);
    expect(found('cafe')).toEqual(['cafe']);
    expect(found('coffee')).toEqual(['cafe']);
    expect(found('example.com')).toEqual(['l1']);
    expect(found('__')).toEqual([]); // made-up addresses of links and headings aren't anything you can see
    expect(found('nothing like it')).toEqual([]);
  });
  it('keeps the items a match sits under, so it has its place', () => {
    expect([...findItems(pages, 'plan').shown].sort()).toEqual(['explore', 'h1', 'plan']);
  });
  it('narrows down to a status, together with the text', () => {
    expect(found('', 'draft')).toEqual(['cafe']);
    expect(found('', 'edits')).toEqual(['news']);
    expect(found('', 'out')).toEqual(['old']);
    expect(found('plan', 'draft')).toEqual([]);
    expect(SHOW.map(([value]) => value)).toEqual(['all', 'draft', 'edits', 'out']);
  });
});

it('knows what can be folded, and what to unfold to show an item', () => {
  expect(foldable(pages)).toEqual(['explore', 'h1']);
  expect(withParents(pages, 'plan')).toEqual(['plan', 'h1', 'explore']);
  expect(withParents(pages, 'gone')).toEqual([]);
});
