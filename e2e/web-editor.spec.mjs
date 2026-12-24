/**
 * Web editor end-to-end tests. Each test starts from the same fixture page
 * (see helpers.mjs); saves are real, so persistence is verified through the
 * API. Run with the dev stack up: `npm run e2e` (see e2e/README.md).
 */
import { test, expect } from '@playwright/test';
import {
  authenticate, createFixturePage, resetFixturePage, deleteFixturePage, getPage, api,
  FIXTURE_SECTIONS, comparable, diffPaths, canvas, sectionTools, openEditor, block, section,
  blockBar, selectBlock, selectSection, hoverSection, inspectorTitle, nextSave, pickBlock,
} from './helpers.mjs';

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
});
test.afterEach(() => {
  expect(pageErrors, 'uncaught errors in the page').toEqual([]);
});

const saved = async () => comparable((await getPage(fixture.slug)).sections);

test('opens straight into editing with the real site renderer', async ({ page }) => {
  await openEditor(page, fixture.slug);
  const c = canvas(page);
  await expect(c.locator('.public-trust-bar')).toHaveCount(1);
  await expect(c.locator('h1').first()).toHaveCSS('font-family', /DM Sans/i);
  await expect(page.getByRole('button', { name: /^save$/i })).toHaveCount(0);
  // No form-field blocks: everything renders as the published design.
  await expect(c.locator('.public-site.site-editor input:not([type=checkbox]), .public-site.site-editor textarea')).toHaveCount(0);
});

test('selecting a block changes nothing; one edit saves exactly one field', async ({ page }) => {
  const puts = [];
  page.on('request', (r) => { if (r.method() === 'PUT' && r.url().endsWith(`/api/web/${fixture.slug}`)) puts.push(r); });
  await openEditor(page, fixture.slug);
  await selectBlock(page, 'Hero');
  await expect.poll(() => inspectorTitle(page)).toMatch(/Hero block/);
  await page.waitForTimeout(2500);
  expect(puts).toHaveLength(0);

  const h1 = block(page, 'Hero').locator('h1[contenteditable="true"]');
  await h1.click();
  await page.keyboard.press('End');
  const save = nextSave(page, fixture.slug);
  await page.keyboard.type(' today'); // includes a space (used to be swallowed)
  await page.keyboard.press('Escape');
  await save;
  const after = await saved();
  expect(diffPaths(comparable(FIXTURE_SECTIONS), after)).toEqual(['0.blocks.0.content.title']);
  expect(after[0].blocks[0].content.title).toContain(' today');
});

test('drag moves a block on the grid; undo/redo restore it', async ({ page }) => {
  await openEditor(page, fixture.slug);
  const hero = await selectBlock(page, 'Hero');
  const before = await hero.boundingBox();
  const handle = canvas(page).locator('.fluid-drag-handle').first();
  const hb = await handle.boundingBox();
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x + 20, hb.y + 100, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await hero.boundingBox()).y)).toBeGreaterThan(Math.round(before.y));
  await page.mouse.click(5, 880);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => Math.round((await hero.boundingBox()).y)).toBe(Math.round(before.y));
  await page.keyboard.press('Control+Shift+Z');
  await expect.poll(async () => Math.round((await hero.boundingBox()).y)).toBeGreaterThan(Math.round(before.y));
});

test('resizing a block snaps to the grid and saves', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await selectBlock(page, 'Trust bar');
  const handle = section(page, 2).locator('.fluid-resize-r').first();
  await handle.scrollIntoViewIfNeeded();
  const hb = await handle.boundingBox();
  const save = nextSave(page, fixture.slug);
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x - 300, hb.y + hb.height / 2, { steps: 10 });
  await page.mouse.up();
  await save;
  const f = (await saved())[1].blocks[0].fluid;
  expect(f.colStart).toBe(1);
  expect(f.colEnd).toBeLessThan(25); // narrower, on whole columns
  expect(Number.isInteger(f.colEnd)).toBe(true);
});

