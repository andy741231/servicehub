/**
 * Web editor UX review 3 (docs/web-editor-ux-plan.md): Phase 0 fixes,
 * Phase 2 Edit / Preview and Phase 3 section widths. Runs on a temporary fixture page (see helpers.mjs);
 * real site pages are never opened.
 */
import { test, expect } from '@playwright/test';
import {
  authenticate, createFixturePage, resetFixturePage, deleteFixturePage, getPage, api, FIXTURE_SECTIONS,
  canvas, sectionTools, openEditor, openEditorMoreMenu, clickEditorMoreMenuItem, block, section, selectBlock, selectSection, hoverSection, nextSave, pickBlock, inspectorTitle, openSettingsGroup } from './helpers.mjs';

test.describe.configure({ mode: 'serial' });

let fixture;
test.beforeAll(async () => { fixture = await createFixturePage(); });
test.afterAll(async () => { if (fixture) await deleteFixturePage(fixture.id); });
let pageErrors = [];
test.beforeEach(async ({ context, page }) => {
  await resetFixturePage(fixture.slug);
  await authenticate(context);
  pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  await page.route('**/api/web/assets', (route) => (route.request().method() !== 'POST' ? route.continue()
    : route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: 'e2e', url: '/uploads/e2e-bg.png' }) })));
});
test.afterEach(() => { expect(pageErrors, 'uncaught errors in the page').toEqual([]); });

const saved = async () => (await getPage(fixture.slug)).sections;
const inspector = (page) => page.getByRole('complementary', { name: 'Inspector' });
const picker = (page) => page.getByRole('complementary', { name: 'Add block' });

async function openPicker(page, n) {
  const s = section(page, n);
  await selectSection(page, s);
  await sectionTools(page).getByRole('button', { name: 'Add Block', exact: true }).first().click();
  await expect(picker(page)).toBeVisible();
}

// ── Phase 0 ────────────────────────────────────────────────────────────────

// ── Phase 2 ────────────────────────────────────────────────────────────────

const modeBar = (page) => page.locator('[data-editor-mode]');
const modeToggle = (page) => page.getByRole('group', { name: 'Editor mode' });
const frameScrollY = (page) => page.locator('iframe[title="Page canvas"]').evaluate((f) => f.contentWindow.scrollY);

test('P2.1–2.3: Edit sits on the desk; Preview runs in the canvas frame under the same top bar, and comes back to the same place', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await expect(modeToggle(page).getByRole('button', { name: 'Edit', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-editor-desk]')).toHaveCount(1);

  const t0 = await modeToggle(page).boundingBox();
  await modeToggle(page).getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(modeBar(page)).toHaveAttribute('data-editor-mode', 'live');
  await expect(page.getByTestId('page-subtitle')).toHaveText('Previewing');
  // The toggle doesn't move under the pointer when the mode changes.
  expect((await modeToggle(page).boundingBox()).x).toBe(t0.x);
  await expect(canvas(page).locator('.public-site.site-preview')).toBeVisible();
  // Every editor layer is off: desk, undo/redo, panels, canvas chrome.
  await expect(page.locator('[data-editor-desk]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
  await expect(page.getByRole('complementary', { name: 'Inspector' })).toHaveCount(0);
  await expect(canvas(page).locator('.site-editor-chrome, [data-section-index]')).toHaveCount(0);
  // Full width, at 100 %.
  const box = await page.locator('iframe[title="Page canvas"]').boundingBox();
  expect(box.x).toBe(0);
  expect(box.width).toBeGreaterThanOrEqual(1400);

  // The frame scrolls like a browser window: the site header sticks to its
  // top, and the top bar (with its labelled way out) never moves.
  await page.mouse.move(700, 500);
  await page.mouse.wheel(0, 900);
  await expect.poll(() => frameScrollY(page)).toBeGreaterThan(400);
  await expect.poll(() => canvas(page).locator('.site-preview > header').evaluate((h) => Math.round(h.getBoundingClientRect().top))).toBe(0);
  await expect(page.getByRole('button', { name: 'Close preview' })).toBeInViewport();

  // Esc → Edit, at about the same scroll position.
  const y = await frameScrollY(page);
  await page.keyboard.press('Escape');
  await expect(modeBar(page)).toHaveAttribute('data-editor-mode', 'edit');
  await expect(page.locator('[data-editor-desk]')).toHaveCount(1);
  const editorScroll = () => page.locator('[data-editor-mode]').evaluate((bar) => bar.parentElement.scrollTop);
  await expect.poll(async () => Math.abs((await editorScroll()) - y * 0.8) < y * 0.3 + 40).toBe(true);

  // Ctrl+P in and out; the Close preview button out.
  await page.keyboard.press('Control+p');
  await expect(modeBar(page)).toHaveAttribute('data-editor-mode', 'live');
  await page.keyboard.press('Control+p');
  await expect(modeBar(page)).toHaveAttribute('data-editor-mode', 'edit');
  await page.keyboard.press('Control+p');
  await page.getByRole('button', { name: 'Close preview' }).click();
  await expect(modeBar(page)).toHaveAttribute('data-editor-mode', 'edit');
});

test('P2.3: Preview is read-only — Delete does nothing to a selected block', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await selectBlock(page, 'Trust bar');
  await page.keyboard.press('Control+p');
  await expect(modeBar(page)).toHaveAttribute('data-editor-mode', 'live');
  await page.keyboard.press('Delete');
  await page.keyboard.press('Escape');
  await expect(block(page, 'Trust bar')).toHaveCount(1);
  expect((await saved()).map((s) => s.blocks.length)).toEqual(FIXTURE_SECTIONS.map((s) => s.blocks.length));
});

test('P2.4: Tablet is preview-only — choosing it opens Preview, leaving it goes back to Desktop', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await expect(page.getByRole('radio', { name: /^Tablet — opens Preview/ })).toBeVisible();
  await page.getByRole('radio', { name: /^Tablet/ }).click();
  await expect(modeBar(page)).toHaveAttribute('data-editor-mode', 'live');
  await expect(page.getByText(/Tablet is preview-only/)).toBeVisible();
  await expect.poll(() => page.locator('iframe[title="Page canvas"]').evaluate((f) => f.getBoundingClientRect().width)).toBe(768);
  await page.getByRole('button', { name: 'Close preview' }).click();
  await expect(page.getByRole('radio', { name: /^Desktop/ })).toHaveAttribute('aria-checked', 'true');
  // Mobile previews too, and stays Mobile when you go back to editing.
  await page.getByRole('radio', { name: /^Mobile/ }).click();
  await page.keyboard.press('Control+p');
  await expect.poll(() => page.locator('iframe[title="Page canvas"]').evaluate((f) => f.getBoundingClientRect().width)).toBe(375);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('radio', { name: /^Mobile/ })).toHaveAttribute('aria-checked', 'true');
});

