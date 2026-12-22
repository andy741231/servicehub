import { addressOf, isMenuOnly, itemsBelow, nameOf, notInMenuNote } from './pageQuestions.js';

/** What the Pages list can be narrowed down to: [value, label, test]. */
export const SHOW = [
  ['all', 'All items', () => true],
  ['draft', 'Drafts', (pages, item) => !isMenuOnly(item) && !item.isPublished],
  ['edits', 'Unpublished edits', (pages, item) => !!item.hasUnpublishedChanges],
  ['out', 'Not in menu', (pages, item) => !!notInMenuNote(pages, item)],
];

// "Café" and "cafe" are the same word to someone looking for a page.
const plain = (text) => String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * The items that match every word typed (in the name, title or address) and
 * the status chosen, or null when nothing is being looked for. `shown` adds
 * the items they sit under, so each match keeps its place in the tree.
 */
export function findItems(pages, text, show = 'all') {
  const words = plain(text).split(/\s+/).filter(Boolean);
  if (!words.length && show === 'all') return null;
  const test = SHOW.find(([value]) => value === show)[2];
  const found = new Set();
  const shown = new Set();
  for (const item of pages) {
    const about = plain([nameOf(item), item.title, isMenuOnly(item) ? item.href : addressOf(item)].join(' '));
    if (!words.every((word) => about.includes(word)) || !test(pages, item)) continue;
    found.add(item.id);
    for (let up = item; up; up = pages.find((other) => other.id === up.parentId)) shown.add(up.id);
  }
  return { found, shown };
}

/** Items that have something under them, so can be folded. */
export const foldable = (pages) => pages.filter((item) => itemsBelow(pages, item.id).length).map((item) => item.id);

/** The item and everything it sits under. */
export function withParents(pages, id) {
  const ids = [];
  for (let item = pages.find((page) => page.id === id); item; item = pages.find((page) => page.id === item.parentId)) ids.push(item.id);
  return ids;
}