test('Esc walks the selection up: block → section → nothing', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await selectBlock(page, 'Trust bar');
  await expect.poll(() => inspectorTitle(page)).toMatch(/Trust bar block/);
  await page.keyboard.press('Escape');
  await expect.poll(() => inspectorTitle(page)).toMatch(/Section 2/);
  await page.keyboard.press('Escape');
  // Nothing selected: the inspector column stays (so the canvas doesn't zoom)
  // and shows the Page — the top of the hierarchy (UX plan 1.6).
  await expect.poll(() => inspectorTitle(page)).toBe('Page');
});

test('inspector: design and section settings persist', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await selectBlock(page, 'Trust bar');
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await inspector.getByRole('tab', { name: 'Design' }).click();
  const bg = inspector.getByRole('textbox', { name: 'Background', exact: true });
  await bg.fill('#f3e9d2');
  let save = nextSave(page, fixture.slug);
  await bg.press('Enter');
  await save;
  await expect(block(page, 'Trust bar').locator('section').first()).toHaveCSS('background-color', 'rgb(243, 233, 210)');
  expect((await saved())[1].blocks[0].style).toEqual({ backgroundColor: '#f3e9d2' });

  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('Escape'); // → section 2
  await expect.poll(() => inspectorTitle(page)).toMatch(/Section 2/);
  const above = inspector.getByRole('spinbutton').first();
  await above.fill('40');
  save = nextSave(page, fixture.slug);
  await above.press('Enter');
  await save;
  expect((await saved())[1].paddingTop).toBe(40);
});

test('list items: add inline, remove in the inspector; block grows with content', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await selectBlock(page, 'Events');
  const events = block(page, 'Events');
  for (let i = 0; i < 4; i++) await blockBar(page).getByRole('button', { name: 'Add event' }).click();
  await expect(events.locator('.public-event')).toHaveCount(6);
  await expect.poll(async () => (await saved())[4].blocks[0].content.items.length, { timeout: 10000 }).toBe(6);
  const fluid = (await saved())[4].blocks[0].fluid;
  expect(fluid.rowEnd).toBeGreaterThan(7); // grew from rows 1–7
  expect(await events.evaluate((el) => el.scrollHeight <= el.clientHeight + 2)).toBe(true);

  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await expect(inspector.getByRole('tabpanel').locator('li')).toHaveCount(6); // (the breadcrumb is a list too)
  const save = nextSave(page, fixture.slug);
  await inspector.getByRole('button', { name: /^More for / }).last().click();
  await page.getByRole('menuitem', { name: 'Remove event' }).click();
  await save;
  expect((await saved())[4].blocks[0].content.items).toHaveLength(5);
});

test('block picker: search + Enter adds below; drag inserts and pushes blocks down', async ({ page }) => {
  await openEditor(page, fixture.slug);
  const s2 = section(page, 2);
  await s2.scrollIntoViewIfNeeded();
  await selectSection(page, s2);
  await sectionTools(page).getByRole('button', { name: 'Add Block', exact: true }).click();
  const picker = page.getByRole('complementary', { name: 'Add block' });
  await picker.getByRole('searchbox', { name: 'Find a block or a section' }).fill('calendar');
  await expect(picker.getByRole('button', { name: /^Add .* block$/ })).toHaveCount(1);
  let save = nextSave(page, fixture.slug);
  await picker.getByRole('searchbox', { name: 'Find a block or a section' }).press('Enter');
  await save;
  await expect.poll(() => inspectorTitle(page)).toMatch(/Events block/);
  let s = await saved();
  expect(s[1].blocks.map((b) => b.type)).toEqual(['trust-bar', 'events']);
  expect(s[1].blocks[1].fluid.rowStart).toBeGreaterThanOrEqual(s[1].blocks[0].fluid.rowEnd);

  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  const s3 = section(page, 3);
  await s3.scrollIntoViewIfNeeded();
  await selectSection(page, s3);
  await sectionTools(page).getByRole('button', { name: 'Add Block', exact: true }).click();
  const grid = s3.locator(':scope > div.relative').last();
  // Keep the drop row clear of the sticky editor toolbar (selecting the
  // section scrolled it to the centre; opening the panel shrank the canvas).
  await grid.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const gb = await grid.boundingBox();
  save = nextSave(page, fixture.slug);
  await (await pickBlock(page, 'Accordion')).dragTo(grid, { targetPosition: { x: gb.width / 2, y: 20 } });
  await save;
  await page.waitForTimeout(800); // fit-to-content follows as a second save
  s = await saved();
  const dropped = s[2].blocks.find((b) => b.type === 'accordion').fluid;
  const features = s[2].blocks.find((b) => b.type === 'features').fluid;
  expect(dropped.rowStart).toBe(1);
  expect(features.rowStart).toBeGreaterThanOrEqual(dropped.rowEnd);
});

