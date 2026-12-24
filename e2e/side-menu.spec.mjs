// The admin's side menu: the apps, and inside one its name and its sections.
// It goes with the page: whatever is open, the menu is where you are.
import { test, expect } from './made-up-editor.mjs';
import { mockFiles } from './made-up-files.mjs';

test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

const EVERY = ['web', 'forms', 'email', 'directory', 'portal'];
const APPS = [['Website', 'web'], ['Form Builder', 'forms'], ['Email Sender', 'email'], ['Directory', 'directory'], ['Portal', 'portal']];
const menu = (page) => page.locator('aside[aria-label="Main navigation"]');
const row = (page) => menu(page).locator('li a, button:not([aria-label])'); // without the X of a small window
const rows = (page) => row(page).evaluateAll((all) => all.map((el) => el.textContent.trim()));
const link = (page, name) => menu(page).getByRole('link', { name, exact: true });
const allApps = (page) => menu(page).getByRole('button', { name: 'All apps' });
const marked = (page) => menu(page).locator('[aria-current]').evaluateAll((all) => all.map((el) => `${el.textContent.trim()}: ${el.getAttribute('aria-current')}`));
const path = (page) => new URL(page.url()).pathname;
const focus = (page) => page.evaluate(() => document.activeElement.getAttribute('aria-label') || document.activeElement.textContent.trim());

async function open(page, address, { permissions = EVERY, roles = ['editor'], width = 1440, height = 900 } = {}) {
  await page.setViewportSize({ width, height });
  await mockFiles(page);
  await page.route((url) => /^\/api\/(?!web|auth)/.test(url.pathname), (route) => route.fulfill({ json: /directory\/stats$/.test(route.request().url()) ? { totalActive: 0, districtsCovered: 0, byDistrict: [], recentlyAdded: [], pending: [] } : [] }));
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: { user: { id: 'u', username: 'ann', email: 'ann@example.test', name: 'Ann', roles, permissions, preferences: {} } } }));
  await page.goto(address);
  await expect(menu(page)).toBeAttached();
}

test('one click on an app opens it: its page and its sections, together', async ({ page }) => {
  await open(page, '/hub-admin/welcome');
  await expect(link(page, 'Website')).toBeVisible();
  expect(await rows(page)).toEqual(APPS.map(([name]) => name));
  expect(await marked(page)).toEqual([]);
  for (const [name, id] of APPS) {
    await page.goto('/hub-admin/welcome');
    await link(page, name).click();
    await expect.poll(() => path(page)).toBe(`/hub-admin/${id}/dashboard`);
    await expect(allApps(page)).toBeVisible();
    const [back, first, ...sections] = await rows(page);
    expect([back, first]).toEqual(['All apps', name]);
    expect(sections.length, name).toBeGreaterThan(0);
    expect(sections).not.toContain('Dashboard');
    expect(await marked(page)).toEqual([`${name}: page`]);
  }
});

test('the name of an app leads to its first page; the page you are on is marked, sign and words alike', async ({ page }) => {
  await open(page, '/hub-admin/web/assets');
  await expect(allApps(page)).toBeVisible();
  expect(await rows(page)).toEqual(['All apps', 'Website', 'Pages', 'Styles', 'Assets', 'Templates']);
  expect(await marked(page)).toEqual(['Assets: page']);
  const colors = (name) => link(page, name).evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el.querySelector('svg')).color]);
  const [words, sign] = await colors('Assets');
  expect(sign).toBe(words);
  await link(page, 'Website').click();
  await expect.poll(() => path(page)).toBe('/hub-admin/web/dashboard');
  await expect.poll(() => marked(page)).toEqual(['Website: page']);
  // A page below a section is in that section.
  await page.goto('/hub-admin/email/campaigns/new');
  await expect.poll(() => marked(page)).toEqual(['Campaigns: page']);
  await expect.poll(async () => { const [a, b] = await colors('Campaigns'); return a === b; }).toBe(true);
});

test('"All apps" is a look at the list: the page stays as it is, and the way back is one click', async ({ page }) => {
  await open(page, '/hub-admin/web/assets');
  const find = page.getByLabel('Find by name');
  await find.fill('lake');
  await allApps(page).click();
  await expect.poll(() => rows(page)).toEqual(APPS.map(([name]) => name));
  expect(await marked(page)).toEqual(['Website: true']);
  expect(path(page)).toBe('/hub-admin/web/assets');
  await expect(find).toHaveValue('lake');
  await link(page, 'Website').click();
  await expect(allApps(page)).toBeVisible();
  expect(await marked(page)).toEqual(['Assets: page']);
  expect(path(page)).toBe('/hub-admin/web/assets');
  await expect(find).toHaveValue('lake');

  // To another app, and back with the browser: the menu is where the page is.
  await allApps(page).click();
  await link(page, 'Directory').click();
  await expect.poll(() => marked(page)).toEqual(['Directory: page']);
  await page.goBack();
  await expect.poll(() => marked(page)).toEqual(['Assets: page']);
  await expect(allApps(page)).toBeVisible();
});

