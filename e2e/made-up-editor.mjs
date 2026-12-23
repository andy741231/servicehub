/**
 * A made-up page in the web editor, for tests. The API is made up as well: no
 * page, file or database is touched. An error on the page, or a change sent that
 * this API doesn't know, fails the test.
 */
import { test as base, expect } from '@playwright/test';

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

export const PICTURE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 340"><path fill="#c77d57" d="M0 0h600v340H0z"/><circle cx="440" cy="110" r="60" fill="#fff3d6"/></svg>';
export const PICNIC = '/uploads/made-up-picnic.svg';
export const CHOIR = '/uploads/made-up-choir.mp4';
const ASSETS = [
  { id: 'a1', url: PICNIC, originalName: 'picnic.svg', mimeType: 'image/svg+xml' },
  { id: 'a2', url: CHOIR, originalName: 'choir.mp4', mimeType: 'video/mp4' },
];

/** `state` is what has been sent; its `sections` and `saved` are what the API has now. */
export async function mockApi(page, { sections = SECTIONS(), saved = [], footer = { sections: [], copyright: '', styles: {} } } = {}) {
  const state = { sections, saved: [...saved], footer, saves: [], homeSaves: [], stored: [], deleted: [], uploads: 0, savedFails: false, upload: async () => {} };
  const header = { logo: { text: 'Synthetic', imageUrl: '' }, navigation: [], styles: {} };
  const shared = () => ({ header, footer: state.footer, siteHeader: header, siteFooter: state.footer, headerFooterLive: true, siteStyle: { tokens: {} }, nav: [{ id: 'about', label: 'About', href: '/about' }], navSettings: { openOn: 'hover', panelWidth: 'container', showViewAll: true } });
  const body = () => ({ id: 'p', slug: SLUG, title: 'Synthetic page', template: 'modern', isPublished: true, sections: state.sections, blocks: [], hasPublishedSnapshot: true, hasUnpublishedChanges: state.saves.length > 0, ...shared() });
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const req = route.request();
    const method = req.method();
    const p = new URL(req.url()).pathname;
    const json = (data, status = 200) => route.fulfill({ status, json: data });
    const is = (m, address) => method === m && p === address;
    if (p === '/api/auth/me') return json({ user: { id: 'u', username: 'admin', email: 'a@example.test', name: 'Admin', roles: ['admin'], permissions: ['web'], preferences: {} } });
    if (is('GET', `/api/web/admin/${SLUG}`) || is('GET', `/api/web/page/${SLUG}`)) return json(body());
    if (is('PUT', `/api/web/${SLUG}`)) { const b = req.postDataJSON(); state.saves.push(b); state.sections = b.sections; return json(body()); }
    // The Header & Footer screen keeps its work on the home page: a made-up one here.
    if (is('GET', '/api/web/admin/home')) return json({ id: 'h', slug: 'home', title: 'Synthetic', sections: [], blocks: [], ...shared() });
    if (is('PUT', '/api/web/home')) { const b = req.postDataJSON(); state.homeSaves.push(b); state.footer = b.footer; return json({ ok: true }); }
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
export const blockList = (page) => page.getByRole('complementary', { name: 'Add block' });
export const sectionList = (page) => page.getByRole('dialog', { name: 'Add a section' });
export const undo = (page) => page.getByRole('button', { name: 'Undo', exact: true }).first();
export async function open(page, { width = 1440, height = 900, ...data } = {}) {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // scrolls at once
  await page.setViewportSize({ width, height });
  const state = await mockApi(page, data);
  await page.goto(`/hub-admin/web/editor/${SLUG}`);
  await secEl(page, 0).waitFor();
  return state;
}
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
/** Where something on the canvas is in the window, and the part of the window the page has. */
export const placeOf = (el) => el.evaluate((n) => {
  const frame = n.ownerDocument.defaultView.frameElement;
  const k = Number(frame.dataset.canvasScale) || 1;
  const [f, r, bar] = [frame, n, frame.ownerDocument.querySelector('[data-editor-mode]')].map((e) => e.getBoundingClientRect());
  return { top: Math.round(f.top + r.top * k), bottom: Math.round(f.top + r.bottom * k), from: Math.round(bar.bottom), to: frame.ownerDocument.defaultView.innerHeight };
});
export const focused = (page) => page.evaluate(() => { const el = document.activeElement; return el.getAttribute('aria-label') || el.type || el.textContent.trim(); });