test('section picker inserts a ready-made section from a live thumbnail', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await canvas(page).getByRole('button', { name: /^Add Section$/ }).last().click();
  const dlg = page.getByRole('dialog');
  const thumb = dlg.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Add Upcoming events section' }) });
  expect(await thumb.locator('.public-event').evaluateAll((els) => els.filter((e) => e.getClientRects().length).length)).toBe(3);
  const save = nextSave(page, fixture.slug);
  await dlg.getByRole('button', { name: 'Add Two columns of text section' }).click();
  await save;
  await page.waitForTimeout(800);
  const s = await saved();
  expect(s).toHaveLength(FIXTURE_SECTIONS.length + 1);
  const added = s.at(-1).blocks;
  expect(added.map((b) => [b.fluid.colStart, b.fluid.colEnd])).toEqual([[1, 13], [13, 25]]);
  await expect.poll(() => inspectorTitle(page)).toMatch(/Section 6/);
});

test('text toolbars match the field; links use the inline URL field', async ({ page }) => {
  await openEditor(page, fixture.slug);
  const tb = page.getByRole('toolbar', { name: 'Inline text formatting' });
  // Plain field (trust number): no toolbar, no bold.
  await selectBlock(page, 'Trust bar');
  const num = block(page, 'Trust bar').locator('strong[contenteditable="true"]').first();
  await num.click();
  await expect(tb).toHaveCount(0);
  await page.keyboard.press('Control+b');
  await page.keyboard.type('X');
  expect(await num.innerHTML()).not.toContain('<b>');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.keyboard.press('Escape');

  // Title: inline formatting only; link via the inline field.
  await selectBlock(page, 'Hero');
  const h1 = block(page, 'Hero').locator('h1[contenteditable="true"]');
  await h1.click();
  await expect(tb.getByRole('button', { name: 'Bold' })).toHaveCount(1);
  await expect(tb.getByRole('button', { name: 'Heading', exact: true })).toHaveCount(0);
  await page.keyboard.press('Control+a');
  await tb.getByRole('button', { name: 'Link' }).click();
  const url = tb.getByRole('textbox', { name: 'Link URL' });
  await url.fill('javascript:alert(1)');
  await url.press('Enter');
  await expect(tb.getByRole('alert')).toHaveCount(1);
  await url.fill('/about');
  const save = nextSave(page, fixture.slug);
  await url.press('Enter');
  await page.keyboard.press('Escape');
  await save;
  expect((await saved())[0].blocks[0].content.title).toContain('<a href="/about">');
});

test('send to back keeps layers non-negative and the block editable', async ({ page }) => {
  await openEditor(page, fixture.slug);
  // Add a second block to the hero section so there is something to layer.
  const s1 = section(page, 1);
  await selectSection(page, s1);
  await sectionTools(page).getByRole('button', { name: 'Add Block', exact: true }).click();
  let save = nextSave(page, fixture.slug);
  await (await pickBlock(page, 'Text')).click();
  await save;
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await selectBlock(page, 'Hero');
  save = nextSave(page, fixture.slug);
  await canvas(page).getByRole('button', { name: 'More block actions' }).click();
  await canvas(page).getByRole('menuitem', { name: 'Send to back' }).click();
  await save;
  const zs = (await saved())[0].blocks.map((b) => b.fluid.zIndex);
  expect(zs.every((z) => z >= 0)).toBe(true);
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await selectBlock(page, 'Hero');
  const h1 = block(page, 'Hero').locator('h1[contenteditable="true"]');
  await h1.click();
  await expect(h1).toBeFocused();
});

