/**
 * Work in the web editor is never lost without a word: what is typed while a
 * photo uploads, two people at the same page, old versions, pages that are too
 * big, the arrow keys in columns, and the Undo in a message.
 * The page and its API are made up (made-up-editor.mjs), "home" included.
 */
import {
  test, expect, PICNIC, at, sec, text, canvas, secEl, settings, undo, open, saved, press,
} from './made-up-editor.mjs';

// Scrollbars take room, as in an ordinary browser on Windows: Playwright hides them.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

const FILE = { name: 'photo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>') };
const NEW = '/uploads/made-up-new.svg';
const image = (id, fluid, content = {}) => ({ id, type: 'image', content: { url: '', alt: '', ...content }, fluid });
const block = (page, id) => canvas(page).locator(`[data-block-id="${id}"]`);
const find = (sections, id) => sections.flatMap((s) => s.blocks).find((b) => b.id === id);
const type = async (page, id, words) => {
  await press(block(page, id));
  await block(page, id).locator('[contenteditable]').first().click();
  await page.keyboard.press('End');
  await page.keyboard.type(words);
};
/** Uploads take until you say so. */
const slowUpload = (state) => { let done; state.upload = () => new Promise((resolve) => { done = resolve; }); return () => done(); };
const blockSettings = (page) => canvas(page).getByRole('button', { name: 'Block settings' }).click();
const message = (page, words) => page.getByRole('status').filter({ hasText: words });
const spots = (sections, i = 0) => sections[i].blocks.map((b) => [b.id, b.fluid.colStart, b.fluid.rowStart]);

// ── While a file uploads ───────────────────────────────────────────────────
const WORDS_AND_PHOTO = () => [sec('a', [text('words', '<p>Old</p>', at(1, 13, 1, 3)), image('photo', at(13, 25, 1, 4), { url: PICNIC })])];
test('what is typed while a photo uploads stays (from the settings)', async ({ page }) => {
  const state = await open(page, { sections: WORDS_AND_PHOTO() });
  const finish = slowUpload(state);
  await press(block(page, 'photo'));
  await blockSettings(page);
  await settings(page).locator('input[type=file]').setInputFiles(FILE);
  await expect.poll(() => state.uploads).toBe(1);
  await type(page, 'words', ' and new');
  await saved(state, (s) => find(s, 'words').content.content).toContain('and new');
  finish();
  await saved(state, (s) => find(s, 'photo').content.url).toBe(NEW);
  expect(find(state.sections, 'words').content.content).toContain('Old and new');
});

test('what is typed just before a photo uploads stays (from the page)', async ({ page }) => {
  const state = await open(page, { sections: WORDS_AND_PHOTO() });
  const finish = slowUpload(state);
  await type(page, 'words', ' and new');
  await press(block(page, 'photo'));
  await block(page, 'photo').locator('img').click();
  const ask = page.getByRole('dialog', { name: 'Replace image' });
  await ask.locator('input[type=file]').setInputFiles(FILE);
  await expect(ask.getByRole('button', { name: 'Uploading…' })).toBeDisabled(); // the window waits for it
  await saved(state, (s) => find(s, 'words').content.content).toContain('and new');
  finish();
  await saved(state, (s) => find(s, 'photo').content.url).toBe(NEW);
  await expect(ask).toHaveCount(0);
  expect(find(state.sections, 'words').content.content).toContain('Old and new');
});

test('a photo for a card lands on that card, with what was typed in the others', async ({ page }) => {
  const slides = [{ image: PICNIC, title: 'One' }, { image: '', title: 'Two' }, { image: PICNIC, title: 'Three' }];
  const state = await open(page, { sections: [sec('a', [{ id: 'show', type: 'carousel', content: { slides }, fluid: at(1, 25, 1, 6) }])] });
  const finish = slowUpload(state);
  await press(block(page, 'show'));
  await blockSettings(page);
  await settings(page).getByRole('tab', { name: 'Content' }).click();
  await settings(page).getByRole('button', { name: 'Two', exact: true }).click();
  await settings(page).locator('input[type=file]').setInputFiles(FILE);
  await expect.poll(() => state.uploads).toBe(1);
  await settings(page).getByRole('button', { name: 'More for Two' }).click();
  await page.getByRole('menuitem', { name: 'Move up' }).click();
  finish();
  await saved(state, (s) => find(s, 'show').content.slides.map((x) => [x.title, x.image])).toEqual([['Two', NEW], ['One', PICNIC], ['Three', PICNIC]]);
});