test('P2.5: an empty optional field is a "+ Button" chip in Edit and nothing in Preview; link bubbles wait for hover', async ({ page }) => {
  await openEditor(page, fixture.slug);
  const chip = block(page, 'Hero').locator('[data-optional-chip]');
  await expect(chip).toHaveText(/Button/);
  // Editor chrome, not a site button: dashed border, small system type.
  expect(await chip.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe('dashed');

  // A filled link's URL bubble is hidden until its button is hovered — even
  // in a selected block (blocks take the pointer until they're selected).
  await selectBlock(page, 'Service times');
  const link = block(page, 'Service times').locator('.site-edit-link').first();
  const bubble = link.locator('.site-edit-link-btn');
  await page.mouse.move(5, 300);
  await expect.poll(() => bubble.evaluate((el) => getComputedStyle(el).opacity)).toBe('0');
  await link.hover();
  await expect.poll(() => bubble.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');

  // Clicking the chip (in the selected block) opens the real field, focused.
  await selectBlock(page, 'Hero');
  await chip.click();
  const field = block(page, 'Hero').locator('.site-edit-link [contenteditable="true"]').first();
  await expect(field).toBeFocused();
  const save = nextSave(page, fixture.slug);
  await page.keyboard.type('Join us');
  await page.keyboard.press('Escape');
  await save;
  expect((await saved())[0].blocks[0].content.buttonText).toBe('Join us');
  await expect(block(page, 'Hero').locator('[data-optional-chip]')).toHaveCount(0);

  // Preview never shows chips.
  await page.keyboard.press('Control+p');
  await expect(canvas(page).locator('.site-preview')).toBeVisible();
  await expect(canvas(page).locator('[data-optional-chip], .site-edit-link-btn')).toHaveCount(0);
});

test('P2.6: zoom recovery appears in More while the page is scaled beside panels; "100 %" hides them', async ({ page }) => {
  await openEditor(page, fixture.slug);
  // Ensure the docked inspector is squeezing the canvas. The toggle now lives
  // in More, and keeps its pressed state on the menu item.
  let menu = await openEditorMoreMenu(page);
  const toggle = menu.getByRole('menuitem', { name: 'Settings panel' });
  if ((await toggle.getAttribute('aria-pressed')) === 'true') await page.keyboard.press('Escape');
  else await toggle.click();
  await expect(inspector(page)).toBeVisible();

  const frame = page.locator('iframe[title="Page canvas"]');
  await expect.poll(async () => Number(await frame.getAttribute('data-canvas-scale'))).toBeLessThan(0.995);
  menu = await openEditorMoreMenu(page);
  const zoom = menu.getByRole('menuitem', { name: 'View at 100 % (hide panels)' });
  await expect(zoom).toBeVisible();
  await zoom.click();
  await expect(inspector(page)).toHaveCount(0);
  await expect(frame).toHaveAttribute('data-canvas-scale', '1');
  menu = await openEditorMoreMenu(page);
  await expect(menu.getByRole('menuitem', { name: 'View at 100 % (hide panels)' })).toHaveCount(0);
  await page.keyboard.press('Escape');
});

test('P0.2/P0.6/4.3: block menu stays inside the canvas; Enter edits a block\'s text (no pencil); inspector toggle', async ({ page }) => {
  const sections = JSON.parse(JSON.stringify(FIXTURE_SECTIONS));
  // A narrow image block at the right edge of section 2.
  sections[1].blocks.push({ type: 'image', fluid: { colStart: 19, colEnd: 25, rowStart: 3, rowEnd: 5, zIndex: 0 }, content: { url: '', alt: '' } });
  await api('PUT', `/${fixture.slug}`, { header: {}, footer: {}, sections });
  await openEditor(page, fixture.slug);
  const c = canvas(page);

  await selectBlock(page, 'Image');
  // The toolbar has no pencil (UX plan 4.3): click the text, or press Enter.
  await expect(c.getByRole('button', { name: 'Edit text' })).toHaveCount(0);
  await c.getByRole('button', { name: 'More block actions' }).click();
  const fit = await c.getByRole('menu').first().evaluate((el) => el.getBoundingClientRect().right <= el.ownerDocument.documentElement.clientWidth);
  expect(fit).toBe(true);
  await page.keyboard.press('Escape');

  await selectBlock(page, 'Hero');
  await expect(c.getByRole('button', { name: 'Edit text' })).toHaveCount(0);
  await block(page, 'Hero').focus();
  await page.keyboard.press('Enter');
  await expect(block(page, 'Hero').locator('[contenteditable="true"]').first()).toBeFocused();
  await page.keyboard.press('Escape');

  await clickEditorMoreMenuItem(page, 'Settings panel');
  await expect(inspector(page)).toHaveCount(0);
  await clickEditorMoreMenuItem(page, 'Settings panel');
  await expect(inspector(page)).toHaveCount(1);
});

test('P0.8: hidden section toolbars are out of the Tab order; a focused block shows a ring', async ({ page }) => {
  await openEditor(page, fixture.slug);
  const s = section(page, 2);
  await s.focus();
  await page.keyboard.press('Tab');
  const focused = canvas(page).locator(':focus');
  await expect(focused).toHaveAttribute('data-block-id', /.+/);
  expect(await focused.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe('none');
});

// ── Phase 3: Full / Standard / Custom ──────────────────────────────────────

test('W1/P1-2: new blocks go in at their natural size (one column in a column section); Parallax hero gets its own full section', async ({ page }) => {
  const sections = JSON.parse(JSON.stringify(FIXTURE_SECTIONS));
  sections[2].fluidConfig = { ...sections[2].fluidConfig, columns: 3 };
  await api('PUT', `/${fixture.slug}`, { header: {}, footer: {}, sections });
  await openEditor(page, fixture.slug);

  await openPicker(page, 3);
  // Every block goes in at its natural size — in a column section, one
  // column (Squarespace comparison P1-2): a Quote…
  let save = nextSave(page, fixture.slug);
  await (await pickBlock(page, 'Quote')).click();
  await save;
  let after = await saved();
  const q = after[2].blocks.find((b) => b.type === 'quote').fluid;
  expect(q.colEnd - q.colStart).toBe(8);
  // …and a Text.
  save = nextSave(page, fixture.slug);
  await (await pickBlock(page, 'Text')).click();
  await save;
  after = await saved();
  const t = after[2].blocks.find((b) => b.type === 'text').fluid;
  expect(t.colEnd - t.colStart).toBe(8);

  save = nextSave(page, fixture.slug);
  await (await pickBlock(page, 'Parallax hero')).click();
  await save;
  after = await saved();
  expect(after).toHaveLength(FIXTURE_SECTIONS.length + 1);
  const own = after[3];
  expect(own.blocks.map((b) => b.type)).toEqual(['parallax-hero']);
  expect(own.fluidConfig.width).toBe('full');
  expect([own.paddingTop, own.paddingBottom, own.paddingLeft, own.paddingRight]).toEqual([0, 0, 0, 0]);
  await expect(page.getByText('Parallax hero added in its own full-width section')).toBeVisible();
});

test('W2: a Slideshow into an empty section makes it Full; a lone one offers "Make edge-to-edge"', async ({ page }) => {
  const sections = [...JSON.parse(JSON.stringify(FIXTURE_SECTIONS)), { fluidConfig: { ...FIXTURE_SECTIONS[0].fluidConfig, columns: 3, width: 'standard' }, paddingTop: 48, paddingBottom: 48, blocks: [] }];
  await api('PUT', `/${fixture.slug}`, { header: {}, footer: {}, sections });
  await openEditor(page, fixture.slug);
  const last = sections.length;

  await section(page, last).getByRole('button', { name: 'Add Block', exact: true }).click();
  const save = nextSave(page, fixture.slug);
  await (await pickBlock(page, 'Slideshow')).click();
  await save;
  const s = (await saved())[last - 1];
  expect(s.fluidConfig.width).toBe('full');
  expect(s.paddingTop).toBe(0);
  expect(s.blocks.map((b) => b.type)).toEqual(['carousel']);
  await picker(page).getByRole('button', { name: 'Close add block panel' }).click();

  // Back to Standard → the inspector offers to make it edge to edge again.
  await page.keyboard.press('Escape');
  await selectSection(page, section(page, last));
  let next = nextSave(page, fixture.slug);
  await inspector(page).getByRole('radiogroup', { name: 'Width' }).getByRole('radio', { name: 'Standard' }).click();
  await next;
  next = nextSave(page, fixture.slug);
  await inspector(page).getByRole('button', { name: 'Make edge-to-edge' }).click();
  await next;
  expect((await saved())[last - 1].fluidConfig.width).toBe('full');
  await expect(inspector(page).getByRole('button', { name: 'Make edge-to-edge' })).toHaveCount(0);
});

test('W3: Standard sections line up at the site width, on the canvas and the public page', async ({ page, browser }) => {
  await openEditor(page, fixture.slug);
  const s1 = section(page, 1);
  await selectSection(page, s1);
  const save = nextSave(page, fixture.slug);
  await inspector(page).getByRole('radiogroup', { name: 'Width' }).getByRole('radio', { name: 'Standard' }).click();
  await save;
  expect((await saved())[0].fluidConfig.width).toBe('standard');
  // Canvas: capped at 1152px (the default) — iframe px, unaffected by the canvas scale.
  await expect.poll(() => s1.locator('[data-fluid-grid]').evaluate((el) => Math.round(el.getBoundingClientRect().width))).toBe(1152);
  // Public page: publish the fixture briefly (it stays hidden from the nav),
  // look as a visitor, unpublish again — as ui-findings' asVisitor does.
  await api('POST', `/${fixture.slug}/publish`);
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  try {
    const v = await ctx.newPage();
    await v.goto(`/${fixture.slug}`);
    await v.locator('.public-site').waitFor();
    const grid = v.locator('main .fluid-grid-desktop').first(); // the site header renders fluid sections too
    await expect.poll(() => grid.evaluate((el) => Math.round(el.getBoundingClientRect().width))).toBe(1152);
    // 3.6: the hero's own cap (max-w-5xl, 1024px) gives way — it fills the Standard width.
    await expect.poll(() => grid.locator('.site-block').first().evaluate((el) => Math.round(el.getBoundingClientRect().width))).toBe(1152);
    // 3.7: the header's content row uses the same width (its bar stays full-bleed).
    const row = v.locator('header .public-container').first();
    await expect.poll(() => row.evaluate((el) => Math.round(el.getBoundingClientRect().width))).toBe(1152);
    expect(await v.locator('header').first().evaluate((el) => Math.round(el.getBoundingClientRect().width))).toBe(1600);
  } finally {
    await ctx.close();
    await api('POST', `/${fixture.slug}/unpublish`);
  }
});

// ── Phase 5 ────────────────────────────────────────────────────────────────

test('P5.1: Add Block is a popover beside its "+ Block" — the canvas keeps its layout; stays open for several adds; outside click closes', async ({ page }) => {
  await openEditor(page, fixture.slug);
  const frame = page.locator('iframe[title="Page canvas"]');
  await selectSection(page, section(page, 2));
  const scale0 = await frame.getAttribute('data-canvas-scale');
  const box0 = await frame.boundingBox();
  const plus = sectionTools(page).getByRole('button', { name: 'Add Block', exact: true });
  const pb = await plus.boundingBox();
  await plus.click();
  const pop = picker(page);
  await expect(pop).toBeVisible();
  await expect(pop).toHaveAttribute('data-floating', '');
  // Floats next to the control (not docked at the window's left edge)…
  const ob = await pop.boundingBox();
  expect(ob.y).toBeGreaterThan(pb.y);
  expect(ob.y - (pb.y + pb.height)).toBeLessThan(40);
  // …and the page isn't pushed or rescaled.
  expect(await frame.getAttribute('data-canvas-scale')).toBe(scale0);
  expect((await frame.boundingBox()).x).toBe(box0.x);
  // Several adds in a row.
  let save = nextSave(page, fixture.slug);
  await (await pickBlock(page, 'Button')).click();
  await save;
  save = nextSave(page, fixture.slug);
  await (await pickBlock(page, 'Divider')).click();
  await save;
  await expect(pop).toBeVisible();
  expect((await saved())[1].blocks.map((b) => b.type)).toEqual(expect.arrayContaining(['button', 'divider']));
  // A click on the page outside it closes it; so does Esc.
  const fb = await frame.boundingBox();
  await page.mouse.click(fb.x + fb.width - 40, fb.y + fb.height / 2);
  await expect(pop).toHaveCount(0);
  // (That click selected the new Divider; Esc walks up to its section.)
  await page.keyboard.press('Escape');
  await expect(section(page, 2)).toHaveAttribute('aria-current', 'true');
  await plus.click();
  await expect(pop).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(pop).toHaveCount(0);
});

test('P5.2/5.3: the page title opens page settings; the bar says Draft / Live / Changes not published, and Publish clears it', async ({ page }) => {
  await openEditor(page, fixture.slug);
  const subtitle = page.getByTestId('page-subtitle');
  // Never published → Draft; published once then unpublished (earlier tests
  // in this file do that) → hidden from the site.
  const start = await getPage(fixture.slug);
  await expect(subtitle).toHaveText(start.hasPublishedSnapshot ? 'Unpublished · hidden from the site' : 'Draft · not published');
  await selectBlock(page, 'Hero');
  await page.getByRole('button', { name: /^Page settings:/ }).click();
  await expect.poll(() => inspectorTitle(page)).toBe('Page');
  await api('POST', `/${fixture.slug}/publish`);
  try {
    await openEditor(page, fixture.slug);
    await expect(subtitle).toHaveText('Live');
    await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeVisible();
    // An edit → "Changes not published", and the button says so.
    const save = nextSave(page, fixture.slug);
    await addBlockVia(page, 1, 'Button');
    await save;
    await expect(subtitle).toHaveText('Changes not published');
    const publish = page.getByRole('button', { name: 'Publish changes' });
    await expect(publish).toBeVisible();
    // The server agrees after a reload.
    expect((await getPage(fixture.slug)).hasUnpublishedChanges).toBe(true);
    await publish.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Publish', exact: true }).click();
    await expect(subtitle).toHaveText('Live');
    expect((await getPage(fixture.slug)).hasUnpublishedChanges).toBe(false);
  } finally {
    await api('POST', `/${fixture.slug}/unpublish`);
  }
});

async function addBlockVia(page, n, name) {
  await selectSection(page, section(page, n));
  await sectionTools(page).getByRole('button', { name: 'Add Block', exact: true }).click();
  await (await pickBlock(page, name)).click();
}

test('P5.4: section picker — new templates, Full width badges, thumbnails sized to their content', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await canvas(page).getByRole('button', { name: /^Add Section$/ }).last().click();
  const dialog = page.getByRole('dialog');
  for (const name of ['Parallax hero', 'Slideshow', 'Gallery', 'Image and text', 'FAQ', 'Feature cards', 'Table']) {
    await expect(dialog.getByRole('button', { name: `Add ${name} section` })).toBeVisible();
  }
  const card = (name) => dialog.getByRole('button', { name: `Add ${name} section` });
  await expect(card('Parallax hero')).toContainText('Full width');
  await expect(card('Slideshow')).toContainText('Full width');
  await expect(card('FAQ')).not.toContainText('Full width');
  const h = async (name) => Number(await card(name).locator('[data-thumb-height]').getAttribute('data-thumb-height'));
  expect(await h('Quote')).toBeLessThan(await h('Three features'));
  // Image and text: a two-column section.
  const save = nextSave(page, fixture.slug);
  await card('Image and text').click();
  await save;
  const last = (await saved()).at(-1);
  expect(last.fluidConfig).toMatchObject({ columns: 2, width: 'standard', name: 'Image and text' });
  expect(last.blocks.map((b) => b.type)).toEqual(['image', 'text', 'button']);
});

test('P5.5: outline — same names as the rail, rename in place, drag to reorder, actions on the selected row', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await clickEditorMoreMenuItem(page, 'Outline');
  const outline = page.getByRole('complementary', { name: 'Outline panel' });
  const row = (i) => outline.locator(`[data-section-row="${i}"]`);
  await expect(row(0)).toContainText('Section 1');

  // Rename in place (double-click), shown everywhere the section is named.
  await row(2).dblclick();
  const input = outline.getByRole('textbox', { name: 'Section name' });
  await input.fill('Ministries');
  let save = nextSave(page, fixture.slug);
  await input.press('Enter');
  await save;
  expect((await saved())[2].fluidConfig.name).toBe('Ministries');
  await expect(row(2)).toContainText('Section 3 · Ministries');
  await expect(canvas(page).locator('[role="group"][aria-label^="Section 3 · Ministries"]')).toHaveCount(1);
  await hoverSection(page, section(page, 3));
  await expect(sectionTools(page).getByRole('button', { name: /^Section menu: Section 3 · Ministries/ })).toHaveCount(1);

  // Drag Section 3 above Section 1.
  const types = async () => (await saved()).map((s) => s.blocks[0]?.type);
  const before = await types();
  save = nextSave(page, fixture.slug);
  await row(2).dragTo(row(0), { targetPosition: { x: 40, y: 3 } });
  await save;
  expect(await types()).toEqual([before[2], before[0], before[1], ...before.slice(3)]);
  await expect(row(0)).toContainText('Section 1 · Ministries');
  // The moved section is selected, and its row keeps its actions visible.
  await expect.poll(() => inspectorTitle(page)).toMatch(/^Section 1/);
  const actions = row(0).locator('[data-row-actions]');
  await page.mouse.move(5, 5);
  await expect.poll(() => actions.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
  await expect.poll(() => row(1).locator('[data-row-actions]').evaluate((el) => getComputedStyle(el).opacity)).toBe('0');
});

// ── "Done when" checks not covered above (plan §5 Phase 0/1, §8) ────────────

test('P1 done-when: five tasks with no Esc, no ⋯ menu and no hover hunting', async ({ page }) => {
  await openEditor(page, fixture.slug);
  const pressed = [];
  page.on('console', () => {});
  await page.exposeFunction('__noteKey', (k) => pressed.push(k));
  await page.evaluate(() => document.addEventListener('keydown', (e) => window.__noteKey(e.key), true));
  // 1. Select the section that holds block "Features" — from the block's own toolbar.
  await selectBlock(page, 'Features');
  await canvas(page).getByRole('button', { name: 'Select section' }).click();
  await expect(section(page, 3)).toHaveAttribute('aria-current', 'true');
  // 2. Change its background — "Edit section" on the section (point at it:
  // the controls follow the pointer), Background tab, a site colour.
  await hoverSection(page, section(page, 3));
  await sectionTools(page).getByRole('button', { name: 'Section settings' }).click();
  await inspector(page).getByRole('tab', { name: 'Background' }).click();
  await inspector(page).getByRole('button', { name: 'Pick Color color' }).click(); // the section's Background → Color field
  let save = nextSave(page, fixture.slug);
  await page.getByRole('dialog', { name: 'Color picker' }).getByRole('group', { name: 'Site colors' }).getByRole('button').nth(2).click();
  await save;
  expect((await saved())[2].backgroundColor || (await saved())[2].fluidConfig?.backgroundColor).toBeTruthy();
  // 3. Add a block to it — "+ Block" in the same toolbar.
  await sectionTools(page).getByRole('button', { name: 'Add Block', exact: true }).click();
  save = nextSave(page, fixture.slug);
  await (await pickBlock(page, 'Button')).click();
  await save;
  expect((await saved())[2].blocks.some((b) => b.type === 'button')).toBe(true);
  await picker(page).getByRole('button', { name: 'Close add block panel' }).click();
  // 4. Add a section below it — the "+ Section" tab under the selected section.
  await canvas(page).getByRole('button', { name: 'Select section' }).click(); // the new Button block is selected
  await canvas(page).locator('[data-section-gap="2"]').getByRole('button', { name: 'Add Section' }).click();
  save = nextSave(page, fixture.slug);
  await page.getByRole('dialog').getByRole('button', { name: 'Add Quote section' }).click();
  await save;
  expect((await saved())[3].fluidConfig.name).toBe('Quote');
  expect((await saved())[3].blocks.map((b) => b.type)).toEqual(['text', 'text']); // the quote and who said it
  // 5. Rename it — Rename in the inspector.
  await selectSection(page, section(page, 3));
  await inspector(page).getByRole('button', { name: 'Rename' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('textbox').fill('Ministries');
  save = nextSave(page, fixture.slug);
  await dlg.getByRole('button', { name: 'Rename' }).click();
  await save;
  expect((await saved())[2].fluidConfig.name).toBe('Ministries');
  // No Esc anywhere, and no ⋯ / More menu was opened.
  expect(pressed.filter((k) => k === 'Escape')).toEqual([]);
});

for (const width of [1024, 1280, 1440]) {
  test(`P1/P0 done-when @${width}px: section and block toolbars don't overlap; menus stay inside the canvas`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openEditor(page, fixture.slug);
    // First-row block in section 1. A selected section shows its controls;
    // selecting a block in it hides them, so the two never show together…
    await selectSection(page, section(page, 1));
    await expect(sectionTools(page)).toBeVisible();
    await selectBlock(page, 'Hero');
    await expect(sectionTools(page)).toHaveCount(0);
    // …and the block's toolbar stays on the canvas.
    const frame = await page.locator('iframe[title="Page canvas"]').boundingBox();
    const scale = Number(await page.locator('iframe[title="Page canvas"]').getAttribute('data-canvas-scale')) || 1;
    const tb = await canvas(page).getByRole('button', { name: 'More block actions' }).evaluate((el) => {
      const r = el.closest('[class*="rounded"]')?.getBoundingClientRect() || el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    });
    const blockBar = { x: frame.x + tb.x * scale, y: frame.y + tb.y * scale, w: tb.w * scale, h: tb.h * scale };
    expect(blockBar.x).toBeGreaterThanOrEqual(frame.x - 1);
    expect(blockBar.x + blockBar.w).toBeLessThanOrEqual(frame.x + frame.width + 1); // not off the canvas
    expect(blockBar.y).toBeGreaterThanOrEqual(52); // below the top bar
    // Section controls fit across the canvas at this width.
    await page.keyboard.press('Escape');
    await hoverSection(page, section(page, 2));
    const st = await sectionTools(page).evaluate((el) => { const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, w: el.ownerDocument.documentElement.clientWidth }; });
    expect(st.l).toBeGreaterThanOrEqual(0);
    expect(st.r).toBeLessThanOrEqual(st.w + 1);
    await selectBlock(page, 'Hero');
    // Block menu fits inside the canvas.
    await canvas(page).getByRole('button', { name: 'More block actions' }).click();
    const fits = await canvas(page).getByRole('menu').first().evaluate((el) => {
      const r = el.getBoundingClientRect(); const d = el.ownerDocument.documentElement;
      return r.left >= 0 && r.right <= d.clientWidth;
    });
    expect(fits).toBe(true);
    await page.keyboard.press('Escape');
  });
}

test('§8 a11y: a section selects with Enter and keeps its controls with the pointer off the page; Preview is announced', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await page.mouse.move(5, 5); // over the top bar, off the page
  await section(page, 2).focus();
  await page.keyboard.press('Enter');
  await expect(section(page, 2)).toHaveAttribute('aria-current', 'true');
  await expect(sectionTools(page)).toHaveAttribute('data-toolbar-for', '1');
  await expect(sectionTools(page).getByRole('button', { name: 'Section settings' })).toBeVisible();
  await page.getByRole('group', { name: 'Editor mode' }).getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(page.locator('[aria-live="polite"]').filter({ hasText: 'Previewing the page' })).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('[aria-live="polite"]').filter({ hasText: 'Editing the page' })).toHaveCount(1);
});

