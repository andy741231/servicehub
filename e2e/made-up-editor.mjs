/**
 * A made-up page in the web editor, for tests. The API is made up as well: no
 * page, file or database is touched. An error on the page, or a change sent that
 * this API doesn't know, fails the test.
 */
import { createHash } from 'node:crypto';
import { test as base, expect } from '@playwright/test';
import { pageText } from '../shared/webPage.js';

export { expect };
const wrongs = new WeakMap();
const wrongOf = (page) => { if (!wrongs.has(page)) wrongs.set(page, []); return wrongs.get(page); };
export const test = base.extend({
  page: async ({ page }, use) => {
    page.on('pageerror', (e) => wrongOf(page).push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && m.text().startsWith('Warning:')) wrongOf(page).push(m.text().slice(0, 300)); });
    await use(page);
    expect(wrongOf(page)).toEqual([]);
  },
});

export const SLUG = 'editor-lists-synthetic';

// ── A made-up page ─────────────────────────────────────────────────────────
export const cfg = (over = {}) => ({ gridColumns: 24, rowHeight: 80, gap: { horizontal: 8, vertical: 8 }, fillScreen: false, minHeight: 320, verticalAlignment: 'top', width: 'standard', ...over });
export const at = (colStart, colEnd, rowStart, rowEnd) => ({ colStart, colEnd, rowStart, rowEnd, zIndex: 0 });
export const sec = (id, blocks, { fluidConfig, ...over } = {}) => ({
  id, columns: 1, gap: 24, fluidConfig: cfg(fluidConfig), paddingTop: 48, paddingBottom: 48, paddingLeft: 0, paddingRight: 0, marginTop: 0, marginBottom: 0, backgroundColor: null,
  blocks: blocks.map((b, order) => ({ order, fluidMobile: null, ...b })), ...over,
});
export const text = (id, html, fluid) => ({ id, type: 'text', content: { content: html }, fluid });
/** Section 2 is empty and nobody has done anything to it. */
export const SECTIONS = () => [
  sec('s1', [text('first', '<h2>Welcome</h2><p>First copy</p>', at(1, 13, 1, 4))]),
  sec('s2', []),
  sec('s3', [text('last', '<p>Last copy</p>', at(1, 13, 1, 4))]),
];

/** One of the Pages screen's items. */
export const row = (id, slug, title, over = {}) => ({ id, slug, title, navLabel: null, parentId: null, order: 0, isPublished: true, hideFromNav: false, navConfig: {}, ...over });

export const PICTURE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 340"><path fill="#c77d57" d="M0 0h600v340H0z"/><circle cx="440" cy="110" r="60" fill="#fff3d6"/></svg>';
export const PICNIC = '/uploads/made-up-picnic.svg';
export const CHOIR = '/uploads/made-up-choir.mp4';
const ASSETS = [
  { id: 'a1', url: PICNIC, originalName: 'picnic.svg', mimeType: 'image/svg+xml' },
  { id: 'a2', url: CHOIR, originalName: 'choir.mp4', mimeType: 'video/mp4' },
];

/**
 * `state` is what has been sent; its `sections`, `saved`, `header` and `footer`
 * are what the API has now, and `by` who saved the page last; `edited`: it has
 * edits that aren't published. `onSave` can
 * answer a save itself: return [data, status], or 'lost' (it is saved, but the
 * answer never comes).
 * The header and footer are kept with the home page, which shows `homeSections`:
 * `headerFooterLive`, do visitors see them as they are? `pages`: what the Pages
 * screen lists next to that one.
 */
