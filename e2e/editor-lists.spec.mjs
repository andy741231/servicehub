/**
 * Adding content in the web editor: the list of blocks, the list of ready-made
 * sections, and what they leave on the page (photos and videos still to be
 * chosen, cards with numbers). Also the blocks that are no longer offered: they
 * have to keep working on the pages that have them.
 * The page and its API are made up (made-up-editor.mjs).
 */
import fs from 'node:fs';
import path from 'node:path';
import { BLOCK_TYPES, makeDefaultBlockContent } from '../client/src/pages/web/editor/editorUtils.js';
import {
  test, expect, SLUG, SECTIONS, PICTURE, at, sec, text, PICNIC, CHOIR, mockApi, canvas, secEl, blocksIn, outline, settings, blockList, sectionList, undo, open, saved, press, placeOf, focused,
} from './made-up-editor.mjs';

// Scrollbars take room, as in an ordinary browser on Windows: Playwright hides them.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

const SHOTS = path.resolve('scratch/editor-review-8');
fs.mkdirSync(SHOTS, { recursive: true });

// ── The editor ─────────────────────────────────────────────────────────────
/** What each section holds, in order: ['Hero: text, button', …]. */
const page_ = (sections) => sections.map((s) => `${s.fluidConfig.name || '–'}: ${s.blocks.map((b) => b.type).join(', ')}`);

/** The block list for a section, from the outline. */
async function openBlocks(page, i) {
  await outline(page).locator(`[data-section-row="${i}"]`).click({ position: { x: 90, y: 16 } }); // its name, above the arrows and the bin
  await page.getByRole('button', { name: '+ Block' }).click();
  await expect(blockList(page).getByRole('searchbox')).toBeFocused();
  return blockList(page);
}
/** The section list, to add one at the end. */
async function openSections(page) {
  await page.getByRole('button', { name: '+ Section' }).click();
  await expect(sectionList(page)).toBeVisible();
  return sectionList(page);
}
const addSection = (list, name) => list.getByRole('button', { name: `Add ${name} section`, exact: true }).click();

// ── The block list ─────────────────────────────────────────────────────────
const BLOCKS = {
  Words: ['Text', 'Button', 'Scrolling text', 'Divider'],
  Pictures: ['Image', 'Gallery', 'Slideshow', 'Shape'],
  'Video, sound and more': ['Video', 'Audio', 'Embed', 'Code'],
  Lists: ['Cards', 'Accordion', 'Events', 'Table'],
  'For your visitors': ['Form', 'Map', 'Search', 'Social links'],
};
const groupsOf = (list) => list.locator('section[aria-label]').evaluateAll((els) => els.filter((el) => !el.closest('.section-picture')).map((el) => [el.getAttribute('aria-label'), [...el.querySelectorAll('[data-block-name]')].map((n) => n.textContent)]));
/** Per tile: its drawing, and whether that is a clear picture over a name that fits. */
const tileLooks = (list) => list.locator('[data-block-item]').evaluateAll((els) => els.map((el) => {
  const svg = el.querySelector('svg').getBoundingClientRect();
  const name = el.querySelector('[data-block-name]').getBoundingClientRect();
  const tile = el.getBoundingClientRect();
  return { name: el.textContent, drawing: el.querySelector('svg').innerHTML, ok: svg.width >= 24 && svg.bottom <= name.top && name.left >= tile.left && name.right <= tile.right && name.bottom <= tile.bottom };
}));

test('block list: a drawing over each name, in five groups; a click adds one and the list stays', async ({ page }) => {
  const state = await open(page);
  const list = await openBlocks(page, 1);
  await expect(list.getByTitle('Blocks go into Section 2')).toBeVisible();
  expect(await groupsOf(list)).toEqual([...Object.entries(BLOCKS), ['Ready-made sections', []]]);
  const looks = await tileLooks(list);
  expect(looks.filter((t) => !t.ok).map((t) => t.name)).toEqual([]);
  expect(new Set(looks.map((t) => t.drawing)).size).toBe(20);
  // All of it is in view: nothing to scroll for in an ordinary window.
  expect(await list.getByRole('region', { name: 'Blocks', exact: true }).evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: path.join(SHOTS, 'blocks.png') });

  await list.getByRole('button', { name: 'Add Divider block' }).click();
  await expect(blocksIn(page, 1)).toHaveCount(1);
  await expect(list.getByRole('status')).toHaveText('Added Divider to Section 2.');
  await list.getByRole('button', { name: 'Add Button block' }).click();
  await list.getByRole('button', { name: 'Add Shape block' }).dblclick(); // one, not two
  await expect(blocksIn(page, 1)).toHaveCount(3);
  await expect(list).toBeVisible();
  await saved(state, page_).toEqual(['–: text', '–: divider, button, shape', '–: text']);
  expect(await blocksIn(page, 1).count()).toBe(3);

  // A click on the page puts the list away.
  await canvas(page).getByText('First copy').click();
  await expect(list).toHaveCount(0);
});

