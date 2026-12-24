// The Assets screen: every file shows itself, its name and where it is used; a
// click opens its window. The files and the API are made up (made-up-files.mjs).
import { test, expect, at, canvas, open, openSettings, outline, row, saved, sec, settings } from './made-up-editor.mjs';
import { FILES, PICTURES, makeVideo, mockFiles, serveFiles } from './made-up-files.mjs';

test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] }, permissions: ['clipboard-read', 'clipboard-write'] });

const PATH = '/hub-admin/web/assets';
const SHOTS = 'scratch/editor-review-10';
const grid = (page) => page.getByRole('list', { name: 'Files', exact: true });
const tile = (page, name) => grid(page).getByRole('button', { name: new RegExp(`^${name}`) });
const tiles = (page) => grid(page).getByRole('listitem');
const windowOf = (page, name) => page.getByRole('dialog', { name });
const status = (page) => page.locator('main').getByRole('status').first();
const picker = (page) => page.getByLabel('Files to upload');
const svg = (name, picture = 'lake') => ({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(PICTURES[picture]) });
const names = (page) => tiles(page).evaluateAll((all) => all.map((li) => li.querySelector('.font-semibold').textContent));

async function openAssets(page, data = {}, { width = 1440, height = 900 } = {}) {
  await page.setViewportSize({ width, height });
  const state = await mockFiles(page, data);
  await page.goto(PATH);
  return state;
}

test('each file shows itself, its name and where it is used', async ({ page }) => {
  const video = await makeVideo(page);
  const state = await openAssets(page, { video });
  await expect(tiles(page)).toHaveCount(8);
  expect(await tiles(page).allInnerTexts().then((all) => all.map((text) => text.split('\n').filter(Boolean).slice(-3).join(' | ')))).toEqual([
    'Easter sunrise.jpg | On Home and 1 more | 1.8 MB',
    'Sunday sermon.mp3 | On Sermons | 21 MB',
    'Logo white.png | On Header & footer | 47 KB',
    'Summer camp 2026.pdf | Not used | 3.2 MB',
    'Lake retreat.jpg | On Retreat and 2 more | 2.3 MB',
    'Welcome.webm | On Home | 8.3 MB',
    'Choir at Christmas.jpg | Not used | 3.8 MB',
    'Volunteer form.docx | On Serve | 90 KB',
  ]);
  // Whole pictures: none is cut off, in tiles that are all the same size.
  const boxes = await tiles(page).evaluateAll((all) => all.map((li) => {
    const box = li.getBoundingClientRect(); const picture = li.querySelector('img, video');
    const own = picture?.getBoundingClientRect(); const [w, h] = picture ? [picture.naturalWidth || picture.videoWidth, picture.naturalHeight || picture.videoHeight] : [];
    return { width: box.width, height: box.height, whole: !own || (Math.abs(own.width / own.height - w / h) < 0.03 && own.width <= box.width) };
  }));
  for (const side of ['width', 'height']) { const all = boxes.map((box) => box[side]); expect(Math.max(...all) - Math.min(...all)).toBeLessThan(1); }
  expect(boxes.every((box) => box.whole)).toBe(true);
  // A white logo can be seen, a photo needs no pattern behind it.
  await expect(tile(page, 'Logo white').locator('img')).toHaveCSS('background-image', /repeating-conic-gradient/);
  await expect(tile(page, 'Easter').locator('img')).toHaveCSS('background-image', 'none');
  expect(state.sent).toEqual([]);
  await page.screenshot({ path: `${SHOTS}/assets.png` });
});

test('files are found by name and by kind, and “Not used” shows what can go', async ({ page }) => {
  await openAssets(page);
  const show = page.getByLabel('Show');
  await expect(show.locator('option')).toHaveText(['All files', 'Images (4)', 'Videos (1)', 'Audio (1)', 'Documents (2)', 'Not used (2)']);
  await page.getByLabel('Find by name').fill('CH');
  await expect(status(page)).toHaveText('1 of 8 files');
  await show.selectOption('unused');
  await page.getByLabel('Find by name').fill('');
  expect(await names(page)).toEqual(['Summer camp 2026.pdf', 'Choir at Christmas.jpg']);
  await show.selectOption('audio');
  expect(await names(page)).toEqual(['Sunday sermon.mp3']);
  await page.getByLabel('Find by name').fill('choir');
  await expect(page.getByText('No files match')).toBeVisible();
  await page.getByRole('button', { name: 'Show all files' }).click();
  await expect(tiles(page)).toHaveCount(8);
  await expect(page.getByLabel('Find by name')).toBeFocused();
  await expect(status(page)).toHaveText('');
});