export async function mockApi(page, { slug = SLUG, sections = SECTIONS(), isPublished = true, edited = false, saved = [], versions = [], header = { logo: { text: 'Synthetic', imageUrl: '' }, navigation: [], styles: {} }, footer = { sections: [], copyright: '', styles: {} }, nav = [{ id: 'about', label: 'About', href: '/about' }], homeSections = [], headerFooterLive = true, pages = null } = {}) {
  const state = { headerFooterLive, sections, isPublished, edited, saved: [...saved], versions, header, footer, by: 'Ben', saves: [], homeSaves: [], published: 0, restored: [], kept: [], stored: [], deleted: [], uploads: 0, savedFails: false, upload: async () => {}, onSave: () => null };
  const short = (text) => createHash('sha1').update(text).digest('hex');
  const revisions = () => ({ revision: short(pageText(state.sections)), headerFooterRevision: short(JSON.stringify([state.header, state.footer])) });
  const changed = (part) => [{ code: 'CHANGED', error: 'This page was changed in the meantime.', part, page: part === 'sections' ? body() : home(), changed: { by: state.by, you: state.by === 'Admin', at: new Date().setHours(17, 5, 0, 0) } }, 409];
  const home = () => ({ id: 'h', slug: 'home', title: 'Synthetic', isPublished: true, sections: homeSections, blocks: [], ...shared(), headerFooterLive: state.headerFooterLive });
  const shared = () => ({ ...revisions(), header: state.header, footer: state.footer, siteHeader: state.header, siteFooter: state.footer, siteStyle: { tokens: {} }, nav, navSettings: { openOn: 'hover', panelWidth: 'container', showViewAll: true } });
  const body = () => ({ id: 'p', slug, title: 'Synthetic page', template: 'modern', isPublished: state.isPublished, sections: state.sections, blocks: [], hasPublishedSnapshot: state.isPublished, hasUnpublishedChanges: state.isPublished && state.edited, ...shared() });
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const req = route.request();
    const method = req.method();
    const p = new URL(req.url()).pathname;
    const json = (data, status = 200) => route.fulfill({ status, json: data });
    const is = (m, address) => method === m && p === address;
    if (p === '/api/auth/me') return json({ user: { id: 'u', username: 'admin', email: 'a@example.test', name: 'Admin', roles: ['admin'], permissions: ['web'], preferences: {} } });
    if (is('GET', `/api/web/admin/${slug}`) || is('GET', `/api/web/page/${slug}`)) return json(body());
    if (is('PUT', `/api/web/${slug}`)) {
      const b = req.postDataJSON();
      const other = await state.onSave(b);
      if (other && other !== 'lost') return json(...other);
      if (b.revision && b.revision !== revisions().revision && short(pageText(b.sections)) !== revisions().revision) return json(...changed('sections'));
      state.saves.push(b);
      Object.assign(state, { sections: b.sections, by: 'Admin', edited: true });
      return other === 'lost' ? route.abort() : json(body());
    }
    if (is('POST', `/api/web/${slug}/publish`)) {
      const b = req.postDataJSON();
      if (b?.revision && b.revision !== revisions().revision) return json(...changed('sections'));
      Object.assign(state, { published: state.published + 1, isPublished: true, edited: false });
      return json(body());
    }
    if (is('GET', `/api/web/page/${slug}/versions`) || is('GET', '/api/web/page/home/versions')) return json({ versions: state.versions });
    if (is('POST', '/api/web/page/' + slug + '/versions')) { state.kept.push(req.postDataJSON()); return json({ versionNumber: 12 }, 201); }
    if (method === 'POST' && p.endsWith('/restore')) {
      const version = state.versions.find((v) => p.includes(`/${v.id}/`));
      const { part } = req.postDataJSON() || {};
      state.restored.push({ id: version.id, part });
      if (part === 'headerFooter') Object.assign(state, { header: version.brings.header || state.header, footer: version.brings.footer || state.footer, headerFooterLive: false }); else state.sections = version.brings.sections;
      return json({ page: slug !== 'home' && p.includes('/page/home/') ? home() : body() });
    }
    // The header and footer are kept with the home page: a made-up one here.
    if (is('GET', '/api/web/admin/home') || is('GET', '/api/web/page/home')) return json(home());
    if (is('PUT', '/api/web/home')) {
      const b = req.postDataJSON();
      if (b.headerFooterRevision && b.headerFooterRevision !== revisions().headerFooterRevision) return json(...changed('headerFooter'));
      state.homeSaves.push(b);
      Object.assign(state, { header: b.header, footer: b.footer, by: 'Admin', headerFooterLive: false });
      return json(home());
    }
    if (is('POST', '/api/web/home/publish-header-footer')) {
      const b = req.postDataJSON();
      if (b?.headerFooterRevision && b.headerFooterRevision !== revisions().headerFooterRevision) return json(...changed('headerFooter'));
      Object.assign(state, { published: state.published + 1, headerFooterLive: true });
      return json({ headerFooterLive: true });
    }
    if (pages && is('GET', '/api/web/pages')) return json([{ ...row('h', 'home', 'Synthetic'), headerFooterLive: state.headerFooterLive }, ...pages]);
    if (pages && is('GET', '/api/web/nav-settings')) return json({ navSettings: { openOn: 'hover', panelWidth: 'container', showViewAll: true } });
    if (is('POST', '/api/web/page/home/versions')) { state.kept.push(req.postDataJSON()); return json({ versionNumber: 12 }, 201); }
    if (is('GET', '/api/web/page-templates')) return state.savedFails ? json({ error: 'no' }, 500) : json({ templates: state.saved });
    if (is('POST', '/api/web/page-templates')) { const b = req.postDataJSON(); state.stored.push(b); state.saved.push({ id: `t${state.stored.length}`, ...b }); return json({ ok: true }, 201); }
    if (method === 'DELETE' && p.startsWith('/api/web/page-templates/')) { const id = p.split('/').pop(); state.deleted.push(id); state.saved = state.saved.filter((t) => t.id !== id); return json({ ok: true }); }
    if (is('GET', '/api/web/assets')) return json(ASSETS);
    if (is('POST', '/api/web/assets')) { state.uploads += 1; await state.upload(); return json({ url: '/uploads/made-up-new.svg' }, 201); }
    if (method !== 'GET') wrongOf(page).push(`${method} ${p}`);
    return json({ error: 'not part of this test' }, 404);
  });
  await page.route('**/uploads/made-up-*.svg', (route) => route.fulfill({ contentType: 'image/svg+xml', body: PICTURE }));
  await page.route('**/uploads/made-up-*.mp4', (route) => route.abort());
  // Nothing here needs a real video or map.
  await page.route(/youtube\.com|vimeo\.com|google\.com\/maps/, (route) => route.fulfill({ contentType: 'text/html', body: '' }));
  return state;
}

