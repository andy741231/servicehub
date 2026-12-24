import prisma from '../db/client.js';
import { analyzeNavConfig, isSafeMenuHref } from 'shared/webNav.js';
import { forwardAddress } from './webForwards.js';
import { hasUnpublishedChanges, headerFooterIsLive } from './webPageContent.js';
import { startSection } from './webPageStart.js';

const parseJsonField = (v) => (v == null ? null : typeof v === 'string' ? JSON.parse(v) : v);
const stringifyJsonField = (v) => (v == null ? null : typeof v === 'string' ? v : JSON.stringify(v));
const parseBlock = (b) => ({ ...b, content: typeof b.content === 'string' ? JSON.parse(b.content) : b.content });
const serializeBlock = (b, i) => ({ pageId: b.pageId, type: b.type, order: i, content: JSON.stringify(b.content) });


const levelForParent = (depth) => depth + 1;

async function parentDepth(parentId) {
  if (!parentId) return -1;
  let current = await prisma.webPage.findUnique({ where: { id: parentId }, select: { id: true, parentId: true } });
  if (!current) return null;
  let depth = 0;
  const seen = new Set([current.id]);
  while (current.parentId) {
    if (seen.has(current.parentId)) return null;
    seen.add(current.parentId);
    current = await prisma.webPage.findUnique({ where: { id: current.parentId }, select: { id: true, parentId: true } });
    if (!current) return null;
    depth += 1;
  }
  return depth;
}

async function subtreeHeight(id) {
  let frontier = [id];
  let height = -1;
  const seen = new Set(frontier);
  while (frontier.length) {
    height += 1;
    const children = await prisma.webPage.findMany({ where: { parentId: { in: frontier } }, select: { id: true } });
    frontier = children.map((child) => child.id).filter((childId) => !seen.has(childId));
    frontier.forEach((childId) => seen.add(childId));
  }
  return height;
}

function navConfigData(input) {
  if (input === undefined) return null;
  const { config, errors } = analyzeNavConfig(input);
  if (errors.length) return { errors };
  return { value: stringifyJsonField(config) };
}

// A menu link's own address. Empty means the item is a page or a heading.
const badHref = (href) => href != null && href !== '' && !isSafeMenuHref(href);
const BAD_HREF = 'This link address can’t be used. Use a page on this site like /visit, or a full address starting with https://';

// The site is served from this page, and it holds the header and footer of every
// page: it can be taken offline, but never deleted or given another address.
const HOME = 'home';
// Links and headings live in the same table under made-up slugs.
const isMenuOnly = (slug) => /^__(link|heading)_/.test(slug || '');

// Addresses a page can't have. The first ones open something else: a screen of
// the app (client/src/App.jsx) or a server path. At the others a page couldn't
// be edited: PUT /api/web/<address> saves a setting there (routes/web.js).
export const APP_ADDRESSES = new Set(['login', 'directory', 'hub-admin', 'api', 'uploads', 'styles', 'nav-settings', 'draft-templates']);
const appAddress = (slug) => `A page can’t use the address /${slug}, because this site already uses it for something else. Choose a different one.`;

const addressTaken = (page) => `The address /${page.slug} is already used by “${page.navLabel || page.title}”. Choose a different one.`;
// Two people saving the same address at once: the database refuses the second.
const isAddressClash = (e) => e?.code === 'P2002';
const ADDRESS_CLASH = 'That address is already used by another page. Choose a different one.';

// What visitors can't see yet: the latest edits of which live pages (their ids),
// and of the site's header and footer, which are kept with the home page. Only an
// extra for the list, so a page it can't read never takes the list down.
async function notLiveYet() {
  try {
    const live = await prisma.webPage.findMany({
      where: { isPublished: true, publishedSnapshot: { not: null } },
      include: { sections: { orderBy: { order: 'asc' }, include: { blocks: { orderBy: { order: 'asc' } } } } },
    });
    const home = live.find((page) => page.slug === 'home');
    return { ids: new Set(live.filter(hasUnpublishedChanges).map((page) => page.id)), headerFooterLive: !home || headerFooterIsLive(home) };
  } catch (e) {
    console.error('listPages changes error:', e);
    return { ids: new Set(), headerFooterLive: true };
  }
}

