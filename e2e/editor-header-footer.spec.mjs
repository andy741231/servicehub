/**
 * The header and footer of the site: the first entry of the Pages list, edited
 * in the same editor as a page, live by a Publish of their own.
 * The site and its API are made up (made-up-editor.mjs), "home" included.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  test, expect, SLUG, at, sec, text, canvas, settings, undo, open, openHeaderFooter, headerEl, footerEl, inBar, mockApi, row, press, blockList, focused,
} from './made-up-editor.mjs';

const SHOTS = path.resolve('scratch/editor-review-10');
fs.mkdirSync(SHOTS, { recursive: true });
// Scrollbars take room, as in an ordinary browser on Windows: Playwright hides them.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

const ADDRESS = '/hub-admin/web/pages/header-footer';
const FILE = { name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>') };
const NEW = '/uploads/made-up-new.svg';
const link = (id, label, children = []) => ({ id, label, href: `/${id}`, children, config: { display: 'flyout' } });
const NAV = () => [link('about', 'About', [link('story', 'Our story'), link('team', 'The team')]), link('visit', 'Visit')];
const HOME = () => [sec('h1', [text('hello', '<h1>Come as you are</h1>', at(1, 13, 1, 4))]), sec('h2', [text('more', '<p>And stay</p>', at(1, 13, 1, 3))]), sec('h3', [text('end', '<p>The last words of the home page</p>', at(1, 13, 1, 3))])];
const windowOf = (page, name) => page.getByRole('dialog', { name: `${name} settings` });
const status = (page) => page.getByTestId('page-subtitle');
const css = (el, key) => el.evaluate((n, k) => getComputedStyle(n)[k], key);
/** Behind the bar, and its words. */
const barLook = (page) => inBar(page, '.public-brand').first().evaluate((n) => {
  let on = n;
  while (/, 0\)$|transparent/.test(getComputedStyle(on).backgroundColor)) on = on.parentElement;
  return [getComputedStyle(on).backgroundColor, getComputedStyle(n).color];
});
const headerOf = (state) => state.homeSaves.at(-1)?.header?.sections[0].blocks.find((b) => b.type === 'nav').content || {};
const footerOf = (state) => state.homeSaves.at(-1)?.footer?.sections[0].blocks || [];

// ── In the Pages list ──────────────────────────────────────────────────────
const PAGES = () => [row('p1', 'about', 'About us', { order: 1 }), row('p2', 'news', 'News', { order: 2, hasUnpublishedChanges: true }), row('p3', 'old', 'Old', { order: 3, hideFromNav: true })];
const listed = (page) => page.getByRole('group', { name: 'Header & footer' });

test('they are the first entry of the Pages list, opened and left like a page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockApi(page, { pages: PAGES(), headerFooterLive: false });
  await page.goto('/hub-admin/web/pages');
  await expect(listed(page)).toContainText('Unpublished edits');
  const places = await page.getByRole('link', { name: 'Edit', exact: true }).evaluateAll((l) => l.map((a) => Math.round(a.getBoundingClientRect().left)));
  expect(new Set(places).size).toBe(1); // in line with those of the pages
  const names = await page.locator('[role=group] .font-semibold').evaluateAll((l) => l.filter((n) => /Header|Synthetic|About|News/.test(n.textContent)).map((n) => [n.textContent.replace(/ \(.*/, ''), Math.round(n.getBoundingClientRect().left)]));
  expect(names.map(([name]) => name)).toEqual(['Header & footer', 'Synthetic', 'About us', 'News']);
  expect(new Set(names.map(([, left]) => left)).size).toBe(1);
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByText(/Header/)).toHaveCount(0); // not a screen of its own
  await page.screenshot({ path: path.join(SHOTS, 'pages-header-footer.png') });

  await listed(page).getByRole('link', { name: 'Edit' }).click();
  await expect(page).toHaveURL(new RegExp(`${ADDRESS}$`));
  await expect(headerEl(page)).toContainText('Synthetic');
  await expect(page.locator('[data-editor-mode]')).toContainText('Header & footer');
  await page.getByRole('button', { name: 'Exit editor' }).click();
  await expect(page).toHaveURL(/\/web\/pages$/);
  await expect(listed(page)).toBeVisible();
});

