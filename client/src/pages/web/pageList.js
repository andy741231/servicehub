import { addressOf, isMenuOnly, nameOf, notInMenuNote } from './pageQuestions.js';

/** What the Pages list can be narrowed down to: [value, label, test]. */
export const SHOW = [
  ['all', 'All items', () => true],
  ['draft', 'Drafts', (pages, item) => !isMenuOnly(item) && !item.isPublished],
  ['edits', 'Unpublished edits', (pages, item) => !!item.hasUnpublishedChanges],
  ['out', 'Not in your menu', (pages, item) => !!notInMenuNote(pages, item)],
];

// "Café" and "cafe" are the same word to someone looking for a page.
export const plain = (text) => String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Has the header or footer edits that visitors don't see yet? Both are kept with the home page. */
export const headerFooterEdited = (pages) => pages.find((page) => page.slug === 'home')?.headerFooterLive === false;

/**
 * The items that match every word typed (in the name, title or address) and
 * the status chosen, or null when nothing is being looked for. `headerFooter`:
 * do the header and footer, which are in the list with them? `count`: of all.
 */
export function findItems(pages, text, show = 'all') {
  const words = plain(text).split(/\s+/).filter(Boolean);
  if (!words.length && show === 'all') return null;
  const matches = (about) => words.every((word) => plain(about).includes(word));
  const test = SHOW.find(([value]) => value === show)[2];
  const found = new Set();
  for (const item of pages) {
    if (matches([nameOf(item), item.title, isMenuOnly(item) ? item.href : addressOf(item)].join(' ')) && test(pages, item)) found.add(item.id);
  }
  const headerFooter = matches('Header & footer and') && (show === 'all' || (show === 'edits' && headerFooterEdited(pages)));
  return { found, headerFooter, count: found.size + (headerFooter ? 1 : 0) };
}

/** The item and everything it sits under. */
export function withParents(pages, id) {
  const ids = [];
  for (let item = pages.find((page) => page.id === id); item; item = pages.find((page) => page.id === item.parentId)) ids.push(item.id);
  return ids;
}