// GET /api/web/pages — list all pages (top-level first, then children).
// ?changes=1 adds hasUnpublishedChanges, and headerFooterLive to the home page.
// It has to read every live page for that.
export const listPages = async (req, res) => {
  try {
    const pages = await prisma.webPage.findMany({
      orderBy: [{ order: 'asc' }],
      select: {
        id: true, slug: true, title: true, navLabel: true,
        isPublished: true, href: true, parentId: true, updatedAt: true,
        order: true, isReserved: true, hideFromNav: true, navConfig: true,
      },
    });
    const waiting = req.query?.changes ? await notLiveYet() : null;
    res.json(pages.map((page) => ({
      ...page,
      navConfig: parseJsonField(page.navConfig),
      ...(waiting ? { hasUnpublishedChanges: waiting.ids.has(page.id) } : {}),
      ...(waiting && page.slug === 'home' ? { headerFooterLive: waiting.headerFooterLive } : {}),
    })));
  } catch (e) {
    console.error('listPages error:', e);
    res.status(500).json({ error: 'Failed to list pages' });
  }
};

// POST /api/web/pages — create new page or nav link
export const createPage = async (req, res) => {
  try {
    const { slug, title, navLabel, isPublished = isMenuOnly(req.body.slug), href = null, parentId = null, isReserved = false, hideFromNav = false, navConfig } = req.body;
    if (!slug || !title) return res.status(400).json({ error: 'slug and title required' });
    if (badHref(href)) return res.status(400).json({ error: BAD_HREF });
    if (APP_ADDRESSES.has(slug)) return res.status(409).json({ error: appAddress(slug) });
    const existing = await prisma.webPage.findUnique({ where: { slug } });
    if (existing) return res.status(409).json({ error: addressTaken(existing) });

    const depth = await parentDepth(parentId);
    if (depth == null) return res.status(400).json({ error: 'Parent page not found' });
    const level = levelForParent(depth);
    if (level > 2) return res.status(400).json({ error: 'Navigation supports at most three levels' });
    const nav = navConfigData(navConfig);
    if (nav?.errors) return res.status(400).json({ error: 'Navigation config validation failed', details: nav.errors });
    // Get max order for items at the same level
    const maxOrder = await prisma.webPage.findFirst({
      where: { parentId: parentId || null },
      orderBy: { order: 'desc' },
      select: { order: true },
    });
    const nextOrder = (maxOrder?.order ?? -1) + 1;

    const page = await prisma.$transaction(async (tx) => {
      const created = await tx.webPage.create({
        data: {
          slug, title, navLabel, isPublished, href, parentId, template: 'default',
          order: nextOrder, isReserved, hideFromNav, navConfig: nav?.value,
        },
      });
      // Links and headings in the menu have nothing on them.
      if (!isMenuOnly(slug)) await tx.webSection.create({ data: startSection(created.id, title) });
      return created;
    });
    res.status(201).json(page);
  } catch (e) {
    if (isAddressClash(e)) return res.status(409).json({ error: ADDRESS_CLASH });
    console.error(e);
    res.status(500).json({ error: 'Failed to create page' });
  }
};

// PATCH /api/web/pages/:id — update page meta (not blocks)
export const updatePageMeta = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, navLabel, isPublished, slug, href, parentId, isReserved, hideFromNav, order, navConfig } = req.body;
    const existing = await prisma.webPage.findUnique({ where: { id }, select: { parentId: true, slug: true } });
    if (!existing) return res.status(404).json({ error: 'Page not found' });
    const newAddress = slug !== undefined && slug !== existing.slug;
    if (newAddress) {
      if (existing.slug === HOME) return res.status(400).json({ error: 'The home page’s address can’t be changed.' });
      if (APP_ADDRESSES.has(slug)) return res.status(409).json({ error: appAddress(slug) });
      const taken = await prisma.webPage.findUnique({ where: { slug } });
      if (taken) return res.status(409).json({ error: addressTaken(taken) });
    }
    if (badHref(href)) return res.status(400).json({ error: BAD_HREF });
    const nextParentId = parentId !== undefined ? parentId : existing.parentId;
    if (nextParentId === id) return res.status(400).json({ error: 'An item cannot be shown under itself' });
    const depth = await parentDepth(nextParentId);
    if (depth == null) return res.status(400).json({ error: 'Parent page not found' });
    const level = levelForParent(depth);
    const height = await subtreeHeight(id);
    if (level > 2 || level + height > 2) return res.status(400).json({ error: 'Navigation supports at most three levels' });
    const nav = navConfigData(navConfig);
    if (nav?.errors) return res.status(400).json({ error: 'Navigation config validation failed', details: nav.errors });
    const save = (db) => db.webPage.update({
      where: { id },
      data: { title, navLabel, isPublished, slug, href, parentId, isReserved, hideFromNav, order, ...(nav?.value !== undefined ? { navConfig: nav.value } : {}) },
    });
    const page = newAddress && !isMenuOnly(existing.slug)
      ? await prisma.$transaction(async (tx) => {
        const saved = await save(tx);
        await forwardAddress(tx, existing.slug, id);
        return saved;
      })
      : await save(prisma);
    res.json(page);
  } catch (e) {
    if (isAddressClash(e)) return res.status(409).json({ error: ADDRESS_CLASH });
    console.error('updatePageMeta error:', e);
    res.status(500).json({ error: 'Failed to update page' });
  }
};

