/**
 * What the Pages screen says before a page is deleted, taken offline or
 * published: which item, what else goes with it, and what visitors will see.
 */
export const nameOf = (page) => page.navLabel || page.title;
export const addressOf = (page) => (page.slug === 'home' ? '/' : `/${page.slug}`);
export const isMenuOnly = (page) => /^__(link|heading)_/.test(page.slug || '');
const count = (n) => `${n} item${n === 1 ? '' : 's'}`;

/** Everything under an item, at any level, in menu order. */
export const itemsBelow = (pages, id) => pages
  .filter((page) => page.parentId === id)
  .flatMap((page) => [page, ...itemsBelow(pages, page.id)]);

/**
 * Why visitors don't find an item in the menu (apart from being a draft
 * itself), or null. A draft or hidden item takes everything under it along.
 */
export function whyNotInMenu(pages, page) {
  if (page.hideFromNav) return 'It’s not in your menu.';
  const above = (item) => pages.find((other) => other.id === item.parentId);
  for (let item = above(page); item; item = above(item)) {
    if (!item.isPublished) return `“${nameOf(item)}” is a draft, so nothing under it is in the menu.`;
    if (item.hideFromNav) return `“${nameOf(item)}” is not in your menu, and neither is what’s under it.`;
  }
  return null;
}
export const inMenu = (pages, page) => page.isPublished && !whyNotInMenu(pages, page);
/** The same for the sign on its row. A plain draft has its own label. */
export const notInMenuNote = (pages, page) => (page.isPublished || page.hideFromNav ? whyNotInMenu(pages, page) : null);

/**
 * What stops a "Mega menu" or "Tabs" style from showing as such, or null:
 * without sub-items there is no panel, and without links under those there is
 * nothing to fill the columns with (SiteMenu then shows one short list).
 */
export function menuStyleNote(pages, id, display) {
  if (display !== 'mega' && display !== 'tabs') return null;
  const seen = (parentId) => pages.filter((page) => page.parentId === parentId && page.isPublished && !page.hideFromNav);
  const kids = seen(id);
  if (!kids.length) return 'This item has no published sub-items yet, so there is nothing to open. The style and promo card take effect once it has some.';
  if (!kids.some((kid) => seen(kid.id).length)) {
    return `None of its sub-items have links of their own yet, so visitors see one short list instead of ${display === 'mega' ? 'columns' : 'tabs'}.`;
  }
  return null;
}

/** { blocked } when it can't be deleted, otherwise the confirm dialog's text. */
export function deleteQuestion(pages, page) {
  if (page.slug === 'home') return { blocked: 'The home page can’t be deleted. Your site’s header and footer are stored with it.' };
  const below = itemsBelow(pages, page.id);
  if (below.some((item) => item.slug === 'home')) return { blocked: `The home page is under “${nameOf(page)}”. Move it somewhere else first.` };
  const shown = below.slice(0, below.length > 4 ? 3 : 4).map((item) => `“${nameOf(item)}”`).join(', ');
  const more = below.length > 4 ? ` and ${below.length - 3} more` : '';
  const pagesToo = [page, ...below].some((item) => !isMenuOnly(item));
  return {
    title: `Delete “${nameOf(page)}”?`,
    message: [
      below.length > 0 && `This also deletes the ${count(below.length)} under it: ${shown}${more}.`,
      pagesToo && `Page content and saved versions are deleted too.`,
      'This can’t be undone.',
    ].filter(Boolean).join(' '),
    confirmLabel: below.length ? `Delete all ${below.length + 1}` : 'Delete',
  };
}

/** What taking a published page offline does. Also shown in its settings. */
export function offlineNote(pages, page) {
  const seen = page.slug === 'home'
    ? 'Visitors to your site’s main address will see your “back soon” message.'
    : `Visitors who open ${addressOf(page)} will see your “page not found” message.`;
  if (!inMenu(pages, page)) return seen;
  const along = itemsBelow(pages, page.id).filter((item) => inMenu(pages, item)).length;
  return `${seen} It also leaves the menu${along ? `, along with the ${count(along)} under it` : ''}.`;
}

export const publishQuestion = (page) => ({
  title: `Publish “${nameOf(page)}”?`, message: `Visitors will be able to see it at ${addressOf(page)}.`, confirmLabel: 'Publish',
});
