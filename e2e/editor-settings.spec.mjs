/**
 * The settings panel of the web editor: a choice about looks is a small picture
 * of it, a photo is changed on the photo itself, a list shows what is in it —
 * and all of it does on the page what it says, and is saved.
 * The page and its API are made up (made-up-editor.mjs).
 */
import fs from 'node:fs';
import path from 'node:path';
import { BLOCK_SETTINGS } from '../client/src/pages/web/editor/blockSettingsData.js';
import { BLOCK_TYPES, createBlock } from '../client/src/pages/web/editor/editorUtils.js';
import { test, expect, at, sec, text, PICNIC, canvas, secEl, outline, settings, openSettings, undo, open, saved, mockApi, SLUG } from './made-up-editor.mjs';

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
  await openSettings(page);
  await outline(page).locator('[role="treeitem"][aria-level="2"]').first().click();
  const panel = settings(page);
  await panel.getByRole('tab').first().waitFor();
  if (tabName) await tab(panel, tabName);
  return { state, panel };
}
async function openSection(page, config) {
  const state = await open(page, { sections: [sec('s1', [make('text')], config), sec('s2', [])] });
  await openSettings(page);
  await outline(page).locator('[data-section-row="0"]').click({ position: { x: 90, y: 16 } });
  await choice(settings(page), 'Width').waitFor();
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
  const { state } = await openSection(page);
  await secEl(page, 0).getByRole('button', { name: 'Edit background' }).click();
  const box = page.getByRole('dialog', { name: 'Background of Section 1' });
  expect((await swatches(box)).map((s) => s.plain)).toEqual([true]);
  // Picked, then back to the default.
  const color = box.getByRole('textbox', { name: 'Your own color' });
  await color.fill('#7a1f3d');
  await color.press('Enter');
  await saved(state, (s) => s[0].backgroundColor).toBe('#7a1f3d');
  expect((await swatches(box))[0].color).toBe('rgb(122, 31, 61)');
  await box.getByRole('button', { name: 'Clear Your own color' }).click();
  await saved(state, (s) => s[0].backgroundColor || 'none').toBe('none');
});

