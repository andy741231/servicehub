import { buildNav, sanitizeNavConfig } from 'shared/webNav.js';
import { nextOrderUnder } from './menuPlaces.js';
import { addressOf, inMenu, isMenuOnly, itemsBelow, whyNotInMenu } from './pageQuestions.js';
import { withParents } from './pageList.js';

const NEW_ITEM = 'new-item';
const NOWHERE = '-'; // no address in the menu is like it

/**
 * The menu as it would be with `item` saved: an existing item with its changes,
 * or a new one (no id). Built by the same code as the live menu.
 *
 * A draft is shown too, so a menu can be looked at before it goes live; `note`
 * then says why visitors don't see it. Drafts under the item are left out, as on
 * the site, and counted in `leftOut`. An item taken out of the menu isn't shown.
 * `path` is the address to show as the current page, so the item stands out.
 */
export function menuWithItem(pages, item, navSettings) {
  const id = item.id || NEW_ITEM;
  const before = pages.find((page) => page.id === id);
  const parentId = item.parentId || null;
  const stays = before && (before.parentId || null) === parentId;
  const after = { ...before, ...item, id, parentId, order: stays ? before.order : nextOrderUnder(pages, parentId) };
  const saved = before ? pages.map((page) => (page.id === id ? after : page)) : [...pages, after];

  const line = withParents(saved, id); // the item, then what it sits under
  after.navConfig = sanitizeNavConfig(after.navConfig);
  if (after.hideFromNav) return { nav: buildNav(saved, navSettings), note: whyNotInMenu(saved, after), leftOut: 0, path: NOWHERE };
  const shown = saved.map((page) => (line.includes(page.id) ? { ...page, isPublished: true, hideFromNav: false } : page));

  return {
    nav: buildNav(shown, navSettings),
    openId: line.at(-1), // the menu to open: the top-level item
    tabId: line.at(-2), // and the tab in it, if it has tabs
    path: (isMenuOnly(after) ? after.href : addressOf(after)) || NOWHERE,
    note: after.isPublished ? whyNotInMenu(saved, after) : 'It’s a draft.',
    leftOut: itemsBelow(shown.filter((page) => !page.hideFromNav), id).filter((page) => !inMenu(shown, page)).length,
  };
}

/**
 * The menu as it would be with other settings for all menus. `openId` is the menu
 * that shows them best; `note` says when there is nothing to see.
 */
export function menuWithSettings(pages, settings) {
  const nav = buildNav(pages, settings);
  const wide = nav.filter((item) => item.mega || item.tabs); // the only ones with a width
  const open = wide.find((item) => item.href) || wide[0] || nav.find((item) => item.children.length);
  return {
    nav,
    openId: open?.id,
    note: !open ? 'Nothing in your menu has sub-items yet, so these settings don’t change anything visitors see.'
      : !wide.length && settings.panelWidth === 'full' ? 'You don’t have a mega menu or tabs yet, so the width doesn’t change anything visitors see.'
        : null,
  };
}
