import { describe, it, expect } from 'vitest';
import { levelsBelow, menuStyleNote, nextOrderUnder, parentOptions, placementHint } from './navParents.js';

const page = (id, parentId = null, extra = {}) => ({ id, title: id, navLabel: null, parentId, order: 0, isPublished: true, hideFromNav: false, navConfig: null, ...extra });
const pages = [
  page('Explore', null, { navConfig: { display: 'mega' } }), page('Visit', 'Explore', { order: 3 }), page('Plan', 'Visit'),
  page('Ministries', null, { navConfig: { display: 'tabs' } }), page('Kids', 'Ministries', { isPublished: false }),
  page('About'), page('Team', 'About', { hideFromNav: true }),
  page('Give'),
];
const ids = (list) => list.map((option) => option.id);

describe('navParents', () => {
  it('offers every spot that keeps the menu three levels deep', () => {
    expect(ids(parentOptions(pages, 'Give'))).toEqual(['Explore', 'Visit', 'Ministries', 'Kids', 'About', 'Team']);
    expect(ids(parentOptions(pages))).toEqual(['Explore', 'Visit', 'Ministries', 'Kids', 'About', 'Team', 'Give']); // a new item
  });
  it('never offers the item itself, its sub-items, or a spot too deep for them', () => {
    expect(ids(parentOptions(pages, 'About'))).toEqual(['Explore', 'Ministries', 'Give']);
    expect(ids(parentOptions(pages, 'Visit'))).toEqual(['Explore', 'Ministries', 'About', 'Give']);
    expect(levelsBelow(pages, 'Explore')).toBe(2);
    expect(parentOptions(pages, 'Explore')).toEqual([]);
  });
  it('indents sub-items and marks the ones visitors cannot see', () => {
    const labels = parentOptions(pages, 'Give').map((option) => option.label);
    expect(labels).toContain('— Visit');
    expect(labels).toContain('— Kids (draft)');
    expect(labels).toContain('— Team (hidden)');
  });
  it('appends a moved item to its new list', () => {
    expect(nextOrderUnder(pages, 'Explore')).toBe(4);
    expect(nextOrderUnder(pages, 'Give')).toBe(0);
  });
  it('says when a menu style has nothing to show', () => {
    expect(menuStyleNote(pages, 'Explore', 'mega')).toBeNull();
    expect(menuStyleNote(pages, 'About', 'flyout')).toBeNull();
    expect(menuStyleNote(pages, null, 'mega')).toMatch(/no published sub-items/);
    expect(menuStyleNote(pages, 'About', 'mega')).toMatch(/no published sub-items/); // its only one is hidden
    expect(menuStyleNote([...pages, page('Staff', 'About')], 'About', 'tabs')).toMatch(/one short list instead of tabs/);
  });
  it('says what the choice means for visitors', () => {
    expect(placementHint(pages, null)).toBe('Shows in the menu bar.');
    expect(placementHint(pages, 'Explore')).toContain('column in the “Explore” mega menu');
    expect(placementHint(pages, 'Visit')).toContain('link in the “Visit” column');
    expect(placementHint(pages, 'Ministries')).toContain('tab in the “Ministries” menu');
    expect(placementHint(pages, 'About')).toContain('“About” dropdown');
  });
});