test('its window shows all of it, and leads to where it is used', async ({ page }) => {
  await openAssets(page, { elsewhere: { f5: { emails: 1 } } });
  await tile(page, 'Lake retreat').click();
  const win = windowOf(page, 'Lake retreat.jpg');
  await expect(win.getByText('JPG · 1200 × 1500 · 2.3 MB')).toBeVisible();
  await expect(win.getByText('Added Nov 18, 2026')).toBeVisible();
  await expect(win.getByRole('listitem')).toHaveText(['RetreatLive until you publish', 'The menu', 'The template “Event”', '1 email']);
  expect(await win.getByRole('link').evaluateAll((all) => all.map((a) => a.getAttribute('href')))).toEqual(['/hub-admin/web/editor/retreat', '/hub-admin/web/pages', '/hub-admin/web/templates', FILES()[4].url]);
  await page.screenshot({ path: `${SHOTS}/assets-window.png` });
  await page.keyboard.press('Escape');
  await expect(win).toHaveCount(0);
  await expect(tile(page, 'Lake retreat')).toBeFocused();
  await tile(page, 'Logo white').click();
  await windowOf(page, 'Logo white.png').getByRole('link', { name: 'Header & footer' }).click();
  await expect(page).toHaveURL(/\/hub-admin\/web\/pages\/header-footer$/);
});

test('its link is copied as it is, and nothing is put in front of it', async ({ page }) => {
  await openAssets(page);
  await tile(page, 'Summer camp').click();
  const win = windowOf(page, 'Summer camp 2026.pdf');
  await expect(win.getByText('Nothing yet.')).toBeVisible();
  await win.getByRole('button', { name: 'Copy link' }).click();
  await expect(win.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('https://files.example/1700000000004-7-Summer%20camp%202026.pdf');
  await expect(win.getByRole('button', { name: 'Copy link' })).toBeVisible(); // after a moment
  await expect(win.getByRole('link', { name: 'Open' })).toHaveAttribute('target', '_blank');
});

test('a file gets a new name, and keeps its ending', async ({ page }) => {
  const state = await openAssets(page);
  await tile(page, 'Choir at Christmas').click();
  const win = page.getByRole('dialog');
  const name = win.getByLabel('Name');
  await name.fill('Christmas concert.JPG'); // the ending is there already
  await name.press('Enter');
  await expect(windowOf(page, 'Christmas concert.jpg')).toBeVisible();
  await expect(name).toBeFocused();
  await name.fill('Something else');
  await name.press('Escape'); // the name goes back, the window stays
  await expect(name).toHaveValue('Christmas concert');
  await name.fill('   ');
  await win.getByText('Used on').click();
  await expect(name).toHaveValue('Christmas concert');
  await name.fill('Christmas 2026');
  await page.mouse.click(8, 8); // shut with the cursor still in the name
  await expect(win).toHaveCount(0);
  await expect(tile(page, 'Christmas 2026.jpg')).toBeVisible();
  expect(state.sent).toEqual(['PATCH /api/web/assets/f7', 'PATCH /api/web/assets/f7']);
  await page.route('**/api/web/assets/f7', (route) => route.abort());
  await tile(page, 'Christmas 2026').click();
  await name.fill('Lost');
  await name.press('Enter');
  await expect(page.getByText('Couldn’t rename “Christmas 2026.jpg”. Please try again.')).toBeVisible();
  await expect(name).toHaveValue('Christmas 2026');
});

test('deleting asks first, and says who would miss the file', async ({ page }) => {
  const state = await openAssets(page);
  const ask = page.getByRole('dialog').filter({ hasText: 'can’t be brought back' });
  await tile(page, 'Choir at Christmas').click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(ask).toContainText('Delete “Choir at Christmas.jpg”?');
  await expect(ask).toContainText('Nothing uses it.');
  await expect(ask.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await ask.getByRole('button', { name: 'Cancel' }).click();
  await expect(windowOf(page, 'Choir at Christmas.jpg')).toBeVisible();
  expect(state.sent).toEqual([]);
  await page.getByRole('button', { name: 'Delete' }).click();
  await ask.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('“Choir at Christmas.jpg” is deleted.')).toBeVisible();
  await expect(tiles(page)).toHaveCount(7);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(tile(page, 'Volunteer form')).toBeFocused();

  await tile(page, 'Easter sunrise').click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(ask).toContainText('It is used by Home and Plan a visit, and would be missing there.');
  await page.waitForTimeout(300); // it fades in
  await page.screenshot({ path: `${SHOTS}/assets-delete.png` });
  await ask.getByRole('button', { name: 'Delete' }).click();
  await expect(tiles(page)).toHaveCount(6);
  expect(state.sent).toEqual(['DELETE /api/web/assets/f7', 'DELETE /api/web/assets/f1?used=ok']);
});

test('a file that came into use meanwhile isn’t deleted without asking again', async ({ page }) => {
  const state = await openAssets(page);
  await tile(page, 'Summer camp').click();
  await expect(page.getByRole('dialog').getByText('Nothing yet.')).toBeVisible();
  state.files.find((file) => file.id === 'f4').usedOn = [{ kind: 'page', title: 'Camp', slug: 'camp', draft: true, live: false }];
  const ask = page.getByRole('dialog').filter({ hasText: 'can’t be brought back' });
  await page.getByRole('button', { name: 'Delete' }).click();
  await ask.getByRole('button', { name: 'Delete' }).click();
  await expect(ask).toContainText('It is used by Camp, and would be missing there.');
  await ask.getByRole('button', { name: 'Cancel' }).click();
  expect(state.files).toHaveLength(8);
  await expect(windowOf(page, 'Summer camp 2026.pdf')).toBeVisible();
});

test('when it can’t be deleted, it says so and nothing is lost', async ({ page }) => {
  await openAssets(page, { onDelete: () => [{ error: 'Failed to delete asset' }, 500] });
  await tile(page, 'Choir at Christmas').click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog').filter({ hasText: 'brought back' }).getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Couldn’t delete “Choir at Christmas.jpg”. Please try again.')).toBeVisible();
  await expect(windowOf(page, 'Choir at Christmas.jpg')).toBeVisible();
  await expect(tiles(page)).toHaveCount(8);
});