test('P4 done-when: no Add Block label wraps; on Mobile the section controls fit the phone frame', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await selectSection(page, section(page, 1));
  await sectionTools(page).getByRole('button', { name: 'Add Block', exact: true }).click();
  const wrapped = await picker(page).locator('[data-block-item] span > span:first-child').evaluateAll((els) => els
    .filter((el) => el.getBoundingClientRect().height > parseFloat(getComputedStyle(el).lineHeight) * 1.5)
    .map((el) => el.textContent));
  expect(wrapped).toEqual([]);
  await page.keyboard.press('Escape');

  await page.getByRole('radio', { name: /^Mobile/ }).click();
  const frame = page.locator('iframe[title="Page canvas"]');
  await expect.poll(() => frame.evaluate((f) => f.getBoundingClientRect().width)).toBe(375);
  await hoverSection(page, section(page, 1));
  const st = await sectionTools(page).evaluate((el) => [...el.querySelectorAll('button')].map((b) => b.getBoundingClientRect()).map((r) => [r.left, r.right]));
  for (const [l, r] of st) { expect(l).toBeGreaterThanOrEqual(0); expect(r).toBeLessThanOrEqual(375); }
});

// ── Squarespace comparison P1 ───────────────────────────────────────────────

async function useSettingsPopover(page) {
  // The suites run docked (helpers.authenticate); the editor's default is the popover.
  // The docked/floating toggle now lives in More, with its state on the menu item.
  let menu = await openEditorMoreMenu(page);
  const item = () => menu.getByRole('menuitem', { name: 'Settings panel' });
  if ((await item().getAttribute('aria-pressed')) === 'true') {
    await item().click();
    menu = await openEditorMoreMenu(page);
  }
  await expect(item()).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Escape');
}
const popover = (page) => page.locator('[data-inspector-popover]');
const canvasBoxToWindow = async (page, locator) => {
  const frame = page.locator('iframe[title="Page canvas"]');
  const fb = await frame.boundingBox();
  const k = Number(await frame.getAttribute('data-canvas-scale')) || 1;
  const r = await locator.evaluate((el) => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; });
  return { x: fb.x + r.x * k, y: fb.y + r.y * k, w: r.w * k, h: r.h * k };
};