// ── The heading's font ─────────────────────────────────────────────────────
test('fonts: the site’s own, by name and in their own letters', async ({ page }) => {
  const { state, panel } = await openBlock(page, make('text', { content: '<h2>Welcome</h2><p>A few words</p>' }), 'Design');
  await group(panel, 'Heading');
  const font = choice(panel, 'Font');
  const heading = onPage(page).locator('h2');
  const first = (family) => family.split(',')[0].replace(/["']/g, '').trim();
  const shown = () => heading.evaluate((el) => getComputedStyle(el).fontFamily).then(first);
  // Each choice has the name of the font it is drawn in, and no two are the same.
  const tiles = await font.getByRole('radio').evaluateAll((els) => els.map((el) => {
    const sample = [...el.querySelectorAll('span')].find((n) => n.textContent === 'Aa');
    return { name: el.getAttribute('aria-label') || el.textContent.replace('Aa', '').trim(), drawn: getComputedStyle(sample).fontFamily.split(',')[0].replace(/["']/g, '').trim() };
  }));
  expect(tiles.length).toBeGreaterThan(1);
  expect(tiles.map((t) => t.name)).toEqual(tiles.map((t) => t.drawn));
  expect(new Set(tiles.map((t) => t.name)).size).toBe(tiles.length);
  // The one in use is marked, also while nobody picked one.
  await expect(font.getByRole('radio', { checked: true })).toHaveAccessibleName(await shown());
  const other = tiles.find((t) => t.name !== tiles[0].name);
  await font.getByRole('radio', { name: other.name }).click();
  await expect.poll(shown).toBe(other.name);
  await saved(state, (s) => ['heading', 'body', 'serif'].includes(s[0].blocks[0].style.headingFont)).toBe(true); // which one of the site's, so it follows Styles
  await panel.getByRole('button', { name: 'Reset Font' }).click();
  await expect.poll(shown).toBe(tiles[0].name);
  await saved(state, (s) => s[0].blocks[0].style?.headingFont || 'none').toBe('none');
});

// ── Sizes ──────────────────────────────────────────────────────────────────
const fontSize = (loc) => loc.evaluate((n) => Math.round(parseFloat(getComputedStyle(n).fontSize)));
const typeIn = async (panel, name, value) => { const field = panel.getByRole('spinbutton', { name: `${name} (px)`, exact: true }); await field.fill(String(value)); await field.press('Enter'); };

test('a button: how big it is, how big its words are, and as wide as its block', async ({ page }) => {
  const { state, panel } = await openBlock(page, make('button', { buttonText: 'What to expect', buttonLink: '/visit' }), 'Design');
  const button = onPage(page).locator('.public-slider-button');
  const size = async () => [await button.evaluate((n) => n.offsetHeight), await fontSize(button)];
  const words = panel.getByRole('slider', { name: 'Button text size' });
  // Nothing chosen: what is in use is marked.
  await expect(choice(panel, 'Button size').getByRole('radio', { checked: true })).toHaveAccessibleName('Medium');
  expect(await size()).toEqual([45, 12]);
  await expect(words).toHaveValue('12');
  // A bigger button brings bigger words, and bigger words of your own a bigger button.
  await pick(panel, 'Button size', 'Large');
  await expect.poll(size).toEqual([56, 15]);
  await expect(words).toHaveValue('15');
  await typeIn(panel, 'Button text size', 40);
  await expect.poll(async () => (await size())[1]).toBe(40);
  expect((await size())[0]).toBeGreaterThan(70);
  await pick(panel, 'Alignment', 'Full width');
  await expect.poll(() => button.evaluate((n) => n.parentElement.clientWidth - parseFloat(getComputedStyle(n.parentElement).paddingLeft) * 2 - n.offsetWidth)).toBeCloseTo(0, 0);
  await content(state, (c) => [c.buttonSize, c.buttonTextSize, c.align]).toEqual(['large', 40, 'full']);
  // And back to what it was.
  await panel.getByRole('button', { name: 'Reset Button text size' }).click();
  await pick(panel, 'Button size', 'Medium');
  await expect.poll(size).toEqual([45, 12]);
  await content(state, (c) => [c.buttonSize || '', c.buttonTextSize || '']).toEqual(['', '']);
});

test('a text: the size of its heading and of its words, each on what it is now', async ({ page }) => {
  const { state, panel } = await openBlock(page, make('text', { content: '<h2>Welcome</h2><p>A few words</p>' }), 'Design');
  const [heading, words] = ['h2', 'p'].map((tag) => onPage(page).locator(tag));
  const sizes = panel.getByRole('group', { name: 'Sizes' });
  await expect(sizes.getByRole('slider', { name: 'Heading size' })).toHaveValue(String(await fontSize(heading)));
  await expect(sizes.getByRole('slider', { name: 'Text size' })).toHaveValue(String(await fontSize(words)));
  // While the slider is pulled the page follows; saved once it is let go.
  const before = await fontSize(heading);
  await sizes.getByRole('slider', { name: 'Text size' }).evaluate((n) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(n, 27); n.dispatchEvent(new Event('input', { bubbles: true })); });
  await expect.poll(() => fontSize(words)).toBe(27);
  await sizes.getByRole('slider', { name: 'Text size' }).dispatchEvent('change');
  await saved(state, (s) => s[0].blocks[0].style.textFontSize).toBe(27);
  expect(await fontSize(heading)).toBe(before);
  await typeIn(panel, 'Heading size', 60);
  await expect.poll(() => fontSize(heading)).toBe(60);
  await saved(state, (s) => s[0].blocks[0].style.headingFontSize).toBe(60);
  expect(await fontSize(words)).toBe(27);
});

test('sizes are offered for what a block has: a text without a heading', async ({ page }) => {
  const { panel } = await openBlock(page, make('text', { content: '<p>Only words</p>' }), 'Design');
  await expect(panel.getByRole('slider', { name: 'Text size' })).toBeVisible();
  await expect(panel.getByRole('slider', { name: 'Heading size' })).toHaveCount(0);
  await expect(panel.getByRole('button', { name: /^Heading font/ })).toHaveCount(0);
});
test('sizes are offered for what a block has: cards with links, and one with a button', async ({ page }) => {
  const card = { title: 'One', text: 'Words', buttonText: 'Read', url: '/x' };
  const { panel } = await openBlock(page, make('feature-cards', { items: [{ ...card, ctaStyle: 'link' }, { ...card, title: 'Two', ctaStyle: 'button' }] }), 'Design');
  await expect(panel.getByRole('slider', { name: 'Heading size' })).toBeVisible();
  await group(panel, 'Buttons');
  await pick(panel, 'Button size', 'Large');
  await expect.poll(() => onPage(page).locator('.rcmi-fc-cta--button').evaluate((n) => n.offsetHeight)).toBe(56);
  await tab(panel, 'Content');
  await panel.getByRole('button', { name: 'More for Two' }).click();
  await page.getByRole('menuitem', { name: 'Remove card' }).click();
  await tab(panel, 'Design');
  await expect(panel.getByRole('button', { name: /^Buttons/ })).toHaveCount(0); // a link is no button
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
  await expect(panel.getByRole('slider', { name: 'Height' })).toHaveValue('75');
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

test('Parallax: a place for each photo, and how much they move, shown on them', async ({ page }) => {
  const { state, panel } = await openBlock(page, make('parallax-hero', { bgImageUrl: PICNIC }), 'Content');
  const place = (name) => panel.getByRole('group', { name: 'Photos' }).getByRole('listitem').filter({ has: page.getByRole('button', { name: new RegExp(`^${name}`) }) });
  await expect(place('Background').locator('img')).toHaveAttribute('src', PICNIC);
  await expect(place('Background')).not.toContainText('Add');
  await expect(place('Middle')).toContainText('Add');
  await place('Front').getByRole('button').click();
  await place('Front').getByRole('button', { name: /Library/ }).click();
  await place('Front').getByRole('button', { name: 'Use picnic.svg' }).click();
  await content(state, (c) => c.fgImageUrl).toBe(PICNIC);
  await expect(onPage(page).locator('.rcmi-ph-layer--fg img')).toHaveAttribute('src', PICNIC);
  await expect(place('Front').locator('img').first()).toHaveAttribute('src', PICNIC);

  // How far each one goes, in % of the block, whatever its size.
  const goes = (c) => ['bg', 'mid', 'fg'].map((photo) => Math.round((c[`${photo}Speed`] * (c[`${photo}Scale`] - 100)) / 2));
  await tab(panel, 'Design');
  await expect(choice(panel, 'Movement').getByRole('radio', { name: 'A lot' })).toBeChecked();
  await expect(choice(panel, 'Movement').locator('.moves-tile').first()).toHaveCSS('background-image', new RegExp(PICNIC)); // its own photos
  await panel.screenshot({ path: path.join(SHOTS, 'parallax.png') });
  await pick(panel, 'Movement', 'A little');
  await content(state, goes).toEqual([8, 3, -3]);
  await panel.getByRole('button', { name: 'Fine-tune: Movement' }).click();
  const far = panel.getByRole('spinbutton', { name: 'Background (%)' });
  await expect(far).toHaveValue('8');
  await far.fill('15');
  await far.press('Enter');
  await content(state, goes).toEqual([15, 3, -3]);
  await expect(choice(panel, 'Movement').getByRole('radio', { name: 'A lot' })).toBeChecked();
  await pick(panel, 'The photos move with', 'The mouse');
  await content(state, (c) => c.parallaxMode).toBe('mouse');
  // Still: nothing to choose about how it moves.
  await pick(panel, 'Movement', 'Still');
  await content(state, goes).toEqual([0, 0, 0]);
  await expect(choice(panel, 'The photos move with')).toHaveCount(0);
  await expect(panel.getByRole('button', { name: 'Fine-tune: Movement' })).toHaveCount(0);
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

// ── Hover cards with a link ────────────────────────────────────────────────
test('hover cards with a link: visitors see the title, and nothing lies over the button', async ({ page }) => {
  const EFFECTS = ['lily', 'sadie', 'layla', 'oscar', 'ruby', 'honey', 'zoe', 'apollo'];
  const card = { text: 'Gather each week for music and teaching.', imageUrl: PICNIC, url: '/groups' };
  const items = [{ ...card, title: 'Groups for everyone in all of our neighborhoods', eyebrow: 'Ministry' }, { ...card, title: 'Serve the City with all your neighbors', eyebrow: 'Ministry', buttonText: 'Join us', ctaStyle: 'button' }];
  await mockApi(page, { sections: EFFECTS.map((effect) => sec(effect, [{ id: effect, type: 'feature-cards', content: { cardType: 'hover', effect, columns: 4, imageRatio: '16-9', items }, fluid: at(1, 25, 1, 4) }])) });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/${SLUG}`);
  const boxes = (el) => el.evaluate((f) => {
    const box = (q) => { const e = f.querySelector(q); const r = e?.getBoundingClientRect(); return r && { top: r.top, bottom: r.bottom }; };
    const f0 = f.getBoundingClientRect();
    return { card: { top: f0.top, bottom: f0.bottom }, title: box('.rcmi-fc-title'), text: box('.rcmi-fc-text'), textShows: getComputedStyle(f.querySelector('.rcmi-fc-text')).opacity !== '0', button: box('.rcmi-fc-cta'), clips: getComputedStyle(f.querySelector('.rcmi-fc-link') || f.querySelector('.rcmi-fc-cap')).overflow };
  });
  const apart = (a, b) => a.bottom <= b.top + 1 || b.bottom <= a.top + 1;
  for (const effect of EFFECTS) {
    const cards = page.locator(`.rcmi-fc--effect-${effect}:visible`);
    await cards.first().scrollIntoViewIfNeeded();
    await page.mouse.move(2, 2);
    const linked = await boxes(cards.first());
    expect(linked.clips, `${effect}: the link hides nothing`).toBe('visible');
    if (effect !== 'zoe') expect(linked.title.top >= linked.card.top && linked.title.bottom <= linked.card.bottom + 1, `${effect}: title on the card`).toBe(true);
    const inside = async () => { const b = await boxes(cards.nth(1)); return apart(b.title, b.button) && (!b.textShows || apart(b.text, b.button)) && b.button.top >= b.card.top && b.button.bottom <= b.card.bottom; };
    await expect.poll(inside, { message: `${effect}, at rest` }).toBe(true);
    await cards.nth(1).hover();
    await expect.poll(inside, { message: `${effect}, pointed at` }).toBe(true);
    const [a, b] = [await cards.first().boundingBox(), await cards.nth(1).boundingBox()];
    expect(Math.abs(a.height - b.height), `${effect}: as tall as each other`).toBeLessThan(2);
    expect(Math.abs(a.width - b.width), `${effect}: as wide as each other`).toBeLessThan(2);
  }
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
  // Its title has the letters of the cards on the page: the site's heading font.
  const fontOf = (el) => el.evaluate((n) => { n.closest('.public-site').style.setProperty('--font-heading', 'Georgia'); return getComputedStyle(n).fontFamily; });
  expect(await fontOf(onPage(page).locator('.rcmi-fc-title').first())).toBe('Georgia');
  expect(await fontOf(zoe.locator('.rcmi-fc-title'))).toBe('Georgia');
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

test('cards over a photo: the text has a color of its own; the accent is named after what it colors, or is not there', async ({ page }) => {
  const items = ['Worship', 'Groups', 'Serve'].map((title) => ({ title, eyebrow: 'Weekly', text: 'A few words', imageUrl: PICNIC }));
  const { state, panel } = await openBlock(page, make('feature-cards', { cardType: 'hover', effect: 'sadie', items }), 'Design');
  const colors = panel.getByRole('group', { name: 'Card colors' });
  const names = () => colors.locator('button[aria-label^="Pick "]').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label').replace(/^Pick | color$/g, '')));
  const colorOf = (what) => onPage(page).locator(`.rcmi-fc-${what}`).first().evaluate((n) => getComputedStyle(n).color);
  const header = panel.getByRole('button', { name: /^Card colors/ });
  if (await header.getAttribute('aria-expanded') === 'false') await header.click();
  const LOOKS = 'How the text appears (point at one)';
  await expect.poll(names).toEqual(['Text', 'Over the photo']);
  await colors.getByRole('textbox', { name: 'Text' }).fill('#ffe08a');
  await page.keyboard.press('Enter');
  await expect.poll(async () => [await colorOf('title'), await colorOf('eyebrow'), await colorOf('text')]).toEqual(Array(3).fill('rgb(255, 224, 138)'));
  await content(state, (c) => [c.overText, c.accentColor || '']).toEqual(['#ffe08a', '']);
  for (const [look, offered] of [['Layla', ['Text', 'Lines', 'Over the photo']], ['Oscar', ['Text', 'Frame', 'Over the photo']], ['Lily', ['Text', 'Over the photo']], ['Zoe', ['Bar', 'Text', 'Over the photo']]]) {
    await pick(panel, LOOKS, look);
    await expect.poll(names, look).toEqual(offered);
  }
});

test('cards with their words over the photo: the title can be read before a card is pointed at, also without a photo', async ({ page }) => {
  const LOOKS = ['lily', 'sadie', 'layla', 'oscar', 'ruby', 'honey', 'zoe', 'apollo'];
  await mockApi(page, { sections: [sec('s1', LOOKS.map((effect, i) => {
    const [col, row] = [(i % 4) * 6 + 1, Math.floor(i / 4) * 5 + 1];
    return { id: effect, type: 'feature-cards', content: { cardType: 'hover', effect, columns: 1, items: [{ title: 'Groups' }] }, fluid: at(col, col + 6, row, row + 5) };
  }))] });
  await page.goto(`/${SLUG}`);
  const titles = page.locator('.fluid-grid-desktop .rcmi-fc-title');
  await expect(titles).toHaveCount(LOOKS.length);
  const contrast = await titles.evaluateAll((els) => els.map((el) => {
    const light = (color) => {
      const [r, g, b] = color.match(/[\d.]+/g).slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    let behind = el;
    while (!/^rgb\(/.test(getComputedStyle(behind).backgroundColor)) behind = behind.parentElement;
    const [a, b] = [getComputedStyle(el).color, getComputedStyle(behind).backgroundColor].map(light).sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  }));
  LOOKS.forEach((look, i) => expect.soft(contrast[i], look).toBeGreaterThan(4.5));
});

/** The published page and its cards while pointed at, as pictures; and where its cards are on them. */
async function cardPictures(context, sections) {
  const page = await context.newPage();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockApi(page, { sections });
  await page.goto(`/${SLUG}`);
  const cards = page.locator('.fluid-grid-desktop .rcmi-fc');
  await cards.last().waitFor();
  await page.waitForLoadState('networkidle');
  const rest = await page.screenshot({ fullPage: true });
  const devtools = await page.context().newCDPSession(page);
  await devtools.send('DOM.enable');
  await devtools.send('CSS.enable');
  const { root } = await devtools.send('DOM.getDocument', { depth: 0 });
  const { nodeIds } = await devtools.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: '.fluid-grid-desktop .rcmi-fc' });
  for (const nodeId of nodeIds) await devtools.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] });
  const pointed = await page.screenshot({ fullPage: true });
  const places = await cards.evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return [r.left + scrollX, r.top + scrollY, r.width, r.height].map(Math.round); }));
  await page.close();
  return { pictures: [rest, pointed].map((png) => png.toString('base64')), places };
}
/**
 * How many spots of each place changed color between two sets of pictures. A spot is
 * 4 × 4 dots: on a busy computer the same letter is drawn a hair further to the side.
 */
const spotsChanged = (page, before, after, places) => page.evaluate(async ([a, b, boxes]) => {
  const read = async (png) => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d', { willReadFrequently: true });
    c.drawImage(img, 0, 0);
    return c;
  };
  const [first, second] = await Promise.all([a, b].map((set) => Promise.all(set.map(read))));
  return boxes.map((box) => first.reduce((sum, picture, n) => {
    const [p, q] = [picture, second[n]].map((c) => c.getImageData(...box).data);
    const [, , wide, high] = box;
    let spots = 0;
    for (let y = 0; y + 4 <= high; y += 4) {
      for (let x = 0; x + 4 <= wide; x += 4) {
        const change = [0, 0, 0];
        for (let i = 0; i < 16; i += 1) {
          const dot = ((y + (i >> 2)) * wide + x + (i % 4)) * 4;
          for (const c of [0, 1, 2]) change[c] += (p[dot + c] - q[dot + c]) / 16;
        }
        if (Math.max(...change.map(Math.abs)) > 30) spots += 1;
      }
    }
    return sum + spots;
  }, 0));
}, [before, after, places]);

for (const one of [false, true]) {
  test(`cards: every color offered for ${one ? 'one card' : 'all of them'} shows somewhere, and none that shows is missing`, async ({ page }) => {
    test.slow();
    const KINDS = [
      ...['image-top', 'overlay', 'horizontal', 'text'].map((layout) => ({ cardType: 'content', layout })),
      { cardType: 'icon' }, { cardType: 'icon', iconStyle: 'plain' }, { cardType: 'number' },
      ...['lily', 'sadie', 'layla', 'oscar', 'ruby', 'honey', 'zoe', 'apollo'].map((effect) => ({ cardType: 'hover', effect })),
    ];
    const bare = { imageUrl: PICNIC, icon: 'heart', title: 'Groups' };
    const full = { ...bare, eyebrow: 'Ministry', text: 'Gather each week', url: '/groups', buttonText: 'Join us' };
    const blocks = KINDS.flatMap((kind) => [full, { ...full, ctaStyle: 'button', eyebrow: '' }, bare].map((card) => ({ ...kind, columns: 1, items: [card] })));
    const fields = BLOCK_SETTINGS['feature-cards'];
    const colors = (one ? fields.find((f) => f.key === 'items').itemFields : fields).filter((f) => f.type === 'color');
    const all = [...new Set(fields.filter((f) => f.type === 'color').map((f) => f.key))];

    // Six next to each other, and room enough that none reaches into the row below.
    const pageWith = (key) => [sec('s1', blocks.map((c, i) => {
      const picked = key && { [key]: '#00c853' };
      const [col, row] = [(i % 6) * 4 + 1, Math.floor(i / 6) * 5 + 1];
      return { id: `c${i}`, type: 'feature-cards', content: one ? { ...c, items: [{ ...c.items[0], ...picked }] } : { ...c, ...picked }, fluid: at(col, col + 4, row, row + 5) };
    }))];
    const [plain, ...colored] = await Promise.all([undefined, ...all].map((key) => cardPictures(page.context(), pageWith(key))));
    expect(plain.places).toHaveLength(blocks.length);
    const shows = blocks.map(() => []);
    for (const [n, { pictures }] of colored.entries()) {
      (await spotsChanged(page, plain.pictures, pictures, plain.places)).forEach((spots, i) => { if (spots > 3) shows[i].push(all[n]); });
    }
    blocks.forEach((c, i) => {
      const offered = colors.filter((f) => f.showWhen(one ? c.items[0] : c, c)).map((f) => f.key);
      const what = [c.effect || c.layout || c.cardType, c.iconStyle, ['with all its words', 'with a button', 'with a title only'][i % 3]].filter(Boolean).join(', ');
      expect.soft(offered.sort(), what).toEqual(shows[i].sort());
    });
  });
}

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

// ── Where a block is ───────────────────────────────────────────────────────
const columnsOf = (s) => { const f = s[0].blocks[0].fluid; return [f.colStart, f.colEnd]; };
const grip = (panel, name) => panel.getByRole('slider', { name, exact: true });
/** Pulls something in the picture of the section by a part of the section's width. `held`: what happens before letting go. */
async function pull(page, panel, name, part, held) {
  const wide = await grip(panel, 'Place across the section').evaluate((el) => el.parentElement.getBoundingClientRect().width);
  const b = await grip(panel, name).boundingBox();
  const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + wide * part, y, { steps: 6 });
  await held?.();
  await page.mouse.up();
}

test('position: pull the block in a picture of the section, or press a usual place', async ({ page }) => {
  const { state, panel } = await openBlock(page, make('text'), 'Position');
  const usual = choice(panel, 'Across the section');
  await expect(usual.getByRole('radio', { checked: true })).toHaveAccessibleName('Left');
  for (const [where, columns] of [['Center', [5, 21]], ['Right', [9, 25]], ['Full width', [1, 25]]]) {
    await usual.getByRole('radio', { name: where }).click();
    await saved(state, columnsOf).toEqual(columns);
    await expect(usual.getByRole('radio', { checked: true })).toHaveAccessibleName(where);
  }
  // While it is pulled, the page shows where it will be. It is saved when you let go.
  const landing = secEl(page, 0).locator('[data-landing-spot]');
  const sent = state.saves.length;
  await pull(page, panel, 'Right side', -0.5, async () => {
    await expect(panel.getByText('50% wide')).toBeVisible();
    const [spot, room] = [await landing.boundingBox(), await secEl(page, 0).locator('[data-fluid-grid]').boundingBox()];
    expect(Math.abs(spot.width / room.width - 0.5)).toBeLessThan(0.02);
    await page.screenshot({ path: path.join(SHOTS, 'position.png') });
    expect(state.saves.length).toBe(sent);
  });
  await saved(state, columnsOf).toEqual([1, 13]);
  await expect(landing).toHaveCount(0);
  await expect(usual.getByRole('radio', { checked: true })).toHaveAccessibleName('Left');
  await pull(page, panel, 'Place across the section', 0.25);
  await saved(state, columnsOf).toEqual([7, 19]);
  await undo(page).click(); // one step
  await saved(state, columnsOf).toEqual([1, 13]);
  // Esc before letting go: as it was, and the block is still the one in the settings.
  await pull(page, panel, 'Place across the section', 0.5, () => page.keyboard.press('Escape'));
  await expect(landing).toHaveCount(0);
  await expect(grip(panel, 'Left side')).toHaveAttribute('aria-valuetext', 'At 0%');
  await expect(panel.getByRole('tab', { name: 'Position' })).toHaveAttribute('aria-selected', 'true');
  // With the keyboard: one column at a time, never out of the section.
  const at_ = (name, key) => grip(panel, name).press(key);
  await at_('Place across the section', 'ArrowRight');
  await saved(state, columnsOf).toEqual([2, 14]);
  await at_('Right side', 'End');
  await saved(state, columnsOf).toEqual([2, 25]);
  await at_('Left side', 'ArrowRight');
  await saved(state, columnsOf).toEqual([3, 25]);
  await at_('Place across the section', 'End');
  await saved(state, columnsOf).toEqual([3, 25]); // it stands at the right already
  // Up and down, by a row.
  await panel.getByRole('button', { name: 'Move down' }).click();
  await saved(state, (s) => s[0].blocks[0].fluid.rowStart).toBe(2);
  await panel.getByRole('button', { name: 'Move up' }).click();
  await saved(state, (s) => s[0].blocks[0].fluid.rowStart).toBe(1);
  await expect(panel.getByRole('button', { name: 'Move up' })).toBeDisabled();
});

test('position: a very narrow block can still be held in the middle and at each side', async ({ page }) => {
  const { state, panel } = await openBlock(page, { ...make('text'), fluid: at(12, 13, 1, 4) }, 'Position');
  const places = await panel.getByRole('slider').evaluateAll((els) => els.map((el) => {
    const r = el.getBoundingClientRect();
    return el.ownerDocument.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('[role="slider"]')?.getAttribute('aria-label');
  }));
  expect(places).toEqual(['Place across the section', 'Left side', 'Right side']);
  await pull(page, panel, 'Right side', 0.25);
  await saved(state, columnsOf).toEqual([12, 19]);
  await pull(page, panel, 'Left side', -0.25);
  await saved(state, columnsOf).toEqual([6, 19]);
});

test('position in a section with columns: a block takes whole columns', async ({ page }) => {
  const { state, panel } = await openBlock(page, make('text'), 'Position', { fluidConfig: { columns: 3 } });
  const usual = choice(panel, 'Across the section');
  await expect(grip(panel, 'Right side')).toHaveAttribute('aria-valuetext', 'At 67%');
  for (const [where, columns] of [['Full width', [1, 25]], ['Left', [1, 9]], ['Center', [9, 17]], ['Right', [17, 25]]]) {
    await usual.getByRole('radio', { name: where }).click();
    await saved(state, columnsOf).toEqual(columns);
  }
  await pull(page, panel, 'Left side', -0.3); // nearly a third: one column
  await saved(state, columnsOf).toEqual([9, 25]);
  await grip(panel, 'Place across the section').press('ArrowLeft');
  await saved(state, columnsOf).toEqual([1, 17]);
  await expect(secEl(page, 0).locator('[data-block-id="x"]')).toBeVisible();
});

test('position in a section with one column: nothing to place, and the way to its columns', async ({ page }) => {
  const { panel } = await openBlock(page, make('text'), 'Position', { fluidConfig: { columns: 1 } });
  await expect(panel.getByRole('slider')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Change its columns' }).click();
  await expect(choice(panel, 'Columns').getByRole('radio', { checked: true })).toHaveAccessibleName('1');
});

// ── Every block ────────────────────────────────────────────────────────────
const TYPES = BLOCK_TYPES.filter((b) => b.id !== 'nav').map((b) => b.id);
for (const part of [0, 1]) {
  const types = TYPES.filter((_, i) => i % 2 === part);
  test(`every block’s settings fit the panel, and each control has a name (${part + 1} of 2)`, async ({ page }) => {
    await open(page, { sections: types.map((type, i) => sec(`s${i}`, [{ ...createBlock(type, { fluid: at(1, 25, 1, 5) }), id: `b${i}` }])) });
    await openSettings(page);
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