test('several files at once: what can’t be added says why, the others are there', async ({ page }) => {
  let connected = false;
  const state = await openAssets(page, { onUpload: (name) => (name === 'Baptism.svg' && !connected ? 'lost' : null) });
  await page.getByLabel('Show').selectOption('audio'); // the new ones are shown all the same
  await picker(page).setInputFiles([svg('Garden.svg'), { name: 'IMG_2041.HEIC', mimeType: 'image/heic', buffer: Buffer.from('x') }, svg('Baptism.svg', 'choir'), svg('Año nuevo.svg', 'easter')]);
  await expect(status(page)).toHaveText('2 files added');
  expect((await names(page)).slice(0, 3)).toEqual(['Año nuevo.svg', 'Garden.svg', 'Easter sunrise.jpg']);
  const problems = page.locator('main').getByRole('alert');
  await expect(problems).toContainText('“IMG_2041.HEIC” is an iPhone photo (HEIC), which many browsers can’t show. Save it as JPG first.');
  await expect(problems).toContainText('“Baptism.svg” wasn’t uploaded. Check your connection and try again.');
  await expect(problems.getByRole('button', { name: 'Try again' })).toHaveCount(1); // a wrong kind stays wrong
  await page.screenshot({ path: `${SHOTS}/assets-problems.png` });
  connected = true;
  await problems.getByRole('button', { name: 'Try again' }).click();
  await expect(tile(page, 'Baptism.svg')).toBeVisible();
  await expect(status(page)).toHaveText('3 files added');
  await problems.getByRole('button', { name: 'Dismiss' }).click();
  await expect(problems).toHaveCount(0);
  expect(state.sent).toHaveLength(4); // the wrong kind was never sent
  // The same file again: also the second time something happens.
  await picker(page).setInputFiles([svg('Garden.svg')]);
  await expect(status(page)).toHaveText('1 file added');
  await expect(tile(page, 'Garden.svg')).toHaveCount(2);
});