test('P1-1: settings open beside the selection; the canvas stays at 100 %; Dock / Float', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await useSettingsPopover(page);
  const frame = page.locator('iframe[title="Page canvas"]');
  await expect(frame).toHaveAttribute('data-canvas-scale', '1');
  await expect(inspector(page)).toHaveCount(0);

  // A natural-size Button, so there's room beside it.
  await openPicker(page, 1);
  let save = nextSave(page, fixture.slug);
  await (await pickBlock(page, 'Button')).click();
  await save;
  await page.keyboard.press('Escape'); // close Add Block
  await selectBlock(page, 'Button');
  await expect(inspector(page)).toHaveCount(0); // selecting alone doesn't open settings
  await canvas(page).getByRole('button', { name: 'Block settings' }).click();
  await expect(popover(page).getByRole('complementary', { name: 'Inspector' })).toBeVisible();
  await expect.poll(() => inspectorTitle(page)).toBe('Button block');
  const b = await canvasBoxToWindow(page, block(page, 'Button'));
  const p = await popover(page).boundingBox();
  expect(p.x).toBeGreaterThanOrEqual(b.x + b.w); // to the right of the block
  expect(p.y).toBeGreaterThanOrEqual(52);
  await expect(frame).toHaveAttribute('data-canvas-scale', '1'); // nothing squeezed

  // Selecting something else closes it.
  await selectBlock(page, 'Hero');
  await expect(popover(page)).toHaveCount(0);

  // Section: "Background & layout" in the rail toolbar.
  await selectSection(page, section(page, 2));
  await sectionTools(page).getByRole('button', { name: 'Section settings' }).click();
  await expect.poll(() => inspectorTitle(page)).toBe('Section 2');
  await expect(popover(page)).toHaveCount(1);

  // Dock → the old right-hand panel (canvas scales to fit); Float → back.
  await inspector(page).getByRole('button', { name: 'Dock settings' }).click();
  await expect(popover(page)).toHaveCount(0);
  await expect(inspector(page)).toBeVisible();
  const settingsMenu = await openEditorMoreMenu(page);
  await expect(settingsMenu.getByRole('menuitem', { name: 'Settings panel' })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect.poll(async () => Number(await frame.getAttribute('data-canvas-scale'))).toBeLessThan(1);
  await inspector(page).getByRole('button', { name: 'Float settings' }).click();
  await expect(popover(page)).toHaveCount(1);
  await expect(frame).toHaveAttribute('data-canvas-scale', '1');

  // Page settings from the title.
  await page.getByRole('button', { name: /^Page settings:/ }).click();
  await expect.poll(() => inspectorTitle(page)).toBe('Page');
  await expect(popover(page)).toHaveCount(1);
});