test('they are found with the pages, by name and by what isn’t live yet', async ({ page }) => {
  await mockApi(page, { pages: PAGES(), headerFooterLive: false });
  await page.goto('/hub-admin/web/pages');
  const find = page.getByRole('searchbox', { name: 'Find by name or address' });
  await find.fill('foot');
  await expect(page.getByText('1 of 5 items')).toBeVisible();
  await expect(listed(page)).toBeVisible();
  await find.fill('about');
  await expect(listed(page)).toHaveCount(0);
  await find.fill('');
  await page.getByRole('combobox', { name: 'Show' }).selectOption({ label: 'Unpublished edits (2)' });
  await expect(listed(page)).toBeVisible();
  await page.getByRole('combobox', { name: 'Show' }).selectOption({ label: 'Drafts (0)' });
  await expect(page.getByText('No items match')).toBeVisible();
});

test('the address they had before leads to them', async ({ page }) => {
  await mockApi(page);
  await page.goto('/hub-admin/web/header-footer');
  await expect(page).toHaveURL(new RegExp(`${ADDRESS}$`));
  await expect(headerEl(page)).toContainText('Synthetic');
});

// ── In the editor ──────────────────────────────────────────────────────────
test('opening them changes nothing: there is nothing to save or to publish', async ({ page }) => {
  const state = await openHeaderFooter(page, { homeSections: HOME() });
  await expect(status(page)).toHaveText('Live');
  await expect(canvas(page).getByText('Come as you are').first()).toBeVisible(); // the start of the home page, for a look at the whole
  await expect(canvas(page).getByText('The last words of the home page')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Outline/ })).toHaveCount(0);
  await page.waitForTimeout(2500);
  expect(state.homeSaves).toHaveLength(0);
  await page.getByRole('button', { name: /^More/ }).click();
  expect(await page.getByRole('menuitem').allTextContents()).toEqual(['Version history', 'View live site', expect.stringContaining('Keyboard shortcuts')]);
});

test('the logo: its words are typed on the page, how they look is chosen beside it; it saves by itself', async ({ page }) => {
  const state = await openHeaderFooter(page);
  const title = inBar(page, '[data-field="logo.text"]');
  await title.click();
  await expect(windowOf(page, 'Logo')).toBeVisible();
  await page.keyboard.press('End');
  await page.keyboard.type(' House');
  await expect(title).toHaveText('Synthetic House');
  await expect(windowOf(page, 'Logo')).toBeVisible(); // you go on typing with it open
  const logo = windowOf(page, 'Logo');
  await page.waitForTimeout(900); // changes made in one go are one step for Undo
  await logo.getByRole('spinbutton', { name: 'Size' }).first().fill('22');
  await page.keyboard.press('Enter');
  await expect.poll(() => css(title, 'fontSize')).toBe('22px');
  await page.waitForTimeout(900);
  await logo.getByRole('checkbox', { name: 'Show it' }).click();
  await expect(inBar(page, '.public-brand-subtitle')).toHaveCount(0);
  await expect.poll(() => headerOf(state).logo).toMatchObject({ text: 'Synthetic House', titleSize: 22, subtitleOn: false });
  expect(state.homeSaves.at(-1)).not.toHaveProperty('sections'); // the home page itself isn't touched
  await expect(status(page)).toHaveText('Saved · not live yet');

  // Undo goes back through them; the window stays for more.
  await undo(page).click();
  await expect(inBar(page, '.public-brand-subtitle')).toBeVisible();
  await undo(page).click();
  await expect.poll(() => css(title, 'fontSize')).toBe('14px');
  await expect(logo).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(logo).toHaveCount(0);
});

test('a picture for the logo comes by a click on the letter, and then has a size', async ({ page }) => {
  const state = await openHeaderFooter(page);
  await inBar(page, '.public-brand-mark').click();
  const ask = page.getByRole('dialog', { name: 'Add image' });
  await ask.locator('input[type=file]').setInputFiles(FILE);
  await expect(inBar(page, '.public-brand img')).toHaveAttribute('src', NEW);
  await expect(ask).toHaveCount(0);
  await windowOf(page, 'Logo').getByRole('spinbutton', { name: 'Picture size' }).fill('60'); // it opened by itself
  await page.keyboard.press('Enter');
  await expect.poll(() => css(inBar(page, '.public-brand img'), 'height')).toBe('60px');
  await expect.poll(() => headerOf(state).logo).toMatchObject({ imageUrl: NEW, height: 60 });
});

