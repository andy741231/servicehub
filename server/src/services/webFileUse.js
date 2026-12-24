/**
 * Where the website shows an uploaded file. Every upload has a number of its
 * own at the start of its name (blobStorage.js); that is looked for in all the
 * website says: pages, header and footer, menu, templates.
 */
import prisma from '../db/client.js';
import { parseJsonField } from '../controllers/webPageContent.js';

const NUMBER = /\d{13}-\d{1,10}/g;
const numberOf = (asset) => /^\d{13}-\d{1,10}/.exec(asset.filename)?.[0];

const SYSTEM_TEMPLATES = { homeDraft: 'Home page offline', pageDraft: 'Page not found' }; // as on the Templates screen

/** Each place with what it says now, and what visitors see of it. */
async function places() {
  const [pages, templates, style] = await Promise.all([
    prisma.webPage.findMany({ include: { sections: true, blocks: true }, orderBy: { order: 'asc' } }),
    prisma.webPageTemplate.findMany({ select: { id: true, name: true, snapshot: true } }),
    prisma.webSiteStyle.findFirst(),
  ]);
  pages.sort((a, b) => (b.slug === 'home') - (a.slug === 'home'));
  return [
    ...pages.flatMap((page) => {
      const title = page.navLabel || page.title;
      const { header, footer, ...published } = parseJsonField(page.publishedSnapshot) || {};
      const now = [page.sections, page.blocks];
      const live = (then) => (!page.isPublished ? null : page.publishedSnapshot ? then : undefined); // undefined: as it is now
      return [
        { kind: 'page', title, slug: page.slug, now, live: live(published) },
        // They are kept with the home page, for all of them.
        ...(page.slug === 'home' ? [{ kind: 'headerFooter', now: [page.header, page.footer], live: live([header, footer]) }] : []),
      ];
    }),
    { kind: 'menu', now: [style?.navSettings, pages.map((page) => [page.navConfig, page.href])] },
    ...templates.map((template) => ({ kind: 'template', title: template.name, now: template.snapshot })),
    ...Object.entries(parseJsonField(style?.draftTemplates) || {}).map(([which, now]) => ({ kind: 'template', title: SYSTEM_TEMPLATES[which], now })),
  ];
}

/** → Map: the file's id → [{ kind, title, slug, draft: is it there now?, live: do visitors see it there? }] */
export async function usedOn(assets) {
  const found = new Map(assets.map((asset) => [asset.id, []]));
  const reader = (said) => {
    const text = said ? JSON.stringify(said) : '';
    const numbers = new Set(text.match(NUMBER));
    return (asset) => (numberOf(asset) ? numbers.has(numberOf(asset)) : text.includes(asset.url));
  };
  for (const { now, live, ...place } of await places()) {
    const inDraft = reader(now);
    const isLive = live === undefined ? inDraft : reader(live);
    for (const asset of assets) {
      const use = { draft: inDraft(asset), live: isLive(asset) };
      if (use.draft || use.live) found.get(asset.id).push({ ...place, ...use });
    }
  }
  return found;
}

/** In how many emails and forms is it, where somebody pasted its address? */
export async function usedElsewhere(asset) {
  const contains = numberOf(asset) || asset.url;
  const [sent, templates, forms] = await Promise.all([
    prisma.emailCampaign.count({ where: { deletedAt: null, bodyHtml: { contains } } }),
    prisma.emailTemplate.count({ where: { OR: [{ bodyHtml: { contains } }, { document: { contains } }] } }),
    prisma.form.count({ where: { deletedAt: null, schema: { contains } } }),
  ]);
  return { emails: sent + templates, forms };
}