test('you see them coming, and leaving asks while they are on their way', async ({ page }) => {
  const waiting = [];
  const video = await makeVideo(page);
  await openAssets(page, { video, onUpload: () => new Promise((go) => { waiting.push(() => go(null)); }) });
  await picker(page).setInputFiles([svg('First.svg', 'easter'), { name: 'Second.webm', mimeType: 'video/webm', buffer: video }]);
  await expect(status(page)).toHaveText('Uploading 2 files…');
  await expect(tiles(page).nth(0)).toContainText(/First\.svg.*(Uploading… \d+%|Almost there…)/s);
  await expect(tiles(page).nth(1)).toContainText(/Second\.webm.*Waiting/s);
  await expect(tiles(page).nth(0).locator('img')).toBeVisible(); // its own picture, before it is stored
  await expect.poll(() => tiles(page).nth(1).locator('video').evaluate((el) => el.videoWidth)).toBe(640);
  await page.screenshot({ path: `${SHOTS}/assets-uploading.png` });
  const asksToStay = () => page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
  expect(await asksToStay()).toBe(true);
  await expect.poll(() => waiting.length).toBe(1); // one after the other
  waiting.shift()();
  await expect(tile(page, 'First.svg')).toBeVisible();
  await expect.poll(() => waiting.length).toBe(1);
  waiting.shift()();
  await expect(status(page)).toHaveText('2 files added');
  expect(await asksToStay()).toBe(false);
  await page.getByLabel('Find by name').fill('x');
  await page.getByLabel('Find by name').fill('');
  await expect(status(page)).toHaveText(''); // old news
});

test('a file added before the list is here stays in it', async ({ page }) => {
  let list;
  await openAssets(page, {});
  await page.route((url) => url.pathname === '/api/web/assets' && url.search, async (route) => { await new Promise((go) => { list = go; }); await route.fulfill({ json: FILES() }); });
  await page.reload();
  await expect.poll(() => !!list).toBe(true);
  await picker(page).setInputFiles([svg('Early.svg')]);
  await expect(tile(page, 'Early.svg')).toBeVisible();
  list();
  await expect(tiles(page)).toHaveCount(9);
  expect((await names(page))[0]).toBe('Early.svg');
});

const drag = (page, type, name) => page.evaluate(([kind, called]) => {
  const files = new DataTransfer();
  files.items.add(new File(['<svg xmlns="http://www.w3.org/2000/svg" width="4" height="3"><path d="M0 0h4v3H0z"/></svg>'], called, { type: 'image/svg+xml' }));
  document.querySelector('main').dispatchEvent(new DragEvent(kind, { bubbles: true, cancelable: true, dataTransfer: files }));
}, [type, name]);

test('files can be dropped anywhere on the screen, unless a window is open', async ({ page }) => {
  const state = await openAssets(page);
  await expect(tiles(page)).toHaveCount(8);
  await drag(page, 'dragover', 'x.svg');
  await expect(page.getByText('Drop to upload')).toBeVisible();
  await expect(page.getByText('Drop to upload')).toHaveCount(0); // taken away again
  await drag(page, 'drop', 'Dropped.svg');
  await expect(tile(page, 'Dropped.svg')).toBeVisible();
  await tile(page, 'Easter').click();
  await drag(page, 'dragover', 'x.svg');
  await expect(page.getByText('Drop to upload')).toHaveCount(0);
  await drag(page, 'drop', 'Not this one.svg');
  await page.waitForTimeout(400);
  expect(state.sent).toEqual(['POST /api/web/assets']);
});

test('a list that can’t be loaded isn’t an empty one', async ({ page }) => {
  let lost = true;
  await openAssets(page, { onList: () => (lost ? 'lost' : null) });
  await expect(page.getByText('Couldn’t load your files')).toBeVisible();
  await expect(page.getByText('No files yet')).toHaveCount(0);
  lost = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(tiles(page)).toHaveCount(8);
});

test('the first file: one button, and room to drop', async ({ page }) => {
  await openAssets(page, { files: [] });
  await expect(page.getByText('No files yet')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Upload' })).toHaveCount(1);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Upload' }).click();
  await (await chooser).setFiles([svg('First.svg')]);
  await expect(tiles(page)).toHaveCount(1);
  // The last one goes: the keyboard isn't lost, and the empty screen is back.
  await tile(page, 'First').click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog').filter({ hasText: 'brought back' }).getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('No files yet')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Upload' })).toBeFocused();
});

test('everything works with the keyboard', async ({ page }) => {
  await openAssets(page);
  await page.getByLabel('Find by name').focus();
  for (const next of ['Show', 'Upload']) { await page.keyboard.press('Tab'); expect(await page.evaluate(() => document.activeElement.getAttribute('aria-label') || document.activeElement.textContent)).toBe(next); }
  await page.keyboard.press('Tab');
  await expect(tile(page, 'Easter')).toBeFocused();
  await page.keyboard.press('Enter');
  const win = windowOf(page, 'Easter sunrise.jpg');
  await expect(win.getByRole('button', { name: 'Close' })).toBeFocused();
  const seen = [];
  for (let i = 0; i < 7; i += 1) { await page.keyboard.press('Tab'); seen.push(await page.evaluate(() => { const el = document.activeElement; return el.closest('[role="dialog"]') ? el.getAttribute('aria-label') || el.textContent : 'outside'; })); }
  expect(seen).toEqual(['Home', 'Plan a visitNot live yet', 'Copy link', 'Open', 'Delete', 'Name', 'Close']);
});