test('block list: search finds blocks and sections, an exact name first, and Enter adds the marked one', async ({ page }) => {
  const state = await open(page);
  const list = await openBlocks(page, 1);
  const search = list.getByRole('searchbox', { name: 'Find a block or a section' });
  const best = list.locator('[data-best]');
  for (const [words, name] of [
    ['image', 'Add Image block'],
    ['image and', 'Add Image and text section'],
    ['FAQ', 'Add FAQ section'], // also a word for the Accordion
    ['table', 'Add Table block'], // a block and a section have this name
    ['sermon podcast', 'Add Audio block'],
    // What isn't a block any more still leads somewhere.
    ['hero', 'Add Photo behind section'],
    ['testimonials', 'Add Stories section'],
    ['trust bar', 'Add Proof points section'],
    ['parallax', 'Add Moving layers section'],
    ['highlights', 'Add Cards block'],
    ['spacer', 'Add Divider block'],
  ]) {
    await search.fill(words);
    await expect(best, words).toHaveCount(1);
    await expect(best, words).toHaveAttribute('aria-label', name);
  }
  await search.fill('hero');
  await expect(list.getByRole('region', { name: 'Sections found' }).getByRole('button')).toHaveCount(6);
  await expect(list.getByRole('region', { name: 'Blocks found' })).toHaveCount(0);
  await page.screenshot({ path: path.join(SHOTS, 'blocks-search.png') });

  await search.fill('zebra');
  await expect(list.getByText('Nothing fits “zebra”. Try another word.')).toBeVisible();
  await search.press('Enter');
  await expect(list).toBeVisible();
  await search.fill('');
  expect(await groupsOf(list)).toHaveLength(6);
  await search.press('Enter'); // nothing typed, nothing marked
  await expect(blocksIn(page, 1)).toHaveCount(0);

  // A block: the list stays for the next one. A section: the list is done.
  await search.fill('social');
  await search.press('Enter');
  await expect(blocksIn(page, 1)).toHaveCount(1);
  await search.fill('faq');
  await search.press('Enter');
  await expect(list).toHaveCount(0);
  await saved(state, page_).toEqual(['–: text', '–: social', 'FAQ: text, accordion', '–: text']);
  await openBlocks(page, 1);
  await expect(search).toHaveValue('');
});

test('block list: arrow keys go from picture to picture, Enter adds, Esc gives the keyboard back', async ({ page }) => {
  await open(page);
  const list = await openBlocks(page, 1);
  const go = async (key, name) => { await page.keyboard.press(key); expect(await focused(page), key).toBe(name); };
  await go('ArrowDown', 'Add Text block');
  await go('ArrowRight', 'Add Button block');
  await go('ArrowDown', 'Add Gallery block');
  await go('ArrowDown', 'Add Audio block');
  await go('ArrowDown', 'Add Accordion block');
  await go('ArrowDown', 'Add Map block');
  await go('ArrowDown', 'Add Call to action section'); // the ready-made ones at the foot
  await go('ArrowUp', 'Add Map block');
  await go('ArrowLeft', 'Add Form block');
  await go('ArrowLeft', 'Add Table block'); // on to the row above
  await page.keyboard.press('Enter');
  await expect(blocksIn(page, 1)).toHaveCount(1);
  expect(await focused(page)).toBe('Add Table block'); // ready for the next
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await expect(page.getByRole('button', { name: '+ Block' })).toBeFocused();

  // From the first row, up is back to the search box; there, down is the first match.
  await page.keyboard.press('Enter');
  await expect(list.getByRole('searchbox')).toBeFocused();
  await go('ArrowDown', 'Add Text block');
  await go('ArrowUp', 'search');
  await page.keyboard.type('video');
  await go('ArrowDown', 'Add Video block');
});

test('block list: a block can be dragged to its place on the page', async ({ page }) => {
  const state = await open(page);
  const list = await openBlocks(page, 0);
  await secEl(page, 2).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const tile = await list.getByRole('button', { name: 'Add Button block' }).boundingBox();
  const to = await secEl(page, 2).boundingBox();
  await page.mouse.move(tile.x + 40, tile.y + 30);
  await page.mouse.down();
  await page.mouse.move(tile.x + 60, tile.y + 50, { steps: 4 });
  await page.mouse.move(to.x + to.width * 0.75, to.y + to.height / 2, { steps: 12 });
  await expect(canvas(page).getByText('Drop to add block here')).toBeVisible();
  await expect.poll(() => list.evaluate((el) => Number(getComputedStyle(el).opacity))).toBeLessThan(0.5); // out of the way
  await page.mouse.up();
  await expect(blocksIn(page, 2)).toHaveCount(2);
  await expect(canvas(page).getByText('Drop to add block here')).toHaveCount(0);
  await saved(state, page_).toEqual(['–: text', '–: ', '–: text, button']);
  expect(state.saves.at(-1).sections[2].blocks[1].fluid.colStart).toBeGreaterThan(12); // under the pointer
});

// ── From the block list to a section ───────────────────────────────────────
test('a ready-made section picked for an empty section takes its place; otherwise it goes below', async ({ page }) => {
  const state = await open(page);
  const START = ['–: text', '–: ', '–: text'];
  const drawn = () => canvas(page).locator('[data-section-index]').evaluateAll((els) => els.map((el) => el.querySelectorAll('[data-block-id]').length));

  // From the foot of the list, in place of the empty section it was opened for.
  let list = await openBlocks(page, 1);
  await list.getByRole('button', { name: 'Add Call to action section' }).click();
  await expect(list).toHaveCount(0);
  await saved(state, page_).toEqual(['–: text', 'Call to action: text, text, button', '–: text']);
  await undo(page).click();
  await saved(state, page_).toEqual(START);
  expect(await drawn()).toEqual([1, 0, 1]);

  // "See all" is the whole list, for the same section.
  list = await openBlocks(page, 1);
  await list.getByRole('button', { name: 'See all' }).click();
  await expect(list).toHaveCount(0);
  await addSection(sectionList(page), 'Quote');
  await expect(sectionList(page)).toHaveCount(0);
  await saved(state, page_).toEqual(['–: text', 'Quote: text, text', '–: text']);
  await undo(page).click();
  await saved(state, page_).toEqual(START);

  // A section with something in it stays.
  list = await openBlocks(page, 0);
  await list.getByRole('button', { name: 'See all' }).click();
  await addSection(sectionList(page), 'Quote');
  await saved(state, page_).toEqual(['–: text', 'Quote: text, text', '–: ', '–: text']);
});