test('mobile view is a real phone viewport with auto layout, customize and reset', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await page.getByRole('radio', { name: /Mobile/ }).first().click();
  const frame = page.locator('iframe[title="Page canvas"]');
  await expect.poll(() => frame.evaluate((el) => el.contentWindow.innerWidth)).toBe(375);
  // Responsive styles apply inside blocks (features collapse to one column).
  await expect.poll(() => canvas(page).locator('.public-feature-card').first()
    .evaluate((el) => getComputedStyle(el.parentElement).gridTemplateColumns.split(' ').length)).toBe(1);
  const s4 = section(page, 4);
  await s4.scrollIntoViewIfNeeded();
  await selectSection(page, s4);
  await expect(s4.locator('.react-draggable')).toHaveCount(0); // auto layout: no drag overlays
  let save = nextSave(page, fixture.slug);
  await s4.getByRole('button', { name: /Auto layout/ }).click();
  await save;
  expect((await saved())[3].blocks[0].fluidMobile).toMatchObject({ colStart: 1, colEnd: 7 });
  await selectSection(page, s4);
  save = nextSave(page, fixture.slug);
  await s4.getByRole('button', { name: /Reset to auto/ }).click();
  await save;
  expect((await saved())[3].blocks[0].fluidMobile).toBeNull();
});

test('image upload saves the uploaded asset URL (not a temporary blob: URL)', async ({ page }) => {
  // Intercept the upload so no file reaches real asset storage.
  let uploaded = 0;
  await page.route('**/api/web/assets', (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    uploaded += 1;
    return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: 'e2e', url: '/uploads/e2e-upload.png', filename: 'e2e-upload.png' }) });
  });
  await openEditor(page, fixture.slug);
  const s5 = section(page, 5);
  await s5.scrollIntoViewIfNeeded();
  await selectSection(page, s5);
  await sectionTools(page).getByRole('button', { name: 'Add Block', exact: true }).click();
  let save = nextSave(page, fixture.slug);
  await (await pickBlock(page, 'Gallery')).click();
  await save;
  const gallery = block(page, 'Gallery');
  // New galleries start with three empty image tiles.
  await expect(gallery.locator('[data-demo-image]')).toHaveCount(3);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
  save = nextSave(page, fixture.slug);
  await gallery.locator('[data-demo-image]').first().click();
  await page.getByRole('dialog', { name: 'Add image' }).locator('input[type="file"]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: png });
  await save;
  expect(uploaded).toBe(1);
  const images = (await saved())[4].blocks.find((b) => b.type === 'gallery').content.images;
  expect(images[0].url).toBe('/uploads/e2e-upload.png');
});

test('leaving the editor (browser back) waits for unsaved edits to save', async ({ page }) => {
  // Arrive the way users do — an in-app link — so Back stays inside the app.
  await page.goto('/hub-admin/web/pages');
  await page.locator(`a[href="/hub-admin/web/editor/${fixture.slug}"]`).click();
  await canvas(page).locator('.public-site.site-editor').waitFor();
  await selectBlock(page, 'Hero');
  const h1 = block(page, 'Hero').locator('h1[contenteditable="true"]');
  await h1.click();
  await page.keyboard.press('End');
  await page.keyboard.type(' back');
  await page.keyboard.press('Escape');
  await page.goBack(); // immediately, before the autosave delay
  await page.waitForURL('**/hub-admin/web/pages');
  await expect.poll(async () => (await saved())[0].blocks[0].content.title).toContain(' back');
});

test('preview hides the editor; exit saves and returns to Pages', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible();
  // Same frame, public renderer, no editor layers (UX plan 2.3).
  await expect(canvas(page).locator('.public-site.site-preview')).toBeVisible();
  await expect(canvas(page).locator('.site-editor')).toHaveCount(0);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await selectBlock(page, 'Hero');
  const h1 = block(page, 'Hero').locator('h1[contenteditable="true"]');
  await h1.click();
  await page.keyboard.press('End');
  await page.keyboard.type('!');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Exit editor' }).click(); // before autosave fires
  await page.waitForURL('**/hub-admin/web/pages');
  expect((await saved())[0].blocks[0].content.title).toMatch(/!/);
});