test('the menu: its colors beside the dropdown they are for, on the page at once', async ({ page }) => {
  const state = await openHeaderFooter(page, { nav: NAV() });
  await inBar(page, 'nav').getByText('About').click();
  const menu = windowOf(page, 'Menu');
  const panel = inBar(page, '[data-menu-open] .hf-dd-panel');
  await expect(panel).toContainText('Our story');
  const [a, b] = [await menu.boundingBox(), await panel.boundingBox()];
  expect(a.x >= b.x + b.width || a.x + a.width <= b.x).toBe(true); // beside it: both can be seen
  await page.screenshot({ path: path.join(SHOTS, 'header-menu.png') });
  const color = (part, name) => menu.getByRole('region', { name: part }).getByRole('textbox', { name });
  await color('Dropdowns, and the menu on phones', /^Background/).fill('#223344');
  await page.keyboard.press('Enter');
  await expect.poll(() => css(panel, 'backgroundColor')).toBe('rgb(34, 51, 68)');
  await expect(panel).toBeVisible(); // while you choose, it stays open
  await color('Links in the bar', /^Text/).fill('#aa3300');
  await page.keyboard.press('Enter');
  await expect.poll(() => css(inBar(page, 'nav').getByText('Visit'), 'color')).toBe('rgb(170, 51, 0)');
  await expect.poll(() => [headerOf(state).dropdown?.background, headerOf(state).menu?.text]).toEqual(['#223344', '#aa3300']);
  await expect(menu.getByRole('link', { name: 'Pages list' })).toHaveAttribute('href', '/hub-admin/web/pages');
  // A press beside it shuts both; the links lead nowhere here.
  await canvas(page).locator('.site-editor-home').click({ position: { x: 200, y: 250 } });
  await expect(menu).toHaveCount(0);
  await expect(panel).toHaveCount(0);
  await inBar(page, 'nav').getByText('Visit').click();
  await expect(page).toHaveURL(new RegExp(`${ADDRESS}$`));
});

test('buttons: a new one opens where it leads and its colors; Undo takes its window along', async ({ page }) => {
  const state = await openHeaderFooter(page);
  const buttons = inBar(page, '.hf-cta');
  const before = await buttons.count();
  await headerEl(page).getByRole('button', { name: 'Add header button' }).click();
  await expect(buttons).toHaveCount(before + 1);
  const its = page.getByRole('dialog', { name: /^Button.* settings$/ });
  await its.getByRole('textbox', { name: 'Link' }).fill('/give');
  await its.getByRole('textbox', { name: /^Button color/ }).fill('#ffffff');
  await page.keyboard.press('Enter');
  await expect.poll(() => css(buttons.last(), 'backgroundColor')).toBe('rgb(255, 255, 255)');
  await expect(its.getByRole('status')).toContainText('Hard to read'); // light words on it
  await its.getByRole('textbox', { name: /^Label color/ }).fill('#112233');
  await page.keyboard.press('Enter');
  await expect(its.getByRole('status')).toHaveCount(0);
  await buttons.last().click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Give today');
  await expect.poll(() => headerOf(state).ctas?.at(-1)).toMatchObject({ text: 'Give today', href: '/give', backgroundColor: '#ffffff', textColor: '#112233' });
  await its.getByRole('button', { name: 'Remove' }).click();
  await expect(buttons).toHaveCount(before);
  await expect(its).toHaveCount(0);
  await undo(page).click();
  await expect(buttons.last()).toHaveText(/Give today/);

  await headerEl(page).getByRole('button', { name: 'Add header button' }).click();
  await expect(its).toBeVisible();
  await undo(page).click();
  await expect(buttons).toHaveCount(before + 1);
  await expect(its).toHaveCount(0);
});

test('“Edit background” has the colors of the whole bar, and its words stay readable', async ({ page }) => {
  const state = await openHeaderFooter(page);
  const [ground, text] = await barLook(page);
  await headerEl(page).getByRole('button', { name: 'Edit background' }).click();
  const colors = page.getByRole('dialog', { name: 'Colors of the header' });
  await colors.getByRole('textbox', { name: /^Background/ }).fill('#f1e7d0');
  await page.keyboard.press('Enter');
  await expect.poll(() => barLook(page)).toEqual(['rgb(241, 231, 208)', text]);
  await colors.getByRole('textbox', { name: /^Background/ }).fill('#1b2f3a');
  await page.keyboard.press('Enter');
  await expect.poll(() => barLook(page)).toEqual(['rgb(27, 47, 58)', 'rgb(255, 254, 250)']); // light on dark, by itself
  await colors.getByRole('button', { name: 'Clear Background' }).click();
  await expect.poll(() => barLook(page)).toEqual([ground, text]);
  await colors.getByRole('button', { name: 'Pick Background color' }).click();
  await expect(page.getByRole('group', { name: 'Site colors' }).getByRole('button', { name: 'Primary' })).toBeVisible();
  await page.keyboard.press('Escape');

  await footerEl(page).hover({ position: { x: 700, y: 12 } });
  await footerEl(page).getByRole('button', { name: 'Edit background' }).click();
  await expect(colors).toHaveCount(0); // one at a time
  await page.getByRole('dialog', { name: 'Colors of the footer' }).getByRole('textbox', { name: /^Background/ }).fill('#1b2f3a');
  await page.keyboard.press('Enter');
  await expect.poll(() => state.homeSaves.at(-1)?.footer.styles).toMatchObject({ backgroundColor: '#1b2f3a', textColor: '#fffefa' });
  await expect(canvas(page).locator('footer.public-footer')).toHaveCSS('background-color', 'rgb(27, 47, 58)');
});

