/**
 * Where an item may sit in the menu, for the "Shown under" choice on the Pages
 * screen. The menu is three levels deep: top level, sub-item, sub-sub-item.
 */
const MAX_DEPTH = 2;

const labelOf = (page) => page.navLabel || page.title;
const childrenOf = (pages, id) => pages.filter((page) => (page.parentId || null) === id);
const styleOf = (page) => page?.navConfig?.display || 'flyout';

/** Levels of sub-items below an item (0 = none). */
export function levelsBelow(pages, id) {
  if (!id) return 0;
  return childrenOf(pages, id).reduce((max, child) => Math.max(max, 1 + levelsBelow(pages, child.id)), 0);
}

/** Every item that can hold `itemId` (or a new item), in menu order. */
export function parentOptions(pages, itemId = null) {
  const below = levelsBelow(pages, itemId);
  const out = [];
  const walk = (parentId, depth) => {
    for (const page of childrenOf(pages, parentId)) {
      if (page.id === itemId || depth + 1 + below > MAX_DEPTH) continue; // skips the item's own sub-items too
      const note = !page.isPublished ? ' (draft)' : page.hideFromNav ? ' (hidden)' : '';
      out.push({ id: page.id, label: `${'— '.repeat(depth)}${labelOf(page)}${note}` });
      walk(page.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

/** Last place in the list under `parentId`. */
export function nextOrderUnder(pages, parentId) {
  return childrenOf(pages, parentId || null).reduce((max, page) => Math.max(max, page.order ?? 0), -1) + 1;
}

/**
 * What stops a "Mega menu" or "Tabs" style from showing as such, or null:
 * without sub-items there is no panel, and without links under those there is
 * nothing to fill the columns with (SiteMenu then shows one short list).
 */
export function menuStyleNote(pages, itemId, display) {
  if (display !== 'mega' && display !== 'tabs') return null;
  const seen = (id) => childrenOf(pages, id).filter((page) => page.isPublished && !page.hideFromNav);
  const kids = itemId ? seen(itemId) : [];
  if (!kids.length) return 'This item has no published sub-items yet, so there is nothing to open. The style and promo card take effect once it has some.';
  if (!kids.some((kid) => seen(kid.id).length)) {
    return `None of its sub-items have links of their own yet, so visitors see one short list instead of ${display === 'mega' ? 'columns' : 'tabs'}.`;
  }
  return null;
}

/** What choosing `parentId` means for visitors, in one line. */
export function placementHint(pages, parentId) {
  const parent = pages.find((page) => page.id === parentId);
  if (!parent) return 'Shows in the menu bar.';
  const name = `“${labelOf(parent)}”`;
  const top = pages.find((page) => page.id === parent.parentId);
  const style = styleOf(top || parent);
  if (!top) {
    return { mega: `Shows as a column in the ${name} mega menu.`, tabs: `Shows as a tab in the ${name} menu.` }[style] || `Shows in the ${name} dropdown.`;
  }
  return { mega: `Shows as a link in the ${name} column.`, tabs: `Shows as a link in the ${name} tab.` }[style] || `Shows in a side list next to ${name}.`;
}