test('on a phone everything can be reached, and nothing sticks out', async ({ page }) => {
  const files = FILES();
  files[4] = { ...files[4], originalName: `Lake retreat ${'with everybody who came along '.repeat(5)}.jpg` };
  await openAssets(page, { files }, { width: 390, height: 844 });
  await expect(tiles(page)).toHaveCount(8);
  const wide = () => page.evaluate(() => [...document.querySelectorAll('main *, [role="dialog"] *')].filter((el) => el.getBoundingClientRect().right > document.documentElement.clientWidth + 1 && !el.closest('.invisible')).map((el) => el.outerHTML.slice(0, 120)));
  expect(await wide()).toEqual([]);
  await expect(tile(page, 'Easter').getByText('On Home and 1 more')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/assets-phone.png` });
  await tile(page, 'Lake retreat').click();
  const win = windowOf(page, /^Lake retreat with/);
  expect(await wide()).toEqual([]);
  for (const button of [win.getByRole('button', { name: 'Copy link' }), win.getByRole('link', { name: 'Open' }), win.getByRole('button', { name: 'Delete' }), win.getByRole('button', { name: 'Close' })]) {
    await button.scrollIntoViewIfNeeded();
    expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(42);
  }
  await page.screenshot({ path: `${SHOTS}/assets-phone-window.png` });
});

// ── The same files in the editor ───────────────────────────────────────────
const BLOCKS = [
  { id: 'photo', type: 'image', content: {}, fluid: at(1, 9, 1, 4) },
  { id: 'button', type: 'button', content: { buttonText: 'Sign up', buttonLink: '/visit' }, fluid: at(10, 15, 1, 2) },
  { id: 'sound', type: 'audio', content: {}, fluid: at(16, 25, 1, 3) },
];
/** The editor with these files and pages, and the settings open of one of its blocks. */
async function openEditor(page, id, { files = FILES(), pages = [row('p1', 'home', 'Home'), row('p2', 'visit', 'Visit')] } = {}) {
  const state = await open(page, { sections: [sec('s1', BLOCKS)] });
  await serveFiles(page);
  const site = { files, pages, uploads: 0 };
  await page.route((url) => url.pathname === '/api/web/pages', (route) => route.fulfill({ json: site.pages }));
  await page.route((url) => url.pathname === '/api/web/assets', (route) => {
    if (route.request().method() === 'GET') return site.files ? route.fulfill({ json: site.files }) : route.abort();
    site.uploads += 1;
    return route.fulfill({ status: 201, json: { ...FILES()[4], id: 'new' } });
  });
  await openSettings(page);
  const look = async (name) => { await outline(page).locator('[role="treeitem"][aria-level="2"]').nth(BLOCKS.findIndex((b) => b.id === name)).click(); return settings(page); };
  return { state, site, look, panel: await look(id) };
}

test('in the editor: pictures to choose from are whole, sounds have their names, and many can be searched', async ({ page }) => {
  const many = Array.from({ length: 12 }, (_, i) => ({ ...FILES()[i % 2 ? 0 : 4], id: `m${i}`, originalName: `Photo ${i + 1}.jpg` }));
  const { panel, look, site } = await openEditor(page, 'photo');
  await panel.getByRole('button', { name: 'Library' }).click();
  const list = panel.getByRole('list', { name: 'Image library' });
  await expect(list.getByRole('button')).toHaveCount(4);
  await expect(panel.getByLabel('Find by name')).toHaveCount(0); // you see them all
  const wide = await list.getByRole('button', { name: 'Use Easter sunrise.jpg' }).locator('img').boundingBox();
  expect(wide.width / wide.height).toBeCloseTo(1600 / 900, 1);
  await panel.getByRole('button', { name: 'Library' }).click();
  site.files = [...many, ...FILES()];
  await panel.getByRole('button', { name: 'Library' }).click();
  await panel.getByLabel('Find by name').fill('photo 12');
  await expect(list.getByRole('button')).toHaveCount(1);
  await page.screenshot({ path: `${SHOTS}/editor-library.png` });
  await look('sound');
  await panel.getByRole('button', { name: 'Library' }).click();
  await expect(panel.getByRole('list', { name: 'Audio library' }).getByRole('button')).toHaveText(['Sunday sermon.mp321 MB']);
});

test('in the editor: a library that can’t be loaded can be asked again', async ({ page }) => {
  const { panel, site } = await openEditor(page, 'photo', { files: null });
  await panel.getByRole('button', { name: 'Library' }).click();
  await expect(panel.getByText('Couldn’t load your images.')).toBeVisible();
  site.files = FILES();
  await panel.getByRole('button', { name: 'Try again' }).click();
  await expect(panel.getByRole('list', { name: 'Image library' }).getByRole('button')).toHaveCount(4);
});

test('in the editor: an upload that can’t work says why, in the settings and on the page', async ({ page }) => {
  const { state, panel, site } = await openEditor(page, 'photo');
  const pdf = { name: 'Plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') };
  const why = '“Plan.pdf” is not an image the website can use. It takes JPG, PNG, GIF, WebP, AVIF or SVG.';
  let chooser = page.waitForEvent('filechooser');
  await panel.getByRole('button', { name: 'Upload image' }).click();
  await (await chooser).setFiles([pdf]);
  await expect(panel.getByRole('alert')).toHaveText(why);
  await canvas(page).getByRole('button', { name: 'Add image' }).click();
  const ask = page.getByRole('dialog', { name: 'Add image' });
  chooser = page.waitForEvent('filechooser');
  await ask.getByRole('button', { name: 'Upload from your computer' }).click();
  await (await chooser).setFiles([pdf]);
  await expect(ask.getByRole('alert')).toHaveText(why);
  expect(site.uploads).toBe(0);
  chooser = page.waitForEvent('filechooser');
  await ask.getByRole('button', { name: 'Upload from your computer' }).click();
  await (await chooser).setFiles([svg('New.svg')]);
  await expect(ask).toHaveCount(0);
  await saved(state, (sections) => sections[0].blocks[0].content.url).toBe(FILES()[4].url);
});

test('in the editor: a button can lead to a document, found with the mouse or the keyboard', async ({ page }) => {
  const { state, site, panel } = await openEditor(page, 'button');
  const link = panel.getByRole('textbox', { name: 'Button link' });
  const list = page.getByRole('listbox', { name: 'Pages and files on this site' });
  await link.click();
  await expect(list.getByRole('option')).toHaveText([/^Home/, /^Visit/, 'Summer camp 2026.pdfPDF', 'Volunteer form.docxDOCX']); // no pictures until you ask for them
  await page.screenshot({ path: `${SHOTS}/editor-link-to-file.png` });
  await list.getByRole('option', { name: /Summer camp/ }).click();
  await expect(list).toHaveCount(0);
  await expect(link).toHaveValue('Summer camp 2026.pdf'); // its name, not the long address
  await saved(state, (sections) => sections[0].blocks[1].content.buttonLink).toBe(FILES()[3].url);

  // A page added since is there, too.
  site.pages.push(row('p3', 'choir', 'Our choir'));
  await link.click();
  await expect(link).toHaveValue(FILES()[3].url);
  await link.fill('choir');
  await expect(list.getByRole('option')).toHaveText([/^Our choir/, 'Choir at Christmas.jpgJPG']);
  for (const [key, on] of [['ArrowDown', 'Our choir'], ['ArrowDown', 'Choir at'], ['ArrowDown', 'Choir at'], ['ArrowUp', 'Our choir']]) {
    await link.press(key);
    await expect(list.getByRole('option', { selected: true })).toContainText(on);
    expect(await link.evaluate((el) => document.getElementById(el.getAttribute('aria-activedescendant'))?.textContent)).toContain(on);
  }
  await link.press('Enter');
  await expect(link).toHaveValue('/choir');
  await expect(list).toHaveCount(0);

  // And on the page itself, in the button's own link window.
  await canvas(page).getByRole('toolbar', { name: 'Block actions' }).getByRole('button', { name: /link/i }).click();
  const onPage = canvas(page).getByRole('listbox', { name: 'Pages and files on this site' });
  await expect(onPage.getByRole('option', { name: /Volunteer form/ })).toBeVisible();
  await onPage.getByRole('option', { name: /Volunteer form/ }).click();
  await expect(link).toHaveValue('Volunteer form.docx');
});