test('“+ Section” never replaces a section, and an empty one somebody has worked on stays too', async ({ page }) => {
  const sections = SECTIONS().slice(0, 2);
  const state = await open(page, { sections });
  await addSection(await openSections(page), 'FAQ');
  await saved(state, page_).toEqual(['–: text', '–: ', 'FAQ: text, accordion']);
  await undo(page).click();
  await saved(state, page_).toHaveLength(2);

  // The same after "See all" was opened for it and closed again.
  const list = await openBlocks(page, 1);
  await list.getByRole('button', { name: 'See all' }).click();
  await page.keyboard.press('Escape');
  await expect(sectionList(page)).toHaveCount(0);
  await addSection(await openSections(page), 'FAQ');
  await saved(state, page_).toEqual(['–: text', '–: ', 'FAQ: text, accordion']);
});

test('an empty section with a colour of its own is not replaced', async ({ page }) => {
  const sections = SECTIONS();
  sections[1].backgroundColor = '#152b45';
  const state = await open(page, { sections });
  const list = await openBlocks(page, 1);
  await list.getByRole('searchbox').fill('faq');
  await page.keyboard.press('Enter');
  await saved(state, page_).toEqual(['–: text', '–: ', 'FAQ: text, accordion', '–: text']);
});

// ── The section list ───────────────────────────────────────────────────────
const READY = {
  Hero: ['Photo behind', 'Photo beside', 'Words only', 'Video behind', 'Moving layers', 'Slideshow'],
  Story: ['Call to action', 'Image and text', 'Quote', 'Two columns of text'],
  Cards: ['Photo cards', 'Icon cards', 'Numbered steps', 'Stories', 'Proof points', 'Three columns of text'],
  'Photos and video': ['Big and small photos', 'Photo grid', 'Video'],
  'Visit us': ['Service times', 'Upcoming events', 'Location', 'Contact', 'FAQ', 'Table'],
};

test('section list: live pictures under five headings, Hero first; the rail jumps to a group', async ({ page }) => {
  const state = await open(page);
  const list = await openSections(page);
  const groups = await list.locator('[data-group]').evaluateAll((els) => els.map((el) => [el.getAttribute('aria-label'), [...el.querySelectorAll('[data-pick]')].map((b) => b.getAttribute('aria-label').slice(4, -8))]));
  expect(groups).toEqual([...Object.entries(READY), ['Saved', []]]);
  // Each picture is the section itself, drawn small: it has something in it, fills
  // its card, and can't be clicked, tabbed to or loaded from somewhere else.
  await expect.poll(() => list.locator('.section-picture').evaluateAll((els) => els.filter((el) => {
    const inside = [...el.querySelectorAll('h1, h2, h3, p, img, table, details, .rcmi-parallax-hero, .rcmi-carousel')].filter((n) => n.getBoundingClientRect().height > 1);
    const box = el.getBoundingClientRect();
    return !inside.length || !el.inert || el.querySelector('iframe, video') || Math.abs(box.height / box.width - 145 / 274) > 0.02;
  }).map((el) => el.closest('li').textContent))).toEqual([]);
  await page.screenshot({ path: path.join(SHOTS, 'sections.png') });

  const rail = list.getByRole('navigation', { name: 'Kinds of sections' });
  const current = rail.locator('[aria-current="true"]');
  await expect(current).toHaveText('Hero');
  for (const name of [...Object.keys(READY).reverse(), 'Saved']) {
    await rail.getByRole('button', { name, exact: true }).click();
    await expect(current).toHaveText(name);
    await expect(list.getByRole('region', { name, exact: true }).getByRole('heading')).toBeInViewport();
  }
  // Scrolling by hand: the rail follows.
  await list.getByRole('region', { name: 'Visit us' }).hover();
  await page.mouse.wheel(0, -10000);
  await expect(current).toHaveText('Hero');

  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await expect(page.getByRole('button', { name: '+ Section' })).toBeFocused();
  expect(state.saves).toEqual([]);
});

test('section list: works from the keyboard, and Blank adds an empty section', async ({ page }) => {
  const state = await open(page);
  let list = await openSections(page);
  const go = async (key, name) => { await page.keyboard.press(key); expect(await focused(page), key).toBe(name); };
  await list.getByRole('button', { name: 'Cards', exact: true }).focus();
  await go('Enter', 'Add Photo cards section'); // the group's first picture
  await go('ArrowRight', 'Add Icon cards section');
  await go('ArrowDown', 'Add Proof points section');
  await go('ArrowUp', 'Add Icon cards section');
  await go('ArrowRight', 'Add Numbered steps section');
  await expect(list.getByRole('button', { name: 'Add Numbered steps section' })).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(list).toHaveCount(0);
  await expect(secEl(page, 3)).toHaveAttribute('aria-current', 'true'); // selected, and in view
  await expect(secEl(page, 3)).toBeInViewport();

  list = await openSections(page);
  await addSection(list, 'Blank');
  await expect(list).toHaveCount(0);
  await saved(state, page_).toEqual(['–: text', '–: ', '–: text', 'Numbered steps: text, feature-cards', '–: ']);
});

test('a new section comes into view, all of it', async ({ page }) => {
  await open(page, { width: 1366, height: 768 });
  let i = 3;
  for (const name of ['Photo behind', 'Upcoming events', 'Quote', 'Photo cards', 'Slideshow']) {
    await addSection(await openSections(page), name);
    await expect.poll(async () => { const p = await placeOf(secEl(page, i)); return p.top >= p.from && p.bottom <= p.to; }, { message: name }).toBe(true);
    i += 1;
  }
});