test('P1-2: small blocks go in at natural size, side by side, never overlapping', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await openPicker(page, 2); // Section 2: one full-width Trust bar (freeform)
  for (const name of ['Button', 'Button', 'Social links']) {
    const save = nextSave(page, fixture.slug);
    await (await pickBlock(page, name)).click();
    await save;
  }
  const blocks = (await saved())[1].blocks;
  const [bar, b1, b2, social] = blocks.map((x) => x.fluid);
  expect(blocks.map((x) => x.type)).toEqual(['trust-bar', 'button', 'button', 'social']);
  expect(b1).toMatchObject({ colStart: 1, colEnd: 7, rowStart: bar.rowEnd }); // new row under the bar
  expect(b2).toMatchObject({ colStart: 7, colEnd: 13, rowStart: b1.rowStart }); // beside it
  expect(social).toMatchObject({ colStart: 13, colEnd: 19, rowStart: b1.rowStart });
  const overlap = (a, c) => a.colStart < c.colEnd && c.colStart < a.colEnd && a.rowStart < c.rowEnd && c.rowStart < a.rowEnd;
  for (let i = 0; i < blocks.length; i += 1) for (let j = i + 1; j < blocks.length; j += 1) expect(overlap(blocks[i].fluid, blocks[j].fluid)).toBe(false);
});

test('P1-3: the text toolbar has a style menu, site colours, highlight and indent — and they save', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await openPicker(page, 2);
  let save = nextSave(page, fixture.slug);
  await (await pickBlock(page, 'Text')).click();
  await save;
  await page.keyboard.press('Escape');
  await selectBlock(page, 'Text');
  const field = block(page, 'Text').locator('[contenteditable="true"]').first();
  await field.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Welcome home');
  await page.keyboard.press('Control+a');
  const tb = page.getByRole('toolbar', { name: 'Inline text formatting' });
  await expect(tb).toBeVisible();
  for (const name of ['Bold', 'Italic', 'Bullet list', 'Numbered list', 'Indent', 'Outdent', 'Align center', 'Link', 'Clear formatting']) {
    await expect(tb.getByRole('button', { name, exact: true })).toHaveCount(1);
  }
  // Text style → Heading 2.
  await tb.getByRole('button', { name: 'Text style' }).click();
  await expect(tb.getByRole('menu', { name: 'Text style' }).getByRole('menuitemradio')).toHaveText(['Heading 1', 'Heading 2', 'Heading 3', 'Heading 4', 'Paragraph']);
  await tb.getByRole('menuitemradio', { name: 'Heading 2' }).click();
  await expect(field.locator('h2')).toHaveText('Welcome home');
  await expect(tb.getByRole('button', { name: 'Text style' })).toContainText('Heading 2');
  // Text colour → Primary (from the site theme).
  await page.keyboard.press('Control+a');
  await tb.getByRole('button', { name: 'Text color' }).click();
  await tb.getByRole('menuitem', { name: 'Primary text color' }).click();
  await expect.poll(() => field.locator('[style*="color"]').count()).toBeGreaterThan(0);
  save = nextSave(page, fixture.slug);
  await page.keyboard.press('Escape');
  await save;
  const html = (await saved())[1].blocks.find((b) => b.type === 'text').content.content;
  expect(html).toMatch(/<h2[\s>]/);
  expect(html).toMatch(/style="[^"]*color:\s*rgb\(/);
});

test('P1-4: link fields list the site\'s pages — inspector, button bubble and text toolbar', async ({ page }) => {
  await openEditor(page, fixture.slug);
  const pages = (sel) => sel.getByRole('listbox', { name: 'Pages on this site' });

  // 1. Inspector "Button link" (Service times block).
  await selectBlock(page, 'Service times');
  const linkField = inspector(page).getByLabel(/^Button link/);
  await linkField.click();
  await expect(pages(inspector(page))).toBeVisible();
  await linkField.fill(fixture.slug.slice(0, 12));
  let save = nextSave(page, fixture.slug);
  await pages(inspector(page)).getByRole('option', { name: new RegExp(`\(/${fixture.slug}\)`) }).click();
  await save;
  expect((await saved())[3].blocks[0].content.buttonLink).toBe(`/${fixture.slug}`);

  // 2. The button's link bubble on the canvas.
  const link = block(page, 'Service times').locator('.site-edit-link').first();
  await link.hover();
  await link.getByRole('button', { name: 'Edit link URL' }).click();
  const bubble = canvas(page).getByRole('dialog', { name: 'Edit link URL' });
  save = nextSave(page, fixture.slug);
  await pages(bubble).getByRole('option', { name: /\(\/\)$/ }).click();
  await save;
  expect((await saved())[3].blocks[0].content.buttonLink).toBe('/');

  // 3. The text toolbar's link.
  await openPicker(page, 2);
  save = nextSave(page, fixture.slug);
  await (await pickBlock(page, 'Text')).click();
  await save;
  await page.keyboard.press('Escape');
  await selectBlock(page, 'Text');
  const field = block(page, 'Text').locator('[contenteditable="true"]').first();
  await field.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Visit us');
  await page.keyboard.press('Control+a');
  const tb = page.getByRole('toolbar', { name: 'Inline text formatting' });
  await tb.getByRole('button', { name: 'Link', exact: true }).click();
  await pages(tb).getByRole('option', { name: /\(\/\)$/ }).click();
  await expect(field.locator('a[href="/"]')).toHaveText('Visit us');
  save = nextSave(page, fixture.slug);
  await page.keyboard.press('Escape');
  await save;
  expect((await saved())[1].blocks.find((b) => b.type === 'text').content.content).toMatch(/<a href="\/">Visit us<\/a>/);
});

