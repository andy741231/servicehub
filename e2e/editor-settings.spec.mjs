/**
 * The settings panel of the web editor: a choice about looks is a small picture
 * of it, a photo is changed on the photo itself, a list shows what is in it —
 * and all of it does on the page what it says, and is saved.
 * The page and its API are made up (made-up-editor.mjs).
 */
import fs from 'node:fs';
import path from 'node:path';
import { BLOCK_TYPES, createBlock } from '../client/src/pages/web/editor/editorUtils.js';
import { test, expect, at, sec, text, PICNIC, canvas, secEl, outline, settings, undo, open, saved } from './made-up-editor.mjs';

const SHOTS = path.resolve('scratch/editor-review-9');
fs.mkdirSync(SHOTS, { recursive: true });

const make = (type, content = {}) => { const b = createBlock(type, { fluid: at(1, 17, 1, 5) }); return { ...b, id: 'x', content: { ...b.content, ...content } }; };
const onPage = (page) => canvas(page).locator('[data-block-id="x"]');
const choice = (panel, name) => panel.getByRole('radiogroup', { name, exact: true });
const pick = (panel, name, option) => choice(panel, name).getByRole('radio', { name: option, exact: true }).click();
const group = (panel, name) => panel.getByRole('button', { name: new RegExp(`^${name}`) }).click();
const tab = (panel, name) => panel.getByRole('tab', { name, exact: true }).click();
/** What was saved last of the block. */
const content = (state, look) => saved(state, (sections) => look(sections[0].blocks[0].content));

/** The settings of one block on the made-up page. */
async function openBlock(page, block, tabName, config) {
  const state = await open(page, { sections: [sec('s1', [block], config), sec('s2', [text('last', '<p>Last copy</p>', at(1, 13, 1, 4))])] });
  await outline(page).locator('[role="treeitem"][aria-level="2"]').first().click();
  await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
  const panel = settings(page);
  await panel.getByRole('tab').first().waitFor();
  if (tabName) await tab(panel, tabName);
  return { state, panel };
}
async function openSection(page, config) {
  const state = await open(page, { sections: [sec('s1', [make('text')], config), sec('s2', [])] });
  await outline(page).locator('[data-section-row="0"]').click({ position: { x: 90, y: 16 } });
  await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
  await settings(page).getByRole('tab').first().waitFor();
  return { state, panel: settings(page) };
}

// ── Colors ─────────────────────────────────────────────────────────────────
/** Every swatch in the panel: its color, and whether anything is drawn on it. */
const swatches = (panel) => panel.locator('button[aria-label^="Pick "]').evaluateAll((els) => els.map((el) => {
  const all = [el, ...el.querySelectorAll('*')].map((n) => getComputedStyle(n));
  return { name: el.getAttribute('aria-label'), plain: all.every((s) => s.backgroundImage === 'none'), color: all[1].backgroundColor };
}));
for (const [type, tabs] of [['text', []], ['button', ['Area behind the button']], ['feature-cards', ['Card colors']], ['table', ['Table colors']]]) {
  test(`a color nobody picked is a plain swatch, not a pattern: ${type}`, async ({ page }) => {
    const { panel } = await openBlock(page, make(type), 'Design');
    for (const name of tabs) await group(panel, name);
    const found = await swatches(panel);
    expect(found.length).toBeGreaterThan(1);
    expect(found.filter((s) => !s.plain || /rgba\(.*, 0\)|transparent/.test(s.color))).toEqual([]);
  });
}
test('a color nobody picked is a plain swatch, not a pattern: the section', async ({ page }) => {
  const { state, panel } = await openSection(page);
  await tab(panel, 'Background');
  expect((await swatches(panel)).map((s) => s.plain)).toEqual([true]);
  // Picked, then back to the default.
  const box = panel.getByRole('textbox', { name: 'Color', exact: true });
  await box.fill('#7a1f3d');
  await box.press('Enter');
  await saved(state, (s) => s[0].backgroundColor).toBe('#7a1f3d');
  expect((await swatches(panel))[0].color).toBe('rgb(122, 31, 61)');
  await panel.getByRole('button', { name: 'Clear Color' }).click();
  await saved(state, (s) => s[0].backgroundColor || 'none').toBe('none');
});