test('on a phone: a section taller than the screen shows from its start, and the page keeps still', async ({ page }) => {
  await open(page, { width: 390, height: 844 });
  const add = async (i, name) => {
    await secEl(page, i).getByRole('button', { name: 'Add Block' }).last().click();
    await blockList(page).getByRole('button', { name: 'See all' }).click();
    await addSection(sectionList(page), name);
  };
  await add(1, 'Photo grid'); // in place of the empty one
  await expect.poll(async () => { const p = await placeOf(secEl(page, 1)); return [p.top - p.from, p.bottom > p.to]; }).toEqual([24, true]);

  // The frame the page is in grows with it. A scrollbar of its own, even for a
  // moment, makes the page narrower, which changes its height again: it trembled.
  const frame = page.locator('iframe[title="Page canvas"]');
  const widths = await frame.evaluate((f) => {
    const { height } = f.style;
    const seen = () => [f.contentDocument.documentElement.clientWidth, f.clientWidth];
    const grown = seen();
    f.style.height = '300px';
    const short = seen(); // nor does the window's own scrollbar, coming and going, change it
    f.style.height = height;
    return [...grown, ...short];
  });
  expect(new Set(widths).size, String(widths)).toBe(1);
  await expect.poll(() => canvas(page).locator('#canvas-root').evaluate(async (el) => {
    const heights = new Set();
    for (let n = 0; n < 20; n += 1) { heights.add(el.offsetHeight); await new Promise((r) => el.ownerDocument.defaultView.requestAnimationFrame(r)); }
    return heights.size;
  })).toBe(1);

  // Preview is a window of its own, and does scroll.
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect.poll(() => frame.evaluate((f) => { const d = f.contentDocument.documentElement; return f.clientWidth - d.clientWidth > 0 && d.scrollHeight > d.clientHeight; })).toBe(true);
});

test('saved sections: saved from the page, added again as they were, deleted after a question', async ({ page }) => {
  const sections = SECTIONS();
  Object.assign(sections[0], { paddingTop: 100 });
  sections[0].blocks[0].style = { textAlign: 'center' };
  const state = await open(page, { sections });
  let list = await openSections(page);
  await expect(list.getByRole('region', { name: 'Saved' })).toContainText('Save section for reuse'); // how to get one
  await page.keyboard.press('Escape');

  await secEl(page, 0).focus();
  await page.keyboard.press('Enter');
  await secEl(page, 0).getByRole('button', { name: /^Section menu/ }).click();
  await canvas(page).getByRole('menuitem', { name: 'Save section for reuse' }).click();
  const ask = page.getByRole('dialog');
  await ask.getByRole('textbox').fill('Our welcome');
  await ask.getByRole('button', { name: 'Save section' }).click();
  await expect.poll(() => state.stored.length).toBe(1);
  expect(state.stored[0]).toMatchObject({ name: 'Our welcome', snapshot: { kind: 'section', sections: [{ paddingTop: 100, blocks: [{ type: 'text', style: { textAlign: 'center' } }] }] } });
  expect(JSON.stringify(state.stored[0])).not.toMatch(/"id"/);

  list = await openSections(page);
  const mine = list.getByRole('region', { name: 'Saved' });
  await expect(mine.getByRole('button', { name: 'Add Our welcome section' })).toBeVisible();
  await expect(mine.locator('.section-picture')).toContainText('First copy');
  await addSection(list, 'Our welcome');
  await saved(state, page_).toEqual(['–: text', '–: ', '–: text', 'Our welcome: text']);
  const [from, copy] = [state.saves.at(-1).sections[0], state.saves.at(-1).sections[3]];
  expect([copy.paddingTop, copy.blocks[0].style, copy.blocks[0].content]).toEqual([100, { textAlign: 'center' }, from.blocks[0].content]);
  expect([copy.id, copy.blocks[0].id]).not.toEqual([from.id, from.blocks[0].id]);

  // Deleting asks first, and "no" (or Esc) leaves you where you were.
  list = await openSections(page);
  const bin = list.getByRole('button', { name: 'Delete saved section Our welcome' });
  const question = page.getByRole('dialog').filter({ hasText: 'Delete "Our welcome"?' });
  await bin.click();
  await question.getByRole('button', { name: 'Cancel' }).click();
  await expect(question).toHaveCount(0);
  await bin.click();
  await page.keyboard.press('Escape');
  await expect(question).toHaveCount(0);
  await expect(list).toBeVisible();
  expect(state.deleted).toEqual([]);
  await bin.click();
  await question.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(bin).toHaveCount(0);
  expect(state.deleted).toEqual(['t1']);
  await expect(secEl(page, 3)).toHaveCount(1); // the page keeps its copy
});

test('saved sections: when they can’t be loaded the list says so, and the rest works', async ({ page }) => {
  const state = await open(page);
  state.savedFails = true;
  const list = await openSections(page);
  await expect(list.getByRole('alert')).toHaveText('Could not load your saved sections.');
  await addSection(list, 'Quote');
  await saved(state, page_).toHaveLength(4);
});

// ── Photos and videos still to be chosen ───────────────────────────────────
const drawnPhoto = (page) => canvas(page).locator('[data-sample-photo]');
const cfgOf = (state, i) => state.saves.at(-1)?.sections[i].fluidConfig;
/** On the site, and in Preview, there is nothing of the stand-ins. */
async function expectNoStandIns(root) {
  await expect(root.locator('[data-sample-photo], [data-demo-image], [data-demo-video], .site-edit-optional')).toHaveCount(0);
  expect(await root.locator('body').innerText()).not.toMatch(/\bAdd (a )?(photo|video|image)\b/i);
}