test('P1-5: section controls appear on the hovered section and can be used; removing asks first', async ({ page }) => {
  await openEditor(page, fixture.slug);
  const tools = sectionTools(page);
  await page.mouse.move(5, 5);
  await expect(tools).toHaveCount(0);
  // Point at Section 2 → its controls, without selecting it.
  await hoverSection(page, section(page, 2));
  await expect(tools).toHaveAttribute('data-toolbar-for', '1');
  await expect(section(page, 2)).not.toHaveAttribute('aria-current', 'true');
  // It stays while you move onto it, and its buttons work on that section.
  await tools.getByRole('button', { name: 'Duplicate section' }).hover();
  await page.waitForTimeout(500);
  await expect(tools).toBeVisible();
  let save = nextSave(page, fixture.slug);
  await tools.getByRole('button', { name: 'Duplicate section' }).click();
  await save;
  expect((await saved()).map((s) => s.blocks[0]?.type).slice(0, 3)).toEqual(['hero', 'trust-bar', 'trust-bar']);

  // Pointing at a block shows its section's controls (Squarespace): they
  // move from section to section with the pointer.
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await block(page, 'Features').scrollIntoViewIfNeeded();
  const fb = await canvasBoxToWindow(page, block(page, 'Features'));
  await page.mouse.move(fb.x + fb.w / 2, fb.y + fb.h / 2);
  await expect(tools).toHaveCount(1);
  await expect(tools).toHaveAttribute('data-toolbar-for', '3'); // Features: Section 4 after the duplicate

  // Remove asks first: Cancel keeps it, Remove removes it.
  const n = (await saved()).length;
  await selectSection(page, section(page, 3));
  await tools.getByRole('button', { name: 'Remove section' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg).toContainText('Remove Section 3');
  await expect(dlg).toContainText('1 block will be removed too');
  await dlg.getByRole('button', { name: 'Cancel' }).click();
  await expect(section(page, 3)).toHaveCount(1);
  expect((await saved()).length).toBe(n);
  await selectSection(page, section(page, 3));
  await tools.getByRole('button', { name: 'Remove section' }).click();
  save = nextSave(page, fixture.slug);
  await page.getByRole('dialog').getByRole('button', { name: 'Remove section' }).click();
  await save;
  expect((await saved()).length).toBe(n - 1);
});

test('P1-6: a selected block shows eight handles; dragging shows the grid and hides it on drop', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await selectBlock(page, 'Trust bar');
  const s2 = section(page, 2);
  await expect(s2.locator('[data-edge-handle]')).toHaveCount(4); // + 4 corner squares
  // Resize from the right edge: the grid overlay shows while dragging, then goes.
  const h = s2.locator('.fluid-resize-r').first();
  const hb = await canvasBoxToWindow(page, h);
  const grid = s2.locator('[data-fluid-grid] > div.absolute.inset-0.pointer-events-none').first();
  await page.mouse.move(hb.x + hb.w / 2, hb.y + hb.h / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x - 120, hb.y + hb.h / 2, { steps: 6 });
  await expect(grid).toHaveCount(1);
  await page.mouse.up();
  await expect(grid).toHaveCount(0);
});

// ── Squarespace comparison P2 ───────────────────────────────────────────────

test('P2-7: a section colour theme recolours the section and everything in it, in Edit and Preview', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await selectSection(page, section(page, 3));
  await sectionTools(page).getByRole('button', { name: 'Section settings' }).click();
  await inspector(page).getByRole('tablist', { name: 'Section settings' }).getByRole('tab', { name: 'Colors' }).click();
  const themes = inspector(page).getByRole('radiogroup', { name: 'Color theme' });
  await expect(themes.getByRole('radio')).toHaveText(['AaDefault', 'AaLightest', 'AaTint', 'AaAccent', 'AaDark', 'AaDarkest']);
  await expect(themes.getByRole('radio', { name: 'Default theme' })).toHaveAttribute('aria-checked', 'true');
  const save = nextSave(page, fixture.slug);
  await themes.getByRole('radio', { name: 'Dark theme' }).click();
  await save;
  expect((await saved())[2].fluidConfig.theme).toBe('dark');
  const rgb = (s) => s.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
  const light = (s) => rgb(s).reduce((a, b) => a + b, 0) / 3;
  const s3 = section(page, 3);
  await expect.poll(async () => light(await s3.evaluate((el) => getComputedStyle(el).backgroundColor))).toBeLessThan(80);
  // Text inside follows — the heading and the subtitle (a Tailwind colour class).
  expect(light(await s3.locator('h2').first().evaluate((el) => getComputedStyle(el).color))).toBeGreaterThan(200);
  expect(light(await s3.locator('p.text-subtle').first().evaluate((el) => getComputedStyle(el).color))).toBeGreaterThan(150);
  // Same in Preview (the public renderer).
  await page.keyboard.press('Control+p');
  const pv = canvas(page).locator('.site-preview [data-section-theme="dark"]');
  await expect(pv).toHaveCount(1);
  expect(light(await pv.evaluate((el) => getComputedStyle(el).backgroundColor))).toBeLessThan(80);
});

test('P2-8: block effects — corner radius, border, opacity, shadow — save and render', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await selectBlock(page, 'Trust bar');
  await inspector(page).getByRole('tab', { name: 'Design' }).click();
  await openSettingsGroup(page, 'Corners, border and shadow');
  const fx = inspector(page).getByRole('group', { name: 'Effects' });
  const set = async (label, v) => { const s = nextSave(page, fixture.slug); await fx.getByLabel(label).fill(String(v)); await fx.getByLabel(label).press('Enter'); await s; };
  await set('Corner radius (px)', 12);
  await set('Border (px)', 2);
  await set('Opacity (%)', 80);
  const s = nextSave(page, fixture.slug);
  await fx.getByRole('radiogroup', { name: 'Shadow' }).getByRole('radio', { name: 'Medium' }).click();
  await s;
  expect((await saved())[1].blocks[0].style).toMatchObject({ borderRadius: 12, borderWidth: 2, opacity: 80, shadow: 'medium' });
  const el = block(page, 'Trust bar').locator('.site-block').first();
  const cs = await el.evaluate((e) => { const c = getComputedStyle(e); return { r: c.borderTopLeftRadius, w: c.borderTopWidth, st: c.borderTopStyle, o: c.opacity, sh: c.boxShadow }; });
  expect(cs).toMatchObject({ r: '12px', w: '2px', st: 'solid', o: '0.8' });
  expect(cs.sh).not.toBe('none');
});

