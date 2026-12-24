/**
 * What starts with a button on the page is done on the page: a section's
 * background and layouts, the photo or video of a block, the next section. The
 * settings at the side have the rest, and don't have these as well.
 * The page and its API are made up (made-up-editor.mjs).
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  test, expect, PICNIC, CHOIR, at, sec, text, canvas, secEl, blocksIn, outline, settings, openSettings, sectionList, undo, open, saved, press, placeOf, focused, addToBlock,
} from './made-up-editor.mjs';

const SHOTS = path.resolve('scratch/editor-review-10');
fs.mkdirSync(SHOTS, { recursive: true });

// Scrollbars take room, as in an ordinary browser on Windows: Playwright hides them.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });
test.describe.configure({ timeout: 45_000 });

const LAKE = '/uploads/made-up-lake.svg';
const editBackground = (page, i) => secEl(page, i).getByRole('button', { name: 'Edit background' });
const background = (page) => page.getByRole('dialog', { name: /^Background of Section \d/ });
const layouts = (page) => page.getByRole('dialog', { name: /^Layouts for Section \d/ });
const bar = (page) => canvas(page).getByRole('toolbar', { name: 'Block actions' });
const cfgOf = (s, i) => s[i].fluidConfig;
/** The middle of a section, clear of its blocks and of its controls. */
const over = (page, i) => secEl(page, i).hover({ position: { x: 600, y: 160 } });
async function openBackground(page, i) {
  await over(page, i);
  await editBackground(page, i).click();
  await expect(background(page)).toBeVisible();
  return background(page);
}
const shownPhoto = (page, i) => secEl(page, i).evaluate((el) => getComputedStyle(el).backgroundImage);
/** What has the keyboard: in the window, or on the page in it. */
const keyboardOn = (page) => page.evaluate(() => {
  let el = document.activeElement;
  if (el.contentDocument) el = el.contentDocument.activeElement;
  return el.getAttribute('aria-label') || el.textContent.trim();
});
const addSection = async (page, name) => {
  await outline(page).getByRole('button', { name: '+ Section' }).click();
  await sectionList(page).getByRole('button', { name: `Add ${name} section`, exact: true }).click();
};
/** Buttons on the canvas that lie over each other, by name. */
const overlaps = (page) => canvas(page).locator('.public-site').first().evaluate((site) => {
  const cards = [...site.ownerDocument.querySelectorAll('.site-editor-ui')].map((el) => ({ el, r: el.getBoundingClientRect() }))
    .filter(({ el, r }) => r.width && getComputedStyle(el).visibility !== 'hidden');
  const name = (el) => el.textContent.trim().slice(0, 30) || el.getAttribute('aria-label');
  const out = [];
  cards.forEach((a, i) => cards.slice(i + 1).forEach((b) => {
    if (a.el.contains(b.el) || b.el.contains(a.el)) return;
    const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
    const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (x > 0.5 && y > 0.5) out.push(`${name(a.el)} / ${name(b.el)}`);
  }));
  return out;
});

// ── A section's background ─────────────────────────────────────────────────
test('background: a photo is added, darkened, changed and removed on the page', async ({ page }) => {
  const state = await open(page);
  const box = await openBackground(page, 0);
  await box.getByRole('button', { name: 'Add photo' }).click();
  await page.getByRole('dialog', { name: 'Add photo' }).getByRole('button', { name: 'Use picnic.svg' }).click();
  await saved(state, (s) => cfgOf(s, 0).backgroundImage).toBe(PICNIC);
  await expect.poll(() => shownPhoto(page, 0)).toContain(PICNIC);
  await expect(box.getByRole('group', { name: 'Photo' }).locator('img')).toHaveAttribute('src', PICNIC);
  await expect.poll(() => focused(page)).toBe('Change photo'); // the button in its place

  const dark = box.getByRole('slider', { name: 'How dark' });
  await dark.fill('30');
  await saved(state, (s) => cfgOf(s, 0).backgroundOverlay).toBe(30);
  await expect.poll(() => shownPhoto(page, 0)).toContain('rgba(0, 0, 0, 0.3)');

  // Another one, at an address that leads nowhere: it says so.
  await box.getByRole('button', { name: 'Change photo' }).click();
  const ask = page.getByRole('dialog', { name: 'Change photo' });
  await ask.getByRole('textbox', { name: 'Image URL' }).fill('/nothing-here.png');
  await page.keyboard.press('Enter');
  await saved(state, (s) => cfgOf(s, 0).backgroundImage).toBe('/nothing-here.png');
  await expect(box.getByText('Nothing at this address')).toBeVisible();

  await box.getByRole('button', { name: 'Remove photo' }).click();
  await saved(state, (s) => cfgOf(s, 0).backgroundImage || 'none').toBe('none');
  await expect(box.getByRole('button', { name: 'Add photo' })).toBeFocused();
  await expect(dark).toHaveCount(0); // nothing left to darken
  await undo(page).click();
  await saved(state, (s) => cfgOf(s, 0).backgroundImage).toBe('/nothing-here.png');
});

