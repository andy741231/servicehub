/**
 * The editor's layout, and the basics a first-time editor depends on: panels
 * don't cover what they edit or move the page under you, the dragged block
 * follows the pointer, text reads on dark sections, controls stay in reach, and
 * the top bar works on small windows. The API is mocked: no page or database is
 * touched.
 */
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const SLUG = 'default-layout-synthetic';
const SHOTS = path.resolve('scratch/editor-review-5');
fs.mkdirSync(SHOTS, { recursive: true });

const cfg = (over = {}) => ({ gridColumns: 24, rowHeight: 80, gap: { horizontal: 8, vertical: 8 }, fillScreen: false, minHeight: 320, verticalAlignment: 'top', width: 'standard', ...over });
const at = (colStart, colEnd, rowStart, rowEnd) => ({ colStart, colEnd, rowStart, rowEnd, zIndex: 0 });
const sec = (id, blocks, { fluidConfig, ...over } = {}) => ({
  id, columns: 1, gap: 24, fluidConfig: cfg(fluidConfig), paddingTop: 48, paddingBottom: 48, paddingLeft: 0, paddingRight: 0, marginTop: 0, marginBottom: 0, backgroundColor: null,
  blocks: blocks.map((b, order) => ({ order, fluidMobile: null, ...b })), ...over,
});
const text = (id, html, fluid, style) => ({ id, type: 'text', content: { content: html }, fluid, ...(style ? { style } : {}) });
const SECTIONS = () => [
  sec('s1', [text('first', '<h2>Welcome</h2><p>First copy</p>', at(1, 13, 1, 4)), text('side', '<p>Side copy</p>', at(13, 25, 1, 4))]),
  sec('s2', [text('themed', '<h2>Our team</h2><p>On a dark theme with a <a href="/x">link</a></p>', at(1, 13, 1, 4))], { fluidConfig: { theme: 'dark' } }),
  sec('s3', [
    text('navy', '<h2>Navy</h2><p>On a plain dark colour</p>', at(1, 13, 1, 4)),
    text('card', '<p>Cream block on navy</p>', at(13, 25, 1, 4), { backgroundColor: '#eadfc9' }),
  ], { backgroundColor: '#152b45' }),
  sec('s4', [text('tall', '<p>Tall</p>', at(1, 25, 1, 22))]),
  sec('s5', [text('last', '<p>Last copy</p>', at(1, 13, 1, 4))]),
];

async function mockApi(page, custom, over = {}) {
  const saves = [];
  const nav = { openOn: 'hover', panelWidth: 'container', showViewAll: true };
  const chrome = { header: { logo: { text: 'Synthetic', imageUrl: '' }, navigation: [], styles: {} }, footer: { sections: [], copyright: '', styles: {} } };
  let sections = custom || SECTIONS();
  const body = () => ({ id: 'p', slug: SLUG, title: 'Synthetic page', template: 'modern', isPublished: true, ...chrome, siteHeader: chrome.header, siteFooter: chrome.footer, headerFooterLive: true, sections, blocks: [], hasPublishedSnapshot: true, hasUnpublishedChanges: saves.length > 0, siteStyle: { tokens: {} }, nav: [], navSettings: nav, ...over });
  await page.route((url) => url.pathname.startsWith('/api/'), (route) => {
    const method = route.request().method();
    const p = new URL(route.request().url()).pathname;
    const json = (data, status = 200) => route.fulfill({ status, json: data });
    if (p === '/api/auth/me') return json({ user: { id: 'u', username: 'admin', email: 'a@example.test', name: 'Admin', roles: ['admin'], permissions: ['web'], preferences: {} } });
    if (method === 'GET' && [`/api/web/admin/${SLUG}`, `/api/web/page/${SLUG}`].includes(p)) return json(body());
    if (method === 'PUT' && p === `/api/web/${SLUG}`) { const b = route.request().postDataJSON(); saves.push(b); sections = b.sections; return json(body()); }
    return json({ error: 'unexpected' }, 418);
  });
  return saves;
}

const canvas = (page) => page.frameLocator('iframe[title="Page canvas"]');
const blk = (page, id) => canvas(page).locator(`[data-block-id="${id}"]`);
const scroller = (page) => page.locator('.fixed.overflow-y-auto').first();

async function open(page, { width = 1440, height = 900, sections, over } = {}) {
  await page.setViewportSize({ width, height });
  const saves = await mockApi(page, sections, over);
  await page.goto(`/hub-admin/web/editor/${SLUG}`);
  await blk(page, 'last').waitFor();
  return saves;
}
const outlineOf = (page) => page.getByRole('complementary', { name: 'Outline panel' });
const settingsOf = (page) => page.getByRole('complementary', { name: 'Inspector' });
const barButton = (page, name) => page.locator('[data-editor-mode]').getByRole('button', { name, exact: true });
/** The settings beside the page: opened at the page's name, they follow what is selected. */
const pageSettings = (page) => page.getByRole('button', { name: /^Page settings/ }).click();
const blockTools = (page) => canvas(page).getByRole('toolbar', { name: 'Block actions' });
const sectionTools = (page, i) => canvas(page).locator(`[data-section-index="${i}"]`).getByRole('toolbar', { name: 'Section tools' });

/** Every named control is on screen and is what a click there would hit. */
async function expectReachable(page, controls, width) {
  for (const c of controls) {
    await expect(c).toBeVisible();
    const box = await c.boundingBox();
    expect(box.x, String(c)).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, String(c)).toBeLessThanOrEqual(width);
    expect(await c.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return el === hit || el.contains(hit);
    }), `${c} is covered`).toBe(true);
  }
}

test('there is one layout: an old choice for another one is ignored, and nothing offers it', async ({ page }) => {
  await page.addInitScript(() => { if (!sessionStorage.getItem('set')) { sessionStorage.setItem('set', '1'); localStorage.setItem('webEditor.layout', 'classic'); localStorage.setItem('webEditor.inspectorPinned', '0'); } });
  await open(page);
  await expect(page.locator('[data-web-editor]')).toHaveAttribute('data-size', 'wide');
  await expect(outlineOf(page)).toBeVisible();
  await expect(settingsOf(page)).toHaveCount(0); // Settings opens when asked for
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /layout|inspector/i.test(k)))).toEqual([]);
  await barButton(page, 'More actions').click();
  await expect(page.getByRole('menuitem').filter({ hasText: /layout/i })).toHaveCount(0);
  await page.screenshot({ path: path.join(SHOTS, 'default-1440.png') });
});

test('the page keeps its place when a panel opens or closes', async ({ page }) => {
  await open(page, { width: 1440, height: 844 });
  const y = async (id) => (await blk(page, id).boundingBox()).y;
  /** Where the block is once nothing moves any more. */
  const settled = async (id) => { let last; await expect.poll(async () => { const was = last; last = await y(id); return was === last; }).toBe(true); return last; };
  for (const width of [1440, 1100, 900]) {
    await page.setViewportSize({ width, height: 844 });
    await blk(page, 'last').evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const box = await blk(page, 'last').boundingBox();
    await page.mouse.click(box.x + 30, box.y + 40);
    const before = await settled('last');
    const settingsButton = blockTools(page).getByRole('button', { name: 'Block settings' });
    if (await settingsButton.getAttribute('aria-pressed') !== 'true') await settingsButton.click(); // pressed: they are still open
    await expect(settingsOf(page)).toBeVisible();
    expect(Math.abs(await settled('last') - before), `${width}px, settings open`).toBeLessThan(3);
    await barButton(page, 'Outline').click();
    expect(Math.abs(await settled('last') - before), `${width}px, outline`).toBeLessThan(3);
    await blockTools(page).getByRole('button', { name: 'Block settings' }).click();
    expect(Math.abs(await settled('last') - before), `${width}px, settings again`).toBeLessThan(3);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
  }
  // Nothing selected: what is in the middle of the window stays there.
  await page.setViewportSize({ width: 1440, height: 844 });
  await expect(blockTools(page)).toHaveCount(0);
  await blk(page, 'last').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const middle = async () => { const b = await blk(page, 'last').boundingBox(); return b.y + b.height / 2; };
  await settled('last');
  const was = await middle();
  await barButton(page, 'Outline').click();
  await settled('last');
  expect(Math.abs(await middle() - was)).toBeLessThan(40);
});