test('P2-9: block animation — appear and hover presets save, play in Preview, and stay still in Edit', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await selectBlock(page, 'Trust bar');
  await inspector(page).getByRole('tab', { name: 'Design' }).click();
  await openSettingsGroup(page, 'Animation');
  const anim = inspector(page).getByRole('group', { name: 'Animation' });
  let s = nextSave(page, fixture.slug);
  await anim.getByRole('radiogroup', { name: 'On appear' }).getByRole('radio', { name: 'Zoom in' }).click();
  await s;
  s = nextSave(page, fixture.slug);
  await anim.getByRole('radiogroup', { name: 'On hover' }).getByRole('radio', { name: 'Grow' }).click();
  await s;
  expect((await saved())[1].blocks[0].style).toMatchObject({ appear: 'zoom', hover: 'grow' });
  // Edit: visible and untransformed.
  const editEl = block(page, 'Trust bar').locator('.site-block').first();
  expect(await editEl.evaluate((e) => [getComputedStyle(e).opacity, getComputedStyle(e).transform])).toEqual(['1', 'none']);
  // Preview: revealed by the observer (is-visible), then hover grows it.
  await page.keyboard.press('Control+p');
  const pv = canvas(page).locator('.site-preview .site-block.anim-appear-zoom').first();
  await expect(pv).toHaveClass(/is-visible/);
  await expect.poll(() => pv.evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
  await pv.hover();
  await expect.poll(() => pv.evaluate((e) => getComputedStyle(e).transform)).toMatch(/^matrix\(1\.03/);
});

test('P2-10: the block toolbar has Button style / alignment / link and Image link; other blocks don\'t', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await openPicker(page, 2);
  for (const name of ['Button', 'Image']) { const s = nextSave(page, fixture.slug); await (await pickBlock(page, name)).click(); await s; }
  await page.keyboard.press('Escape');
  const c = canvas(page);
  const content = async (type) => (await saved())[1].blocks.find((b) => b.type === type).content;

  await selectBlock(page, 'Trust bar');
  await expect(c.getByRole('button', { name: 'Block link' })).toHaveCount(0);

  await selectBlock(page, 'Button');
  let s = nextSave(page, fixture.slug);
  await c.getByRole('button', { name: 'Button style' }).click();
  await c.getByRole('menuitem', { name: 'Outline' }).click();
  await s;
  s = nextSave(page, fixture.slug);
  await c.getByRole('button', { name: 'Button alignment' }).click();
  await c.getByRole('menuitem', { name: 'Left' }).click();
  await s;
  s = nextSave(page, fixture.slug);
  await c.getByRole('button', { name: 'Block link' }).click();
  await c.getByRole('dialog', { name: 'Block link' }).getByRole('option', { name: /\(\/\)$/ }).click();
  await s;
  expect(await content('button')).toMatchObject({ buttonVariant: 'outline', align: 'left', buttonLink: '/' });

  await selectBlock(page, 'Image');
  await c.getByRole('button', { name: 'Block link' }).click();
  const box = c.getByRole('dialog', { name: 'Block link' });
  await box.getByLabel('Link address').fill('/about');
  s = nextSave(page, fixture.slug);
  await box.getByLabel('Link address').press('Enter');
  await s;
  expect((await content('image')).link).toBe('/about');
  await expect(box).toHaveCount(0);
});

test('P2-11: section height presets (S / M / L / Screen) and vertical alignment sit with Width', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await selectSection(page, section(page, 2));
  await sectionTools(page).getByRole('button', { name: 'Section settings' }).click();
  const height = inspector(page).getByRole('radiogroup', { name: 'Height' });
  await expect(height.getByRole('radio')).toHaveText(['Auto', 'S', 'M', 'L', 'Screen', 'Custom']);
  let s = nextSave(page, fixture.slug);
  await height.getByRole('radio', { name: 'L' }).click();
  await s;
  expect((await saved())[1].fluidConfig).toMatchObject({ height: 'l', fillScreen: false });
  const vh = await page.evaluate(() => window.innerHeight);
  await expect.poll(() => section(page, 2).evaluate((el) => Math.round(parseFloat(getComputedStyle(el).minHeight)))).toBe(Math.round(vh * 0.8));
  s = nextSave(page, fixture.slug);
  await inspector(page).getByRole('radiogroup', { name: 'Vertical alignment' }).getByRole('radio', { name: 'Middle' }).click();
  await s;
  expect((await saved())[1].fluidConfig.verticalAlignment).toBe('center');
  s = nextSave(page, fixture.slug);
  await height.getByRole('radio', { name: 'Auto' }).click();
  await s;
  expect((await saved())[1].fluidConfig.height).toBeUndefined();
});

test('P2-12: the section picker offers colour variants, rendered in the site\'s colours', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await canvas(page).getByRole('button', { name: /^Add Section$/ }).last().click();
  const dialog = page.getByRole('dialog');
  const dark = dialog.getByRole('button', { name: 'Add Welcome · Dark section' });
  await expect(dark).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Add Three features · Tint section' })).toBeVisible();
  // The thumbnail draws the theme (a dark band).
  const bg = await dark.locator('[data-section-theme="dark"]').first().evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg.match(/\d+/g).slice(0, 3).map(Number).reduce((a, b) => a + b, 0) / 3).toBeLessThan(80);
  const save = nextSave(page, fixture.slug);
  await dark.click();
  await save;
  expect((await saved()).at(-1).fluidConfig).toMatchObject({ theme: 'dark', name: 'Welcome' });
});