test('a background uploads to the section it was chosen for, or nowhere when that is cancelled', async ({ page }) => {
  const state = await open(page, { sections: ['a', 'b', 'c'].map((id) => sec(id, [text(`t-${id}`, `<p>${id}</p>`, at(1, 13, 1, 3))])) });
  const ask = page.getByRole('dialog', { name: 'Add photo' });
  const pick = async (i) => {
    const finish = slowUpload(state);
    const before = state.uploads;
    await secEl(page, i).hover({ position: { x: 700, y: 250 } });
    await secEl(page, i).getByRole('button', { name: 'Edit background' }).click();
    await page.getByRole('dialog', { name: `Background of Section ${i + 1}` }).getByRole('button', { name: 'Add photo' }).click();
    await ask.locator('input[type=file]').setInputFiles(FILE);
    await expect.poll(() => state.uploads).toBe(before + 1);
    return finish;
  };
  let finish = await pick(1);
  await expect(ask.getByRole('button', { name: 'Uploading…' })).toBeDisabled();
  finish();
  await saved(state, (s) => s.map((x) => x.fluidConfig.backgroundImage || '')).toEqual(['', NEW, '']);
  await expect(ask).toHaveCount(0);
  await page.keyboard.press('Escape');
  finish = await pick(2);
  await ask.getByRole('button', { name: 'Cancel' }).click();
  await page.keyboard.press('Escape');
  await secEl(page, 2).hover({ position: { x: 700, y: 250 } });
  await secEl(page, 2).getByRole('button', { name: /^Section menu/ }).click();
  await canvas(page).getByRole('menuitem', { name: 'Remove section' }).click();
  await page.getByRole('button', { name: 'Remove section' }).last().click();
  await saved(state, (s) => s.length).toBe(2);
  finish();
  await page.waitForTimeout(2500);
  expect(state.sections.map((x) => x.fluidConfig.backgroundImage || '')).toEqual(['', NEW]);
});

// ── The header and footer aren't the page's ────────────────────────────────
test('the home page’s editor leaves the site’s header and footer alone', async ({ page }) => {
  const state = await open(page, { slug: 'home' });
  await type(page, 'first', '!');
  await saved(state, (s) => find(s, 'first').content.content).toContain('!');
  expect(Object.keys(state.saves.at(-1))).not.toContain('header');
  expect(Object.keys(state.saves.at(-1))).not.toContain('footer');
  await expect(canvas(page).locator('.site-editor-frame-content').first()).toContainText('Synthetic');
});

// ── Two people, or two tabs ─────────────────────────────────────────────────
const question = (page) => page.getByRole('dialog', { name: 'Which version do you want?' });
const banner = (page) => page.getByRole('alert');
/** Ben saves something else while this page is open. */
const benSaves = (state, words = '<p>By Ben</p>') => { state.sections = [sec('x', [text('ben', words, at(1, 13, 1, 3))])]; state.by = 'Ben'; };

test('a newer version is never written over: keep yours', async ({ page }) => {
  const state = await open(page);
  benSaves(state);
  await type(page, 'first', '!');
  await expect(banner(page)).toContainText(/Ben also changed this page at 5:05 PM\. Your changes since you opened this page aren’t saved/);
  await page.waitForTimeout(3000); // nor a while later
  expect(state.saves).toHaveLength(0);
  await expect(question(page)).toHaveCount(0); // you aren't interrupted
  await type(page, 'last', ' too'); // and can go on
  await banner(page).getByRole('button', { name: 'Choose…' }).click();
  await expect(question(page).getByRole('region', { name: 'Picture: Ben’s version' })).toContainText('By Ben');
  await expect(question(page).getByRole('region', { name: 'Picture: Your version' })).toContainText('Last copy too');
  await question(page).getByRole('button', { name: 'Keep my version' }).click();
  await expect(question(page)).toHaveCount(0);
  await expect(banner(page)).toHaveCount(0);
  await saved(state, (s) => find(s, 'last').content.content).toContain('too');
  expect(state.saves.at(-1).autosave).toBe(false); // so Ben's goes to the history
  await type(page, 'last', ' again'); // from here on as always
  await saved(state, (s) => find(s, 'last').content.content).toContain('again');
});

test('a newer version is never written over: use the other one', async ({ page }) => {
  const state = await open(page);
  benSaves(state);
  await type(page, 'first', '!');
  await page.keyboard.press('Control+s');
  await question(page).getByRole('button', { name: 'Use Ben’s version' }).click();
  await expect(canvas(page).getByText('By Ben')).toBeVisible();
  await expect(message(page, 'version history, as v12')).toBeVisible();
  expect(find(state.kept[0].sections, 'first').content.content).toContain('!');
  expect(state.saves).toHaveLength(0);
  await type(page, 'ben', ' and me');
  await saved(state, (s) => find(s, 'ben').content.content).toContain('By Ben and me');
});