test('background: "Add photo" turns into "Edit background", in the same corner', async ({ page }) => {
  const state = await open(page);
  await addSection(page, 'Photo behind');
  const hero = secEl(page, 3);
  const add = hero.getByRole('button', { name: 'Add photo' });
  await expect(add).toBeVisible();
  await expect(editBackground(page, 3)).toHaveCount(0); // one or the other
  const corner = async (el) => { const [b, s] = [await el.boundingBox(), await hero.boundingBox()]; return [Math.round(b.x - s.x), Math.round(s.y + s.height - b.y - b.height)]; };
  const was = await corner(add);
  await add.click();
  await page.getByRole('dialog', { name: 'Add photo' }).getByRole('button', { name: 'Use picnic.svg' }).click();
  await saved(state, (s) => cfgOf(s, 3).backgroundImage).toBe(PICNIC);
  await expect(add).toHaveCount(0);
  await expect(editBackground(page, 3)).toBeVisible();
  expect(await corner(editBackground(page, 3))).toEqual(was);

  // It has the keyboard: Enter opens the window, and Esc comes back to it.
  await expect.poll(() => keyboardOn(page)).toBe('Edit background');
  await page.keyboard.press('Enter');
  await expect(background(page)).toBeVisible();
  await expect.poll(() => focused(page)).toBe('Change photo');
  await page.keyboard.press('Escape');
  await expect(background(page)).toHaveCount(0);
  await expect.poll(() => keyboardOn(page)).toBe('Edit background');

  // Without a photo it stays, so there is always a way to have one.
  await over(page, 3);
  await editBackground(page, 3).click();
  await background(page).getByRole('button', { name: 'Remove photo' }).click();
  await saved(state, (s) => cfgOf(s, 3).backgroundImage || 'none').toBe('none');
  await page.keyboard.press('Escape');
  await expect(editBackground(page, 3)).toBeVisible();
  await expect(add).toHaveCount(0);
});

test('background: a video, how dark it is, and the photo for while it loads', async ({ page }) => {
  const state = await open(page);
  const box = await openBackground(page, 0);
  await expect(box.getByRole('button', { name: /^Add / })).toHaveText(['Add photo', 'Add video']);
  await box.getByRole('button', { name: 'Add video' }).click();
  const ask = page.getByRole('dialog', { name: 'Add video' });
  await expect(ask.getByRole('button', { name: 'Use picnic.svg' })).toHaveCount(0); // videos only
  await ask.getByRole('button', { name: 'Use choir.mp4' }).click();
  await saved(state, (s) => cfgOf(s, 0).backgroundVideo).toBe(CHOIR);
  await expect(secEl(page, 0).locator('video')).toHaveAttribute('src', new RegExp(`${CHOIR}$`));
  await expect(box.getByText('Add a photo too')).toBeVisible();
  const shade = secEl(page, 0).locator('[data-video-shade]');
  await box.getByRole('slider', { name: 'How dark' }).fill('60');
  await expect(shade).toHaveCSS('background-color', 'rgba(0, 0, 0, 0.6)');
  await saved(state, (s) => cfgOf(s, 0).backgroundOverlay).toBe(60);
  await box.getByRole('button', { name: 'Add photo' }).click();
  await page.getByRole('dialog', { name: 'Add photo' }).getByRole('button', { name: 'Use picnic.svg' }).click();
  await expect(box.getByText('The photo shows while it loads')).toBeVisible();
  await saved(state, (s) => [cfgOf(s, 0).backgroundImage, cfgOf(s, 0).backgroundVideo]).toEqual([PICNIC, CHOIR]);
  await box.getByRole('button', { name: 'Remove video' }).click();
  await expect(secEl(page, 0).locator('video')).toHaveCount(0);
  await saved(state, (s) => [cfgOf(s, 0).backgroundImage, cfgOf(s, 0).backgroundVideo || 'none']).toEqual([PICNIC, 'none']);
});

test('background: the site’s colors, or one of your own; the one in use is marked', async ({ page }) => {
  const state = await open(page);
  const box = await openBackground(page, 0);
  const now = () => secEl(page, 0).evaluate((el) => getComputedStyle(el).backgroundColor);
  const colors = box.getByRole('radiogroup', { name: 'Colors' });
  await expect(colors.getByRole('radio', { checked: true })).toHaveAccessibleName('Default');
  const plain = await now();
  await colors.getByRole('radio', { name: 'Dark', exact: true }).click();
  await saved(state, (s) => cfgOf(s, 0).theme).toBe('dark');
  expect(await now()).not.toBe(plain);
  const theme = await now();

  expect(theme).not.toBe(plain);

  // Your own instead: it is the one marked then, and the text on it can be read.
  const own = box.getByRole('textbox', { name: 'Your own color' });
  const inUse = box.locator('[data-in-use]');
  await expect(inUse).toHaveCount(0);
  await own.fill('#7a1f3d');
  await own.press('Enter');
  await saved(state, (s) => [s[0].backgroundColor, cfgOf(s, 0).theme]).toEqual(['#7a1f3d', 'dark']);
  await expect.poll(now).toBe('rgb(122, 31, 61)');
  await expect(inUse).toHaveCount(1);
  await expect(colors.getByRole('radio', { checked: true })).toHaveCount(0);
  await own.fill('#eadfc9');
  await own.press('Enter');
  await saved(state, (s) => [s[0].backgroundColor, cfgOf(s, 0).theme || 'none']).toEqual(['#eadfc9', 'none']);
  // A theme brings its own background, in one step.
  await colors.getByRole('radio', { name: 'Accent', exact: true }).click();
  await saved(state, (s) => [s[0].backgroundColor || 'none', cfgOf(s, 0).theme]).toEqual(['none', 'accent']);
  await expect(inUse).toHaveCount(0);
  await undo(page).click(); // the window stays: trying things out goes on
  await saved(state, (s) => [s[0].backgroundColor, cfgOf(s, 0).theme || 'none']).toEqual(['#eadfc9', 'none']);
  await box.getByRole('button', { name: 'Clear Your own color' }).click();
  await expect.poll(now).toBe(plain);
  await expect(colors.getByRole('radio', { checked: true })).toHaveAccessibleName('Default');
});

