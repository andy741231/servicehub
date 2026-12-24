/**
 * The top bar of the web editor: it says whether your edits are saved and
 * whether visitors see them, Publish is the only step to take, and Preview
 * has nothing in it but what is for looking.
 * The page and its API are made up (made-up-editor.mjs).
 */
import fs from 'node:fs';
import path from 'node:path';
import { test, expect, at, sec, text, canvas, settings, open, saved } from './made-up-editor.mjs';

// Scrollbars take room, as in an ordinary browser on Windows: Playwright hides them.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

const SHOTS = path.resolve('scratch/editor-review-10');
fs.mkdirSync(SHOTS, { recursive: true });

const bar = (page) => page.locator('[data-editor-mode]');
const says = (page) => page.getByTestId('page-subtitle');
const publish = (page) => bar(page).getByRole('button', { name: 'Publish', exact: true });
const mode = (page, name) => bar(page).getByRole('button', { name, exact: true });
const SECTIONS = () => [sec('s1', [text('first', '<p>First copy</p>', at(1, 13, 1, 4))]), sec('s2', [text('b', '<p>Second</p>', at(1, 13, 1, 4))])];
const type = async (page, words) => {
  const block = canvas(page).locator('[data-block-id="first"]');
  await block.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(block.locator('[contenteditable="true"]')).toBeFocused();
  await page.keyboard.press('End');
  await page.keyboard.type(words);
};

test('edits save by themselves, and it says that visitors don’t see them until you publish', async ({ page }) => {
  const state = await open(page, { sections: SECTIONS() });
  await expect(says(page)).toHaveText('Live');
  await expect(publish(page)).toHaveAttribute('aria-disabled', 'true');
  await publish(page).click({ force: true }); // nothing to publish
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await type(page, '!');
  await expect(says(page)).toHaveText('Saving…'); // from the first change on
  await saved(state, (s) => s[0].blocks[0].content.content).toContain('First copy!');
  await expect(says(page)).toHaveText('Saved · not live yet');
  await expect(says(page)).toHaveAttribute('title', /^Your edits save by themselves, last at .+\. Visitors see them once you publish\.$/);
  expect(state.published).toBe(0);

  await expect(publish(page)).not.toHaveAttribute('aria-disabled');
  await publish(page).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(says(page)).toHaveText('Live');
  await expect(publish(page)).toHaveAttribute('aria-disabled', 'true');
  expect(state.published).toBe(1);
});

test('a page that isn’t published is a draft; what couldn’t be saved is said before all else', async ({ page }) => {
  const state = await open(page, { sections: SECTIONS(), isPublished: false });
  await expect(says(page)).toHaveText('Saved as draft');
  await expect(says(page)).toHaveAttribute('title', /Visitors see the page once you publish it\.$/);
  await expect(publish(page)).not.toHaveAttribute('aria-disabled');
  state.onSave = () => [{ error: 'no' }, 500];
  await type(page, '!');
  await expect(says(page)).toHaveText('Not saved');
  await expect(page.getByRole('alert')).toContainText('aren’t saved');
  state.onSave = () => null;
  await page.getByRole('alert').getByRole('button', { name: 'Retry' }).click();
  await expect(says(page)).toHaveText('Saved as draft');
});