// DELETE /api/web/pages/:id — also deletes child nav items
export const deletePage = async (req, res) => {
  try {
    const { id } = req.params;
    // Collect this page + any child nav items so we can tear down all
    // dependent rows in the right FK order inside one transaction.
    // WebBlock, WebSection, and WebPageVersion all reference WebPage with
    // onDelete: NoAction (SQL Server), so they must be removed first.
    const pageIds = [id];
    const target = await prisma.webPage.findUnique({ where: { id }, select: { slug: true } });
    if (target?.slug === HOME) return res.status(400).json({ error: 'The home page can’t be deleted.' });
    for (let index = 0; index < pageIds.length; index += 1) {
      const children = await prisma.webPage.findMany({ where: { parentId: pageIds[index] }, select: { id: true, slug: true } });
      if (children.some((child) => child.slug === HOME)) return res.status(400).json({ error: 'The home page is under this item. Move it first.' });
      children.forEach((child) => { if (!pageIds.includes(child.id)) pageIds.push(child.id); });
    }

    await prisma.$transaction(async (tx) => {
      // 1. Blocks first — they FK to both WebSection and WebPage.
      await tx.webBlock.deleteMany({ where: { pageId: { in: pageIds } } });
      // 2. Sections — they FK to WebPage.
      await tx.webSection.deleteMany({ where: { pageId: { in: pageIds } } });
      // 3. Saved versions — they FK to WebPage.
      await tx.webPageVersion.deleteMany({ where: { pageId: { in: pageIds } } });
      // 4. Finally the pages themselves (children first is safe, but order
      //    doesn't matter once dependents are gone).
      await tx.webPage.deleteMany({ where: { id: { in: pageIds } } });
    });

    res.json({ ok: true });
  } catch (e) {
    console.error('deletePage error:', e);
    res.status(500).json({ error: 'Failed to delete page' });
  }
};

// What would be wrong with the menu once these items are in their new places, or null.
async function placeProblem(items) {
  const parents = new Map((await prisma.webPage.findMany({ select: { id: true, parentId: true } })).map((page) => [page.id, page.parentId || null]));
  for (const { id, parentId } of items) {
    if (!parents.has(id)) return 'An item in this list no longer exists. Reload the page and try again.';
    if (parentId !== undefined) parents.set(id, parentId || null);
  }
  for (const id of parents.keys()) {
    let depth = 0;
    for (let up = parents.get(id); up; up = parents.get(up)) {
      if (!parents.has(up)) return 'Parent page not found';
      depth += 1;
      if (depth > 2) return 'Navigation supports at most three levels'; // also an item under itself
    }
  }
  return null;
}

const isPlace = (item) => typeof item?.id === 'string'
  && (item.order === undefined || Number.isInteger(item.order))
  && (item.hideFromNav === undefined || typeof item.hideFromNav === 'boolean')
  && (item.parentId == null || typeof item.parentId === 'string');

// PUT /api/web/pages/reorder — where items sit in the menu, saved all or nothing:
// [{ id, order?, parentId?, hideFromNav? }, ...]. What isn't given stays as it is.
export const reorderPages = async (req, res) => {
  try {
    const { items } = req.body;
    if (!Array.isArray(items)) return res.status(400).json({ error: 'items array required' });
    if (!items.every(isPlace)) return res.status(400).json({ error: 'Each item needs an id and a valid place' });
    const problem = await placeProblem(items);
    if (problem) return res.status(400).json({ error: problem });

    await prisma.$transaction(
      items.map(({ id, order, parentId, hideFromNav }) =>
        prisma.webPage.update({
          where: { id },
          data: { order, parentId, hideFromNav },
        })
      )
    );
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to reorder pages' });
  }
};