test('so does its very end; the room it needs below for that is gone once it is out of view', async ({ page }) => {
  const settled = async () => { let last; await expect.poll(async () => { const was = last; last = (await blk(page, 'last').boundingBox()).y; return was === last; }).toBe(true); return last; };
  const editor = page.locator('[data-web-editor]');
  const toEnd = () => editor.evaluate((el) => { el.scrollTop = el.scrollHeight; });
  const belowThePage = () => editor.evaluate((el) => Math.round(el.scrollHeight - el.scrollTop - el.querySelector('iframe[title="Page canvas"]').getBoundingClientRect().bottom));
  for (const width of [1440, 1100]) {
    await open(page, { width, height: 844 });
    await toEnd();
    const usual = await belowThePage();
    const box = await blk(page, 'last').boundingBox();
    await page.mouse.click(box.x + 30, box.y + 40);
    const before = await settled();
    await blockTools(page).getByRole('button', { name: 'Block settings' }).click();
    await expect(settingsOf(page)).toBeVisible();
    if (width < 1200) await expect(outlineOf(page)).toHaveCount(0); // one at a time
    expect(Math.abs(await settled() - before), `${width}px, settings open`).toBeLessThan(3);
    await page.screenshot({ path: path.join(SHOTS, `page-end-${width}.png`) });
    await settingsOf(page).getByRole('button', { name: 'Close inspector' }).click();
    expect(Math.abs(await settled() - before), `${width}px, settings shut`).toBeLessThan(3);
    await blockTools(page).getByRole('button', { name: 'Block settings' }).click();
    await settled();
    await page.mouse.move(box.x + 30, 400);
    for (let i = 0; i < 4; i += 1) await page.mouse.wheel(0, -200);
    await expect.poll(() => editor.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeGreaterThan(300);
    await toEnd();
    await expect.poll(belowThePage, { message: `${width}px, room below` }).toBe(usual);
  }
});

test('with the panels away the page has its real size, edge to edge', async ({ playwright, baseURL }) => {
  // With a scrollbar that takes room, like on Windows (Playwright hides them).
  const browser = await playwright.chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
  const page = await browser.newPage({ baseURL });
  await open(page);
  const frame = page.locator('iframe[title="Page canvas"]');
  const scale = async () => Number(await frame.getAttribute('data-canvas-scale'));
  expect(await scale()).toBeLessThan(0.9);
  await barButton(page, 'More actions').click();
  await page.getByRole('menuitem', { name: 'View at 100% (hide panels)' }).click();
  await expect(outlineOf(page)).toHaveCount(0);
  await expect.poll(scale).toBe(1);
  const box = await frame.boundingBox();
  const room = await scroller(page).evaluate((el) => el.clientWidth); // what the scrollbar leaves
  expect(room).toBeLessThan(1440);
  expect([Math.round(box.x), Math.round(box.width)]).toEqual([0, room]);
  await barButton(page, 'More actions').click();
  await expect(page.getByRole('menuitem', { name: /^View at 100%/ })).toHaveCount(0); // it is
  await page.keyboard.press('Escape');
  // Preview breaks its lines at the same width.
  await barButton(page, 'Preview').click();
  await canvas(page).locator('.site-preview').waitFor();
  expect(await frame.evaluate((f) => f.contentDocument.documentElement.clientWidth)).toBe(room);
  await browser.close();
});

test('menus close when you click on the page, and work from the keyboard', async ({ page }) => {
  await open(page);
  const menu = page.getByRole('menu', { name: 'More actions' });
  await barButton(page, 'More actions').click();
  await expect(menu).toBeVisible();
  const box = await blk(page, 'side').boundingBox();
  await page.mouse.click(box.x + 60, box.y + 100);
  await expect(menu).toHaveCount(0);
  await expect(blockTools(page)).toBeVisible(); // and the click counts

  await blockTools(page).getByRole('button', { name: 'More block actions' }).click();
  const blockMenu = canvas(page).getByRole('menu', { name: 'More block actions' });
  await expect(blockMenu.getByRole('menuitem', { name: 'Select section' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(blockMenu.getByRole('menuitem', { name: 'Cut' })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(blockMenu.getByRole('menuitem', { name: 'Send to back' })).toBeFocused(); // round to the last one
  await page.keyboard.press('Escape'); // closes the menu, not the selection
  await expect(blockMenu).toHaveCount(0);
  await expect(blockTools(page).getByRole('button', { name: 'More block actions' })).toBeFocused();
  // Around the page counts as elsewhere too.
  await blockTools(page).getByRole('button', { name: 'More block actions' }).click();
  await outlineOf(page).getByRole('heading', { name: 'Outline' }).click();
  await expect(blockMenu).toHaveCount(0);
});

test('a section shows its buttons when you point at it; elsewhere, the selected one does', async ({ page }) => {
  await open(page);
  const into = async (i, dy = 150) => { const b = await canvas(page).locator(`[data-section-index="${i}"]`).boundingBox(); await page.mouse.move(b.x + 8, b.y + dy); };
  await into(0);
  await expect(sectionTools(page, 0)).toBeVisible();
  await into(1);
  await expect(sectionTools(page, 1)).toBeVisible();
  await expect(sectionTools(page, 0)).toHaveCount(0);
  await sectionTools(page, 1).getByRole('button', { name: 'Section settings' }).click();
  await expect(settingsOf(page).getByRole('heading', { name: 'Section 2' })).toBeVisible();
  await settingsOf(page).hover({ position: { x: 40, y: 400 } });
  await expect(sectionTools(page, 1)).toBeVisible(); // off the page: the selected section keeps them
  // Not where a block is selected: its own buttons are there.
  const b = await blk(page, 'themed').boundingBox();
  await page.mouse.click(b.x + 40, b.y + 60);
  await expect(blockTools(page)).toBeVisible();
  await expect(sectionTools(page, 1)).toHaveCount(0);
});

test('outline: rows keep their height, and each has a menu', async ({ page }) => {
  const saves = await open(page);
  const rows = outlineOf(page).locator('.web-editor-row');
  const heights = () => rows.evaluateAll((els) => els.map((el) => el.offsetHeight));
  const before = await heights();
  await rows.first().hover();
  expect(await heights()).toEqual(before);
  await rows.first().getByRole('button', { name: 'Section actions: Section 1' }).click();
  const menu = page.getByRole('menu', { name: 'Section actions: Section 1' });
  await expect(menu.getByRole('menuitem')).toHaveText([/^Rename/, 'Move up', 'Move down', 'Duplicate section', 'Delete section']);
  await expect(menu.getByRole('menuitem', { name: 'Move up' })).toBeDisabled();
  await menu.getByRole('menuitem', { name: 'Move down' }).click();
  await expect.poll(() => saves.at(-1)?.sections.map((x) => x.id), { timeout: 10000 }).toEqual(['s2', 's1', 's3', 's4', 's5']);
  const row = outlineOf(page).locator('.web-editor-row', { hasText: 'Side copy' });
  await row.hover();
  await row.getByRole('button', { name: 'Block actions: Side copy' }).click();
  await page.getByRole('menuitem', { name: 'Delete block' }).click();
  await expect(blk(page, 'side')).toHaveCount(0);
});

test('a tall block keeps its buttons in view as you scroll down it', async ({ page }) => {
  await open(page);
  await blk(page, 'tall').evaluate((el) => el.scrollIntoView({ block: 'start' }));
  const box = await blk(page, 'tall').boundingBox();
  await page.mouse.click(box.x + 200, 400);
  const bar = await page.locator('[data-editor-mode]').boundingBox();
  for (const more of [0, 500, 400]) {
    await scroller(page).evaluate((el, y) => el.scrollBy(0, y), more);
    await expect.poll(async () => { const t = await blockTools(page).boundingBox(); return t.y >= bar.height && t.y < 500; }, String(more)).toBe(true);
  }
  // And it leaves with the block.
  await scroller(page).evaluate((el) => el.scrollTo(0, 0));
  await expect.poll(async () => (await blockTools(page).boundingBox()).y).toBeGreaterThan(844);
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 800 }, hasTouch: true });
  test('a panel comes up from the bottom and leaves what it is for in view', async ({ page }) => {
    await open(page, { width: 390, height: 800 });
    await expect(outlineOf(page)).toHaveCount(0);
    await barButton(page, 'Outline').tap();
    const sheet = await outlineOf(page).boundingBox();
    expect(Math.round(sheet.y + sheet.height)).toBe(800);
    expect(sheet.y).toBeGreaterThan(300);
    await outlineOf(page).getByText('Navy On a plain dark colour').tap();
    await expect(outlineOf(page)).toHaveCount(0); // out of the way
    await expect(blockTools(page)).toBeInViewport();
    await blockTools(page).getByRole('button', { name: 'Block settings' }).tap();
    await expect(settingsOf(page)).toBeVisible();
    const top = (await settingsOf(page).boundingBox()).y;
    await expect.poll(async () => { const b = await blk(page, 'navy').boundingBox(); return b.y >= 104 && b.y + 150 < top; }).toBe(true);
    // Above the block, not on it. (Both measured at one moment: the page may still be on its way.)
    await expect.poll(() => blockTools(page).evaluate((el) => Math.round(el.ownerDocument.querySelector('[data-block-id="navy"]').getBoundingClientRect().top - el.getBoundingClientRect().bottom))).toBeGreaterThanOrEqual(-1);
    expect((await blockTools(page).boundingBox()).y).toBeGreaterThanOrEqual(104);
    await page.screenshot({ path: path.join(SHOTS, 'phone-settings.png') });
    // Everything the big toolbar has is in the menu, with room for a finger.
    await settingsOf(page).getByRole('button', { name: 'Close inspector' }).tap();
    await blockTools(page).getByRole('button', { name: 'More block actions' }).tap();
    const item = canvas(page).getByRole('menuitem', { name: 'Delete block' });
    expect((await item.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await item.tap();
    await expect(blk(page, 'navy')).toHaveCount(0);
  });
});

test('collapsed side panels stay collapsed', async ({ page }) => {
  await open(page);
  const outline = page.getByRole('complementary', { name: 'Outline panel' });
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await pageSettings(page);
  await inspector.getByRole('button', { name: 'Close inspector' }).click();
  await outline.getByText('Last copy').click(); // selecting doesn't bring Settings back
  await expect(inspector).toHaveCount(0);
  await page.reload();
  await blk(page, 'last').waitFor();
  await expect(outline).toBeVisible();
  await expect(inspector).toHaveCount(0);
  // Narrowing folds the outline away; widening restores what was open.
  await page.setViewportSize({ width: 800, height: 900 });
  await expect(outline).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(outline).toBeVisible();
  await expect(inspector).toHaveCount(0);
  // Left open, they are there next time.
  await pageSettings(page);
  await page.reload();
  await blk(page, 'last').waitFor();
  await expect(inspector).toBeVisible();
});

test('a dragged block follows the pointer, shows its landing spot and never opens text editing', async ({ page }) => {
  const saves = await open(page);
  const b = blk(page, 'first');
  const from = await b.boundingBox();
  const start = { x: from.x + 120, y: from.y + 100 }; // on its text, not yet selected
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 60, start.y + 90, { steps: 6 });
  await page.mouse.move(start.x + 130, start.y + 170, { steps: 6 });
  const during = await b.boundingBox();
  expect(Math.abs(during.x - from.x - 130)).toBeLessThan(4);
  expect(Math.abs(during.y - from.y - 170)).toBeLessThan(4);
  const spot = canvas(page).locator('[data-landing-spot]');
  await expect(spot).toHaveCount(1);
  const spotBox = await spot.boundingBox();
  await expect(page.locator('[data-inline-toolbar]')).toHaveCount(0);
  await page.screenshot({ path: path.join(SHOTS, 'default-drag.png') });
  await page.mouse.up();
  await expect(spot).toHaveCount(0);
  await expect(page.locator('[data-inline-toolbar]')).toHaveCount(0);
  expect(await canvas(page).locator('body').evaluate((el) => !!el.ownerDocument.activeElement?.isContentEditable)).toBe(false);
  const after = await b.boundingBox();
  expect(Math.abs(after.x - spotBox.x)).toBeLessThan(3);
  expect(Math.abs(after.y - spotBox.y)).toBeLessThan(3);
  await expect.poll(() => saves.length).toBeGreaterThan(0);
  expect(saves.at(-1).sections[0].blocks[0].fluid.rowStart).toBe(3);
});

test('dragging over another section marks the landing spot there', async ({ page }) => {
  const saves = await open(page);
  const from = await blk(page, 'first').boundingBox();
  await page.mouse.move(from.x + 120, from.y + 100);
  await page.mouse.down();
  await page.mouse.move(from.x + 160, from.y + 140, { steps: 6 });
  // Measured now: the grid adds two spare rows while dragging.
  const to = await blk(page, 'themed').boundingBox();
  await page.mouse.move(to.x + to.width + 60, to.y + 100, { steps: 6 });
  const spot = canvas(page).locator('[data-section-index="1"] [data-landing-spot]');
  await expect(spot).toHaveCount(1);
  await expect(canvas(page).locator('[data-landing-spot]')).toHaveCount(1);
  const spotBox = await spot.boundingBox();
  await page.screenshot({ path: path.join(SHOTS, 'default-drag-section.png') });
  await page.mouse.up();
  await expect(canvas(page).locator('[data-section-index="1"] [data-block-id="first"]')).toHaveCount(1);
  const after = await blk(page, 'first').boundingBox();
  expect(Math.abs(after.x - spotBox.x)).toBeLessThan(3);
  await expect.poll(() => saves.at(-1)?.sections[1].blocks.length).toBe(2);
});

test('a click without movement changes nothing', async ({ page }) => {
  const saves = await open(page);
  const b = await blk(page, 'side').boundingBox();
  await page.mouse.click(b.x + 60, b.y + 100);
  await expect(canvas(page).getByRole('toolbar', { name: 'Block actions' })).toBeVisible();
  await page.waitForTimeout(2000); // longer than the 1.5s autosave
  expect(saves).toHaveLength(0);
});

test('section controls stay in reach down a tall section', async ({ page }) => {
  await open(page);
  const section = canvas(page).locator('[data-section-index="3"]');
  await section.focus();
  await section.press('Enter');
  const tools = section.getByRole('toolbar', { name: 'Section tools' });
  await expect(tools).toBeVisible();
  const top = await section.boundingBox();
  await scroller(page).evaluate((el, y) => el.scrollBy(0, y), top.y + top.height / 2);
  await expect.poll(async () => (await section.boundingBox()).y).toBeLessThan(-300);
  const bar = await page.locator('[data-editor-mode]').boundingBox();
  for (const label of ['Add Block', 'Section settings', 'Layouts']) {
    const box = await tools.getByRole('button', { name: label }).boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(bar.y + bar.height);
    expect(box.y).toBeLessThan(bar.y + bar.height + 60);
  }
  await page.screenshot({ path: path.join(SHOTS, 'default-tall-section.png') });
  // Layouts opens clear of Settings.
  await tools.getByRole('button', { name: 'Section settings' }).click();
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await expect(inspector).toBeVisible();
  const settings = await inspector.boundingBox();
  const edit = await tools.getByRole('button', { name: 'Section settings' }).boundingBox();
  expect(settings.x >= edit.x + edit.width || settings.y >= edit.y + edit.height || settings.x + settings.width <= edit.x).toBe(true);
  await tools.getByRole('button', { name: 'Layouts' }).click();
  const layouts = page.getByRole('dialog', { name: /^Layouts for/ });
  const l = await layouts.boundingBox();
  expect(l.x + l.width).toBeLessThanOrEqual(settings.x);
  await page.screenshot({ path: path.join(SHOTS, 'default-layouts.png') });
});

test('rich text reads on themed, plain dark and light-block-on-dark backgrounds — in the editor and on the site', async ({ page }) => {
  await open(page);
  const contrasts = (root) => root.evaluate((el) => {
    const nums = (c) => (c.match(/[\d.]+/g) || []).map(Number);
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    // Any CSS colour → rgb, through a canvas.
    const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    const rgb = (c, under) => { ctx.fillStyle = under; ctx.fillRect(0, 0, 1, 1); ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data]; };
    const out = [];
    el.querySelectorAll('.prose :is(h2, p, a)').forEach((n) => {
      if (!n.offsetParent) return;
      let p = n; let bg = 'rgb(255, 255, 255)';
      const win = n.ownerDocument.defaultView;
      while (p) { const c = win.getComputedStyle(p).backgroundColor; if (nums(c)[3] !== 0) { bg = c; break; } p = p.parentElement; }
      const [a, b] = [lum(rgb(win.getComputedStyle(n).color, bg)), lum(rgb(bg, '#fff'))].sort((x, y) => y - x);
      out.push({ text: n.textContent.slice(0, 30), ratio: (a + 0.05) / (b + 0.05) });
    });
    return out;
  });
  const check = (list) => { expect(list.length).toBeGreaterThanOrEqual(9); for (const c of list) expect(c.ratio, JSON.stringify(c)).toBeGreaterThan(4.5); };
  check(await contrasts(canvas(page).locator('.site-editor')));
  await blk(page, 'themed').scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(SHOTS, 'dark-text.png') });
  await page.goto(`/${SLUG}`);
  const site = page.locator('.public-site').first();
  await site.getByText('On a plain dark colour').first().waitFor({ state: 'attached' });
  check(await contrasts(site));
});