test('?preview=1 opens a page in Preview; closing it goes on to editing', async ({ page }) => {
  await authenticate(page.context());
  await page.goto(`/hub-admin/web/editor/${fixture.slug}?preview=1`);
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible();
  await expect(canvas(page).locator('.public-site.site-preview h1').first()).toBeVisible();
  await expect(canvas(page).locator('.site-editor')).toHaveCount(0);
  // Blocks that fade in on scroll do so here too, instead of staying invisible.
  // (Blocks that aren't laid out at this width have no boxes.)
  const onScreen = () => canvas(page).locator('.site-preview').evaluate((site) => {
    const blocks = [...site.querySelectorAll('.public-reveal')].filter((el) => el.getClientRects().length && el.getBoundingClientRect().top < 400);
    return { some: blocks.length > 0, faded: blocks.filter((el) => getComputedStyle(el).opacity !== '1').length };
  });
  await expect.poll(onScreen).toEqual({ some: true, faded: 0 });
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(canvas(page).locator('.site-editor')).toBeVisible();
});

// ── UX polish: chrome states, block cut/paste, style copy/paste ──────────

/** Each "Add Section" gap: index, shown (opacity 1), pill centre (page coords inside the canvas). */
const gapState = (page) => canvas(page).locator('[data-section-gap]').evaluateAll((els) => els.map((el) => {
  const pill = el.firstElementChild;
  const r = pill.getBoundingClientRect();
  return { gap: Number(el.dataset.sectionGap), shown: getComputedStyle(pill).opacity === '1', x: r.left + r.width / 2, y: r.top + r.height / 2 };
}));
const shownGaps = async (page) => (await gapState(page)).filter((g) => g.shown).map((g) => g.gap);
const opacityOf = (loc) => loc.evaluate((el) => getComputedStyle(el).opacity);
const outlineWidth = (loc) => loc.evaluate((el) => getComputedStyle(el).outlineWidth);

