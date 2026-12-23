import { isSafeMenuHref } from 'shared/webNav.js';

/** A page's address made from its name: “Plan a visit” becomes plan-a-visit. */
export const slugify = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

/** Why visitors couldn't open this address, or null when it is fine. The
 *  server applies the same rule (webPages.js). */
export function linkProblem(href) {
  const value = String(href || '').trim();
  if (isSafeMenuHref(value)) return null;
  if (/^[\w-]+(\.[\w-]+)+([/?#]\S*)?$/.test(value)) return `Web addresses need https:// in front. Did you mean https://${value}?`;
  if (/^[\w-]+(\/[\w-]+)*\/?$/.test(value)) return `“${value}” isn’t a full address. For a page on this site, use /${value}. For another site, start with https://.`;
  return 'This address can’t be used. Use a page on this site like /visit, or a full address starting with https://.';
}