for (const [kind, widths] of [['one row', [1440, 1200, 1100, 1050, 1049, 900, 768]], ['two rows', [767, 600, 480, 390, 360, 320]]]) {
  test(`top bar: everything in reach in ${kind}, with a long title and unpublished changes`, async ({ page }) => {
    await open(page, { width: widths[0], height: 844, over: { title: 'Plan a visit with the whole family this Sunday', hasUnpublishedChanges: true } });
    const btn = (name) => page.getByRole('button', { name, exact: true });
    for (const width of widths) {
      await page.setViewportSize({ width, height: 844 });
      await expect(page.locator('[data-editor-mode]')).toHaveAttribute('data-rows', kind === 'one row' ? '1' : '2');
      const room = await page.locator('[data-editor-mode]').evaluate((bar) => bar.clientWidth); // without the scrollbar
      await expectReachable(page, [
        btn('Exit editor'), btn('Outline'), btn('Edit'), btn('Preview'), btn('Publish'), btn('More actions'), page.getByRole('button', { name: /^Page settings/ }),
        ...(room >= 360 ? [btn('Undo')] : []), ...(room >= 480 ? [btn('Redo')] : []), ...(await page.getByRole('radio').all()),
      ], width);
      // Nothing on top of anything else.
      const boxes = await page.locator('[data-editor-mode] button:visible').evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return [el.getAttribute('aria-label') || el.textContent, r.left, r.right, r.top, r.bottom]; }));
      boxes.forEach((a, x) => boxes.slice(x + 1).forEach((b) => expect(Math.min(a[2], b[2]) - Math.max(a[1], b[1]) > 0.5 && Math.min(a[4], b[4]) - Math.max(a[3], b[3]) > 0.5, `${width}px: ${a[0]} × ${b[0]}`).toBe(false)));
      await expect(page.getByTestId('page-subtitle')).toHaveText('Saved · not live yet');
      await page.screenshot({ path: path.join(SHOTS, `default-${width}.png`), clip: { x: 0, y: 0, width, height: 260 } });
      // Undo and Redo are always somewhere: in the bar, else in the menu.
      if (room < 480) {
        await btn('More actions').click();
        await expect(page.getByRole('menuitem', { name: 'Redo' })).toBeVisible();
        await expect(page.getByRole('menuitem', { name: 'Undo' })).toHaveCount(room < 360 ? 1 : 0);
        await page.keyboard.press('Escape');
      }
    }
  });
}