test('Decide later leaves both as they are; Exit and Publish ask first', async ({ page }) => {
  const state = await open(page);
  benSaves(state);
  await type(page, 'first', '!');
  await page.getByRole('button', { name: 'Exit editor' }).click();
  await page.keyboard.press('Escape');
  await expect(question(page)).toHaveCount(0);
  await expect(page).toHaveURL(/editor/);
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Publish', exact: true }).click();
  await question(page).getByRole('button', { name: 'Use Ben’s version' }).click();
  await expect(canvas(page).getByText('By Ben')).toBeVisible();
  expect([state.published, state.saves.length]).toEqual([0, 0]);
});

test('Publish on an outdated page asks as well', async ({ page }) => {
  const state = await open(page, { edited: true });
  benSaves(state);
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Publish', exact: true }).click();
  await question(page).getByRole('button', { name: 'Keep my version' }).click();
  await expect.poll(() => state.published).toBe(1);
  expect(find(state.sections, 'first')).toBeTruthy();
});

test('your own save isn’t somebody else’s when only its answer got lost', async ({ page }) => {
  const state = await open(page);
  state.onSave = () => { state.onSave = () => null; return 'lost'; };
  await type(page, 'first', '!');
  await expect(banner(page)).toContainText('can’t be reached');
  await type(page, 'last', ' too');
  await saved(state, (s) => find(s, 'last').content.content).toContain('too');
  await expect(banner(page)).toHaveCount(0);
  await expect(question(page)).toHaveCount(0);
});

// ── Old versions ───────────────────────────────────────────────────────────
const old = () => [
  { id: 'v2', versionNumber: 2, title: 'Synthetic page', createdAt: '2026-12-22T10:00:00', savedByName: 'Ben', headerFooter: 'other', brings: { sections: [sec('o', [text('older', '<p>Older</p>', at(1, 13, 1, 3))])], header: { logo: { text: 'Old name', imageUrl: '' }, navigation: [], styles: {} } } },
  { id: 'v1', versionNumber: 1, title: 'Synthetic page', createdAt: '2026-12-21T10:00:00', savedByName: 'Ben', headerFooter: 'none', brings: { sections: [] } },
];
const history = async (page, v) => {
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Version history' }).click();
  const panel = page.getByRole('dialog', { name: 'Page version history' });
  await panel.getByRole('button', { name: new RegExp(`^v${v}`) }).click();
  return panel;
};

test('an old version of the home page comes back without its header and footer', async ({ page }) => {
  const state = await open(page, { slug: 'home', versions: old() });
  let panel = await history(page, 1);
  await expect(panel).toContainText('header and footer stay as they are now');
  await expect(panel.getByRole('button', { name: /only its header/ })).toHaveCount(0); // it had none
  await panel.getByRole('button', { name: /^v2/ }).click();
  await panel.getByRole('button', { name: 'Restore this version' }).click();
  await expect(canvas(page).getByText('Older')).toBeVisible();
  await expect(canvas(page).locator('.site-editor-frame-content').first()).toContainText('Synthetic');
  panel = await history(page, 2);
  await panel.getByRole('button', { name: 'Restore only its header and footer' }).click();
  await expect(canvas(page).locator('.site-editor-frame-content').first()).toContainText('Old name');
  expect(state.restored).toEqual([{ id: 'v2', part: undefined }, { id: 'v2', part: 'headerFooter' }]);
});

test('other pages have nothing to say about the header and footer', async ({ page }) => {
  await open(page, { versions: old() });
  const panel = await history(page, 2);
  await expect(panel).not.toContainText(/header/i);
});

// ── Saves that can't work ──────────────────────────────────────────────────
test('a page that is too big says so, once, with the block to look at', async ({ page }) => {
  const huge = `<p>Big</p><img src="data:image/png;base64,${'A'.repeat(5.2 * 1024 * 1024)}">`;
  const state = await open(page, { sections: [sec('a', [text('small', '<p>Small</p>', at(1, 13, 1, 3)), text('big', huge, at(1, 13, 3, 5))])] });
  await type(page, 'small', '!');
  await expect(banner(page)).toContainText(/this page is too big\. It is 5\.2 MB, and 5 MB is the most\. Most of it is in a Text block/);
  expect(state.saves).toHaveLength(0);
  await banner(page).getByRole('button', { name: 'Show block' }).click();
  await expect(settings(page).getByRole('heading', { level: 2 })).toHaveText('Text');
  await page.keyboard.press('Escape');
  await press(block(page, 'big'));
  await page.keyboard.press('Delete');
  await saved(state, (s) => s[0].blocks.map((b) => b.id)).toEqual(['small']);
  await expect(banner(page)).toHaveCount(0);
});