test('settings: at the page’s name, on a section and on a block; the button shows that they are open, and shuts them', async ({ page }) => {
  await open(page, { sections: SECTIONS() });
  await expect(settings(page)).toHaveCount(0);
  await expect(bar(page).getByRole('button', { name: 'Settings', exact: true })).toHaveCount(0);
  const ofPage = bar(page).getByRole('button', { name: 'Page settings: Synthetic page' });
  const section = canvas(page).locator('[data-section-index="1"]');
  const ofSection = section.getByRole('button', { name: 'Section settings' });
  const ofBlock = canvas(page).getByRole('button', { name: 'Block settings' });
  const show = (name) => expect(settings(page).getByRole('heading', { name })).toBeVisible();
  const point = () => section.hover({ position: { x: 4, y: 4 } });

  await expect(ofPage).toHaveAttribute('aria-pressed', 'false');
  await ofPage.click();
  await show(/^Page$/);
  await expect(ofPage).toHaveAttribute('aria-pressed', 'true');
  // Open for the page, they aren't the section's yet: its button shows them, and then shuts them.
  await point();
  await expect(ofSection).toHaveAttribute('aria-pressed', 'false');
  await ofSection.click();
  await show(/^Section 2/);
  await expect(ofSection).toHaveAttribute('aria-pressed', 'true');
  await expect(ofPage).toHaveAttribute('aria-pressed', 'false');
  await ofSection.click();
  await expect(settings(page)).toHaveCount(0);
  await expect(ofSection).toHaveAttribute('aria-pressed', 'false');

  await canvas(page).locator('[data-block-id="first"]').click({ force: true });
  await ofBlock.click();
  await show(/^Text$/);
  await expect(ofBlock).toHaveAttribute('aria-pressed', 'true');
  await ofBlock.click();
  await expect(settings(page)).toHaveCount(0);

  await ofPage.click();
  await show(/^Page$/);
  await ofPage.click();
  await expect(settings(page)).toHaveCount(0);
  await expect(ofPage).toHaveAttribute('aria-pressed', 'false');
});

test('every button in the bar has its icon to the left of its words', async ({ page }) => {
  await open(page, { sections: SECTIONS() });
  const places = await bar(page).locator('button').evaluateAll((els) => els.filter((el) => el.textContent.trim() && el.querySelector('svg')).map((el) => {
    const icon = el.querySelector('svg').getBoundingClientRect();
    const words = el.querySelector('span').getBoundingClientRect();
    return { name: el.textContent.trim(), left: icon.right <= words.left };
  }));
  expect(places.map(({ name }) => name)).toEqual(['Pages', 'Synthetic page', 'Outline', 'Edit', 'Preview']);
  expect(places.filter(({ left }) => !left)).toEqual([]);
});

for (const [width, height] of [[1440, 900], [900, 800], [390, 780]]) {
  test(`Preview has only what is for looking, and what stays doesn’t move (${width} px)`, async ({ page }) => {
    await open(page, { width, height, sections: SECTIONS(), edited: true });
    const stays = () => bar(page).locator('button:visible, [role="radio"]:visible').evaluateAll((els) => Object.fromEntries(els.map((el) => { const r = el.getBoundingClientRect(); return [el.getAttribute('aria-label') || el.textContent, [r.left, r.top, r.width].map(Math.round)]; })));
    await expect(mode(page, 'Edit')).toHaveAttribute('aria-pressed', 'true');
    const before = await stays();
    await mode(page, 'Preview').click();
    await expect(mode(page, 'Preview')).toHaveAttribute('aria-pressed', 'true');
    await canvas(page).locator('.site-preview').waitFor();
    const after = await stays();
    expect(Object.keys(after).map((name) => name.split(' — ')[0])).toEqual(width < 768
      ? ['Publish', 'Edit', 'Preview', 'Desktop', 'Tablet', 'Mobile'] : ['Edit', 'Preview', 'Desktop', 'Tablet', 'Mobile', 'Publish']);
    // A device's name says what it does in Edit and in Preview; its place is the same.
    const places = (list) => Object.fromEntries(Object.entries(list).map(([name, at]) => [name.split(' — ')[0], at]));
    for (const [name, at] of Object.entries(places(after))) expect(at, name).toEqual(places(before)[name]);
    await expect(bar(page)).toContainText('Synthetic page');
    await expect(says(page)).toHaveText('Saved · not live yet');
    // On the page: the site, and nothing to edit it with.
    await expect(canvas(page).locator('.site-editor-ui, .site-editor-chrome, [contenteditable="true"]')).toHaveCount(0);
    await expect(page.getByRole('complementary')).toHaveCount(0);
    await page.screenshot({ path: path.join(SHOTS, `preview-${width}.png`) });
    // One way back, by hand or by Esc.
    await mode(page, 'Edit').click();
    await expect(canvas(page).locator('.site-editor')).toBeVisible();
    await mode(page, 'Preview').click();
    await page.keyboard.press('Escape');
    await expect(mode(page, 'Edit')).toHaveAttribute('aria-pressed', 'true');
    expect(await stays()).toEqual(before);
  });
}