test('a new Button goes under the content it was added below, with its toolbar on screen', async ({ page }) => {
  await open(page);
  await page.getByRole('complementary', { name: 'Outline panel' }).getByText('Last copy').click();
  await page.getByRole('button', { name: '+ Block' }).click();
  const picker = page.getByRole('complementary', { name: 'Add block' });
  await picker.getByRole('searchbox').fill('Button');
  await picker.getByRole('button', { name: 'Add Button block', exact: true }).click();
  const button = canvas(page).locator('[data-section-index="4"] [data-block-id]').nth(1);
  await expect(button).toBeVisible();
  // One evaluation: the page is still scrolling to the new block.
  const [t, b] = await canvas(page).locator('[data-section-index="4"]').evaluate((el) => [...el.querySelectorAll('[data-block-id]')].map((n) => { const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, bottom: r.bottom }; }));
  expect(Math.abs(b.x - t.x)).toBeLessThan(3);
  expect(b.y).toBeGreaterThanOrEqual(t.bottom - 1);
  await page.keyboard.press('Escape');
  await page.screenshot({ path: path.join(SHOTS, 'default-new-button.png') });
});

test('the toolbar of a narrow block at the right edge stays on the page', async ({ page }) => {
  await open(page, { width: 1100 });
  const b = await blk(page, 'side').boundingBox();
  await page.mouse.click(b.x + 60, b.y + 100);
  const bar = canvas(page).getByRole('toolbar', { name: 'Block actions' });
  const [frame, t] = [await page.locator('iframe[title="Page canvas"]').boundingBox(), await bar.boundingBox()];
  expect(t.x + t.width).toBeLessThanOrEqual(frame.x + frame.width);
});

test('on a medium window one panel at a time stands beside the page, not over it', async ({ page }) => {
  await open(page, { width: 820, height: 844 });
  await expect(outlineOf(page)).toHaveCount(0);
  const b = await blk(page, 'side').boundingBox();
  await page.mouse.click(b.x + 60, b.y + 100);
  await blockTools(page).getByRole('button', { name: 'Block settings' }).click();
  const [frame, panel] = [await page.locator('iframe[title="Page canvas"]').boundingBox(), await settingsOf(page).boundingBox()];
  expect(frame.x + frame.width).toBeLessThanOrEqual(panel.x + 1);
  await barButton(page, 'Outline').click();
  await expect(outlineOf(page)).toBeVisible();
  await expect(settingsOf(page)).toHaveCount(0);
  await page.screenshot({ path: path.join(SHOTS, 'default-820-outline.png') });
});

// ── Block settings panel ───────────────────────────────────────────────────
const BUTTON = { id: 'cta', type: 'button', content: { buttonText: 'Give', buttonLink: '/give', buttonVariant: 'gold', align: 'left' }, fluid: at(1, 13, 5, 7) };
async function openWith(page, blocks, opts) {
  const base = SECTIONS();
  base[0].blocks.push(...blocks.map((b, i) => ({ order: 2 + i, fluidMobile: null, ...b })));
  const saves = await open(page, { ...opts, sections: base });
  await pageSettings(page);
  return { saves, panel: page.getByRole('complementary', { name: 'Inspector' }) };
}
const pick = (page, i) => page.getByRole('complementary', { name: 'Outline panel' }).locator('[role="treeitem"][aria-level="2"]').nth(i).click();
const css = (loc, prop) => loc.evaluate((el, p) => getComputedStyle(el)[p], prop);