for (const [status, data, words, retries] of [
  [413, { code: 'TOO_LARGE' }, 'too big', false],
  [422, { code: 'INVALID' }, 'can’t be saved', false],
  [403, {}, 'no longer change this page', false],
  [404, {}, 'has been deleted', false],
  [500, {}, 'went wrong on the server', true],
]) {
  test(`the server answers ${status}: ${retries ? 'tries again' : 'says why, and doesn’t keep trying'}`, async ({ page }) => {
    const state = await open(page);
    let asked = 0;
    state.onSave = () => { asked += 1; return [data, status]; };
    await page.clock.install();
    await type(page, 'first', '!');
    await page.clock.runFor(3000);
    await expect(banner(page)).toContainText(words);
    await expect.poll(() => asked).toBe(1);
    await page.clock.runFor(25000);
    await page.waitForTimeout(500);
    if (retries) expect(asked).toBeGreaterThan(1); else expect(asked).toBe(1);
    if (status === 404) {
      await banner(page).getByRole('button', { name: 'Save as template' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Save template' }).click();
      await expect.poll(() => find(state.stored[0]?.snapshot.sections || [], 'first')?.content.content).toContain('!');
    }
  });
}

// ── Arrow keys ─────────────────────────────────────────────────────────────
const three = () => [sec('a', [
  text('one', '<p>1</p>', at(1, 9, 1, 3)), text('two', '<p>2</p>', at(1, 9, 3, 5)), text('three', '<p>3</p>', at(9, 17, 1, 3)),
], { fluidConfig: { columns: 3 } })];
const overlap = (sections) => sections.some((s) => s.blocks.some((a, i) => s.blocks.some((b, j) => i < j
  && a.fluid.colStart < b.fluid.colEnd && b.fluid.colStart < a.fluid.colEnd && a.fluid.rowStart < b.fluid.rowEnd && b.fluid.rowStart < a.fluid.rowEnd)));

test('in a section with columns the arrow keys go from place to place', async ({ page }) => {
  const state = await open(page, { sections: three() });
  await press(block(page, 'one'));
  const key = async (name, wanted) => {
    await page.keyboard.press(name);
    await saved(state, spots).toEqual(wanted);
    expect(overlap(state.sections)).toBe(false);
  };
  await key('ArrowDown', [['one', 1, 3], ['two', 1, 1], ['three', 9, 1]]);
  await key('ArrowUp', [['one', 1, 1], ['two', 1, 3], ['three', 9, 1]]);
  await key('ArrowRight', [['one', 9, 1], ['two', 1, 1], ['three', 9, 3]]);
  await key('ArrowRight', [['one', 17, 1], ['two', 1, 1], ['three', 9, 1]]);
  const saves = state.saves.length;
  await page.keyboard.press('ArrowRight'); // there is nothing further
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(2000);
  expect(state.saves.length).toBe(saves);
});

// ── Undo in a message is about that message ────────────────────────────────
test('Undo after deleting blocks brings those back, not the latest change', async ({ page }) => {
  const state = await open(page, { sections: [...three(), sec('b', [text('other', '<p>Other</p>', at(1, 13, 1, 3))])] });
  await press(block(page, 'one'));
  await block(page, 'two').click({ modifiers: ['Control'], force: true });
  await page.keyboard.press('Delete');
  await type(page, 'other', ' words');
  await message(page, '2 blocks deleted').getByRole('button', { name: 'Undo' }).click();
  await saved(state, (s) => s[0].blocks.map((b) => b.id).sort()).toEqual(['one', 'three', 'two']);
  expect(find(state.sections, 'other').content.content).toContain('Other words');
  expect(overlap(state.sections)).toBe(false);
  expect(spots(state.sections)).toEqual([['one', 1, 1], ['two', 1, 3], ['three', 9, 1]]);
});

test('Undo of a layout keeps what was done after it', async ({ page }) => {
  const state = await open(page, { sections: three() });
  await secEl(page, 0).hover({ position: { x: 700, y: 250 } });
  await secEl(page, 0).getByRole('button', { name: /Layouts/ }).click();
  await page.getByRole('dialog', { name: /Layouts/ }).getByRole('button', { name: /Stacked/ }).click();
  await expect(message(page, 'applied')).toBeVisible();
  await type(page, 'three', ' more');
  await message(page, 'applied').getByRole('button', { name: 'Undo' }).click();
  await saved(state, spots).toEqual([['one', 1, 1], ['two', 1, 3], ['three', 9, 1]]);
  expect(find(state.sections, 'three').content.content).toContain('3 more');
});

test('Undo in the message does nothing twice', async ({ page }) => {
  const state = await open(page, { sections: three() });
  await press(block(page, 'three'));
  await page.keyboard.press('Delete');
  await undo(page).click();
  await type(page, 'one', '!');
  await message(page, 'Block deleted').getByRole('button', { name: 'Undo' }).click();
  await saved(state, (s) => find(s, 'one').content.content).toContain('1!');
  await page.waitForTimeout(1800);
  expect(state.sections[0].blocks.map((b) => b.id)).toEqual(['one', 'two', 'three']);
});
