/**
 * The editor's default layout, and the basics a first-time editor depends on:
 * the dragged block follows the pointer, text reads on dark sections, section
 * controls stay in reach, panels don't cover what they edit, and the top bar
 * works on small windows. The API is mocked: no page or database is touched.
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

async function mockApi(page, custom) {
  const saves = [];
  const nav = { openOn: 'hover', panelWidth: 'container', showViewAll: true };
  const chrome = { header: { logo: { text: 'Synthetic', imageUrl: '' }, navigation: [], styles: {} }, footer: { sections: [], copyright: '', styles: {} } };
  let sections = custom || SECTIONS();
  const body = () => ({ id: 'p', slug: SLUG, title: 'Synthetic page', template: 'modern', isPublished: true, ...chrome, siteHeader: chrome.header, siteFooter: chrome.footer, headerFooterLive: true, sections, blocks: [], hasPublishedSnapshot: true, hasUnpublishedChanges: saves.length > 0, siteStyle: { tokens: {} }, nav: [], navSettings: nav });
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

async function open(page, { classic = false, width = 1440, height = 900, sections } = {}) {
  await page.setViewportSize({ width, height });
  if (classic) await page.addInitScript(() => { if (!localStorage.getItem('webEditor.layout')) localStorage.setItem('webEditor.layout', 'classic'); });
  const saves = await mockApi(page, sections);
  await page.goto(`/hub-admin/web/editor/${SLUG}`);
  await blk(page, 'last').waitFor();
  return saves;
}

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

test('opens in the new layout; the classic one is a remembered choice', async ({ page }) => {
  await open(page);
  await expect(page.locator('[data-editor-prototype]')).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Outline panel' })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Inspector' })).toHaveCount(0); // Settings opens when asked for
  await expect(page.getByText('New layout', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: path.join(SHOTS, 'default-1440.png') });

  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Use classic layout' }).click();
  await expect(page.locator('[data-editor-prototype]')).toHaveCount(0);
  await page.reload();
  await blk(page, 'last').waitFor();
  await expect(page.locator('[data-editor-prototype]')).toHaveCount(0);
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Use the new layout' }).click();
  await expect(page.locator('[data-editor-prototype]')).toBeVisible();
});

test('collapsed side panels stay collapsed', async ({ page }) => {
  await open(page);
  const outline = page.getByRole('complementary', { name: 'Outline panel' });
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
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
  // Left open, Settings is there next time.
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.reload();
  await blk(page, 'last').waitFor();
  await expect(inspector).toBeVisible();
});

for (const classic of [false, true]) {
  const name = classic ? 'classic' : 'default';

  test(`${name}: a dragged block follows the pointer, shows its landing spot and never opens text editing`, async ({ page }) => {
    const saves = await open(page, { classic });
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
    await page.screenshot({ path: path.join(SHOTS, `${name}-drag.png`) });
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

  test(`${name}: dragging over another section marks the landing spot there`, async ({ page }) => {
    const saves = await open(page, { classic });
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
    await page.screenshot({ path: path.join(SHOTS, `${name}-drag-section.png`) });
    await page.mouse.up();
    await expect(canvas(page).locator('[data-section-index="1"] [data-block-id="first"]')).toHaveCount(1);
    const after = await blk(page, 'first').boundingBox();
    expect(Math.abs(after.x - spotBox.x)).toBeLessThan(3);
    await expect.poll(() => saves.at(-1)?.sections[1].blocks.length).toBe(2);
  });

  test(`${name}: a click without movement changes nothing`, async ({ page }) => {
    const saves = await open(page, { classic });
    const b = await blk(page, 'side').boundingBox();
    await page.mouse.click(b.x + 60, b.y + 100);
    await expect(canvas(page).getByRole('toolbar', { name: 'Block actions' })).toBeVisible();
    await page.waitForTimeout(2000); // longer than the 1.5s autosave
    expect(saves).toHaveLength(0);
  });

  test(`${name}: section controls stay in reach down a tall section`, async ({ page }) => {
    await open(page, { classic });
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
    await page.screenshot({ path: path.join(SHOTS, `${name}-tall-section.png`) });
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
    if (classic) await expect(inspector).toHaveCount(0);
    else expect(l.x + l.width).toBeLessThanOrEqual(settings.x);
    await page.screenshot({ path: path.join(SHOTS, `${name}-layouts.png`) });
  });
}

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

test('classic: Settings opens clear of the block toolbar; after Esc a click on the block does not reopen it', async ({ page }) => {
  await open(page, { classic: true });
  const popover = page.locator('[data-inspector-popover]');
  for (const id of ['first', 'side', 'tall']) {
    const b = await blk(page, id).boundingBox();
    await blk(page, id).evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await scroller(page).evaluate((el) => el.scrollBy(0, -160));
    const box = await blk(page, id).boundingBox();
    await page.mouse.click(box.x + b.width / 2, box.y + 150);
    const bar = canvas(page).getByRole('toolbar', { name: 'Block actions' });
    await bar.getByRole('button', { name: 'Block settings' }).click();
    await expect(popover).toBeVisible();
    const p = await popover.boundingBox();
    const t = await bar.boundingBox();
    const apart = p.x >= t.x + t.width || p.x + p.width <= t.x || p.y >= t.y + t.height || p.y + p.height <= t.y;
    expect(apart, `${id}: ${JSON.stringify({ p, t })}`).toBe(true);
    await page.screenshot({ path: path.join(SHOTS, `classic-settings-${id}.png`) });
    await page.keyboard.press('Escape');
    await expect(popover).toHaveCount(0);
    await expect(bar).toBeVisible(); // the block is still selected
    await page.keyboard.press('Escape'); // → its section
    await expect(bar).toHaveCount(0);
    await page.mouse.click(box.x + b.width / 2, box.y + 150);
    await expect(bar).toBeVisible();
    await expect(popover).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
  }
});

for (const width of [1100, 900, 768, 600, 390, 360, 320]) {
  test(`top bar is fully reachable at ${width}px (both layouts)`, async ({ page }) => {
    await open(page, { width, height: 844 });
    const btn = (name) => page.getByRole('button', { name, exact: true });
    const common = [btn('Exit editor'), btn('More actions'), btn('Preview'), page.getByRole('button', { name: /^Publish/ })];
    await expectReachable(page, [...common, btn('Outline'), btn('Settings'), ...(width >= 360 ? [btn('Undo')] : []), ...(await page.getByRole('radio').all())], width);
    await page.screenshot({ path: path.join(SHOTS, `default-${width}.png`) });
    // Undo is always somewhere: in the bar, else in the menu.
    if (width < 360) {
      await btn('More actions').click();
      await expect(page.getByRole('menuitem', { name: 'Undo' })).toBeVisible();
      await page.keyboard.press('Escape');
    }
    await page.evaluate(() => localStorage.setItem('webEditor.layout', 'classic'));
    await page.reload();
    await blk(page, 'last').waitFor();
    await expect(page.locator('[data-editor-prototype]')).toHaveCount(0);
    await expectReachable(page, [...common, btn('Undo'), ...(width >= 600 ? [btn('Redo')] : []), ...(width >= 600 ? await page.getByRole('radio').all() : [])], width);
    await page.screenshot({ path: path.join(SHOTS, `classic-${width}.png`) });
    if (width < 600) {
      await btn('More actions').click();
      await expect(page.getByRole('menuitem', { name: 'Mobile view' })).toBeVisible();
      await page.keyboard.press('Escape');
      await btn('Preview').click();
      await btn('Edit').click();
      await expect(canvas(page).locator('.site-editor')).toBeVisible();
    }
  });
}

test('default: a new Button goes under the content it was added below, with its toolbar on screen', async ({ page }) => {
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

test('default: the toolbar of a narrow block at the right edge stays on the page', async ({ page }) => {
  await open(page, { width: 1100 });
  const b = await blk(page, 'side').boundingBox();
  await page.mouse.click(b.x + 60, b.y + 100);
  const bar = canvas(page).getByRole('toolbar', { name: 'Block actions' });
  const [frame, t] = [await page.locator('iframe[title="Page canvas"]').boundingBox(), await bar.boundingBox()];
  expect(t.x + t.width).toBeLessThanOrEqual(frame.x + frame.width);
});

test('default: on a narrow window, Settings opens clear of the block it is for', async ({ page }) => {
  await open(page, { width: 768, height: 844 });
  const block = blk(page, 'navy');
  // Scrolled so the block sits right under the top bar, where the panel lands.
  const start = await block.boundingBox();
  await scroller(page).evaluate((el, y) => el.scrollTo({ top: y, behavior: 'instant' }), start.y - 170);
  const b = await block.boundingBox();
  expect(b.y).toBeLessThan(200);
  await page.mouse.click(b.x + 20, b.y + b.height - 6);
  await expect(canvas(page).getByRole('toolbar', { name: 'Block actions' })).toBeVisible();
  await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
  const panel = page.locator('.prototype-inspector-panel');
  await expect(panel).toBeVisible();
  await expect.poll(async () => {
    const [pb, bb] = [await panel.boundingBox(), await block.boundingBox()];
    return bb.y + bb.height - (pb.y + pb.height);
  }).toBeGreaterThan(60);
  await page.screenshot({ path: path.join(SHOTS, 'default-768-settings-block.png') });
});

// ── Block settings panel ───────────────────────────────────────────────────
const BUTTON = { id: 'cta', type: 'button', content: { buttonText: 'Give', buttonLink: '/give', buttonVariant: 'gold', align: 'left' }, fluid: at(1, 13, 5, 7) };
async function openWith(page, blocks, opts) {
  const base = SECTIONS();
  base[0].blocks.push(...blocks.map((b, i) => ({ order: 2 + i, fluidMobile: null, ...b })));
  const saves = await open(page, { ...opts, sections: base });
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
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
  await expect(color).toHaveAttribute('placeholder', /^#[0-9a-f]{6} \(default\)$/); // says what "default" is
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

test('settings: Position — align, width and overlap order without grid numbers', async ({ page }) => {
  const { saves, panel } = await openWith(page, [BUTTON]);
  await pick(page, 2);
  await panel.getByRole('tab', { name: 'Position' }).click();
  await expect(panel.getByRole('spinbutton', { name: 'Row', exact: true })).toHaveCount(0);
  const where = panel.getByRole('radiogroup', { name: 'Across the section' });
  await expect(where.getByRole('radio', { name: 'Left' })).toHaveAttribute('aria-checked', 'true');
  await where.getByRole('radio', { name: 'Right' }).click();
  await expect.poll(() => saves.at(-1)?.sections[0].blocks[2].fluid, { timeout: 10000 }).toMatchObject({ colStart: 13, colEnd: 25 });
  await panel.getByRole('spinbutton', { name: 'Width (%)' }).fill('75');
  await panel.getByRole('spinbutton', { name: 'Width (%)' }).press('Enter');
  await expect.poll(() => saves.at(-1).sections[0].blocks[2].fluid, { timeout: 10000 }).toMatchObject({ colStart: 7, colEnd: 25 });
  // 74% isn't a whole column: it lands on 75%, and the slider says so.
  await panel.getByRole('slider', { name: 'Width' }).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(panel.getByRole('slider', { name: 'Width' })).toHaveValue('75');
  await expect(panel.getByRole('button', { name: 'Bring forward' })).toBeDisabled(); // the last block added is in front
  await panel.getByRole('button', { name: 'Send back' }).click();
  await expect.poll(() => saves.at(-1).sections[0].blocks.map((b) => b.fluid.zIndex), { timeout: 10000 }).toEqual([0, 2, 1]);
  await panel.getByRole('button', { name: 'Advanced' }).click();
  await expect(panel.getByRole('spinbutton', { name: 'Row', exact: true })).toHaveValue('5');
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
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('radio', { name: /^Mobile/ }).click();
  await pick(page, 1);
  const panel = page.getByRole('complementary', { name: 'Inspector' });
  await panel.getByRole('tab', { name: 'Position' }).click();
  await expect(panel.getByText('Phone layout.')).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Bring forward' })).toBeDisabled();
  await panel.getByRole('button', { name: 'Send back' }).click();
  await panel.getByRole('radio', { name: 'Right' }).click();
  await expect.poll(() => saves.at(-1)?.sections[0].blocks[1].fluidMobile, { timeout: 10000 }).toMatchObject({ colStart: 4, colEnd: 7, zIndex: 0 });
  expect(saves.at(-1).sections[0].blocks[0].fluidMobile.zIndex).toBe(1);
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

for (const classic of [false, true]) {
  test(`height: ${classic ? 'classic' : 'default'} — drag the bottom edge taller, down to the content, and undo`, async ({ page }) => {
    const saves = await open(page, { classic });
    expect(await heightOf(page, 0)).toBe(440);
    const k = Number(await page.locator('iframe[title="Page canvas"]').getAttribute('data-canvas-scale')); // the page may be scaled to fit
    let from = await grabHeight(page, 0);
    await page.mouse.move(from.x, from.y + 160 * k, { steps: 8 });
    const readout = secEl(page, 0).locator('[data-section-height-readout]');
    await expect(readout).toHaveText('600 px');
    expect(saves.length).toBe(0); // saved on release
    await page.screenshot({ path: path.join(SHOTS, `height-drag-${classic ? 'classic' : 'default'}.png`) });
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
}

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
  await page.getByRole('complementary', { name: 'Outline panel' }).getByText('Section 1', { exact: true }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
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
  await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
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

test('height: the handle stays usable above a shaped bottom edge, and on an empty section', async ({ page }) => {
  const sections = SECTIONS();
  Object.assign(sections[0].fluidConfig, { divider: 'wave', dividerHeight: 80 });
  sections[1].blocks = [];
  const saves = await open(page, { sections });
  const k = Number(await page.locator('iframe[title="Page canvas"]').getAttribute('data-canvas-scale'));
  let from = await grabHeight(page, 0);
  const b = await secEl(page, 0).boundingBox();
  expect(from.y).toBeLessThan(b.y + b.height - 80 * k); // the shape cuts off what is below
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

const ONE_BLOCK = ['Parallax hero', 'Slideshow']; // full-width designs, made to be the whole section
for (const part of [0, 1]) {
  test(`ready-made sections (${part + 1} of 2): several simple blocks each, and nothing overlaps from phone to wide screen`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' }); // no fading or sliding in while measuring
    const saves = await open(page, { sections: [SECTIONS()[4]] });
    const openPicker = async () => {
      await canvas(page).getByRole('button', { name: /^Add Section$/ }).last().click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('button', { name: 'Add Welcome section' })).toBeVisible();
      return dialog;
    };
    let dialog = await openPicker();
    const all = (await dialog.getByRole('button', { name: /^Add .+ section$/ }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label').slice(4, -8))))
      .filter((n) => n !== 'Blank' && !n.includes(' · ')); // colour variants share the layout
    expect(all.length).toBe(19);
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
      expect(types.filter((t) => ['hero', 'intro', 'features', 'testimonials', 'split-banner', 'contact', 'trust-bar'].includes(t)), name).toEqual([]);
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