test('settings: a Button\'s colour, corners and shadow style the button, on the page and on the site', async ({ page }) => {
  const { saves, panel } = await openWith(page, [BUTTON]);
  await pick(page, 2);
  await panel.getByRole('tab', { name: 'Design' }).click();
  const link = blk(page, 'cta').locator('.public-slider-button');
  const area = blk(page, 'cta').locator('.site-block');
  const color = panel.getByRole('textbox', { name: 'Button color', exact: true });
  await expect(color).toHaveAttribute('placeholder', /^#[0-9a-f]{6}$/); // the colour in use while none is set
  await color.fill('#7a1f3d');
  await color.press('Enter');
  await expect(link).toHaveCSS('background-color', 'rgb(122, 31, 61)');
  await expect(area).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  // Dragging the slider shows on the page before it's let go; one save after.
  const slider = panel.getByRole('slider', { name: 'Corners' });
  const s = await slider.boundingBox();
  const before = await css(link, 'borderTopLeftRadius');
  await page.mouse.move(s.x + s.width * 0.14, s.y + s.height / 2);
  await page.mouse.down();
  await page.mouse.move(s.x + s.width * 0.6, s.y + s.height / 2, { steps: 5 });
  await expect.poll(() => css(link, 'borderTopLeftRadius')).not.toBe(before);
  await page.mouse.up();
  await panel.getByRole('radiogroup', { name: 'Shadow' }).getByRole('radio', { name: 'Medium' }).click();
  await expect.poll(() => saves.at(-1)?.sections[0].blocks[2].style?.buttonShadow, { timeout: 10000 }).toBe('medium');
  const style = saves.at(-1).sections[0].blocks[2].style;
  expect(style.buttonBg).toBe('#7a1f3d');
  expect(style.buttonRadius).toBeGreaterThan(10);
  expect(style.backgroundColor).toBeUndefined();
  await page.screenshot({ path: path.join(SHOTS, 'panel-button.png') });
  // A new button style isn't hidden by the colour picked before.
  await panel.getByRole('radio', { name: 'Navy' }).click();
  await expect(link).not.toHaveCSS('background-color', 'rgb(122, 31, 61)');
  expect(await css(link, 'borderTopLeftRadius')).toBe(`${style.buttonRadius}px`);
  // The public renderer draws the same button.
  const edited = [await css(link, 'backgroundColor'), await css(link, 'borderTopLeftRadius'), await css(link, 'boxShadow')];
  await page.getByRole('button', { name: 'Preview' }).click();
  const live = canvas(page).locator('.site-preview .site-block--button .public-slider-button:visible'); // the phone copy is hidden
  await expect(live).toBeVisible();
  expect([await css(live, 'backgroundColor'), await css(live, 'borderTopLeftRadius'), await css(live, 'boxShadow')]).toEqual(edited);
});

test('settings: styling the area behind an older button still works and looks the same', async ({ page }) => {
  const { panel } = await openWith(page, [{ ...BUTTON, style: { backgroundColor: '#152b45', borderRadius: 20 } }]);
  await expect(blk(page, 'cta').locator('.site-block')).toHaveCSS('background-color', 'rgb(21, 43, 69)');
  await expect(blk(page, 'cta').locator('.public-slider-button')).toHaveCSS('border-top-left-radius', '4px');
  await pick(page, 2);
  await panel.getByRole('tab', { name: 'Design' }).click();
  await panel.getByRole('button', { name: /^Area behind the button \(has changes\)/ }).click();
  await expect(panel.getByRole('textbox', { name: 'Background', exact: true })).toHaveValue('#152b45');
});

test('settings: opens on a tab with something in it, and keeps your tab from block to block', async ({ page }) => {
  const { panel } = await openWith(page, [BUTTON, { id: 'pic', type: 'image', content: { url: '' }, fluid: at(1, 9, 8, 11) }]);
  const current = panel.getByRole('tab', { selected: true });
  await pick(page, 0); // Text: everything is edited on the page
  await expect(panel.getByRole('tab')).toHaveText(['Design', 'Position']);
  await expect(current).toHaveText('Design');
  await pick(page, 2);
  await expect(current).toHaveText('Content');
  await panel.getByRole('tab', { name: 'Position' }).click();
  await pick(page, 0);
  await expect(current).toHaveText('Position');
  await pick(page, 3); // no picture yet → where you add one
  await expect(current).toHaveText('Content');
  await panel.getByRole('textbox', { name: 'Image URL' }).fill('/x.png');
  await panel.getByRole('textbox', { name: 'Image URL' }).press('Enter');
  await expect(current).toHaveText('Content'); // and it stays put once added
});

test('settings: Position — which side, how wide, up, and in front or behind, without grid numbers', async ({ page }) => {
  const { saves, panel } = await openWith(page, [BUTTON]);
  const fluid = (i) => saves.at(-1)?.sections[0].blocks[i].fluid;
  await pick(page, 2);
  await panel.getByRole('tab', { name: 'Position' }).click();
  await expect(panel.getByRole('spinbutton', { name: 'Row', exact: true })).toHaveCount(0);
  const where = panel.getByRole('radiogroup', { name: 'Across the section' });
  await expect(where.getByRole('radio', { name: 'Left' })).toHaveAttribute('aria-checked', 'true');
  await where.getByRole('radio', { name: 'Right' }).click();
  await expect.poll(() => fluid(2), { timeout: 10000 }).toMatchObject({ colStart: 13, colEnd: 25 });
  const left = panel.getByRole('slider', { name: 'Left side' });
  await left.focus();
  for (let i = 0; i < 6; i += 1) await page.keyboard.press('ArrowLeft');
  await expect(left).toHaveAttribute('aria-valuetext', 'At 25%');
  await expect.poll(() => fluid(2), { timeout: 10000 }).toMatchObject({ colStart: 7, colEnd: 25 });
  // In front or behind: only once it overlaps something. The last block added is in front.
  const layer = panel.getByRole('radiogroup', { name: 'Where it overlaps' });
  await expect(layer).toHaveCount(0);
  const up = panel.getByRole('button', { name: 'Move up' });
  await up.click();
  await up.click();
  await expect.poll(() => fluid(2), { timeout: 10000 }).toMatchObject({ rowStart: 3 });
  await expect(layer.getByRole('radio', { name: 'In front' })).toHaveAttribute('aria-checked', 'true');
  await layer.getByRole('radio', { name: 'Behind' }).click();
  await expect.poll(() => fluid(2).zIndex < Math.min(fluid(0).zIndex, fluid(1).zIndex), { timeout: 10000 }).toBe(true);
  await expect(layer.getByRole('radio', { name: 'Behind' })).toHaveAttribute('aria-checked', 'true');
  await panel.getByRole('button', { name: 'Advanced' }).click();
  await expect(panel.getByRole('spinbutton', { name: 'Row', exact: true })).toHaveValue('3');
  await page.screenshot({ path: path.join(SHOTS, 'panel-position.png') });
});

test('settings: open groups stay open from block to block; undo takes back one slider change', async ({ page }) => {
  const { panel } = await openWith(page, []);
  await pick(page, 0);
  await panel.getByRole('button', { name: 'Spacing' }).click();
  const above = panel.getByRole('spinbutton', { name: 'Space above (px)' });
  await expect(above).toHaveAttribute('placeholder', '48');
  await above.fill('96');
  await above.press('Enter');
  const box = blk(page, 'first').locator('.site-block');
  await expect(box).toHaveCSS('padding-top', '96px');
  await pick(page, 1);
  await expect(panel.getByRole('spinbutton', { name: 'Space above (px)' })).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(box).toHaveCSS('padding-top', '48px');
});

test('settings: Position on phones changes the phone layout only', async ({ page }) => {
  const sections = SECTIONS();
  sections[0].blocks.forEach((b, i) => { b.fluidMobile = { colStart: 1, colEnd: 4, rowStart: 1 + i, rowEnd: 4 + i, zIndex: 0 }; });
  const desktop = sections[0].blocks.map((b) => ({ ...b.fluid }));
  const saves = await open(page, { sections });
  await pageSettings(page);
  await page.getByRole('radio', { name: /^Mobile/ }).click();
  await pick(page, 1);
  const panel = page.getByRole('complementary', { name: 'Inspector' });
  await panel.getByRole('tab', { name: 'Position' }).click();
  await expect(panel.getByText('For phones only.')).toBeVisible();
  const layer = panel.getByRole('radiogroup', { name: 'Where it overlaps' });
  await expect(layer.getByRole('radio', { name: 'In front' })).toHaveAttribute('aria-checked', 'true');
  await layer.getByRole('radio', { name: 'Behind' }).click();
  await expect(layer.getByRole('radio', { name: 'Behind' })).toHaveAttribute('aria-checked', 'true');
  await panel.getByRole('radio', { name: 'Right' }).click();
  await expect.poll(() => saves.at(-1)?.sections[0].blocks[1].fluidMobile, { timeout: 10000 }).toMatchObject({ colStart: 4, colEnd: 7 });
  await expect(layer).toHaveCount(0); // side by side now
  expect(saves.at(-1).sections[0].blocks[1].fluidMobile.zIndex).toBeLessThan(saves.at(-1).sections[0].blocks[0].fluidMobile.zIndex);
  expect(saves.at(-1).sections[0].blocks.map((b) => b.fluid)).toEqual(desktop);
});

// ── Section height ─────────────────────────────────────────────────────────
// Sections here have 48 px above and below; three rows of content = 352 px,
// and automatic height (4 rows at least, one of them empty) = 440 px.
const secEl = (page, i) => canvas(page).locator(`[data-section-index="${i}"]`);
const heightOf = (page, i) => secEl(page, i).evaluate((el) => el.offsetHeight);
const handleOf = (page, i) => secEl(page, i).getByRole('slider', { name: 'Section height' });
const cfgOf = (saves, i) => saves.at(-1)?.sections[i].fluidConfig;
/** Point at a section's bottom part, then press its height handle. */
async function grabHeight(page, i) {
  await secEl(page, i).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const b = await secEl(page, i).boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height - 30);
  await handleOf(page, i).hover();
  const h = await handleOf(page, i).boundingBox();
  const at = { x: h.x + h.width / 2, y: h.y + h.height / 2 };
  await page.mouse.down();
  return at;
}

test('height: drag the bottom edge taller, down to the content, and undo', async ({ page }) => {
  const saves = await open(page);
  expect(await heightOf(page, 0)).toBe(440);
  const k = Number(await page.locator('iframe[title="Page canvas"]').getAttribute('data-canvas-scale')); // the page may be scaled to fit
  let from = await grabHeight(page, 0);
  await page.mouse.move(from.x, from.y + 160 * k, { steps: 8 });
  const readout = secEl(page, 0).locator('[data-section-height-readout]');
  await expect(readout).toHaveText('600 px');
  expect(saves.length).toBe(0); // saved on release
  await page.screenshot({ path: path.join(SHOTS, 'height-drag-default.png') });
  await page.mouse.up();
  await expect(readout).toHaveCount(0);
  expect(await heightOf(page, 0)).toBe(600);
  await expect.poll(() => cfgOf(saves, 0), { timeout: 10000 }).toMatchObject({ height: 'custom', heightPx: 600, fillScreen: false });
  expect(saves.at(-1).sections[0].blocks.map((b) => b.fluid)).toEqual(SECTIONS()[0].blocks.map((b) => b.fluid)); // blocks stay put

  // Up past the content: it stops there, without the empty row it had.
  from = await grabHeight(page, 0);
  await page.mouse.move(from.x, from.y - 400 * k, { steps: 8 });
  await expect(readout).toHaveText('352 px · fits its content');
  await page.mouse.up();
  expect(await heightOf(page, 0)).toBe(352);
  await expect.poll(() => cfgOf(saves, 0).heightPx, { timeout: 10000 }).toBe(352);

  // One undo per drag.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => heightOf(page, 0)).toBe(600);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => heightOf(page, 0)).toBe(440);
});

