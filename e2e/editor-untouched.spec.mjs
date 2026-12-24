/**
 * Looking at a page never changes it, and an answer that comes late never ends
 * up where it doesn't belong. Everything is made up: no request reaches the server.
 */
import { SLUG, at, canvas, expect, mockApi, open, saved, sec, test, text } from './made-up-editor.mjs';

test.use({ actionTimeout: 6000 });

const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
// Blocks too low for their words, as older pages have them. The editor makes
// room after an edit, and only then.
const words = '<h2>This week</h2><p>Three things to look forward to, and more words than fit into one row of the page.</p><p>One more line.</p>';
const tight = (extra) => ({ ...text('tight', words, at(1, 9, 1, 2)), ...extra });
const below = (extra) => ({ ...text('below', '<p>Below it</p>', at(1, 9, 2, 3)), ...extra });
const PAGES = {
  'blocks placed freely': [sec('s1', [tight(), below()])],
  'blocks in columns': [sec('s1', [tight(), below()], { fluidConfig: { columns: 3 } })],
  'a phone layout of its own': [sec('s1', [tight({ fluidMobile: at(1, 25, 1, 2) }), below({ fluidMobile: at(1, 25, 2, 3) })])],
};
const block = (page, id) => canvas(page).locator(`[data-block-id="${id}"]`);

for (const [name, sections] of Object.entries(PAGES)) {
  test(`opening a page and looking at its other views doesn’t change it: ${name}`, async ({ page }) => {
    const state = await mockApi(page, { sections });
    // React asks for the page twice in development; the second answer comes later.
    let answers = 0;
    await page.route(`**/api/web/admin/${SLUG}`, async (route) => { answers += 1; if (answers > 1) await wait(1000); return route.fallback(); });
    await page.goto(`/hub-admin/web/editor/${SLUG}`);
    await block(page, 'tight').waitFor();
    await page.waitForTimeout(1300);
    for (const view of ['Mobile', 'Tablet', 'Desktop', 'Mobile', 'Desktop']) {
      await page.getByRole('radio', { name: new RegExp(`^${view}`) }).click();
      await page.waitForTimeout(300);
    }
    await page.waitForTimeout(2000); // the editor saves 1.5 s after a change
    expect(state.saves).toEqual([]);

    // A real edit does make room: what is below moves down.
    await block(page, 'tight').click({ force: true, position: { x: 12, y: 12 } });
    await canvas(page).getByRole('button', { name: 'Edit text' }).click();
    await page.keyboard.press('End');
    await page.keyboard.type(' and next');
    await saved(state, (s) => { const [a, b] = s[0].blocks.map((x) => x.fluid); return [a.rowEnd > 2, b.rowStart >= a.rowEnd]; }).toEqual([true, true]);
  });
}

test('Tablet is for looking only: another device goes back to editing, unless you were in Preview already', async ({ page }) => {
  await open(page);
  const bar = page.locator('[data-editor-mode]');
  const [desktop, tablet, mobile] = ['Desktop', 'Tablet', 'Mobile'].map((name) => page.getByRole('radio', { name: new RegExp(`^${name}`) }));
  for (const [device, name] of [[mobile, 'mobile'], [desktop, 'desktop']]) {
    await tablet.click();
    await expect(bar).toHaveAttribute('data-editor-mode', 'live');
    await expect(page.getByText('Choose Desktop or Mobile to edit.').first()).toBeVisible();
    await device.click();
    await expect(bar).toHaveAttribute('data-editor-mode', 'edit');
    await expect(device).toHaveAttribute('aria-checked', 'true');
    await expect(block(page, 'first'), name).toBeVisible();
  }
  // Opened with its own button: it stays, whatever the device.
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  for (const device of [tablet, mobile, desktop]) {
    await device.click();
    await expect(device).toHaveAttribute('aria-checked', 'true');
    await expect(bar).toHaveAttribute('data-editor-mode', 'live');
  }
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(block(page, 'first')).toBeVisible();
});

test('straight from one page to another: a late answer for the first stays out of the second', async ({ page }) => {
  await mockApi(page);
  await page.route(`**/api/web/admin/${SLUG}`, async (route) => { await wait(1500); return route.fallback(); });
  await page.route('**/api/web/admin/made-up-other', (route) => route.fulfill({ json: { id: 'o', slug: 'made-up-other', title: 'Other', template: 'modern', isPublished: false, siteStyle: null, nav: [], header: null, footer: null, blocks: [], sections: [sec('o1', [text('other', '<p>The other page</p>', at(1, 13, 1, 3))])] } }));
  await page.goto(`/hub-admin/web/editor/${SLUG}`);
  // What the browser's back button does: the address changes, the app stays.
  await page.evaluate(() => { window.history.pushState({}, '', '/hub-admin/web/editor/made-up-other'); window.dispatchEvent(new PopStateEvent('popstate', { state: {} })); });
  await expect(block(page, 'other')).toBeVisible();
  await page.waitForTimeout(2000);
  await expect(canvas(page).locator('[data-block-id]')).toHaveText(['The other page']);
});