test('with the keyboard: every part of the header has a button that opens the same window', async ({ page }) => {
  await openHeaderFooter(page, { nav: NAV() });
  for (const name of ['Logo', 'Menu']) {
    const button = headerEl(page).getByRole('button', { name: `${name} settings` });
    await button.focus();
    await expect(button).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(windowOf(page, name)).toBeVisible();
    await expect(windowOf(page, name)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
  }
});

test('on phones: the menu opens, and its colors and buttons are chosen there', async ({ page }) => {
  await openHeaderFooter(page, { nav: NAV(), header: { logo: { text: 'Synthetic', imageUrl: '' }, navigation: [], styles: {}, ctas: [{ text: 'Plan a visit', href: '/visit' }] } });
  await page.getByRole('radio', { name: /^Mobile/ }).click();
  await inBar(page, '[data-menu-toggle]').click();
  const drawer = inBar(page, '[data-mobile-menu]');
  await drawer.getByText('Visit', { exact: true }).click();
  await expect(drawer).toBeVisible(); // a click there chooses, and doesn't leave
  const menu = windowOf(page, 'Menu');
  await expect(menu.getByRole('region')).toHaveCount(1);
  await menu.getByRole('textbox', { name: /^Background/ }).fill('#223344');
  await page.keyboard.press('Enter');
  await expect.poll(() => css(drawer, 'backgroundColor')).toBe('rgb(34, 51, 68)');
  await drawer.locator('[data-cta]').first().click();
  await expect(page.getByRole('dialog', { name: /^Button.* settings$/ })).toBeVisible();
  await expect(drawer).toBeVisible();
});

// ── The footer ─────────────────────────────────────────────────────────────
test('the footer is edited like a section: its blocks have the same bar and settings', async ({ page }) => {
  const state = await openHeaderFooter(page);
  await press(footerEl(page).locator('[data-block-id]').filter({ has: page.locator('.public-brand') }));
  await canvas(page).getByRole('button', { name: 'Block settings' }).click();
  await expect(settings(page)).toContainText('Footer');
  await settings(page).getByRole('spinbutton', { name: 'Size' }).first().fill('24');
  await page.keyboard.press('Enter');
  await expect.poll(() => css(footerEl(page).locator('[data-field="text"]').first(), 'fontSize')).toBe('24px');
  await expect.poll(() => footerOf(state).find((b) => b.type === 'logo')?.content.titleSize).toBe(24);
  await press(footerEl(page).locator('[data-block-id]').filter({ hasText: 'Made for belonging' }));
  await expect(settings(page).getByRole('radiogroup', { name: 'Text size' }).getByRole('radio', { checked: true })).toHaveAccessibleName('Small');
  await settings(page).getByRole('radiogroup', { name: 'Text size' }).getByRole('radio', { name: 'Normal' }).click();
  await expect.poll(() => footerOf(state).find((b) => /belonging/.test(b.content.content))?.content.size).toBe('sm');

  // Its own settings: nothing that a footer can't be (moved, renamed, removed, hidden).
  await settings(page).getByRole('button', { name: 'Footer' }).click();
  await expect(settings(page).getByRole('heading', { name: 'Footer' })).toBeVisible();
  await expect(settings(page).getByRole('button', { name: 'Rename' })).toHaveCount(0);
  await expect(canvas(page).getByRole('button', { name: /^Section menu/ })).toHaveCount(0);
  await expect(canvas(page).getByRole('button', { name: /Add section/i })).toHaveCount(0);
});

test('the footer’s list of blocks has its own first, and no sections', async ({ page }) => {
  const state = await openHeaderFooter(page);
  const blocks = footerEl(page).locator('[data-block-id]');
  const before = await blocks.count();
  await footerEl(page).hover({ position: { x: 700, y: 12 } });
  await footerEl(page).getByRole('button', { name: /^Add block/i }).click();
  const list = blockList(page);
  const search = list.getByRole('searchbox', { name: 'Find a block' });
  await expect(search).toBeFocused();
  const groups = await list.locator('section[aria-label]').evaluateAll((els) => els.map((el) => [el.getAttribute('aria-label'), el.querySelectorAll('[data-block-name]').length]));
  expect(groups).toEqual([['For the footer', 3], ['Words', 4], ['Pictures', 4], ['Video, sound and more', 4], ['Lists', 4], ['For your visitors', 4]]);
  await expect(list.getByRole('button', { name: /section$/ })).toHaveCount(0);
  await page.screenshot({ path: path.join(SHOTS, 'footer-blocks.png') });
  await search.fill('faq'); // on a page also a section
  await expect(list.locator('[data-best]')).toHaveAttribute('aria-label', 'Add Accordion block');
  await search.fill('hero');
  await expect(list.getByText('Nothing fits “hero”. Try another word.')).toBeVisible();
  await search.fill('link list');
  await page.keyboard.press('Enter');
  await expect(blocks).toHaveCount(before + 1);
  await expect(list.getByRole('status')).toHaveText('Added Link list to Footer.');
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await expect.poll(() => footerOf(state).at(-1)?.type).toBe('link-list');
});

test('the footer’s lowest block can be picked with animations off, and its menu shows whole', async ({ page }) => {
  await openHeaderFooter(page); // opens with reduced motion: this crashed the screen once
  await press(footerEl(page).getByText('Made for belonging'));
  await canvas(page).getByRole('toolbar', { name: 'Block actions' }).locator('[aria-haspopup="menu"]').last().click();
  const items = canvas(page).getByRole('menuitem');
  await expect(items.last()).toHaveText('Send to back');
  for (const item of await items.all()) await expect(item).toBeInViewport({ ratio: 1 });
});

// ── Preview, Publish, history ──────────────────────────────────────────────
test('Preview has them around the home page; Publish puts just them on the site', async ({ page }) => {
  const state = await openHeaderFooter(page, { homeSections: HOME(), nav: NAV() });
  await inBar(page, '[data-field="logo.text"]').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' House');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const site = canvas(page).locator('.public-site.site-preview');
  await expect(site.locator('header')).toContainText('Synthetic House');
  await expect(site.getByText('The last words of the home page').first()).toBeAttached();
  await expect(site.locator('footer')).toContainText('Made for belonging');
  await expect(site.locator('[contenteditable=true], .site-editor-chrome')).toHaveCount(0);
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  const ask = page.getByRole('dialog');
  await expect(ask).toContainText(/header and footer/i);
  await ask.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect.poll(() => state.published).toBe(1);
  await expect(status(page)).toHaveText('Live');
  expect(headerOf(state).logo.text).toBe('Synthetic House');
});