test('height: Esc puts it back, a click changes nothing, arrow keys work', async ({ page }) => {
  const saves = await open(page);
  let from = await grabHeight(page, 1);
  await page.mouse.move(from.x, from.y + 120, { steps: 4 });
  await expect.poll(() => heightOf(page, 1)).toBeGreaterThan(500);
  await page.keyboard.press('Escape');
  await expect.poll(() => heightOf(page, 1)).toBe(440);
  await page.mouse.up();
  from = await grabHeight(page, 1);
  await page.mouse.up();
  await expect(secEl(page, 1)).toHaveAttribute('aria-current', 'true'); // it selects the section
  expect(await heightOf(page, 1)).toBe(440);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  await handleOf(page, 1).focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  expect(await heightOf(page, 1)).toBe(500);
  await expect(handleOf(page, 1)).toHaveAttribute('aria-valuenow', '500');
  await expect.poll(() => cfgOf(saves, 1)?.heightPx, { timeout: 10000 }).toBe(500);
});

test('height: near the window\'s bottom edge the editor scrolls along', async ({ page }) => {
  await open(page);
  const from = await grabHeight(page, 1);
  const top = await scroller(page).evaluate((el) => el.scrollTop);
  await page.mouse.move(from.x, 890, { steps: 6 });
  await expect.poll(() => heightOf(page, 1), { timeout: 8000 }).toBeGreaterThan(1000); // the pointer rests
  expect(await scroller(page).evaluate((el) => el.scrollTop)).toBeGreaterThan(top + 200);
  await page.mouse.up();
  const h = await heightOf(page, 1);
  await page.waitForTimeout(300);
  expect(await heightOf(page, 1)).toBe(h); // and stops on release
});

test('height: the panel sets it too, and content can sit in the middle', async ({ page }) => {
  const saves = await open(page);
  await secEl(page, 0).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await pageSettings(page);
  await page.getByRole('complementary', { name: 'Outline panel' }).getByText('Section 1', { exact: true }).click();
  const panel = page.getByRole('complementary', { name: 'Inspector' });
  const height = panel.getByRole('radiogroup', { name: 'Height' });
  await expect(height.getByRole('radio', { name: 'Auto' })).toHaveAttribute('aria-checked', 'true');
  await expect(panel.getByRole('radiogroup', { name: 'Vertical alignment' })).toHaveCount(0); // nothing to align in
  await height.getByRole('radio', { name: 'Custom' }).click();
  expect(await heightOf(page, 0)).toBe(440); // starts at the height it had
  const px = panel.getByRole('spinbutton', { name: 'Custom height (px)' });
  await px.fill('700');
  await px.press('Enter');
  await expect.poll(() => heightOf(page, 0)).toBe(700);
  // The slider shows on the page before it's let go.
  const s = await panel.getByRole('slider', { name: 'Custom height' }).boundingBox();
  await page.mouse.move(s.x + s.width * 0.28, s.y + s.height / 2);
  await page.mouse.down();
  await page.mouse.move(s.x + s.width * 0.6, s.y + s.height / 2, { steps: 5 });
  await expect.poll(() => heightOf(page, 0)).toBeGreaterThan(900);
  await page.mouse.up();
  // Less than the content isn't possible, and the box says so.
  await px.fill('100');
  await px.press('Enter');
  await expect(px).toHaveValue('352');
  await px.fill('100');
  await px.press('Enter');
  await expect(px).toHaveValue('352');

  await px.fill('800');
  await px.press('Enter');
  const y = async () => (await blk(page, 'first').evaluate((el) => el.getBoundingClientRect().top - el.closest('[data-section-index]').getBoundingClientRect().top));
  expect(Math.round(await y())).toBe(48);
  const place = panel.getByRole('radiogroup', { name: 'Vertical alignment' });
  await place.getByRole('radio', { name: 'Middle' }).click();
  await expect.poll(async () => Math.round(await y())).toBe(272); // (800 − 256) / 2
  await page.screenshot({ path: path.join(SHOTS, 'height-panel-middle.png') });
  await expect.poll(() => cfgOf(saves, 0), { timeout: 10000 }).toMatchObject({ height: 'custom', heightPx: 800, verticalAlignment: 'center' });

  // Preview draws the same thing.
  await page.getByRole('button', { name: 'Preview' }).click();
  const live = canvas(page).locator('.site-preview .fluid-grid-desktop').first();
  await live.waitFor();
  const got = await live.evaluate((el) => { const p = el.parentElement.getBoundingClientRect(); return [Math.round(p.height), Math.round(el.getBoundingClientRect().top - p.top)]; });
  expect(got).toEqual([800, 272]);
});

test('height: dragging a block in a section with centred content doesn\'t make it jump', async ({ page }) => {
  const sections = SECTIONS();
  Object.assign(sections[0].fluidConfig, { height: 'custom', heightPx: 760, verticalAlignment: 'center' });
  const saves = await open(page, { sections });
  const b = blk(page, 'first');
  const from = await b.boundingBox();
  const start = { x: from.x + 120, y: from.y + 60 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x, start.y + 88, { steps: 8 });
  const during = await b.boundingBox();
  expect(Math.abs(during.y - from.y - 88)).toBeLessThan(4);
  expect(await heightOf(page, 0)).toBe(760);
  await page.mouse.up();
  await expect.poll(() => saves.at(-1)?.sections[0].blocks[0].fluid, { timeout: 10000 }).toMatchObject({ rowStart: 2, rowEnd: 5 });
});

test('height: a block can be dropped into the empty part of a tall section', async ({ page }) => {
  const sections = SECTIONS();
  Object.assign(sections[0].fluidConfig, { height: 'custom', heightPx: 900 });
  const saves = await open(page, { sections });
  await secEl(page, 0).evaluate((el, step) => {
    const grid = el.querySelector('[data-fluid-grid]').getBoundingClientRect();
    const win = el.ownerDocument.defaultView;
    const dataTransfer = new win.DataTransfer();
    dataTransfer.setData('application/x-site-block', 'button');
    // Row 7: far below the three rows of content.
    const at = { bubbles: true, cancelable: true, clientX: grid.left + 300, clientY: grid.top + 6 * step + 20, dataTransfer };
    el.dispatchEvent(new win.DragEvent('dragover', at));
    win.__drop = () => el.dispatchEvent(new win.DragEvent('drop', at));
  }, 88);
  const mark = canvas(page).getByText('Drop to add block here');
  await expect(mark).toBeVisible();
  expect(await heightOf(page, 0)).toBe(900); // the marker takes no room
  await secEl(page, 0).evaluate((el) => { el.ownerDocument.defaultView.__drop(); });
  await expect.poll(() => saves.at(-1)?.sections[0].blocks.length, { timeout: 10000 }).toBe(3);
  expect(saves.at(-1).sections[0].blocks[2].fluid.rowStart).toBe(7);
  expect(await heightOf(page, 0)).toBe(900);
});

test('height: phones have their own, in the editor and on the site', async ({ page }) => {
  const sections = SECTIONS();
  Object.assign(sections[0].fluidConfig, { height: 'custom', heightPx: 1200 });
  sections[2].fluidConfig.height = 'm'; // a preset still counts on phones
  const saves = await open(page, { sections });
  expect(await heightOf(page, 0)).toBe(1200);
  await page.getByRole('radio', { name: /^Mobile/ }).click();
  await expect.poll(() => heightOf(page, 0)).toBeLessThan(1000); // two stacked blocks, not 1200 px
  const auto = await heightOf(page, 0);
  await page.getByRole('complementary', { name: 'Outline panel' }).getByText('Section 1', { exact: true }).click();
  const from = await grabHeight(page, 0);
  await page.mouse.move(from.x, from.y + 100, { steps: 5 });
  await page.mouse.up();
  const phone = await heightOf(page, 0);
  expect(phone).toBeGreaterThan(auto + 80);
  await expect.poll(() => cfgOf(saves, 0), { timeout: 10000 }).toMatchObject({ height: 'custom', heightPx: 1200, heightMobile: phone });
  await secEl(page, 0).getByRole('button', { name: 'Section settings' }).click();
  const panel = page.getByRole('complementary', { name: 'Inspector' });
  await expect(panel.getByRole('radiogroup', { name: 'Height on phones' }).getByRole('radio')).toHaveText(['Auto', 'Custom']);
  await page.screenshot({ path: path.join(SHOTS, 'height-phone.png') });

  // The published page: 1200 px on a wide screen, the phone height on a phone.
  await page.goto(`/${SLUG}`);
  const live = page.locator('.section-height').first();
  await expect.poll(() => live.evaluate((el) => el.offsetHeight)).toBe(1200);
  await page.setViewportSize({ width: 375, height: 800 });
  await expect.poll(() => live.evaluate((el) => el.offsetHeight)).toBe(phone);
});

