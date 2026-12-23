/**
 * What a menu item holds, worked out once for the desktop panels and the
 * phone drawer: which page is current, whether there is anything to open, and
 * how many columns a panel needs.
 */
import { isSafeUrl } from './siteRichText';

const clean = (path) => String(path || '/').split(/[?#]/)[0].replace(/\/+$/, '') || '/';

/** `href` is the page being viewed, or a section above it. Whole path parts
 *  only: /about is not part of /about-us. */
export function isActivePath(href, currentPath) {
  if (typeof href !== 'string' || !href.startsWith('/') || /[?#]/.test(href)) return false;
  const target = clean(href);
  const here = clean(currentPath);
  return here === target || (target !== '/' && here.startsWith(`${target}/`));
}

/** The menu with safe links only: an address that would run code is left out. */
export const safeMenu = (part) => {
  if (Array.isArray(part)) return part.map(safeMenu);
  if (!part || typeof part !== 'object') return part;
  return Object.fromEntries(Object.entries(part)
    .map(([key, value]) => [key, key === 'href' ? isSafeUrl(value) : safeMenu(value)])
    .filter(([key, value]) => key !== 'href' || value));
};

/** The item, or anything below it, is the current page. */
export function containsActive(item, isActive) {
  if (!item) return false;
  if (item.href && isActive(item.href)) return true;
  return [item.heading, ...(item.children || []), ...(item.links || []), ...(item.tabs || []), ...(item.columns || []), ...(item.mega?.columns || [])]
    .some((part) => containsActive(part, isActive));
}

export const displayOf = (item) => item.display || (item.children?.length ? 'flyout' : 'link');

export const promoHasContent = (promo) => !!(promo && (
  promo.imageUrl || promo.eyebrow || promo.title || promo.text || promo.buttonText || promo.href
));
const isPromo = (column) => column?.type === 'promo';
export const columnHasContent = (column) => (isPromo(column)
  ? promoHasContent(column.promo)
  : !!(column?.heading?.href || column?.links?.length));
const hasLinks = (columns) => (columns || []).some((column) => !isPromo(column) && column.links?.length);
export const tabHasLinks = (tab) => hasLinks(tab.columns);
export const tabHasContent = (tab) => !!tab.href || (tab.columns || []).some(columnHasContent);

/** Is there a panel to open? */
export function hasPanel(item) {
  const display = displayOf(item);
  if (display === 'mega') return (item.mega?.columns || []).some(columnHasContent);
  if (display === 'tabs') return (item.tabs || []).some(tabHasContent);
  if (display === 'flyout') return (item.children || []).length > 0;
  return false;
}

/**
 * A mega or tabs menu whose sub-items have no links of their own would be a few
 * bold words in a wide empty panel. Those sub-items show as ordinary links
 * instead: { items, promo }, or null when the menu has real columns or tabs.
 */
export function plainMenu(item) {
  const display = displayOf(item);
  if (display !== 'mega' && display !== 'tabs') return null;
  const columns = display === 'mega' ? item.mega?.columns || [] : (item.tabs || []).flatMap((tab) => tab.columns || []);
  if (hasLinks(columns)) return null;
  const items = (display === 'mega' ? columns.filter((c) => !isPromo(c)).map((c) => c.heading) : item.tabs || []).filter((x) => x?.href);
  if (!items.length) return null;
  return { items, promo: columns.find((column) => isPromo(column) && promoHasContent(column.promo))?.promo };
}

const spanOf = (column) => (column.span === 2 ? 2 : 1);
/** Columns per row: up to five side by side, more wrap into even rows. */
export function gridColumns(columns) {
  const total = Math.max(1, columns.reduce((sum, column) => sum + spanOf(column), 0));
  return total <= 5 ? total : Math.ceil(total / Math.ceil(total / 5));
}
export const plainColumns = (count) => (count > 8 ? 3 : count > 4 ? 2 : 1);

/** How many columns wide a panel is; it is only as wide as its content. */
export function panelColumns(item) {
  const plain = plainMenu(item);
  if (plain) return plainColumns(plain.items.length) + (plain.promo ? 1 : 0);
  if (displayOf(item) === 'mega') return gridColumns((item.mega?.columns || []).filter(columnHasContent));
  // The same width for every tab, so the panel doesn't jump while browsing.
  return Math.max(2, ...(item.tabs || []).map((tab) => gridColumns((tab.columns || []).filter(columnHasContent))));
}