test('background: on a photo there is light or dark text to choose, shown on the photo', async ({ page }) => {
  const photo = { backgroundImage: PICNIC, backgroundOverlay: 45 };
  const hero = { id: 'hero', type: 'intro', content: { title: 'Welcome', content: 'Come in' }, style: { backgroundColor: 'transparent' }, fluid: at(1, 25, 1, 5) };
  const state = await open(page, { sections: [sec('s1', [hero], { fluidConfig: { ...photo, theme: 'darkest' } }), sec('s2', [text('b', '<p>Second</p>', at(1, 13, 1, 4))])] });
  const box = await openBackground(page, 0);
  const choice = box.getByRole('radiogroup', { name: 'Text on the photo' });
  await expect(choice.getByRole('radio')).toHaveCount(2);
  await expect(choice.getByRole('radio', { checked: true })).toHaveAccessibleName('Light text');
  // The color behind the photo doesn't show, so it isn't offered.
  await expect(box.getByRole('radiogroup', { name: 'Colors' })).toHaveCount(0);
  await expect(box.getByRole('textbox', { name: 'Your own color' })).toHaveCount(0);
  // What is marked stays as it is when it is pressed again.
  await choice.getByRole('radio', { name: 'Light text' }).click();
  await choice.getByRole('radio', { name: 'Dark text' }).click();
  await saved(state, (s) => cfgOf(s, 0).theme || 'none').toBe('none');
  await undo(page).click();
  await saved(state, (s) => cfgOf(s, 0).theme || 'none').toBe('darkest');
  // Without the photo the colors are back.
  await box.getByRole('button', { name: 'Remove photo' }).click();
  await expect(box.getByRole('radiogroup', { name: 'Colors' }).getByRole('radio', { checked: true })).toHaveAccessibleName('Darkest');
});

test('background: no button where a block covers the whole section', async ({ page }) => {
  await open(page, { sections: [
    sec('s1', [text('first', '<p>First copy</p>', at(1, 13, 1, 4))]),
    sec('s2', [{ id: 'show', type: 'carousel', content: { slides: [{ image: PICNIC, title: 'One' }] }, fluid: at(1, 25, 1, 6) }], { fluidConfig: { width: 'full' }, paddingTop: 0, paddingBottom: 0 }),
  ] });
  await over(page, 0);
  await expect(editBackground(page, 0)).toBeVisible();
  await secEl(page, 1).hover({ position: { x: 600, y: 300 } });
  await expect(secEl(page, 1).getByRole('button', { name: 'Layouts' })).toBeVisible();
  await expect(editBackground(page, 1)).toHaveCount(0);
});

test('background: the button stays in reach and clear of the others, on every size of section and screen', async ({ page }) => {
  const low = { fluidConfig: { minHeight: 80 }, paddingTop: 0, paddingBottom: 0 };
  await open(page, { sections: [
    sec('tall', [text('a', '<p>Tall</p>', at(1, 13, 1, 22))]),
    sec('low', [], low),
    sec('hidden', [text('c', '<p>Hidden</p>', at(1, 13, 1, 4))], { hidden: true }),
    sec('one-row', [text('e', '<p>One row</p>', at(1, 13, 1, 2))], { paddingTop: 0, paddingBottom: 0 }),
    sec('last', [text('d', '<p>Last</p>', at(1, 13, 1, 4))]),
  ] });
  // Taller than the window: at the window's lower edge, not far below it.
  await over(page, 0);
  const place = await placeOf(editBackground(page, 0));
  expect(place.bottom).toBeLessThanOrEqual(place.to - 8);
  expect(place.bottom).toBeGreaterThan(place.to - 80);
  // Scrolled until only a strip of it is left: still all apart, and in the window.
  for (const strip of [150, 100, 70]) {
    const s = await secEl(page, 0).boundingBox();
    await page.mouse.wheel(0, s.y + s.height - place.from - strip);
    await expect.poll(async () => { const b = await secEl(page, 0).boundingBox(); return Math.abs(b.y + b.height - place.from - strip); }).toBeLessThan(2);
    await page.mouse.move(900, place.from + strip - 30);
    await expect(editBackground(page, 0)).toBeVisible();
    await expect.poll(() => overlaps(page), { message: `${strip} px left` }).toEqual([]);
    expect((await placeOf(editBackground(page, 0))).top, `${strip} px left`).toBeGreaterThanOrEqual(place.from);
  }
  for (const view of ['Desktop', 'Mobile']) {
    await page.getByRole('radio', { name: new RegExp(`^${view}`) }).click();
    for (const i of [0, 1, 2, 3, 4]) {
      await outline(page).locator(`[data-section-row="${i}"]`).click({ position: { x: 90, y: 16 } });
      await expect(editBackground(page, i)).toBeVisible();
      await expect.poll(() => overlaps(page), { message: `${view}, section ${i + 1}` }).toEqual([]);
    }
  }
});

test('background: the button keeps clear of a selected block at the top of the next section', async ({ page }) => {
  const flush = { paddingTop: 0, paddingBottom: 0 };
  await open(page, { sections: [
    sec('above', [text('a', '<p>Above</p>', at(1, 13, 1, 4))]),
    sec('below', [text('b', '<p>Below</p>', at(1, 13, 1, 4)), text('c', '<p>Right</p>', at(13, 25, 1, 4))], flush),
  ] });
  for (const view of ['Desktop', 'Mobile']) {
    await page.getByRole('radio', { name: new RegExp(`^${view}`) }).click();
    for (const i of [0, 1]) {
      await press(blocksIn(page, 1).nth(i));
      await expect(bar(page)).toBeVisible();
      await secEl(page, 0).hover({ position: { x: 5, y: 90 } }); // beside its text, also on a phone
      await expect(editBackground(page, 0)).toBeVisible();
      await expect.poll(() => overlaps(page), { message: `${view}, block ${i + 1}` }).toEqual([]);
      await page.screenshot({ path: path.join(SHOTS, `above-a-toolbar-${view}-${i}.png`) });
    }
  }
});

