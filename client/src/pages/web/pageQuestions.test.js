import { describe, it, expect } from 'vitest';
import { deleteQuestion, inMenu, itemsBelow, menuStyleNote, offlineNote, publishQuestion, whyNotInMenu } from './pageQuestions.js';

const page = (id, parentId = null, extra = {}) => ({ id, slug: id.toLowerCase(), title: id, navLabel: null, parentId, isPublished: true, hideFromNav: false, ...extra });
const pages = [
  page('Home'), page('Explore'), page('Visit', 'Explore', { slug: '__heading_1' }), page('Plan', 'Visit'), page('Expect', 'Visit'),
  page('Groups', 'Explore', { isPublished: false }), page('Men', 'Groups'), page('Give'), page('Podcast', null, { slug: '__link_1' }), page('Old', null, { hideFromNav: true }),
];
const find = (id) => pages.find((item) => item.id === id);

describe('deleteQuestion', () => {
  it('names the item and what goes with it', () => {
    expect(itemsBelow(pages, 'Explore').map((item) => item.id)).toEqual(['Visit', 'Plan', 'Expect', 'Groups', 'Men']);
    expect(deleteQuestion(pages, find('Explore'))).toEqual({
      title: 'Delete “Explore”?', confirmLabel: 'Delete all 6',
      message: 'This also deletes the 5 items under it: “Visit”, “Plan”, “Expect” and 2 more. Page content and saved versions are deleted too. This can’t be undone.',
    });
    expect(deleteQuestion(pages, find('Groups')).message).toMatch(/^This also deletes the 1 item under it: “Men”\. /);
    expect(deleteQuestion(pages, find('Podcast'))).toEqual({ title: 'Delete “Podcast”?', confirmLabel: 'Delete', message: 'This can’t be undone.' });
  });
  it('never offers to delete the home page', () => {
    expect(deleteQuestion(pages, find('Home')).blocked).toMatch(/header and footer/);
    const moved = pages.map((item) => (item.id === 'Home' ? { ...item, parentId: 'Give' } : item));
    expect(deleteQuestion(moved, find('Give')).blocked).toMatch(/under “Give”/);
  });
});

it('says when a menu style has nothing to show', () => {
  expect(menuStyleNote(pages, 'Explore', 'mega')).toBeNull();
  expect(menuStyleNote(pages, 'Give', 'flyout')).toBeNull();
  expect(menuStyleNote(pages, 'Give', 'mega')).toMatch(/no published sub-items/);
  const about = page('About');
  expect(menuStyleNote([...pages, about, page('Team', 'About', { hideFromNav: true })], 'About', 'mega')).toMatch(/no published sub-items/);
  expect(menuStyleNote([...pages, about, page('Staff', 'About')], 'About', 'tabs')).toMatch(/one short list instead of tabs/);
});

describe('going offline', () => {
  it('knows what is in the menu', () => {
    expect(['Home', 'Plan', 'Groups', 'Men', 'Old'].map((id) => inMenu(pages, find(id)))).toEqual([true, true, false, false, false]);
  });
  it('says why an item isn’t in the menu', () => {
    expect(['Home', 'Plan', 'Groups'].map((id) => whyNotInMenu(pages, find(id)))).toEqual([null, null, null]); // Groups is a draft itself: its label says so
    expect(whyNotInMenu(pages, find('Men'))).toBe('“Groups” is a draft, so nothing under it is in the menu.');
    expect(whyNotInMenu(pages, find('Old'))).toBe('It’s not in your menu.');
    expect(whyNotInMenu(pages, { parentId: 'Old' })).toBe('“Old” is not in your menu, and neither is what’s under it.');
    expect(whyNotInMenu(pages, { parentId: null })).toBeNull();
  });
  it('says what visitors will see and what leaves the menu', () => {
    expect(offlineNote(pages, find('Explore'))).toBe('Visitors who open /explore will see your “page not found” message. It also leaves the menu, along with the 3 items under it.');
    expect(offlineNote(pages, find('Give'))).toMatch(/It also leaves the menu\.$/);
    expect(offlineNote(pages, find('Old'))).toBe('Visitors who open /old will see your “page not found” message.');
    expect(offlineNote(pages, find('Home'))).toMatch(/main address will see your “back soon” message/);
    expect(publishQuestion(find('Groups')).message).toBe('Visitors will be able to see it at /groups.');
  });
});