// ── A photo ────────────────────────────────────────────────────────────────
test('a photo: click on it what must stay in view, with the keyboard too', async ({ page }) => {
  const { state, panel } = await openBlock(page, make('image', { url: PICNIC, alt: 'Lunch in the park' }), 'Content');
  const photo = panel.getByRole('slider', { name: 'What must stay in view' });
  await expect.poll(async () => { const b = await photo.boundingBox(); return Math.round((b.width / b.height) * 100) / 100; }).toBeCloseTo(600 / 340, 1); // all of it, in its own shape
  const b = await photo.boundingBox();
  await page.mouse.click(b.x + b.width * 0.75, b.y + b.height * 0.25);
  const where = () => onPage(page).locator('img').evaluate((el) => getComputedStyle(el).objectPosition.split(' ').map(parseFloat));
  await expect.poll(async () => { const [x, y] = await where(); return Math.abs(x - 75) <= 1 && Math.abs(y - 25) <= 1; }).toBe(true);
  const [x, y] = await where();
  await photo.press('ArrowLeft');
  await photo.press('Shift+ArrowDown');
  await content(state, (c) => c.focus).toBe(`${x - 1}% ${y + 10}%`);
  await page.screenshot({ path: path.join(SHOTS, 'image.png') });
  // Nothing is cut off a photo that shows whole, so there is nothing to choose.
  await tab(panel, 'Design');
  await pick(panel, 'Fit', 'Show all of it');
  await tab(panel, 'Content');
  await expect(photo).toHaveCount(0);
  await expect(panel.getByRole('group', { name: 'Image', exact: true }).locator('img')).toBeVisible();
});

test('a photo: remove it, take it back, give another address', async ({ page }) => {
  const { state, panel } = await openBlock(page, make('image', { url: PICNIC }), 'Content');
  await panel.getByRole('button', { name: 'Remove image' }).click();
  await expect(panel.getByRole('button', { name: 'Upload image' })).toBeVisible();
  await content(state, (c) => c.url || 'none').toBe('none');
  await undo(page).click();
  await expect(panel.getByRole('button', { name: 'Change image' })).toBeVisible();
  const address = panel.getByRole('textbox', { name: 'Image URL' });
  await expect(address).toHaveValue(PICNIC);
  await address.fill('/uploads/made-up-lake.svg');
  await address.press('Enter');
  await content(state, (c) => c.url).toBe('/uploads/made-up-lake.svg');
  // An address that leads nowhere says so, instead of an empty frame.
  await address.fill('/nothing-here.png');
  await address.press('Enter');
  await expect(panel.getByText('No picture at this address.')).toBeVisible();
});

// ── A slideshow ────────────────────────────────────────────────────────────
const SLIDES = [{ image: PICNIC, title: 'Welcome' }, { image: PICNIC, title: 'Join us' }, { image: '', title: 'Serve' }];