test('background: the window fits a phone, and nothing in it sticks out', async ({ page }) => {
  await open(page, { width: 390, height: 700, sections: [sec('s1', [text('a', '<p>One</p>', at(1, 13, 1, 4))], { fluidConfig: { backgroundImage: PICNIC, backgroundVideo: CHOIR } })] });
  await secEl(page, 0).focus();
  await page.keyboard.press('Enter');
  await editBackground(page, 0).click();
  const box = background(page);
  await expect(box).toBeVisible();
  const b = await box.boundingBox();
  expect([b.x >= 0, b.y >= 0, b.x + b.width <= 390, b.y + b.height <= 700]).toEqual([true, true, true, true]);
  expect(await box.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  const last = box.getByRole('radio', { name: 'Dark text' });
  await last.scrollIntoViewIfNeeded(); // the rest: by scrolling
  await expect(last).toBeInViewport();
});

test('one window at a time; a click beside it, its own button or Esc closes it', async ({ page }) => {
  await open(page);
  const box = await openBackground(page, 0);
  await editBackground(page, 0).click();
  await expect(box).toHaveCount(0);
  await editBackground(page, 0).click();
  await secEl(page, 0).getByRole('button', { name: 'Layouts' }).click();
  await expect(box).toHaveCount(0);
  await expect(layouts(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(layouts(page)).toHaveCount(0);
  await expect.poll(() => keyboardOn(page)).toBe('Layouts');
  await over(page, 0);
  await editBackground(page, 0).click();
  await secEl(page, 0).click({ position: { x: 600, y: 160 } });
  await expect(box).toHaveCount(0);
  await editBackground(page, 0).click();
  await expect(box).toBeVisible();
  await outline(page).click({ position: { x: 100, y: 600 } });
  await expect(box).toHaveCount(0);
});

test('a section’s settings have what is not on the page, on one sheet', async ({ page }) => {
  await open(page);
  await outline(page).locator('[data-section-row="0"]').click({ position: { x: 90, y: 16 } });
  await secEl(page, 0).getByRole('button', { name: 'Section settings' }).click();
  const panel = settings(page);
  await expect(panel.getByRole('radiogroup', { name: 'Width' })).toBeVisible();
  await expect(panel.getByRole('tab')).toHaveCount(0);
  await expect(panel.getByText(/background|photo|video|colors?/i)).toHaveCount(0);
});

// ── Layouts ────────────────────────────────────────────────────────────────
test('layouts: each picture is the section itself, arranged that way', async ({ page }) => {
  const words = (id, title, fluid) => text(id, `<h3>${title}</h3><p>A few words</p>`, fluid);
  const state = await open(page, { sections: [sec('s1', [words('a', 'Worship', at(1, 25, 1, 3)), words('b', 'Groups', at(1, 25, 3, 5)), words('c', 'Serve', at(1, 25, 5, 7))])] });
  await over(page, 0);
  await secEl(page, 0).getByRole('button', { name: 'Layouts' }).click();
  const box = layouts(page);
  const cards = box.locator('li');
  expect(await cards.count()).toBeGreaterThan(2);
  const pictures = await cards.evaluateAll((els) => els.map((el) => {
    const room = el.querySelector('.section-picture').getBoundingClientRect();
    const blocks = ['Worship', 'Groups', 'Serve'].map((t) => [...el.querySelectorAll('h3')].find((h) => h.textContent === t).getBoundingClientRect());
    return {
      name: el.querySelector('button').getAttribute('aria-label'),
      inside: blocks.every((r) => r.width > 0 && r.left >= room.left - 1 && r.right <= room.right + 1 && r.top >= room.top - 1 && r.bottom <= room.bottom + 1),
      places: blocks.map((r) => `${Math.round(r.left - room.left)},${Math.round(r.top - room.top)}`).join(' '),
    };
  }));
  expect(pictures.filter((p) => !p.inside)).toEqual([]);
  expect(new Set(pictures.map((p) => p.places)).size).toBe(pictures.length); // no two alike

  const onThePage = () => blocksIn(page, 0).evaluateAll((els) => {
    const room = els[0].closest('[data-fluid-grid]').getBoundingClientRect();
    return els.map((el) => { const r = el.getBoundingClientRect(); return [r.left - room.left, r.top - room.top, r.width, r.height].map(Math.round).join(' '); });
  });
  const before = await onThePage();
  await box.getByRole('button', { name: 'Use the "Three columns" layout' }).click();
  await expect(box).toHaveCount(0);
  await saved(state, (s) => new Set(s[0].blocks.map((b) => b.fluid.rowStart)).size).toBe(1);
  expect(await onThePage()).not.toEqual(before);
  const arranged = await onThePage();
  // Back exactly as it was, also where a text is a little taller than its block; and forth again.
  await undo(page).click();
  await expect.poll(onThePage).toEqual(before);
  await page.waitForTimeout(500);
  expect(await onThePage()).toEqual(before);
  await page.getByRole('button', { name: 'Redo', exact: true }).first().click();
  await expect.poll(onThePage).toEqual(arranged);
  await undo(page).click();
  await saved(state, (s) => new Set(s[0].blocks.map((b) => b.fluid.rowStart)).size).toBe(3);
});

for (const [where, size] of [['the phone view', { width: 1440, height: 900 }], ['a phone', { width: 390, height: 700 }]]) {
  test(`layouts: from the section’s menu in ${where}`, async ({ page }) => {
    const state = await open(page, { ...size, sections: [sec('s1', ['a', 'b', 'c'].map((id, i) => text(id, `<p>Text ${id}</p>`, at(1, 25, 1 + i * 2, 3 + i * 2)))), sec('s2', [text('d', '<p>Last</p>', at(1, 25, 1, 3))])] });
    if (size.width > 1000) await page.getByRole('radio', { name: /^Mobile/ }).click();
    await secEl(page, 0).focus();
    await page.keyboard.press('Enter');
    const menu = secEl(page, 0).getByRole('button', { name: /^Section menu/ });
    await menu.click();
    await canvas(page).getByRole('menuitem', { name: 'Layouts' }).click();
    const box = layouts(page);
    await expect(box).toBeVisible();
    const b = await box.boundingBox();
    expect([b.x >= 0, b.y >= 0, b.x + b.width <= size.width, b.y + b.height <= size.height]).toEqual([true, true, true, true]);
    expect(await box.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    await page.keyboard.press('Escape');
    await expect(box).toHaveCount(0);
    await expect.poll(() => keyboardOn(page)).toMatch(/^Section menu/);
    await menu.click();
    await canvas(page).getByRole('menuitem', { name: 'Layouts' }).click();
    const last = box.getByRole('button', { name: /^Use the/ }).last(); // by scrolling, where there is no room for all
    await last.click();
    await expect(box).toHaveCount(0);
    await expect(undo(page).or(page.getByRole('button', { name: 'More' })).first()).toBeVisible();
    await expect.poll(() => state.saves.length).toBeGreaterThan(0);
  });
}

// ── The photo or video of a block ──────────────────────────────────────────
test('a block’s photo: replace it, remove it and add it again, all on the page', async ({ page }) => {
  const state = await open(page, { sections: [sec('s1', [{ id: 'x', type: 'image', content: { url: PICNIC, alt: 'Lunch' }, fluid: at(1, 13, 1, 5) }])] });
  const block = blocksIn(page, 0).first();
  await press(block);
  await bar(page).getByRole('button', { name: 'Replace image' }).click();
  const ask = page.getByRole('dialog', { name: 'Replace image' });
  await expect(ask.getByRole('textbox', { name: 'Image URL' })).toHaveValue(PICNIC);
  await ask.getByRole('textbox', { name: 'Image URL' }).fill(LAKE);
  await page.keyboard.press('Enter');
  await saved(state, (s) => s[0].blocks[0].content.url).toBe(LAKE);
  await expect.poll(() => keyboardOn(page)).toContain('Image block'); // the keyboard is back on the block

  // A click on the photo itself opens the same window.
  await block.locator('img').click();
  await ask.getByRole('button', { name: 'Remove' }).click();
  await expect(ask).toHaveCount(0);
  await saved(state, (s) => s[0].blocks[0].content.url).toBe('');
  await expect(bar(page).getByRole('button', { name: /image/ })).toHaveCount(0); // it has its own button now
  await press(block.locator('[data-demo-image]'));
  await page.getByRole('dialog', { name: 'Add image' }).getByRole('button', { name: 'Use picnic.svg' }).click();
  await saved(state, (s) => s[0].blocks[0].content.url).toBe(PICNIC);
  await expect(bar(page).getByRole('button', { name: 'Replace image' })).toBeVisible();
});

test('a block’s video: replace it, remove it and add it again, all on the page', async ({ page }) => {
  const state = await open(page, { sections: [sec('s1', [{ id: 'x', type: 'video', content: { title: 'Our choir', videoUrl: 'https://youtu.be/abc123', videoFile: '' }, fluid: at(1, 25, 1, 9) }])] });
  const block = blocksIn(page, 0).first();
  const video = (s) => [s[0].blocks[0].content.videoUrl, s[0].blocks[0].content.videoFile];
  await press(block.getByText('Our choir'));
  await bar(page).getByRole('button', { name: 'Replace video' }).click();
  const ask = page.getByRole('dialog', { name: 'Replace video' });
  await expect(ask.getByRole('textbox', { name: 'Video URL' })).toHaveValue('https://youtu.be/abc123');
  await ask.getByRole('button', { name: 'Use choir.mp4' }).click();
  await saved(state, video).toEqual(['', CHOIR]);
  await block.getByRole('button', { name: 'Edit video' }).click(); // the video itself
  await ask.getByRole('button', { name: 'Remove' }).click();
  await saved(state, video).toEqual(['', '']);
  await expect(bar(page).getByRole('button', { name: /video/ })).toHaveCount(0);
  await expect(block.getByRole('button', { name: 'Add video' })).toBeVisible();
  await undo(page).click();
  await saved(state, video).toEqual(['', CHOIR]);
});

test('Parallax: the photo behind the words can be replaced, removed and added again', async ({ page }) => {
  const state = await open(page, { sections: [sec('s1', [{ id: 'x', type: 'parallax-hero', content: { title: 'A place to belong', bgImageUrl: PICNIC, midImageUrl: LAKE, height: 60 }, fluid: at(1, 25, 1, 7) }], { fluidConfig: { width: 'full' } })] });
  const photos = (s) => [s[0].blocks[0].content.bgImageUrl, s[0].blocks[0].content.midImageUrl];
  await press(blocksIn(page, 0).first());
  await bar(page).getByRole('button', { name: 'Replace image' }).click();
  const ask = page.getByRole('dialog', { name: 'Replace image' });
  await expect(ask.getByRole('textbox', { name: 'Image URL' })).toHaveValue(PICNIC); // the back one
  await ask.getByRole('button', { name: 'Remove' }).click();
  await saved(state, photos).toEqual(['', LAKE]);
  await addToBlock(page, 'Image');
  await page.getByRole('dialog', { name: 'Add image' }).getByRole('button', { name: 'Use picnic.svg' }).click();
  await saved(state, photos).toEqual([PICNIC, LAKE]);
  await expect(bar(page).getByRole('button', { name: 'Replace image' })).toBeVisible();
});

const hero = (rowEnd, over = {}) => ({ id: 'x', type: 'parallax-hero', content: { title: 'A place to belong', bgImageUrl: PICNIC, height: 60 }, fluid: at(1, 25, 1, rowEnd), ...over });
const shareOf = (s) => s[0].blocks[0].content.height;
const dots = (page) => canvas(page).locator('[data-dot]').evaluateAll((all) => all.map((el) => el.dataset.dot).sort());

test('a Parallax: its lower edge sets its height, and what is below follows both ways', async ({ page }) => {
  const state = await open(page, { sections: [sec('s1', [hero(8), text('below', '<p>Below</p>', at(1, 13, 8, 10))]), sec('s2', [])] });
  const block = canvas(page).locator('.rcmi-parallax-hero');
  const height = () => block.evaluate((el) => el.offsetHeight);
  const rows = (s) => s[0].blocks.map((b) => [b.fluid.rowStart, b.fluid.rowEnd]);
  /** By so many pixels of the page, which is drawn smaller beside the panels. */
  const pull = async (by) => {
    const dot = await canvas(page).locator('[data-dot="bottom"]').boundingBox();
    const scale = await page.locator('iframe[title="Page canvas"]').evaluate((el) => Number(el.dataset.canvasScale) || 1);
    const [x, y] = [dot.x + dot.width / 2, dot.y + dot.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + by * scale, { steps: 8 });
  };
  await press(blocksIn(page, 0).first());
  expect(await dots(page)).toEqual(['bottom', 'left', 'right']); // only those that do something
  await expect(canvas(page).locator('.fluid-resize-tl, .fluid-resize-br')).toHaveCount(0);
  await expect.poll(height).toBe(540); // of 900

  await pull(-180);
  await expect(canvas(page).locator('[data-share]')).toHaveText('40% of the screen');
  expect(await height()).toBe(360);
  await page.mouse.up();
  await saved(state, shareOf).toBe(40);
  await saved(state, rows).toEqual([[1, 6], [6, 8]]);
  await pull(270);
  await page.mouse.up();
  await saved(state, shareOf).toBe(70);
  await saved(state, rows).toEqual([[1, 9], [9, 11]]);
  // The frame is around what shows, wherever the rows end.
  const [frame, seen] = [await canvas(page).locator('[data-block-frame="selected"]').boundingBox(), await block.boundingBox()];
  expect(Math.abs(frame.y + frame.height - seen.y - seen.height)).toBeLessThan(9);
  // Each pull is one step back, rows and all.
  await undo(page).click();
  await saved(state, (s) => [shareOf(s), rows(s)]).toEqual([40, [[1, 6], [6, 8]]]);
  await undo(page).click();
  await saved(state, (s) => [shareOf(s), rows(s)]).toEqual([60, [[1, 8], [8, 10]]]);
  await expect.poll(height).toBe(540);
});

test('a Parallax alone in its section: the edge of the section is its own', async ({ page }) => {
  const state = await open(page, { sections: [sec('s1', [hero(8)], { fluidConfig: { width: 'full', trimTrailing: true, minRows: 1 }, paddingTop: 0, paddingBottom: 0 }), sec('s2', [])] });
  const heights = () => secEl(page, 0).evaluate((el) => [el.offsetHeight, el.querySelector('.rcmi-parallax-hero').offsetHeight]);
  await over(page, 0);
  const arrow = secEl(page, 0).getByRole('slider', { name: 'Section height' });
  await arrow.focus();
  for (let i = 0; i < 3; i += 1) await page.keyboard.press('ArrowUp');
  await saved(state, shareOf).toBe(57);
  expect(await heights()).toEqual([513, 513]);
  expect(state.saves.at(-1).sections[0].fluidConfig.height).toBeUndefined();
});

test('a slideshow has a dot at its lower edge while that is a share of the screen, and none with a shape', async ({ page }) => {
  const state = await open(page, { sections: [sec('s1', [{ id: 'x', type: 'carousel', content: { aspect: 'wide', heightMode: 'vh', height: 60, slides: [{ image: PICNIC, title: 'Picnic' }, { image: LAKE, title: 'Lake' }] }, fluid: at(1, 25, 1, 8) }]), sec('s2', [])] });
  await openSettings(page);
  await press(blocksIn(page, 0).first());
  expect(await dots(page)).toEqual(['bottom', 'left', 'right']);
  const panel = settings(page);
  await panel.getByRole('tab', { name: 'Design' }).click();
  await panel.getByRole('radio', { name: 'Wide' }).click();
  await saved(state, (s) => s[0].blocks[0].content.heightMode).toBe('aspect');
  expect(await dots(page)).toEqual(['left', 'right']);
  // Nor are there rows to type in for it.
  await panel.getByRole('tab', { name: 'Position' }).click();
  await panel.getByRole('button', { name: 'Advanced' }).click();
  await expect(panel.getByRole('spinbutton', { name: 'Width (columns)' })).toBeVisible();
  await expect(panel.getByRole('spinbutton', { name: 'Height (rows)' })).toHaveCount(0);
});

test('a slideshow: "Replace image" is about the slide that is showing; of several cards each is clicked', async ({ page }) => {
  for (const transition of ['fade', 'slide']) {
    const slides = ['One', 'Two', 'Three'].map((title) => ({ image: PICNIC, title }));
    const items = ['Worship', 'Groups'].map((title) => ({ title, text: 'A few words', imageUrl: PICNIC }));
    const state = await open(page, { sections: [
      sec('s1', [{ id: 'show', type: 'carousel', content: { transition, slides }, fluid: at(1, 25, 1, 6) }]),
      sec('s2', [{ id: 'cards', type: 'feature-cards', content: { cardType: 'content', layout: 'image-top', items }, fluid: at(1, 25, 1, 6) }]),
    ] });
    const show = blocksIn(page, 0).first();
    await press(show);
    await show.getByRole('button', { name: 'Show slide 2' }).click();
    await bar(page).getByRole('button', { name: 'Replace image' }).click();
    await page.getByRole('dialog', { name: 'Replace image' }).getByRole('textbox', { name: 'Image URL' }).fill(LAKE);
    await page.keyboard.press('Enter');
    await saved(state, (s) => s[0].blocks[0].content.slides.map((x) => x.image)).toEqual([PICNIC, LAKE, PICNIC]);
    const cards = blocksIn(page, 1).first();
    await press(cards);
    await expect(bar(page).getByRole('button', { name: 'Block settings' })).toBeVisible();
    await expect(bar(page).getByRole('button', { name: 'Replace image' })).toHaveCount(0);
    await cards.locator('img').nth(1).click();
    await page.getByRole('dialog', { name: 'Replace image' }).getByRole('textbox', { name: 'Image URL' }).fill(LAKE);
    await page.keyboard.press('Enter');
    await saved(state, (s) => s[1].blocks[0].content.items.map((x) => x.imageUrl)).toEqual([PICNIC, LAKE]);
  }
});

for (const LOOKS of [['lily', 'sadie', 'layla'], ['oscar', 'ruby', 'honey'], ['zoe', 'apollo', 'overlay']]) test(`cards with their words over the photo (${LOOKS.join(', ')}): one click on "Add image", clear of the words; a click beside them changes the photo`, async ({ page }) => {
  const items = [{ title: 'Sunday worship', eyebrow: 'Weekly', text: 'All are welcome' }, { title: 'A title that is somewhat longer than that', text: 'All are welcome' }, { title: 'Picnic', text: '' }];
  const cards = (effect, i) => ({ id: effect, type: 'feature-cards', content: { ...(effect === 'overlay' ? { cardType: 'content', layout: 'overlay' } : { cardType: 'hover', effect }), items }, fluid: at(1, 25, 1 + i * 4, 4 + i * 4) });
  const state = await open(page, { height: 1000, sections: [sec('s1', LOOKS.map(cards))] });
  const photos = (id) => (s) => s[0].blocks.find((b) => b.id === id).content.items.map((x) => x.imageUrl || '');
  for (const id of LOOKS) {
    const block = canvas(page).locator(`[data-block-id="${id}"]`);
    const add = block.locator('[data-one-click]');
    await expect(add).toHaveText(['Add image', 'Add image', 'Add image']);
    // Clear of the words, also while they move because the card is pointed at.
    await add.first().evaluate((n) => n.scrollIntoView({ block: 'center' }));
    for (const i of [0, 1]) {
      await add.nth(i).hover({ force: true });
      await expect.poll(() => add.nth(i).evaluate((n) => {
        const a = n.getBoundingClientRect(); const range = n.ownerDocument.createRange(); const over = [];
        const walk = n.ownerDocument.createTreeWalker(n.closest('.rcmi-fc').querySelector('figcaption, .rcmi-fc-body'), NodeFilter.SHOW_TEXT);
        for (let t = walk.nextNode(); t; t = walk.nextNode()) { range.selectNodeContents(t); if ([...range.getClientRects()].some((r) => r.width && r.left < a.right && a.left < r.right && r.top < a.bottom && a.top < r.bottom)) over.push(t.textContent); }
        return over;
      }), `${id}, card ${i + 1}`).toEqual([]);
    }
    // Not selected yet: the first click opens the window, which has the keyboard.
    const ask = page.getByRole('dialog', { name: 'Add image' });
    await press(add.first());
    await expect(ask, id).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(ask, id).toHaveCount(0);
    await press(add.first());
    await ask.getByRole('button', { name: 'Use picnic.svg' }).click();
    await saved(state, photos(id)).toEqual([PICNIC, '', '']);
    // Beside the words is the photo.
    const card = await block.locator('.rcmi-fc').first().boundingBox();
    await page.mouse.click(card.x + card.width - 40, card.y + 8);
    await page.getByRole('dialog', { name: 'Replace image' }).getByRole('textbox', { name: 'Image URL' }).fill(LAKE);
    await page.keyboard.press('Enter');
    await saved(state, photos(id)).toEqual([LAKE, '', '']);
    // And the words are still written on the card.
    await block.locator('.rcmi-fc-title').nth(2).click();
    await page.keyboard.press('End');
    await page.keyboard.type(' day');
    await saved(state, (s) => s[0].blocks.find((b) => b.id === id).content.items[2].title.replace(/<[^>]*>/g, '')).toBe('Picnic day');
    await page.keyboard.press('Escape');
  }
});

// ── The frame around a block ───────────────────────────────────────────────
for (const [size, width, panels] of [['full size', 1440, false], ['made smaller', 1440, true], ['a small window', 1100, true]]) {
  test(`the dots of a selected block are on its line, and on the page (${size})`, async ({ page }) => {
    const words = (id, fluid) => text(id, `<h2>A place to belong</h2><p>${id}</p>`, fluid);
    await open(page, { width, sections: [
      sec('s1', [words('middle', at(7, 19, 1, 3)), words('right', at(13, 25, 4, 6)), words('all', at(1, 25, 7, 9))]),
      sec('s2', [words('edge', at(1, 25, 1, 3)), words('edge right', at(13, 25, 4, 6)), { id: 'edge left', type: 'image', content: { url: PICNIC, alt: '' }, fluid: at(1, 13, 4, 7) }], { fluidConfig: { width: 'full' }, paddingTop: 0, paddingBottom: 0, paddingLeft: 0, paddingRight: 0 }),
    ] });
    if (panels) await openSettings(page);
    else await page.getByRole('button', { name: /^Close outline/i }).first().click();
    for (const id of ['middle', 'right', 'all', 'edge', 'edge right', 'edge left']) {
      const block = canvas(page).locator(`[data-block-id="${id}"]`);
      await press(block);
      const frame = secEl(page, id.startsWith('edge') ? 1 : 0).locator('[data-block-frame="selected"]');
      await expect(frame).toBeVisible();
      const look = await frame.evaluate((f) => {
        const doc = f.ownerDocument;
        const middle = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
        const [line, ...dots] = f.querySelectorAll('rect');
        const r = line.getBoundingClientRect(); const [cx, cy] = middle(line);
        const at = { topLeft: [r.left, r.top], top: [cx, r.top], topRight: [r.right, r.top], right: [r.right, cy], bottomRight: [r.right, r.bottom], bottom: [cx, r.bottom], bottomLeft: [r.left, r.bottom], left: [r.left, cy] };
        const off = dots.map((d) => { const [x, y] = middle(d); const [ax, ay] = at[d.dataset.dot]; return Math.hypot(x - ax, y - ay); });
        // What is on the screen at the middle of each, if it is in view and not under the block's bar.
        const bar = f.parentElement.querySelector('[data-block-bar]');
        const under = (d) => doc.elementFromPoint(...middle(d));
        const free = dots.filter((d) => under(d) && !bar.contains(under(d)));
        const kind = { topLeft: 'tl', top: 't', topRight: 'tr', right: 'r', bottomRight: 'br', bottom: 'b', bottomLeft: 'bl', left: 'l' };
        const pulls = free.filter((d) => under(d).classList.contains(`fluid-resize-${kind[d.dataset.dot]}`)).length;
        f.style.pointerEvents = 'auto'; // so that the line can be found too
        const inFront = free.filter((d) => under(d) === d).length;
        f.style.pointerEvents = '';
        return {
          dots: dots.length, free: free.length, pulls, inFront, off: Math.max(...off),
          cut: dots.filter((d) => { const b = d.getBoundingClientRect(); return b.left < 1 || b.right > doc.documentElement.clientWidth - 1; }).length,
          scaled: Number(doc.defaultView.frameElement.dataset.canvasScale) < 1,
        };
      });
      expect(look.dots, id).toBe(8);
      expect(look.off, `${id}: how far the worst dot is off the line`).toBeLessThan(0.1);
      expect(look.free, `${id}: dots in view`).toBeGreaterThan(4);
      expect(look.inFront, `${id}: dots in front of the line`).toBe(look.free);
      expect(look.pulls, `${id}: dots with their side or corner below them`).toBe(look.free);
      expect(look.cut, `${id}: dots cut off at the edge of the page`).toBe(0);
      expect(look.scaled).toBe(panels);
      // One line, not a second one around it.
      expect(await block.evaluate((n) => { const s = getComputedStyle(n); return [s.outlineStyle, s.boxShadow]; }), id).toEqual(['none', 'none']);
    }
  });
}

// ── The next section, the next block ───────────────────────────────────────
test('the last section has its "+ Section" on its own line, like the others', async ({ page }) => {
  const state = await open(page);
  const pills = canvas(page).getByRole('button', { name: 'Add Section' });
  await secEl(page, 2).scrollIntoViewIfNeeded();
  for (const i of [1, 2]) {
    await secEl(page, i).hover({ position: { x: 600, y: 160 } });
    // Its middle is on the section's lower edge.
    await expect.poll(async () => {
      const s = await secEl(page, i).boundingBox();
      const boxes = await Promise.all((await pills.all()).map(async (el) => (await el.isVisible() ? el.boundingBox() : null)));
      return boxes.filter(Boolean).map((b) => Math.round(b.y + b.height / 2 - s.y - s.height)).filter((y) => Math.abs(y) < 6).length;
    }).toBe(1);
  }
  await expect(canvas(page).getByText(/press \+|to add a section/i)).toHaveCount(0); // no place of its own below
  await secEl(page, 2).hover({ position: { x: 600, y: 160 } });
  await pills.last().click();
  await sectionList(page).getByRole('button', { name: 'Add Blank section' }).click();
  await saved(state, (s) => s.length).toBe(4);
  expect(state.sections.at(-1).blocks).toEqual([]);

  // An empty section has one button for a block, at the top like every section,
  // and has it always: a finger can't point at the section first.
  const block = secEl(page, 3).getByRole('button', { name: /block/i });
  await secEl(page, 3).hover({ position: { x: 600, y: 100 } });
  await expect(block).toHaveCount(1);
  await outline(page).hover();
  await outline(page).locator('[data-section-row="0"]').click({ position: { x: 90, y: 16 } });
  await expect(secEl(page, 3).getByRole('button', { name: 'Layouts' })).toHaveCount(0);
  await expect(secEl(page, 3).getByRole('button', { name: 'Section settings' })).toHaveCount(0);
  await expect(block).toHaveCount(1);
  await expect(block).toBeVisible();
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(block).toBeVisible();
});

test('an empty page: a title and one button', async ({ page }) => {
  const state = await open(page, { sections: [sec('s1', [])] });
  await secEl(page, 0).hover({ position: { x: 600, y: 100 } });
  await secEl(page, 0).getByRole('button', { name: /^Section menu/ }).click();
  await canvas(page).getByRole('menuitem', { name: 'Remove section' }).click();
  await page.getByRole('button', { name: 'Remove section' }).last().click();
  const title = canvas(page).getByRole('heading', { name: 'Start building your page' });
  await expect(title).toBeVisible();
  // Nothing else beside them: no icon, no second line of words.
  expect(await title.evaluate((el) => [...el.parentElement.children].map((n) => n.textContent.trim()))).toEqual(['Start building your page', 'Add Section']);
  await page.screenshot({ path: path.join(SHOTS, 'empty-page.png') });
  await canvas(page).getByRole('button', { name: 'Add Section' }).click();
  await sectionList(page).getByRole('button', { name: 'Add Words only section' }).click();
  await saved(state, (s) => s.length).toBe(1);
});