test('a hero waits for its photo: choose one, or leave it out', async ({ page }) => {
  const state = await open(page);
  await addSection(await openSections(page), 'Photo behind');
  const hero = secEl(page, 3);
  await expect(drawnPhoto(page)).toHaveCount(1);
  await expect(hero.getByRole('heading', { level: 1 })).toHaveText('A place to belong');
  await saved(state, (s) => s[3].fluidConfig.wantsMedia).toBe('image');
  await hero.screenshot({ path: path.join(SHOTS, 'hero-waiting.png') });

  // Visitors get the plain dark band.
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(canvas(page).locator('.site-preview').getByRole('heading', { level: 1 }).first()).toHaveText('A place to belong');
  await expectNoStandIns(canvas(page));
  await page.getByRole('button', { name: 'Back to editor' }).click();

  // Closing the window changes nothing.
  const add = hero.getByRole('button', { name: 'Add photo' });
  const ask = page.getByRole('dialog', { name: 'Add photo' });
  await add.click();
  await expect(ask.getByRole('button', { name: 'Use picnic.svg' })).toBeVisible();
  await expect(ask.getByRole('button', { name: 'Use choir.mp4' })).toHaveCount(0); // photos only
  await page.screenshot({ path: path.join(SHOTS, 'add-photo.png') });
  await page.keyboard.press('Escape');
  await expect(ask).toHaveCount(0);
  await expect(add).toBeVisible();

  // Leaving it out: the plain band stays, and Undo asks again.
  await hero.getByRole('button', { name: 'Leave out the photo' }).click();
  await expect(drawnPhoto(page)).toHaveCount(0);
  await expect(add).toHaveCount(0);
  await saved(state, (s) => 'wantsMedia' in s[3].fluidConfig).toBe(false);
  await undo(page).click();
  await add.click();
  await ask.getByRole('button', { name: 'Use picnic.svg' }).click();
  await expect(ask).toHaveCount(0);
  await expect(drawnPhoto(page)).toHaveCount(0);
  await expect(add).toHaveCount(0);
  await saved(state, (s) => s[3].fluidConfig.backgroundImage).toBe(PICNIC);
  expect(cfgOf(state, 3)).not.toHaveProperty('wantsMedia');
  await page.goto(`/${SLUG}`);
  await expect(page.getByRole('heading', { level: 1, name: 'A place to belong' }).first()).toBeVisible();
  await expectNoStandIns(page);
});