test('height: the handle is on the bottom edge of a shaped section too, and on an empty one', async ({ page }) => {
  const sections = SECTIONS();
  Object.assign(sections[0].fluidConfig, { divider: 'wave', dividerHeight: 80 });
  sections[1].blocks = [];
  const saves = await open(page, { sections });
  const k = Number(await page.locator('iframe[title="Page canvas"]').getAttribute('data-canvas-scale'));
  let from = await grabHeight(page, 0);
  const b = await secEl(page, 0).boundingBox();
  expect(b.y + b.height - from.y).toBeLessThan(30); // where the next section begins, the shape above it
  await page.mouse.move(from.x, from.y + 100 * k, { steps: 5 });
  await page.mouse.up();
  expect(await heightOf(page, 0)).toBe(620); // 440 + 80 + 100
  from = await grabHeight(page, 1);
  await page.mouse.move(from.x, from.y - 500 * k, { steps: 6 });
  await page.screenshot({ path: path.join(SHOTS, 'height-empty.png') });
  await page.mouse.up();
  expect(await heightOf(page, 1)).toBe(176); // one row and the spacing
  await expect(secEl(page, 1).getByRole('button', { name: 'Add Block' }).last()).toBeVisible();
  await expect.poll(() => cfgOf(saves, 1)?.heightPx, { timeout: 10000 }).toBe(176);
});

// ── Ready-made sections ────────────────────────────────────────────────────
/** Text, photos and buttons of different blocks that cover each other. */
const collisions = (root) => root.evaluate((el) => {
  const boxes = [...el.querySelectorAll(':scope > *')].filter((n) => n.offsetParent && !n.classList.contains('site-editor-chrome')).map((item, i) => {
    const parts = [...item.querySelectorAll('h1, h2, h3, p, a, img, iframe, table, details')].map((n) => n.getBoundingClientRect()).filter((r) => r.width && r.height);
    return parts.length ? {
      name: `${i}:${item.textContent.trim().slice(0, 24)}`,
      top: Math.min(...parts.map((r) => r.top)), bottom: Math.max(...parts.map((r) => r.bottom)), left: Math.min(...parts.map((r) => r.left)), right: Math.max(...parts.map((r) => r.right)),
    } : null;
  }).filter(Boolean);
  const out = [];
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push(`${a.name} × ${b.name}`);
  }));
  return out;
});

/** How far (px) the content runs past the bottom of its section (≤ 0 = inside). */
const spill = (root) => root.evaluate((el) => Math.round(Math.max(...[...el.querySelectorAll('h1, h2, h3, p, a, img, table, details')].map((n) => n.getBoundingClientRect()).filter((r) => r.height).map((r) => r.bottom)) - el.parentElement.getBoundingClientRect().bottom));

/** Text in text blocks that is too faint on its section's background (WCAG 4.5:1). */
const faintText = (root) => root.evaluate((el) => {
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const lum = (color, under) => {
    ctx.clearRect(0, 0, 1, 1);
    for (const c of [under, color]) { ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); }
    const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  let host = el.parentElement;
  while (host.parentElement && /, 0\)$|transparent/.test(getComputedStyle(host).backgroundColor)) host = host.parentElement;
  const bg = getComputedStyle(host).backgroundColor;
  return [...el.querySelectorAll('.prose :is(h1, h2, h3, p, a, strong)')].map((n) => {
    const [a, b] = [lum(getComputedStyle(n).color, bg), lum(bg, bg)].sort((x, y) => y - x);
    return [n.textContent.slice(0, 24), Math.round(((a + 0.05) / (b + 0.05)) * 10) / 10];
  }).filter(([, ratio]) => ratio < 4.5);
});

const ONE_BLOCK = ['Parallax', 'Slideshow', 'Photo grid', 'Video']; // these have a title of their own
for (const part of [0, 1]) {
  test(`ready-made sections (${part + 1} of 2): several simple blocks each, and nothing overlaps from phone to wide screen`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' }); // no fading or sliding in while measuring
    const saves = await open(page, { sections: [SECTIONS()[4]] });
    const openPicker = async () => {
      await canvas(page).getByRole('button', { name: /^Add Section$/ }).last().click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('button', { name: 'Add Photo behind section' })).toBeVisible();
      return dialog;
    };
    let dialog = await openPicker();
    const all = (await dialog.getByRole('button', { name: /^Add .+ section$/ }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label').slice(4, -8))))
      .filter((n) => n !== 'Blank');
    expect(all.length).toBe(25);
    await dialog.screenshot({ path: path.join(SHOTS, 'ready-picker.png') });
    const names = all.filter((_, i) => i % 2 === part);
    for (const [i, name] of names.entries()) {
      if (i) dialog = await openPicker();
      await dialog.getByRole('button', { name: `Add ${name} section`, exact: true }).click();
      await expect(secEl(page, i + 1)).toHaveCount(1);
    }
    await expect.poll(() => saves.at(-1)?.sections.length, { timeout: 15000 }).toBe(names.length + 1);
    await page.waitForTimeout(3500); // blocks fit themselves to their content, then autosave
    const added = saves.at(-1).sections.slice(1);
    for (const [i, name] of names.entries()) {
      const types = added[i].blocks.map((b) => b.type);
      if (ONE_BLOCK.includes(name)) expect(types, name).toHaveLength(1);
      else expect(types.length, `${name}: ${types}`).toBeGreaterThan(1);
      expect(types.filter((t) => ['hero', 'intro', 'features', 'highlights', 'testimonials', 'split-banner', 'contact', 'trust-bar', 'quote', 'spacer', 'newsletter'].includes(t)), name).toEqual([]);
      const flat = added[i].blocks.map((b) => b.fluid);
      flat.forEach((a, x) => flat.slice(x + 1).forEach((b) => expect(a.colStart < b.colEnd && b.colStart < a.colEnd && a.rowStart < b.rowEnd && b.rowStart < a.rowEnd, name).toBe(false)));
    }
    await page.goto(`/${SLUG}`);
    await page.addStyleTag({ content: 'header { position: static !important; }' }); // out of the pictures
    for (const width of [1440, 1024, 768, 375]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(400);
      const grids = page.locator(width < 768 ? '.fluid-grid-mobile' : '.fluid-grid-desktop');
      await expect(grids).toHaveCount(names.length + 1);
      for (const [i, name] of names.entries()) {
        expect.soft(await collisions(grids.nth(i + 1)), `${name} at ${width}px`).toEqual([]);
        if (width === 1440) expect.soft(await faintText(grids.nth(i + 1)), `${name}: text contrast`).toEqual([]);
        expect.soft(await spill(grids.nth(i + 1)), `${name} at ${width}px runs past its section`).toBeLessThanOrEqual(0);
        await grids.nth(i + 1).locator('xpath=..').screenshot({ path: path.join(SHOTS, `ready-${name.toLowerCase().replace(/ /g, '-')}-${width}.png`) });
      }
    }
  });
}