test('P2-13: Shape, Scrolling text, Newsletter (placeholder), Embed by URL and Search', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await openPicker(page, 2);
  for (const name of ['Shape', 'Scrolling text', 'Newsletter', 'Embed', 'Search']) {
    const s = nextSave(page, fixture.slug);
    await (await pickBlock(page, name)).click();
    await s;
  }
  await page.keyboard.press('Escape');
  const types = (await saved())[1].blocks.map((b) => b.type);
  expect(types).toEqual(expect.arrayContaining(['shape', 'marquee', 'newsletter', 'embed-url', 'search']));
  // Newsletter says it isn't connected (editor only).
  await expect(block(page, 'Newsletter').locator('[data-newsletter-note]')).toContainText('Not connected');
  // Embed by URL: a Spotify link becomes its player.
  await selectBlock(page, 'Embed');
  const s = nextSave(page, fixture.slug);
  await inspector(page).getByLabel(/^Link \(YouTube/).fill('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M');
  await s;
  await expect(block(page, 'Embed').locator('iframe')).toHaveAttribute('src', 'https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M');

  // Preview: the marquee scrolls; the newsletter is honest; search finds published pages.
  await page.keyboard.press('Control+p');
  const pv = canvas(page).locator('.site-preview');
  await expect.poll(() => pv.locator('.rcmi-marquee-track').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('rcmi-marquee');
  const nl = pv.locator('form').filter({ has: page.locator('input[type="email"]') }).first();
  await nl.locator('input[type="email"]').fill('someone@example.com');
  await nl.getByRole('button', { name: 'Sign up' }).click();
  await expect(pv.getByRole('status').filter({ hasText: 'isn’t open yet' })).toBeVisible();
  await pv.getByRole('searchbox', { name: 'Search this site' }).fill('Home');
  await expect(pv.getByRole('link', { name: /Home Page/ })).toBeVisible();
});

test('P2-14: video upload with a thumbnail, YouTube with a click-to-play thumbnail; audio speaker and download', async ({ page }) => {
  const sections = JSON.parse(JSON.stringify(FIXTURE_SECTIONS));
  const f = (r0, r1) => ({ colStart: 1, colEnd: 25, rowStart: r0, rowEnd: r1, zIndex: 0 });
  sections[1].blocks.push(
    { type: 'video', fluid: f(3, 9), content: { title: 'Linked', videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', poster: '/uploads/e2e-poster.png' } },
    { type: 'audio', fluid: f(9, 11), content: { title: 'Sermon', artist: 'Pastor Lee', url: '/uploads/e2e.mp3', allowDownload: true } },
  );
  await api('PUT', `/${fixture.slug}`, { header: {}, footer: {}, sections });
  await openEditor(page, fixture.slug);
  // Upload a video file in the inspector (the upload is answered by the test).
  await selectBlock(page, 'Video');
  const save = nextSave(page, fixture.slug);
  await inspector(page).locator('input[type="file"][accept*="video"]').setInputFiles({ name: 'clip.mp4', mimeType: 'video/mp4', buffer: Buffer.from('00') });
  await save;
  const v = (await saved())[1].blocks.find((b) => b.type === 'video').content;
  expect(v.videoFile).toBe('/uploads/e2e-bg.png'); // the mocked upload's URL
  await expect(block(page, 'Video').locator('video')).toHaveAttribute('poster', '/uploads/e2e-poster.png');
  // Remove the file → the YouTube link with its thumbnail (click to play, in Preview).
  await api('PUT', `/${fixture.slug}`, { header: {}, footer: {}, sections });
  await openEditor(page, fixture.slug);
  await page.keyboard.press('Control+p');
  const pv = canvas(page).locator('.site-preview');
  const play = pv.getByRole('button', { name: 'Play Linked' });
  await expect(play.locator('img')).toHaveAttribute('src', '/uploads/e2e-poster.png');
  await expect(pv.locator('iframe[src*="youtube.com/embed"]')).toHaveCount(0);
  await play.click();
  await expect(pv.locator('iframe[src*="youtube.com/embed/dQw4w9WgXcQ?autoplay=1"]')).toHaveCount(1);
  // Audio: speaker line and a download link.
  const desk = pv.locator('.fluid-grid-desktop'); // the site also renders a (hidden) phone layout
  await expect(desk.getByText('Pastor Lee')).toBeVisible();
  await expect(desk.locator('a[download][href="/uploads/e2e.mp3"]')).toHaveText('Download');
});

// ── Squarespace comparison P3 ───────────────────────────────────────────────

test('P3-17: a dot on Mobile after desktop layout changes, until the phone layout is checked', async ({ page }) => {
  await openEditor(page, fixture.slug);
  const dot = page.locator('[data-unseen-dot]');
  await expect(dot).toHaveCount(0);
  await openPicker(page, 2);
  const s = nextSave(page, fixture.slug);
  await (await pickBlock(page, 'Button')).click();
  await s;
  await page.keyboard.press('Escape');
  await expect(dot).toHaveCount(1);
  await expect(page.getByRole('radio', { name: /^Mobile.*has layout changes you haven't checked/ })).toBeVisible();
  await page.getByRole('radio', { name: /^Mobile/ }).click();
  await expect(dot).toHaveCount(0);
  await page.getByRole('radio', { name: /^Desktop/ }).click();
  await expect(dot).toHaveCount(0);
});

test('P3-19: accordion icon / one-at-a-time / spacing, map styling from an address, section divider shapes', async ({ page }) => {
  const sections = JSON.parse(JSON.stringify(FIXTURE_SECTIONS));
  const f = (r0, r1) => ({ colStart: 1, colEnd: 25, rowStart: r0, rowEnd: r1, zIndex: 0 });
  sections[1].blocks.push(
    { type: 'accordion', fluid: f(3, 8), content: { icon: 'plus', oneAtATime: true, spacing: 'compact', items: [{ question: 'Q one', answer: 'A one' }, { question: 'Q two', answer: 'A two' }] } },
    { type: 'map', fluid: f(8, 13), content: { address: 'Houston, TX', zoom: 12, grayscale: true, directions: true } },
  );
  await api('PUT', `/${fixture.slug}`, { header: {}, footer: {}, sections });
  await openEditor(page, fixture.slug);
  // Divider: set through the inspector.
  await selectSection(page, section(page, 1));
  await sectionTools(page).getByRole('button', { name: 'Section settings' }).click();
  let s = nextSave(page, fixture.slug);
  await inspector(page).getByLabel('Bottom edge').selectOption('wave');
  await s;
  expect((await saved())[0].fluidConfig.divider).toBe('wave');
  const editMask = await section(page, 1).evaluate((el) => [getComputedStyle(el).maskImage || getComputedStyle(el).webkitMaskImage, getComputedStyle(el).marginBottom]);
  expect(editMask[0]).toContain('svg');
  expect(editMask[1]).toBe('0px'); // no tuck-under on the canvas

  await page.keyboard.press('Control+p');
  const pv = canvas(page).locator('.site-preview');
  const waved = pv.locator('[data-section-divider="wave"]');
  expect(await waved.evaluate((el) => getComputedStyle(el).marginBottom)).toBe('-60px');
  const desk = pv.locator('.fluid-grid-desktop');
  // Accordion: plus icon, one answer open at a time.
  await expect(desk.locator('[data-acc-icon="plus"]')).toHaveCount(2);
  const d = desk.locator('details');
  await d.nth(0).locator('summary').click();
  await d.nth(1).locator('summary').click();
  expect(await d.evaluateAll((els) => els.map((e) => e.open))).toEqual([false, true]);
  // Map: built from the address with zoom, black-and-white, directions.
  const map = desk.locator('[data-map-src]');
  await expect(map).toHaveAttribute('src', /google\.com\/maps\?q=Houston%2C%20TX&z=12&t=m&output=embed/);
  expect(await map.evaluate((el) => getComputedStyle(el).filter)).toBe('grayscale(1)');
  await expect(desk.locator('[data-map-directions]')).toHaveAttribute('href', /maps\/dir\/\?api=1&destination=Houston/);
});

test('P3-15/16: quick editor tooltips (top bar and canvas toolbars); empty images show a demo photo in Edit only', async ({ page }) => {
  await openEditor(page, fixture.slug);
  const tip = page.getByRole('tooltip');
  const menu = await openEditorMoreMenu(page);
  const help = menu.getByRole('menuitem', { name: 'Keyboard shortcuts' });
  await help.hover();
  await expect(tip).toHaveText('Keyboard shortcuts (?)');
  await expect(help).not.toHaveAttribute('title', /.+/); // native tooltip held back
  await page.mouse.move(700, 600);
  await expect(tip).toHaveCount(0);
  await expect(help).toHaveAttribute('title', 'Keyboard shortcuts (?)');
  await page.keyboard.press('Escape');
  // A toolbar on the canvas (inside the iframe).
  await selectBlock(page, 'Trust bar');
  await canvas(page).getByRole('button', { name: 'Duplicate block' }).hover();
  await expect(tip).toHaveText('Duplicate');
  await page.keyboard.press('Escape'); // block → its section

  // Empty image: demo photo + "Add image" chip in Edit; nothing on the site.
  await openPicker(page, 2);
  const s = nextSave(page, fixture.slug);
  await (await pickBlock(page, 'Image')).click();
  await s;
  await page.keyboard.press('Escape');
  const demo = block(page, 'Image').locator('[data-demo-image]');
  await expect(demo).toHaveAttribute('role', 'button');
  expect(await demo.evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('data:image/svg+xml');
  await page.keyboard.press('Control+p');
  await expect(canvas(page).locator('.site-preview [data-demo-image]')).toHaveCount(0);
});

test('P3-18: View Layouts — previews arrangements of a section\'s blocks; one click applies; Undo restores', async ({ page }) => {
  const sections = JSON.parse(JSON.stringify(FIXTURE_SECTIONS));
  const f = (c0, c1, r0, r1) => ({ colStart: c0, colEnd: c1, rowStart: r0, rowEnd: r1, zIndex: 0 });
  sections[1].blocks.push(
    { type: 'button', fluid: f(1, 7, 3, 4), content: { buttonText: 'Go', buttonLink: '/' } },
    { type: 'text', fluid: f(1, 25, 4, 6), content: { content: '<p>Hello</p>' } },
  );
  await api('PUT', `/${fixture.slug}`, { header: {}, footer: {}, sections });
  await openEditor(page, fixture.slug);
  const before = (await saved())[1].blocks.map((b) => b.fluid);
  await selectSection(page, section(page, 2));
  await sectionTools(page).getByRole('button', { name: 'Layouts' }).click();
  const dlg = page.getByRole('dialog', { name: /^Layouts for Section 2/ });
  await expect(dlg.getByRole('button', { name: /^Use the ".*" layout$/ })).toHaveCount(6);
  await expect(dlg.locator('svg rect[stroke]')).toHaveCount(18); // 6 previews × 3 blocks
  let s = nextSave(page, fixture.slug);
  await dlg.getByRole('button', { name: 'Use the "Three columns" layout' }).click();
  await s;
  await expect(dlg).toHaveCount(0);
  const after = (await saved())[1].blocks.map((b) => [b.fluid.colStart, b.fluid.colEnd, b.fluid.rowStart]);
  expect(after).toEqual([[1, 9, 1], [9, 17, 1], [17, 25, 1]]);
  await expect(page.getByText('Layout "Three columns" applied', { exact: true })).toBeVisible();
  s = nextSave(page, fixture.slug);
  await page.keyboard.press('Control+z'); // one step: the layout and the blocks re-fitting to it
  await s;
  expect((await saved())[1].blocks.map((b) => b.fluid)).toEqual(before);
});
