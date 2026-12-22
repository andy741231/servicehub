/**
 * Old page addresses. When a page gets a new address, the old one is kept so
 * visitors with a saved link still arrive.
 *
 * Stored as { oldSlug: pageId } under `forwards` in WebSiteStyle.navSettings,
 * so it needs no database change. sanitizeNavSettings() leaves the key out of
 * everything sent to the browser. A page at the address itself always wins.
 */
const parse = (value) => {
  if (!value) return {};
  try { return (typeof value === 'string' ? JSON.parse(value) : value) || {}; } catch { return {}; }
};

export const forwardsOf = (style) => parse(style?.navSettings).forwards || {};

/** Send visitors of `oldSlug` to this page from now on, whatever its address. */
export async function forwardAddress(db, oldSlug, pageId) {
  const style = await db.webSiteStyle.findFirst();
  const settings = parse(style?.navSettings);
  const data = { navSettings: JSON.stringify({ ...settings, forwards: { ...settings.forwards, [oldSlug]: pageId } }) };
  if (style) await db.webSiteStyle.update({ where: { id: style.id }, data });
  else await db.webSiteStyle.create({ data: { tokens: JSON.stringify({ colors: {}, fonts: {}, spacing: {} }), ...data } });
}

/** The current address of the page that used to be at `slug`, if visitors can see it. */
export async function findForward(db, slug) {
  const forwards = forwardsOf(await db.webSiteStyle.findFirst());
  if (!Object.hasOwn(forwards, slug)) return null;
  const page = await db.webPage.findUnique({ where: { id: forwards[slug] }, select: { slug: true, isPublished: true } });
  return page?.isPublished ? page.slug : null;
}