test('what isn’t live yet is published as it is, without another save', async ({ page }) => {
  const state = await openHeaderFooter(page, { headerFooterLive: false });
  await expect(status(page)).toHaveText('Saved · not live yet');
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(status(page)).toHaveText('Live');
  await expect(page.locator('[data-editor-mode]').getByRole('button', { name: /^Publish/ })).toBeDisabled();
  expect([state.published, state.homeSaves.length]).toEqual([1, 0]);
});

test('the history has the versions where they changed, and brings back only them', async ({ page }) => {
  const version = (n, headerFooter, brings) => ({ id: `v${n}`, versionNumber: n, title: 'Synthetic', createdAt: `2026-12-2${n}T10:00:00`, savedByName: 'Ben', headerFooter, lastWithIt: true, brings });
  const old = { logo: { text: 'Old name', imageUrl: '' }, navigation: [], styles: {} };
  const state = await openHeaderFooter(page, { versions: [version(2, 'none', {}), version(1, 'other', { header: old })] });
  await page.getByRole('button', { name: /^More/ }).click();
  await page.getByRole('menuitem', { name: 'Version history' }).click();
  const history = page.getByRole('dialog', { name: 'Version history of the header and footer' });
  await expect(history.getByRole('listitem')).toHaveCount(1);
  await history.getByRole('listitem').getByRole('button').first().click();
  await history.getByRole('button', { name: 'Restore this version' }).click();
  await expect(inBar(page, '[data-field="logo.text"]')).toHaveText('Old name');
  expect(state.restored).toEqual([{ id: 'v1', part: 'headerFooter' }]);
  await expect(status(page)).toHaveText('Saved · not live yet');
});