test('phones: no blank band below a slideshow, on the site, in the editor and in a phone layout of its own', async ({ page }) => {
  const slideshow = (id, fluid, content) => ({ id, type: 'carousel', fluid, content: { aspect: 'wide', autoplay: false, slides: [{ image: '', title: 'One', text: '' }, { image: '', title: 'Two', text: '' }], ...content } });
  const edge = { fluidConfig: { width: 'full' }, paddingTop: 0, paddingBottom: 0 };
  await page.emulateMedia({ reducedMotion: 'reduce' }); // no sliding in while measuring
  const saves = await open(page, { sections: [
    sec('alone', [slideshow('show', at(1, 25, 1, 11))], edge),
    sec('between', [text('above', '<p>Above it</p>', at(1, 25, 1, 3)), slideshow('mid', at(1, 25, 3, 11)), text('under', '<p>Under it</p>', at(1, 25, 11, 13))], edge),
    sec('filling', [slideshow('fill', at(1, 25, 1, 8), { aspect: 'fill' })], edge),
    sec('fits', [text('last', '<p>Last copy</p>', at(1, 13, 1, 4))]),
  ] });
  // Per block: its height, and how much of it lies empty below its content.
  const measure = (grids) => grids.evaluateAll((els) => els.filter((g) => !g.closest('header, footer')).map((g) => ({
    section: g.parentElement.offsetHeight,
    blocks: [...g.children].filter((n) => !n.classList.contains('site-editor-chrome')).map((n) => ({ height: n.offsetHeight, blank: Math.round(n.getBoundingClientRect().bottom - (n.querySelector('.rcmi-carousel') || n).getBoundingClientRect().bottom) })),
  })));
  await page.goto(`/${SLUG}`);
  for (const width of [320, 375, 767]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(page.locator('.fluid-grid-mobile').filter({ hasText: 'Last copy' })).toBeVisible();
    const [alone, between, filling, plain] = await measure(page.locator('.fluid-grid-mobile'));
    expect(alone.blocks, `${width}px`).toEqual([{ height: alone.section, blank: 0 }]);
    expect(alone.section).toBeGreaterThan((width * 9) / 16); // the picture and its dots, nothing more
    expect(alone.section).toBeLessThan((width * 9) / 16 + 80);
    expect(between.blocks.map((b) => b.height)).toEqual([168, alone.section, 168]); // text blocks keep their height
    expect(filling.blocks[0].height).toBe(608); // told to fill its block
    expect(plain.section).toBe(4 * 88 - 8 + 96); // sections without one are as before
  }
  // Wide screens keep the rows as laid out.
  await page.setViewportSize({ width: 1440, height: 900 });
  expect((await measure(page.locator('.fluid-grid-desktop')))[0].blocks[0].height).toBe(10 * 88 - 8);

  // The editor's Mobile view, then a phone layout of its own: rows that fit.
  await page.goto(`/hub-admin/web/editor/${SLUG}`);
  await blk(page, 'last').waitFor();
  await page.getByRole('radio', { name: /^Mobile/ }).click();
  await expect.poll(async () => (await blk(page, 'show').evaluate((n) => n.offsetHeight))).toBeLessThan(400);
  const gap = await blk(page, 'show').evaluate((n) => Math.round(n.getBoundingClientRect().bottom - n.querySelector('.rcmi-carousel').getBoundingClientRect().bottom));
  expect(gap).toBe(0);
  await page.screenshot({ path: path.join(SHOTS, 'slideshow-phone.png') });
  const tall = await blk(page, 'show').evaluate((n) => n.offsetHeight);
  await page.getByRole('complementary', { name: 'Outline panel' }).getByText('Section 1', { exact: true }).click();
  await canvas(page).getByRole('button', { name: /Auto layout · Customize/ }).first().click();
  await expect.poll(() => saves.at(-1)?.sections[0].blocks[0].fluidMobile, { timeout: 10000 }).toMatchObject({ rowStart: 1, rowEnd: 1 + Math.ceil((tall + 8) / 88) });
});

test('phones: no blank band below a parallax hero, and its text always fits', async ({ page }) => {
  const long = { eyebrow: 'WELCOME', title: 'A place to belong for every generation', subtitle: 'We are a welcoming community learning to care for our neighbors and make room for every generation in the city.', buttonText: 'Plan a visit', buttonLink: '/visit' };
  const hero = (id, content) => ({ id, type: 'parallax-hero', fluid: at(1, 25, 1, 11), content: { mode: 'parallax', title: 'Welcome', subtitle: 'Short', ...content } });
  const edge = { fluidConfig: { width: 'full' }, paddingTop: 0, paddingBottom: 0 };
  await page.emulateMedia({ reducedMotion: 'reduce' }); // no sliding in while measuring
  await open(page, { sections: [
    sec('a', [hero('short', { height: 75 })], edge),
    sec('b', [hero('moving', { height: 30, ...long }), text('after', '<p>After it</p>', at(1, 25, 11, 13))], edge),
    sec('c', [hero('still', { height: 30, mode: 'static', ...long })], edge),
    sec('d', [text('last', '<p>Last copy</p>', at(1, 13, 1, 4))]),
  ] });
  const measure = (heroes) => heroes.evaluateAll((els) => els.filter((n) => n.offsetParent).map((n) => {
    const box = n.getBoundingClientRect(); const words = n.querySelector('.rcmi-ph-content').getBoundingClientRect();
    const below = n.closest('.fluid-grid-mobile, [data-fluid-grid], .fluid-grid-desktop').parentElement.getBoundingClientRect().bottom - box.bottom;
    return { height: Math.round(box.height), room: Math.round(Math.min(words.top - box.top, box.bottom - words.bottom)), below: Math.round(below) };
  }));
  await page.goto(`/${SLUG}`);
  for (const [width, height] of [[320, 568], [375, 750], [767, 900]]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('.fluid-grid-mobile').filter({ hasText: 'Last copy' })).toBeVisible();
    const [short, moving, still] = await measure(page.locator('.rcmi-parallax-hero'));
    expect(short, `${width}px`).toMatchObject({ height: Math.round(height * 0.75), below: 0 }); // its share of the window, and the section ends there
    expect(moving.below).toBe(176); // only the text block that follows
    expect(still.below).toBe(0);
    for (const h of [moving, still]) {
      expect(h.room, `${width}px`).toBeGreaterThanOrEqual(48);
      expect(h.height).toBeGreaterThan(height * 0.3); // grew past its share
    }
  }
  // Wide screens: as laid out.
  await page.setViewportSize({ width: 1440, height: 900 });
  const wide = await measure(page.locator('.rcmi-parallax-hero'));
  expect(wide.map((h) => h.height)).toEqual([675, 270, 270]);
  expect(wide[0].below).toBe(11 * 88 - 8 - 675);

  // The editor's Mobile view.
  await page.goto(`/hub-admin/web/editor/${SLUG}`);
  await blk(page, 'last').waitFor();
  await page.getByRole('radio', { name: /^Mobile/ }).click();
  const drawn = () => measure(canvas(page).locator('.rcmi-parallax-hero'));
  await expect.poll(async () => (await drawn()).map((h) => h.below)).toEqual([0, 176, 0]);
  for (const h of (await drawn()).slice(1)) expect(h.room).toBeGreaterThanOrEqual(48);
  await page.screenshot({ path: path.join(SHOTS, 'hero-phone.png') });
});

test('narrow screens: a section grows when its content needs more than its rows; desktop keeps the rows as laid out', async ({ page }) => {
  const words = 'Text that takes two lines on a wide screen needs more of them on a tablet. '.repeat(4);
  await open(page, { sections: [
    sec('long', [text('top', `<h2>Long</h2><p>${words}</p>`, at(1, 13, 1, 5)), text('below', '<p>Below it</p>', at(1, 13, 5, 7))]),
    sec('fits', [text('last', '<p>Last copy</p>', at(1, 13, 1, 4))]),
  ] });
  const measure = (root) => root.locator('.fluid-grid-desktop').evaluateAll((grids) => grids.filter((g) => /Below it|Last copy/.test(g.textContent)).map((g) => ({
    rows: getComputedStyle(g).gridTemplateRows.split(' ').map(parseFloat),
    height: g.parentElement.offsetHeight,
    gap: g.children[1] ? g.children[1].offsetTop - (g.children[0].offsetTop + g.children[0].firstElementChild.offsetHeight) : null,
  })));
  // The editor's Tablet preview shows the same thing as the site.
  await page.getByRole('radio', { name: /^Tablet/ }).click();
  await expect.poll(async () => (await measure(canvas(page))).length).toBe(2);
  const preview = await measure(canvas(page));
  await page.goto(`/${SLUG}`);
  await expect(page.locator('.fluid-grid-desktop').filter({ hasText: 'Last copy' })).toBeVisible();
  const at_ = async (width) => { await page.setViewportSize({ width, height: 900 }); return measure(page); };
  const wide = await at_(1440);
  expect(wide[0].rows).toEqual(Array(7).fill(80));
  expect((await at_(1200))[0].rows).toEqual(Array(7).fill(80));
  const tablet = await at_(768);
  expect(tablet[0].gap).toBeGreaterThanOrEqual(0); // the block below starts after the text
  expect(tablet[0].rows.filter((r) => r > 80)).toHaveLength(1);
  expect(tablet[0].height).toBeGreaterThan(wide[0].height);
  expect(tablet[1].height).toBe(wide[1].height); // a section that fits is left alone
  expect(preview.map((s) => s.height)).toEqual(tablet.map((s) => s.height));
});