test('a photo can be uploaded; cancelling while it uploads changes nothing', async ({ page }) => {
  const state = await open(page);
  await addSection(await openSections(page), 'Photo behind');
  const hero = secEl(page, 3);
  const ask = page.getByRole('dialog', { name: 'Add photo' });
  const file = { name: 'new.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(PICTURE) };
  let arrive;
  state.upload = () => new Promise((resolve) => { arrive = resolve; });
  await hero.getByRole('button', { name: 'Add photo' }).click();
  await ask.locator('input[type="file"]').setInputFiles(file);
  await expect(ask.getByRole('button', { name: 'Uploading…' })).toBeDisabled();
  await expect.poll(() => state.uploads).toBe(1);
  await ask.getByRole('button', { name: 'Cancel' }).click();
  const answered = page.waitForResponse('**/api/web/assets');
  arrive();
  await answered;
  await expect(hero.getByRole('button', { name: 'Add photo' })).toBeVisible();
  await expect(drawnPhoto(page)).toHaveCount(1);

  state.upload = async () => {};
  await hero.getByRole('button', { name: 'Add photo' }).click();
  await ask.locator('input[type="file"]').setInputFiles(file);
  await expect(ask).toHaveCount(0);
  await saved(state, (s) => s[3].fluidConfig.backgroundImage).toBe('/uploads/made-up-new.svg');
});

test('a video behind and moving layers wait for theirs too', async ({ page }) => {
  const state = await open(page);
  await addSection(await openSections(page), 'Video behind');
  await secEl(page, 3).getByRole('button', { name: 'Add video' }).click();
  let ask = page.getByRole('dialog', { name: 'Add video' });
  await expect(ask.getByRole('button', { name: 'Use choir.mp4' })).toBeVisible();
  await expect(ask.getByRole('button', { name: 'Use picnic.svg' })).toHaveCount(0);
  await ask.getByRole('button', { name: 'Use choir.mp4' }).click();
  await saved(state, (s) => s[3].fluidConfig.backgroundVideo).toBe(CHOIR);
  expect(cfgOf(state, 3)).not.toHaveProperty('wantsMedia');

  // Moving layers is one block, so the photo is the block's.
  await addSection(await openSections(page), 'Moving layers');
  const layers = secEl(page, 4);
  await expect(layers.locator('[data-sample-photo]')).toHaveCount(1);
  await press(layers.getByRole('button', { name: 'Add photo' })); // one click, like on a section
  ask = page.getByRole('dialog', { name: 'Add photo' });
  await ask.getByRole('textbox', { name: 'Image URL' }).fill(PICNIC);
  await page.keyboard.press('Enter');
  await expect(ask).toHaveCount(0);
  await expect(layers.locator('[data-sample-photo]')).toHaveCount(0);
  await saved(state, (s) => s[4].blocks[0].content.bgImageUrl).toBe(PICNIC);
  expect(state.saves.at(-1).sections[4].blocks[0].content).not.toHaveProperty('wantsMedia');

  // Left out.
  await addSection(await openSections(page), 'Moving layers');
  await press(secEl(page, 5).getByRole('button', { name: 'Leave out the photo' }));
  await expect(secEl(page, 5).locator('[data-sample-photo]')).toHaveCount(0);
  await saved(state, (s) => s[5] && 'wantsMedia' in s[5].blocks[0].content).toBe(false);
});

test('an empty image and an empty video show a drawing with an Add button, in the editor only', async ({ page }) => {
  const state = await open(page);
  let list = await openBlocks(page, 1);
  await list.getByRole('button', { name: 'Add Image block' }).click();
  await list.getByRole('button', { name: 'Add Video block' }).click();
  await page.keyboard.press('Escape');
  const [image, video] = [blocksIn(page, 1).nth(0), blocksIn(page, 1).nth(1)];
  await expect(image.locator('[data-demo-image]')).toBeVisible();
  await expect(video.locator('[data-demo-video]')).toBeVisible();
  await saved(state, page_).toEqual(['–: text', '–: image, video', '–: text']);
  await page.screenshot({ path: path.join(SHOTS, 'empty-image-video.png') });

  // The site shows neither, nor any words about them.
  const site = await page.context().newPage();
  await mockApi(site, { sections: JSON.parse(JSON.stringify(state.sections)) });
  await site.goto(`/${SLUG}`);
  await expect(site.getByText('Last copy').first()).toBeVisible();
  await expectNoStandIns(site);
  await site.close();

  await press(image.locator('[data-demo-image]'));
  const pick = page.getByRole('dialog', { name: 'Add image' });
  await pick.getByRole('button', { name: 'Use picnic.svg' }).click();
  await expect(image.locator(`img[src="${PICNIC}"]`)).toBeVisible();
  await expect(image.locator('[data-demo-image]')).toHaveCount(0);

  // A YouTube address is a link, anything else a file.
  const ask = page.getByRole('dialog', { name: 'Add video' });
  await press(video.getByText('Add video'));
  await ask.getByRole('textbox', { name: 'Video URL' }).fill('https://youtu.be/abc123');
  await page.keyboard.press('Enter');
  await expect(video.locator('[data-demo-video]')).toHaveCount(0);
  await saved(state, (s) => [s[1].blocks[0].content.url, s[1].blocks[1].content.videoUrl, s[1].blocks[1].content.videoFile]).toEqual([PICNIC, 'https://youtu.be/abc123', '']);
  await undo(page).click();
  await press(video.getByText('Add video'));
  await ask.getByRole('button', { name: 'Use choir.mp4' }).click();
  await saved(state, (s) => [s[1].blocks[1].content.videoUrl, s[1].blocks[1].content.videoFile]).toEqual(['', CHOIR]);
});

test('an empty slide’s Add button is clear of everything else, on a small slide and a wide one', async ({ page }) => {
  const slide = { image: '', title: '', text: '' };
  const state = await open(page, { sections: [
    sec('s1', [
      { id: 'small', type: 'carousel', content: { slides: [slide] }, fluid: at(1, 9, 1, 5) },
      { id: 'half', type: 'carousel', content: { slides: [{ ...slide, title: 'Welcome', text: 'There is room for you.' }] }, fluid: at(9, 25, 1, 7) },
    ]),
    sec('s2', [{ id: 'wide', type: 'carousel', content: { slides: [slide, slide] }, fluid: at(1, 25, 1, 11) }], { fluidConfig: { width: 'full' }, paddingTop: 0, paddingBottom: 0 }),
  ] });
  // With the section's own buttons showing.
  await secEl(page, 1).focus();
  await page.keyboard.press('Enter');
  await expect(secEl(page, 1).getByRole('button', { name: 'Add Block', exact: true })).toBeVisible();
  await expect(canvas(page).getByRole('button', { name: 'Add Section' }).filter({ visible: true })).not.toHaveCount(0);
  for (const id of ['small', 'half', 'wide']) {
    const add = canvas(page).locator(`[data-block-id="${id}"] [data-demo-image]`).first();
    await expect(add).toHaveAttribute('aria-label', 'Add slide image');
    expect(await add.evaluate((el) => {
      const own = el.querySelector('[data-one-click]');
      const a = own.getBoundingClientRect();
      const slideBox = el.getBoundingClientRect();
      const others = [...el.ownerDocument.querySelectorAll('.site-edit-optional, .site-editor-ui button, button[aria-label$="slide"]')].filter((o) => o !== own && !o.contains(own) && o.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
      const over = others.filter((o) => { const b = o.getBoundingClientRect(); return b.width && b.left < a.right && a.left < b.right && b.top < a.bottom && a.top < b.bottom; });
      return [a.top >= slideBox.top && a.left >= slideBox.left && a.right <= slideBox.right, over.map((o) => o.textContent || o.ariaLabel)];
    }), id).toEqual([true, []]);
  }
  await secEl(page, 0).screenshot({ path: path.join(SHOTS, 'empty-slides.png') });
  await secEl(page, 0).evaluate((el) => el.scrollIntoView({ block: 'center' })); // from under the editor's bar
  await press(canvas(page).locator('[data-block-id="small"] [data-one-click]').first());
  await page.getByRole('dialog', { name: 'Add image' }).getByRole('button', { name: 'Use picnic.svg' }).click();
  await saved(state, (s) => s[0].blocks[0].content.slides[0].image).toBe(PICNIC);
});

test('a gallery’s empty photos have an Add button and room for a caption', async ({ page }) => {
  const state = await open(page);
  const list = await openBlocks(page, 1);
  await list.getByRole('button', { name: 'Add Gallery block' }).click();
  await page.keyboard.press('Escape');
  const gallery = blocksIn(page, 1);
  await expect(gallery.getByText('Add image', { exact: true })).toHaveCount(4); // three photos, and one more
  await gallery.getByRole('button', { name: 'Caption' }).first().click();
  await page.keyboard.type('Picnic');
  await page.keyboard.press('Escape');
  await saved(state, (s) => s[1].blocks[0].content.images.map((im) => im.caption)).toEqual(['Picnic', '', '']);
  await expect(gallery.getByRole('button', { name: 'Caption' })).toHaveCount(2);
});

test('the layouts of a section open with the keyboard in them', async ({ page }) => {
  const state = await open(page, { sections: [sec('s1', [text('a', '<p>One</p>', at(1, 13, 1, 4)), text('b', '<p>Two</p>', at(13, 25, 1, 4))])] });
  await secEl(page, 0).focus();
  await page.keyboard.press('Enter');
  await secEl(page, 0).getByRole('button', { name: 'Layouts' }).click();
  const list = page.getByRole('dialog', { name: 'Layouts for Section 1' });
  await expect(list.locator('button[data-layout]').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  expect(state.saves).toEqual([]);
});

// ── Cards with numbers ─────────────────────────────────────────────────────
test('cards count by themselves, or say what is typed', async ({ page }) => {
  const state = await open(page);
  const list = await openBlocks(page, 1);
  await list.getByRole('button', { name: 'Add Cards block' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
  const panel = settings(page);
  await panel.getByRole('tab', { name: 'Design' }).click();
  await panel.getByRole('radiogroup', { name: 'Card with' }).getByRole('radio', { name: 'Number' }).click();
  const numbers = blocksIn(page, 1).locator('.rcmi-fc-number');
  const titles = blocksIn(page, 1).locator('.rcmi-fc-title');
  await expect(numbers).toHaveText(['1', '2', '3']);
  await expect(titles).toHaveText(['Sunday Worship', 'Small Groups', 'Serve the City']);
  await panel.getByRole('tab', { name: 'Content' }).click();
  await panel.getByRole('button', { name: 'More for Sunday Worship' }).click();
  await page.getByRole('menuitem', { name: 'Move down' }).click();
  await expect(titles).toHaveText(['Small Groups', 'Sunday Worship', 'Serve the City']);
  await expect(numbers).toHaveText(['1', '2', '3']); // the place in the row, not the card's own
  await page.screenshot({ path: path.join(SHOTS, 'number-cards.png') });

  // Typed on the page.
  await numbers.nth(1).click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('2b');
  await page.keyboard.press('Escape');
  await expect(numbers).toHaveText(['1', '2b', '3']);
  await saved(state, (s) => s[1].blocks[0].content.items.map((it) => it.number || '')).toEqual(['', '2b', '']);

  await page.goto(`/${SLUG}`);
  await expect(page.locator('.fluid-grid-desktop .rcmi-fc-number')).toHaveText(['1', '2b', '3']);
});

// ── Blocks that are no longer offered ──────────────────────────────────────
const OLD = BLOCK_TYPES.filter((b) => b.retired);
const WORDS = { // a line of each one's starting content
  hero: 'Your Hero Title', 'parallax-hero': 'A Place to Belong', intro: 'Add your introduction text here...', 'split-banner': 'Come curious. Leave encouraged.', quote: 'A church should be a place', testimonials: 'I came looking for answers',
  'trust-bar': 'One welcoming community', contact: 'Get in touch with our team', features: 'Highlight what makes your community unique', highlights: 'A safe, joyful place for every age.', newsletter: 'Stay in the loop',
};

test('blocks that are no longer offered still show and can still be edited', async ({ page }) => {
  expect(OLD).toHaveLength(12);
  const state = await open(page, { sections: OLD.map((b) => sec(`s-${b.id}`, [{ id: b.id, type: b.id, content: makeDefaultBlockContent(b.id), fluid: at(1, 25, 1, 1 + b.rows) }])) });
  await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
  const panel = settings(page);
  for (const [i, { id, name }] of OLD.entries()) {
    const block = canvas(page).locator(`[data-block-id="${id}"]`);
    await expect(block, id).not.toContainText('Unknown block type');
    if (WORDS[id]) await expect(block, id).toContainText(WORDS[id]);
    await outline(page).getByRole('treeitem', { name: `Section ${i + 1}`, exact: true }).getByRole('treeitem').click();
    await expect(panel.getByRole('heading', { name, exact: true }), id).toBeVisible();
    for (const tab of await panel.getByRole('tab').all()) { await tab.click(); await expect(panel.getByRole('tabpanel'), id).not.toBeEmpty(); }
  }
  expect(state.saves).toEqual([]); // looking changes nothing

  // Words on the page, a setting, and a copy.
  const quote = canvas(page).locator('[data-block-id="quote"]').getByText('A church should be a place');
  await press(quote); // the block…
  await quote.click(); // …then its words
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Come as you are.');
  await page.keyboard.press('Escape');
  await outline(page).getByRole('treeitem', { name: `Section ${OLD.findIndex((b) => b.id === 'features') + 1}`, exact: true }).getByRole('treeitem').click();
  await panel.getByRole('tab', { name: 'Design' }).click();
  await panel.getByRole('checkbox', { name: 'Show numbers instead of icons' }).check();
  await outline(page).getByRole('treeitem', { name: `Section ${OLD.findIndex((b) => b.id === 'features') + 1}`, exact: true }).getByRole('button', { name: /^Block actions/ }).click();
  await page.getByRole('menuitem', { name: 'Duplicate block' }).click();
  const of = (sections, id) => sections[OLD.findIndex((b) => b.id === id)].blocks;
  await saved(state, (s) => [of(s, 'quote')[0].content.quote, of(s, 'features').map((b) => [b.type, b.content.numbered])])
    .toEqual(['Come as you are.', [['features', true], ['features', true]]]);

  await page.goto(`/${SLUG}`);
  const site = page.locator('main');
  await expect(site.getByText('Come as you are.').first()).toBeVisible();
  for (const [id, words] of Object.entries(WORDS)) if (id !== 'quote') await expect(site.getByText(words).first(), id).toBeAttached();
});

// ── Header & Footer ────────────────────────────────────────────────────────
test('the footer’s list has its own blocks first, and no sections', async ({ page }) => {
  const state = await mockApi(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/hub-admin/web/header-footer');
  await page.getByRole('tab', { name: 'Footer' }).click();
  const footer = page.frameLocator('iframe[title="Footer canvas"]');
  const blocks = footer.locator('[data-block-id]');
  await blocks.first().hover({ force: true });
  const before = await blocks.count();
  await footer.getByRole('toolbar', { name: 'Section tools' }).getByRole('button', { name: 'Add Block' }).click();
  const list = blockList(page);
  const search = list.getByRole('searchbox', { name: 'Find a block' });
  await expect(search).toBeFocused();
  expect(await groupsOf(list)).toEqual([['Header & footer', ['Navigation', 'Logo', 'Link list', 'Footer text']], ...Object.entries(BLOCKS)]);
  expect((await tileLooks(list)).filter((t) => !t.ok).map((t) => t.name)).toEqual([]);
  await expect(list.getByRole('button', { name: /section$/ })).toHaveCount(0);
  await expect(list.getByRole('button', { name: 'See all' })).toHaveCount(0);
  await page.screenshot({ path: path.join(SHOTS, 'footer-blocks.png') });
  await search.fill('faq'); // on a page also a section
  await expect(list.locator('[data-best]')).toHaveAttribute('aria-label', 'Add Accordion block');
  await search.fill('hero');
  await expect(list.getByText('Nothing fits “hero”. Try another word.')).toBeVisible();
  await search.fill('link list');
  await page.keyboard.press('Enter');
  await expect(blocks).toHaveCount(before + 1);
  await expect(list).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => state.homeSaves.length).toBe(1);
  expect(state.homeSaves[0].footer.sections[0].blocks.at(-1).type).toBe('link-list');
});

test('the footer’s lowest block can be picked with animations off, and its menu shows whole', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // this crashed the screen
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockApi(page);
  await page.goto('/hub-admin/web/header-footer');
  await page.getByRole('tab', { name: 'Footer' }).click();
  const footer = page.frameLocator('iframe[title="Footer canvas"]');
  await press(footer.getByText('Made for belonging'));
  await footer.getByRole('toolbar', { name: 'Block actions' }).locator('[aria-haspopup="menu"]').click();
  const items = footer.getByRole('menuitem');
  await expect(items.last()).toHaveText('Send to back');
  for (const item of await items.all()) await expect(item).toBeInViewport({ ratio: 1 });
});

// ── Small windows ──────────────────────────────────────────────────────────
for (const [width, height] of [[1024, 700], [768, 1024], [390, 844], [320, 568]]) {
  test(`both lists fit in a window of ${width} × ${height}`, async ({ page }) => {
    const state = await open(page, { width, height });
    const inWindow = async (el) => {
      const b = await el.boundingBox();
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(width);
      expect(b.y + b.height).toBeLessThanOrEqual(height);
      return b;
    };
    const sideways = (el) => el.evaluate((n) => n.scrollWidth - n.clientWidth);
    await secEl(page, 1).getByRole('button', { name: 'Add Block' }).last().click();
    const list = blockList(page);
    await expect(list.getByRole('searchbox')).toBeFocused();
    await inWindow(list);
    await inWindow(list.getByRole('button', { name: 'Close add block panel' }));
    const body = list.getByRole('region', { name: 'Blocks', exact: true });
    expect(await sideways(body)).toBeLessThanOrEqual(0);
    expect((await tileLooks(list)).filter((t) => !t.ok).map((t) => t.name)).toEqual([]);
    // Groups have four each, so rows are of four or two: no gaps.
    expect(await list.locator('section[aria-label] ul').first().evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(width < 700 ? 2 : 4);
    await page.screenshot({ path: path.join(SHOTS, `blocks-${width}.png`) });
    await list.getByRole('button', { name: 'Add Text block' }).hover();
    await expect(page.getByRole('tooltip')).toBeVisible();
    await inWindow(page.getByRole('tooltip'));
    await body.evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await inWindow(list.getByRole('button', { name: 'Add Service times section' }));
    await page.screenshot({ path: path.join(SHOTS, `blocks-${width}-end.png`) });
    await list.getByRole('button', { name: 'See all' }).click();

    const all = sectionList(page);
    await inWindow(all);
    await inWindow(all.getByRole('button', { name: 'Close', exact: true }));
    expect(await sideways(all.locator('[data-group]').first().locator('xpath=..'))).toBeLessThanOrEqual(0);
    const cut = await all.locator('li').evaluateAll((els) => els.filter((li) => { const n = li.querySelector('.truncate'); return n.scrollWidth > n.clientWidth; }).map((li) => li.textContent));
    expect(cut).toEqual([]);
    expect(await all.locator('[data-group] ul').first().evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe({ 1024: 3, 768: 2 }[width] ?? 1);
    await page.screenshot({ path: path.join(SHOTS, `sections-${width}.png`) });
    await all.getByRole('button', { name: 'Visit us', exact: true }).click();
    const last = all.getByRole('button', { name: 'Add FAQ section' });
    await last.scrollIntoViewIfNeeded();
    await last.click();
    await saved(state, page_).toEqual(['–: text', 'FAQ: text, accordion', '–: text']);
  });
}