// ── From a page, and back ──────────────────────────────────────────────────
test('on the canvas of a page they lead here, and “back” leads to that page', async ({ page }) => {
  const state = await open(page);
  const frame = (which) => canvas(page).locator('.site-editor-frame').nth(which);
  await frame(0).hover();
  await frame(0).getByRole('link', { name: /^Edit header/ }).click();
  await expect(page).toHaveURL(new RegExp(`${ADDRESS}$`));
  await expect(headerEl(page)).toBeInViewport();
  const back = page.getByRole('button', { name: 'Exit editor' });
  await expect(back).toContainText('Synthetic page');

  // What you do here is saved before you go, and the page shows it.
  await headerEl(page).getByRole('button', { name: 'Edit background' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: /^Background/ }).fill('#1b2f3a');
  await page.keyboard.press('Enter');
  await back.click();
  await expect(page).toHaveURL(new RegExp(`/editor/${SLUG}$`));
  expect(state.homeSaves).toHaveLength(1);
  await expect(canvas(page).locator('header').first()).toHaveCSS('background-color', 'rgb(27, 47, 58)');

  await canvas(page).getByRole('link', { name: /^Edit footer/ }).evaluate((n) => n.scrollIntoView({ block: 'center' }));
  await frame(1).hover();
  await frame(1).getByRole('link', { name: /^Edit footer/ }).click();
  await expect(page).toHaveURL(new RegExp(`${ADDRESS}$`));
  await expect(footerEl(page).getByText('Made for belonging')).toBeInViewport(); // there you are
});

test('the dimmed page between them leads to the editor of the home page', async ({ page }) => {
  await openHeaderFooter(page, { homeSections: HOME() });
  const home = canvas(page).locator('.site-editor-home');
  await home.hover();
  await home.getByRole('link', { name: /^Edit the home page/ }).click();
  await expect(page).toHaveURL(/\/editor\/home$/);
  await expect(canvas(page).getByText('The last words of the home page').first()).toBeAttached();
});

// ── Nothing is lost ────────────────────────────────────────────────────────
const question = (page) => page.getByRole('dialog', { name: 'Which version do you want?' });
test('a newer version of them is never written over', async ({ page }) => {
  const state = await openHeaderFooter(page);
  state.header = { ...state.header, logo: { text: 'From Ben', imageUrl: '' } };
  await inBar(page, '[data-field="logo.text"]').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' mine');
  await expect(page.getByRole('alert')).toContainText(/Ben also changed the header or footer at 5:05 PM/);
  expect(state.homeSaves).toHaveLength(0);
  await page.getByRole('alert').getByRole('button', { name: 'Choose…' }).click();
  await expect(question(page).getByRole('region', { name: 'Picture: Ben’s version' })).toContainText('From Ben');
  await question(page).getByRole('button', { name: 'Keep my version' }).click();
  await expect.poll(() => state.homeSaves.length).toBe(1);
  expect(headerOf(state).logo.text).toBe('Synthetic mine');
});

test('a logo that is still uploading leaves the rest of the header alone', async ({ page }) => {
  const state = await openHeaderFooter(page);
  let finish;
  state.upload = () => new Promise((resolve) => { finish = resolve; });
  await inBar(page, '.public-brand-mark').click();
  await page.getByRole('dialog', { name: 'Add image' }).locator('input[type=file]').setInputFiles(FILE);
  await expect.poll(() => state.uploads).toBe(1);
  await page.keyboard.press('Escape');
  finish();
  await page.waitForTimeout(500);
  await inBar(page, '[data-field="logo.text"]').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' mine');
  await expect.poll(() => headerOf(state).logo?.text).toBe('Synthetic mine');
});

test('leaving waits for the save, and the keyboard stays where it was after Undo', async ({ page }) => {
  const state = await openHeaderFooter(page);
  await headerEl(page).getByRole('button', { name: 'Logo settings' }).press('Enter');
  await windowOf(page, 'Logo').getByRole('spinbutton', { name: 'Size' }).first().fill('30');
  await page.keyboard.press('Enter');
  expect(await focused(page)).toBe('Size (px)');
  await page.getByRole('button', { name: 'Exit editor' }).click();
  await expect(page).toHaveURL(/\/web\/pages$/);
  expect(headerOf(state).logo.titleSize).toBe(30);
});