test('by keyboard: the focus goes along', async ({ page }) => {
  await open(page, '/hub-admin/web/assets');
  await allApps(page).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => focus(page)).toBe('Website');
  await page.keyboard.press('Enter');
  await expect(allApps(page)).toBeVisible();
  expect(await focus(page)).toBe('Website');
  await page.keyboard.press('Tab');
  expect(await focus(page)).toBe('Pages');
  await allApps(page).focus();
  await page.keyboard.press('Enter');
  await link(page, 'Email Sender').focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => path(page)).toBe('/hub-admin/email/dashboard');
  await expect(allApps(page)).toBeVisible();
  expect(await focus(page)).toBe('Email Sender');
});

test('it slides from one level to the other, and not when a page opens', async ({ page }) => {
  await open(page, '/hub-admin/web/assets');
  const slide = () => menu(page).locator('> div').last().evaluate((el) => getComputedStyle(el).animationName);
  await expect(allApps(page)).toBeVisible();
  expect(await slide()).toBe('none');
  await link(page, 'Styles').click();
  await expect.poll(() => marked(page)).toEqual(['Styles: page']);
  expect(await slide()).toBe('none');
  await allApps(page).click();
  expect(await slide()).toBe('drillBack');
  await link(page, 'Website').click();
  expect(await slide()).toBe('drillIn');
});

test('someone with one app has its sections, everywhere, and no list of one', async ({ page }) => {
  await open(page, '/hub-admin/welcome', { permissions: ['web'] });
  await expect(link(page, 'Website')).toBeVisible();
  expect(await rows(page)).toEqual(['Website', 'Pages', 'Styles', 'Assets', 'Templates']);
  expect(await marked(page)).toEqual([]);
  await link(page, 'Assets').click();
  await expect.poll(() => marked(page)).toEqual(['Assets: page']);
  await expect(allApps(page)).toHaveCount(0);
});

test('"Users & Roles" is for those who manage them; without any app the menu is empty', async ({ page }) => {
  await open(page, '/hub-admin/admin/users', { roles: ['super_admin'], permissions: [] });
  await expect.poll(() => marked(page)).toEqual(['Users & Roles: page']);
  expect(await rows(page)).toEqual([...APPS.map(([name]) => name), 'Users & Roles']);
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: { user: { id: 'u', username: 'ann', email: 'ann@example.test', name: 'Ann', roles: ['editor'], permissions: [], preferences: {} } } }));
  await page.goto('/hub-admin/welcome');
  await expect(page.getByRole('heading', { name: /Welcome back/ })).toBeVisible();
  expect(await rows(page)).toEqual([]);
  await expect(menu(page).getByRole('heading')).toHaveCount(0);
});

test('on a phone it opens over the page, and is not there when it is shut', async ({ page }) => {
  await open(page, '/hub-admin/welcome', { width: 390, height: 780 });
  const button = page.getByRole('button', { name: 'Open navigation menu' });
  await expect(button).toBeVisible();
  await expect(link(page, 'Website')).toBeHidden();
  const inMenu = () => menu(page).evaluate((el) => el.contains(document.activeElement));
  for (let i = 0; i < 12; i += 1) { await page.keyboard.press('Tab'); expect(await inMenu()).toBe(false); }

  // Escape shuts it, and the focus is where it was.
  await button.click();
  await expect(link(page, 'Website')).toBeVisible();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  expect(await inMenu()).toBe(true);
  await page.keyboard.press('Escape');
  await expect(link(page, 'Website')).toBeHidden();
  expect(await focus(page)).toBe('Open navigation menu');

  // An app: its page behind, its sections in the menu. A section: the page.
  await button.click();
  await link(page, 'Website').click();
  await expect.poll(() => path(page)).toBe('/hub-admin/web/dashboard');
  await expect(link(page, 'Assets')).toBeVisible();
  expect(await focus(page)).toBe('Website');
  await link(page, 'Assets').click();
  await expect.poll(() => path(page)).toBe('/hub-admin/web/assets');
  await expect(link(page, 'Assets')).toBeHidden();
  await button.click();
  expect(await focus(page)).toBe('Assets'); // you are here
  await link(page, 'Website').click(); // the app's own page is a page too
  await expect.poll(() => path(page)).toBe('/hub-admin/web/dashboard');
  await expect(link(page, 'Assets')).toBeHidden();

  // Beside it, or past its end with Tab: shut.
  await button.click();
  await page.mouse.click(370, 500);
  await expect(link(page, 'Assets')).toBeHidden();
  await button.click();
  await link(page, 'Templates').focus();
  await page.keyboard.press('Tab');
  await expect(link(page, 'Assets')).toBeHidden();
  expect(await inMenu()).toBe(false);
});

test('every row is as high and starts at the same place, on both levels', async ({ page }) => {
  await open(page, '/hub-admin/web/assets', { roles: ['super_admin'] });
  await expect(allApps(page)).toBeVisible();
  const places = () => row(page).evaluateAll((all) => all.map((el) => {
    const range = document.createRange(); range.selectNodeContents([...el.childNodes].find((n) => n.nodeType === 3 || n.textContent.trim()));
    return `${el.offsetHeight} high, words from ${Math.round(range.getBoundingClientRect().left)}`;
  }));
  const same = Array(6).fill('44 high, words from 52');
  await expect.poll(places).toEqual(same);
  await allApps(page).click();
  await expect(allApps(page)).toHaveCount(0);
  await expect.poll(places).toEqual(same); // when it has slid in
});