test('slideshow: its shape, and darkening shown on its own photo', async ({ page }) => {
  const { state, panel } = await openBlock(page, make('carousel', { slides: SLIDES }), 'Design');
  await expect(choice(panel, 'Shape').getByRole('radio', { name: 'Wide' })).toBeChecked();
  await pick(panel, 'Shape', 'Screen');
  await expect(panel.getByRole('slider', { name: 'Part of the screen' })).toHaveValue('75');
  await content(state, (c) => c.heightMode).toBe('vh');
  await pick(panel, 'Shape', 'Tall');
  await content(state, (c) => [c.heightMode, c.aspect]).toEqual(['aspect', 'tall']);

  // It gets darker towards the bottom, on the page as in the picture.
  const shade = onPage(page).locator('[style*="gradient"]').first();
  await expect(choice(panel, 'Darken the photos').getByRole('radio', { name: 'None' })).toBeChecked();
  await pick(panel, 'Darken the photos', 'Bottom');
  await expect(shade).toHaveCSS('background-image', 'linear-gradient(rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.65) 100%)');
  const strength = panel.getByRole('spinbutton', { name: 'How dark (%)' });
  await strength.fill('40');
  await strength.press('Enter');
  await expect(shade).toHaveCSS('background-image', 'linear-gradient(rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.4) 100%)');
  await panel.screenshot({ path: path.join(SHOTS, 'slideshow.png') });
  await pick(panel, 'Darken the photos', 'Left');
  await expect(shade).toHaveCSS('background-image', 'linear-gradient(90deg, rgba(0, 0, 0, 0.4) 0%, rgba(0, 0, 0, 0) 100%)');
  await panel.getByRole('button', { name: 'Fine-tune' }).click();
  await pick(panel, 'Spreads', 'From the middle');
  await expect(shade).toHaveCSS('background-image', /^radial-gradient\(circle/);
  await expect(choice(panel, 'Darken the photos').getByRole('radio', { checked: true })).toHaveCount(0); // none of the four
  await pick(panel, 'Darken the photos', 'None');
  await expect(shade).toHaveCount(0);
  await content(state, (c) => c.globalScrim).toBe(false);
});

test('a list shows its photos; items open, move, go and come', async ({ page }) => {
  const { state, panel } = await openBlock(page, make('carousel', { slides: SLIDES }), 'Content');
  const rows = panel.getByRole('group', { name: 'Slides' }).locator('[data-drag-row]');
  const titles = (c) => c.slides.map((s) => s.title);
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0).locator('img')).toHaveAttribute('src', PICNIC);
  await expect(rows.nth(2).locator('img')).toHaveCount(0); // no photo yet

  // By its grip, over the lower half of the last one.
  const last = await rows.nth(2).boundingBox();
  await rows.nth(0).getByTitle('Drag to another place').dragTo(rows.nth(2), { targetPosition: { x: 60, y: last.height - 6 } });
  await expect(rows).toContainText(['Join us', 'Serve', 'Welcome']);
  await content(state, titles).toEqual(['Join us', 'Serve', 'Welcome']);
  await undo(page).click();
  await expect(rows).toContainText(['Welcome', 'Join us', 'Serve']);

  // One is open at a time, and stays open when it moves.
  const open1 = panel.getByRole('button', { name: 'Join us', exact: true });
  await panel.getByRole('button', { name: 'Welcome', exact: true }).click();
  await open1.click();
  await expect(panel.getByRole('button', { name: 'Welcome', exact: true })).toHaveAttribute('aria-expanded', 'false');
  await panel.getByRole('button', { name: 'More for Join us' }).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter'); // the first one it can do: Move up
  await expect(rows).toContainText(['Join us', 'Welcome', 'Serve']);
  await expect(open1).toHaveAttribute('aria-expanded', 'true');
  await pick(panel, 'Text alignment', 'Left');
  await content(state, (c) => c.slides[0].contentAlign).toBe('left');
  await panel.screenshot({ path: path.join(SHOTS, 'slides.png') });

  await panel.getByRole('button', { name: 'More for Serve' }).click();
  await page.getByRole('menuitem', { name: 'Remove slide' }).click();
  await panel.getByRole('button', { name: 'Add a slide' }).click();
  await expect(panel.getByRole('button', { name: 'New slide', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await content(state, titles).toEqual(['Join us', 'Welcome', 'New slide']);
});

// ── Cards ──────────────────────────────────────────────────────────────────
test('cards: what is on them and where the photo is, as pictures', async ({ page }) => {
  const items = ['Worship', 'Groups', 'Serve'].map((title) => ({ title, text: 'A few words', imageUrl: PICNIC }));
  const { state, panel } = await openBlock(page, make('feature-cards', { items }), 'Design');
  const now = (c) => [c.cardType, c.layout];
  await expect(choice(panel, 'Card with').getByRole('radio', { name: 'Photo' })).toBeChecked();
  await expect(choice(panel, 'Photo').getByRole('radio', { name: 'On top' })).toBeChecked();
  await pick(panel, 'Photo', 'Behind');
  await content(state, now).toEqual(['content', 'overlay']);
  await pick(panel, 'Photo', 'Reveal');
  await pick(panel, 'How the text appears (point at one)', 'Zoe');
  await expect(onPage(page).locator('.rcmi-fc--effect-zoe')).toHaveCount(3);
  // Each tile plays its effect: Zoe's text has a strip of its own.
  const zoe = choice(panel, 'How the text appears (point at one)').getByRole('radio', { name: 'Zoe' }).locator('figcaption');
  const lift = () => zoe.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m42);
  await tab(panel, 'Design'); // the pointer off the tile
  await expect.poll(lift).toBeGreaterThan(0);
  const before = await lift();
  await zoe.locator('..').hover();
  await expect.poll(lift).not.toBe(before);
  await panel.screenshot({ path: path.join(SHOTS, 'cards.png') });

  await pick(panel, 'Card with', 'Text only');
  await expect(choice(panel, 'Photo')).toHaveCount(0);
  await content(state, now).toEqual(['content', 'text']);
  await pick(panel, 'Card with', 'Icon');
  await expect(onPage(page).locator('.rcmi-fc-grid--icon-circle')).toHaveCount(1);
  await group(panel, 'Icons');
  await pick(panel, 'Behind the icon', 'Square');
  await expect(onPage(page).locator('.rcmi-fc-grid--icon-square')).toHaveCount(1);
  await tab(panel, 'Content');
  await panel.getByRole('button', { name: 'Groups', exact: true }).click();
  await expect(panel.getByText('Photo', { exact: true })).toHaveCount(0); // an icon card asks for an icon
  await panel.getByRole('textbox', { name: 'Search Icon' }).fill('heart');
  await panel.getByRole('option', { name: 'Heart', exact: true }).click();
  await content(state, (c) => c.items.map((i) => i.icon || '')).toEqual(['', 'heart', '']);
});

// ── Social links ───────────────────────────────────────────────────────────
test('social links: the network is a sign to pick; links can be added again', async ({ page }) => {
  const { state, panel } = await openBlock(page, make('social', { links: [{ network: 'facebook', url: 'https://facebook.com/made-up' }] }), 'Content');
  const links = (c) => c.links.map((l) => `${l.network} ${l.url}`);
  await panel.getByRole('button', { name: 'Link 1 goes to: Facebook' }).click();
  await page.getByRole('menuitem', { name: 'Instagram' }).click();
  await content(state, links).toEqual(['instagram https://facebook.com/made-up']);
  await panel.getByRole('button', { name: 'Add a link' }).click();
  await panel.getByRole('button', { name: 'Link 2 goes to: Website' }).click();
  await page.getByRole('menuitem', { name: 'Email' }).click();
  await panel.getByRole('textbox', { name: 'Address of Email' }).fill('hello@example.test');
  await content(state, links).toEqual(['instagram https://facebook.com/made-up', 'email hello@example.test']);
  await panel.getByRole('button', { name: 'More for Instagram' }).click();
  await page.getByRole('menuitem', { name: 'Remove link' }).click();
  await content(state, links).toEqual(['email hello@example.test']);
});

// ── A section ──────────────────────────────────────────────────────────────
test('section: its bottom edge as pictures, the space around it on a picture of it', async ({ page }) => {
  const { state, panel } = await openSection(page);
  await expect(choice(panel, 'Bottom edge').getByRole('radio', { name: 'Straight' })).toBeChecked();
  await pick(panel, 'Bottom edge', 'Wave');
  await expect(panel.getByRole('slider', { name: 'Edge height' })).toHaveValue('60');
  await saved(state, (s) => s[0].fluidConfig.divider).toBe('wave');
  const above = panel.getByRole('spinbutton', { name: 'Space above (px)' });
  await above.fill('120');
  await above.press('Enter');
  const left = panel.getByRole('spinbutton', { name: 'Space on the left (px)' });
  await left.fill('24');
  await left.press('Enter');
  await saved(state, (s) => [s[0].paddingTop, s[0].paddingRight, s[0].paddingBottom, s[0].paddingLeft]).toEqual([120, 0, 48, 24]);
  // The fields stand where the space is.
  const place = async (name) => { const b = await panel.getByRole('spinbutton', { name }).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const [t, r, b, l] = await Promise.all(['Space above (px)', 'Space on the right (px)', 'Space below (px)', 'Space on the left (px)'].map(place));
  expect(t[1]).toBeLessThan(l[1]);
  expect(b[1]).toBeGreaterThan(l[1]);
  expect(l[0]).toBeLessThan(t[0]);
  expect(r[0]).toBeGreaterThan(t[0]);
  await panel.screenshot({ path: path.join(SHOTS, 'section.png') });
  await pick(panel, 'Bottom edge', 'Straight');
  await saved(state, (s) => s[0].fluidConfig.divider || 'none').toBe('none');
});

test('in a section with columns, a block’s column and width are numbers to pick', async ({ page }) => {
  const { state, panel } = await openBlock(page, make('text'), 'Position', { fluidConfig: { columns: 3 } });
  const columns = (s) => { const f = s[0].blocks[0].fluid; return [f.colStart, f.colEnd]; };
  await pick(panel, 'Columns wide', '1');
  await saved(state, columns).toEqual([1, 9]);
  await pick(panel, 'Column', '3');
  await saved(state, columns).toEqual([17, 25]);
  await expect(choice(panel, 'Columns wide')).toHaveCount(0); // nothing to the right of the last one
  await expect(secEl(page, 0).locator('[data-block-id="x"]')).toBeVisible();
});

// ── Every block ────────────────────────────────────────────────────────────
const TYPES = BLOCK_TYPES.filter((b) => !b.chromeOnly).map((b) => b.id);
for (const part of [0, 1]) {
  const types = TYPES.filter((_, i) => i % 2 === part);
  test(`every block’s settings fit the panel, and each control has a name (${part + 1} of 2)`, async ({ page }) => {
    await open(page, { sections: types.map((type, i) => sec(`s${i}`, [{ ...createBlock(type, { fluid: at(1, 25, 1, 5) }), id: `b${i}` }])) });
    await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
    const panel = settings(page);
    const faults = [];
    for (const [i, type] of types.entries()) {
      await outline(page).locator('[role="treeitem"][aria-level="2"]').nth(i).click();
      for (const t of await panel.getByRole('tab').all()) {
        await t.click();
        faults.push(...await panel.evaluate(async (el, where) => {
          // With everything open: the first item of a list, and all the groups.
          const drawn = () => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); });
          await drawn();
          el.querySelector('[data-drag-row] button[aria-expanded="false"]:not([aria-haspopup])')?.click();
          await drawn();
          el.querySelectorAll('[role="group"] > button[aria-expanded="false"]').forEach((b) => b.click());
          await drawn();
          const out = [];
          const room = el.getBoundingClientRect();
          if (el.scrollWidth > el.clientWidth + 1) out.push(`${where}: wider than the panel`);
          for (const n of el.querySelectorAll('button, input:not([type="hidden"]):not([type="file"]), select, textarea, [role="slider"]')) {
            const r = n.getBoundingClientRect();
            if (!r.width) continue;
            const name = n.getAttribute('aria-label') || n.closest('label')?.textContent || (n.id && el.querySelector(`label[for="${n.id}"]`)?.textContent) || n.textContent || n.title;
            if (!name?.trim()) out.push(`${where}: no name for ${n.outerHTML.slice(0, 120)}`);
            if (r.left < room.left - 1 || r.right > room.right + 1) out.push(`${where}: ${name} sticks out`);
          }
          // The names under the pictures are all there.
          for (const n of el.querySelectorAll('[role="radio"]')) if (n.scrollWidth > n.clientWidth + 1) out.push(`${where}: ${n.textContent} is cut off`);
          return out;
        }, `${type}, ${await t.textContent()}`));
      }
    }
    expect(faults).toEqual([]);
  });
}