test('Add Section: one pill per gap, also with one neighbour selected and the other hovered', async ({ page }) => {
  await openEditor(page, fixture.slug);
  const c = canvas(page);
  // One gap element above the first section and one between each pair; no
  // pills inside sections any more (they used to come in pairs per boundary).
  await expect(c.locator('[data-section-gap]')).toHaveCount(5);
  for (const n of [1, 2, 3, 4, 5]) await expect(section(page, n).getByRole('button', { name: 'Add Section' })).toHaveCount(0);

  const s2 = section(page, 2);
  const s3 = section(page, 3);
  await selectSection(page, s2);
  // Point at section 3.
  await hoverSection(page, s3);
  // Selected s2 → gaps 0 and 1; hovered s3 → gaps 1 and 2. Gap 1 is shared: one pill.
  await expect.poll(() => shownGaps(page)).toEqual([0, 1, 2]);
  const gaps = await gapState(page);
  const boundary = gaps.find((g) => g.gap === 1);
  expect(gaps.filter((g) => g.shown && Math.abs(g.y - boundary.y) < 24)).toHaveLength(1);

  // Moving onto the pill keeps it (no flicker away), and it adds a section there.
  const pill = c.locator('[data-section-gap="1"] button');
  await pill.hover();
  await expect.poll(() => shownGaps(page)).toContain(1);
  await pill.click();
  await expect(page.getByRole('dialog', { name: 'Add a section' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Add a section' })).toHaveCount(0);

  // A selected block owns its section's edges: no pills there, even with
  // the neighbour hovered.
  await selectBlock(page, 'Trust bar');
  await hoverSection(page, s3);
  await expect.poll(() => shownGaps(page)).toEqual([2]);
  // Pointing at a block in section 3 counts as pointing at section 3.
  await block(page, 'Features').scrollIntoViewIfNeeded();
  const fb = await block(page, 'Features').boundingBox();
  await page.mouse.move(fb.x + fb.width / 2, fb.y + fb.height / 2);
  await expect.poll(() => shownGaps(page)).toEqual([2]);
  expect(await saved()).toEqual(comparable(FIXTURE_SECTIONS)); // nothing changed
});

test('sections and blocks: section controls follow the pointer; a block keeps its own chrome', async ({ page }) => {
  // The Squarespace model. Sections: indigo, their controls on the section
  // under the pointer. Blocks: teal, controls on the block.
  await openEditor(page, fixture.slug);
  const c = canvas(page);
  const s2 = section(page, 2);
  const tbBlock = block(page, 'Trust bar');
  await s2.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.mouse.move(5, 5); // off the page
  await expect(c.getByRole('toolbar')).toHaveCount(0); // nothing on the canvas at rest

  // Over the block: a solid teal type tag, a thin outline — and its
  // section's controls, as anywhere in the section.
  const tb = await tbBlock.boundingBox();
  await page.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2);
  const label = c.locator('[data-block-preview]');
  await expect(label).toHaveText(/trust bar/i);
  await expect.poll(() => outlineWidth(tbBlock)).toBe('1px');
  await expect(sectionTools(page)).toHaveAttribute('data-toolbar-for', '1');
  await expect(s2.getByRole('toolbar', { name: 'Section tools' })).toBeVisible();

  // Selected block: solid outline + its own toolbar (name menu, Section, Settings).
  await selectBlock(page, 'Trust bar');
  const bt = c.getByRole('toolbar', { name: 'Block actions' });
  await expect(bt).toBeVisible();
  await expect(bt.getByRole('button', { name: 'More block actions' })).toHaveText(/Trust bar/);
  await expect(label).toHaveCount(0);
  expect(await outlineWidth(tbBlock)).toBe('2px');
  // The section being edited block-by-block hides its own controls.
  await expect(sectionTools(page)).toHaveCount(0);

  // "Section" walks up: the section is selected — indigo outline, its
  // toolbar in the rail (worded), never over the block.
  await bt.getByRole('button', { name: 'Select section' }).click();
  await expect(s2).toHaveAttribute('aria-current', 'true');
  expect(await outlineWidth(s2)).toBe('2px');
  const tools = sectionTools(page);
  await expect(tools).toBeVisible();
  await expect(tools).toContainText('Settings');
  await expect.poll(() => inspectorTitle(page)).toBe('Section 2');
  // Point at another section: its controls move there; Settings selects
  // it and opens its settings, all on one sheet.
  await page.keyboard.press('Escape');
  await hoverSection(page, section(page, 3));
  await expect(tools).toHaveCount(1);
  await expect(tools).toHaveAttribute('data-toolbar-for', '2');
  await tools.getByRole('button', { name: 'Section settings' }).click();
  await expect(section(page, 3)).toHaveAttribute('aria-current', 'true');
  const settings = page.getByRole('complementary', { name: 'Inspector' });
  await expect(settings.getByRole('radiogroup', { name: 'Width' })).toBeVisible();
  await expect(settings.getByRole('tab')).toHaveCount(0);
});

test('cut a block and paste it into another section; undo restores both steps', async ({ page }) => {
  await openEditor(page, fixture.slug);
  await selectBlock(page, 'Trust bar');
  let save = nextSave(page, fixture.slug);
  await page.keyboard.press('Control+x');
  await save;
  expect((await saved())[1].blocks).toHaveLength(0);
  await expect(page.getByText('Block cut', { exact: true })).toBeVisible(); // the delete toast, with Undo (not the sr-only announcement)
  await expect(section(page, 2).getByText('Empty section — add a block to begin')).toBeVisible();

  // Paste goes below the selected block.
  await selectBlock(page, 'Hero');
  save = nextSave(page, fixture.slug);
  await page.keyboard.press('Control+v');
  await save;
  const s1 = (await saved())[0];
  expect(s1.blocks.map((b) => b.type)).toEqual(['hero', 'trust-bar']);
  expect(s1.blocks[1].content).toEqual(FIXTURE_SECTIONS[1].blocks[0].content);
  expect(s1.blocks[1].fluid).toMatchObject({ colStart: 1, colEnd: 25, rowStart: s1.blocks[0].fluid.rowEnd, rowEnd: s1.blocks[0].fluid.rowEnd + 2 });
  await expect.poll(() => inspectorTitle(page)).toMatch(/Trust bar block/); // the pasted block is selected

  // Undo: paste, then cut — back to the fixture.
  save = nextSave(page, fixture.slug);
  await page.keyboard.press('Control+z');
  await save;
  save = nextSave(page, fixture.slug);
  await page.keyboard.press('Control+z');
  await save;
  expect(diffPaths(comparable(FIXTURE_SECTIONS), await saved())).toEqual([]);
});

test('copy a block and paste it into a column-mode section (next free column slot)', async ({ page }) => {
  // Section 3 in 3 columns: features spans all three, a quote sits under it in column 1.
  const sections = JSON.parse(JSON.stringify(FIXTURE_SECTIONS));
  sections[2].fluidConfig = { ...sections[2].fluidConfig, columns: 3 };
  sections[2].blocks.push({ type: 'quote', fluid: { colStart: 1, colEnd: 9, rowStart: 9, rowEnd: 11, zIndex: 0 }, content: { quote: 'Left column.', citation: 'Q' } });
  await api('PUT', `/${fixture.slug}`, { header: {}, footer: {}, sections });
  await openEditor(page, fixture.slug);

  await selectBlock(page, 'Trust bar');
  await page.keyboard.press('Control+c');
  await expect(page.getByText('Trust bar copied — paste with Ctrl+V')).toBeVisible();
  await selectSection(page, section(page, 3));
  const save = nextSave(page, fixture.slug);
  await page.keyboard.press('Control+v');
  await save;
  const after = await saved();
  expect(after[1].blocks).toHaveLength(1); // copy, not cut
  const pasted = after[2].blocks.find((b) => b.type === 'trust-bar');
  // Columns end at rows 11 / 9 / 9 → column 2 is the shortest; one column wide.
  expect(pasted.fluid).toMatchObject({ colStart: 9, colEnd: 17, rowStart: 9, rowEnd: 11 });
  expect(pasted.content).toEqual(FIXTURE_SECTIONS[1].blocks[0].content);
});

test('copy style from one block type, paste it on others (menu and Ctrl+Alt+V; one undo step)', async ({ page }) => {
  const style = { backgroundColor: '#f3e9d2', color: '#203040', paddingTop: 24, textAlign: 'center' };
  const sections = JSON.parse(JSON.stringify(FIXTURE_SECTIONS));
  sections[1].blocks[0].style = style;
  await api('PUT', `/${fixture.slug}`, { header: {}, footer: {}, sections });
  await openEditor(page, fixture.slug);
  const c = canvas(page);

  await selectBlock(page, 'Trust bar');
  await c.getByRole('button', { name: 'More block actions' }).click();
  await expect(c.getByRole('menuitem', { name: /Paste style/ })).toBeDisabled(); // nothing copied yet
  await c.getByRole('menuitem', { name: /Copy style/ }).click();

  await selectBlock(page, 'Events');
  await c.getByRole('button', { name: 'More block actions' }).click();
  let save = nextSave(page, fixture.slug);
  await c.getByRole('menuitem', { name: /Paste style/ }).click();
  await save;
  expect((await saved())[4].blocks[0].style).toEqual(style);
  await expect(block(page, 'Events').locator('.site-block').first()).toHaveCSS('background-color', 'rgb(243, 233, 210)');

  // Keyboard, on a third block type.
  await selectBlock(page, 'Hero');
  save = nextSave(page, fixture.slug);
  await page.keyboard.press('Control+Alt+v');
  await save;
  expect((await saved())[0].blocks[0].style).toEqual(style);
  save = nextSave(page, fixture.slug);
  await page.keyboard.press('Control+z');
  await save;
  expect((await saved())[0].blocks[0].style).toBeNull(); // one undo removes the whole paste
  expect((await saved())[4].blocks[0].style).toEqual(style);

  // Esc with focus on a toolbar menu button: the first closes the menu, the
  // next walks the selection up (a closed menu used to swallow it).
  await selectBlock(page, 'Trust bar');
  await c.getByRole('button', { name: 'More block actions' }).click();
  await page.keyboard.press('Escape');
  await expect(c.getByRole('menu', { name: 'More block actions' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect.poll(() => inspectorTitle(page)).toMatch(/Section 2/);
});