// ── The editor ─────────────────────────────────────────────────────────────
export const canvas = (page) => page.frameLocator('iframe[title="Page canvas"]');
export const secEl = (page, i) => canvas(page).locator(`[data-section-index="${i}"]`);
export const blocksIn = (page, i) => secEl(page, i).locator('[data-block-id]');
export const outline = (page) => page.getByRole('complementary', { name: 'Outline panel' });
export const settings = (page) => page.getByRole('complementary', { name: 'Inspector' });
/** The settings beside the page: opened at the page's name, they follow what is selected. */
export const openSettings = (page) => page.getByRole('button', { name: /^Page settings/ }).click();
export const blockList = (page) => page.getByRole('complementary', { name: 'Add block' });
export const sectionList = (page) => page.getByRole('dialog', { name: 'Add a section' });
export const undo = (page) => page.getByRole('button', { name: 'Undo', exact: true }).first();
export async function open(page, { width = 1440, height = 900, ...data } = {}) {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // scrolls at once
  await page.setViewportSize({ width, height });
  const state = await mockApi(page, data);
  await page.goto(`/hub-admin/web/editor/${data.slug || SLUG}`);
  await secEl(page, 0).waitFor();
  return state;
}
/** The same editor, with the header and footer of the site in it. */
export async function openHeaderFooter(page, { width = 1440, height = 900, ...data } = {}) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width, height });
  const state = await mockApi(page, data);
  await page.goto('/hub-admin/web/pages/header-footer');
  await headerEl(page).locator('header').waitFor();
  return state;
}
export const headerEl = (page) => canvas(page).locator('[data-part="header"]');
/** … it is there twice, for computers and for phones: the one in use. */
export const inBar = (page, selector) => headerEl(page).locator(`.hf-nav ${selector} >> visible=true`);
export const footerEl = (page) => secEl(page, 1);
/** Waits until what was saved last looks right. */
export const saved = (state, look) => expect.poll(() => {
  try { return look(state.saves.at(-1).sections); } catch { return 'nothing like it saved yet'; }
}, { timeout: 10000 });
/**
 * One click of the mouse, whatever lies on top: a block that isn't selected has
 * a layer over it. It comes once the page stands still, like a person's: what
 * was just added is still being brought into view.
 */
export const press = async (el) => {
  const places = [];
  await expect.poll(async () => {
    places.push(JSON.stringify(await el.boundingBox()));
    return places.length > 2 && new Set(places.slice(-3)).size === 1;
  }, { intervals: [200] }).toBe(true);
  await el.click({ force: true });
};
/** "+ Add" in the bar of the selected block: one more of its list, or a text or picture it doesn't have. */
export async function addToBlock(page, name) {
  await canvas(page).getByRole('toolbar', { name: 'Block actions' }).getByRole('button', { name: 'Add to this block' }).click();
  await canvas(page).getByRole('menuitem', { name, exact: true }).click();
}
/** Where something on the canvas is in the window, and the part of the window the page has. */
export const placeOf = (el) => el.evaluate((n) => {
  const frame = n.ownerDocument.defaultView.frameElement;
  const k = Number(frame.dataset.canvasScale) || 1;
  const [f, r, bar] = [frame, n, frame.ownerDocument.querySelector('[data-editor-mode]')].map((e) => e.getBoundingClientRect());
  return { top: Math.round(f.top + r.top * k), bottom: Math.round(f.top + r.bottom * k), from: Math.round(bar.bottom), to: frame.ownerDocument.defaultView.innerHeight };
});
export const focused = (page) => page.evaluate(() => { const el = document.activeElement; return el.getAttribute('aria-label') || el.type || el.textContent.trim(); });
