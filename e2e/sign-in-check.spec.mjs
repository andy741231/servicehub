// Who has to sign in, and who doesn't. A server that is away for a moment (it
// restarts, an update goes live) says nothing about the person, and a sign-in that
// ran out is renewed: neither sends anyone to the sign-in page.
import { test, expect } from './made-up-editor.mjs';
import { mockFiles } from './made-up-files.mjs';
import { faintText } from './helpers.mjs';

const ASKED_FOR = '/hub-admin/web/assets';
const NOBODY = { status: 401, json: { error: 'Access denied. No token provided.' } };

test('two failed answers, then the user: the page that was asked for opens', async ({ page }) => {
  await mockFiles(page);
  let asked = 0;
  // As the client server answers while the API is away: 500, and nothing in it.
  await page.route('**/api/auth/me', (route) => ((asked += 1) <= 2 ? route.fulfill({ status: 500, body: '' }) : route.fallback()));
  const addresses = [];
  page.on('framenavigated', (frame) => addresses.push(new URL(frame.url()).pathname));

  await page.goto(ASKED_FOR);
  await expect(page.getByText('Loading', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Find by name')).toBeVisible();
  expect(asked).toBe(3);
  expect([...new Set(addresses)]).toEqual([ASKED_FOR]); // no detour by the sign-in page
  await expect(page.getByText('You have been logged out')).toHaveCount(0);
});

test('still away after half a minute: it says so, and "Try again" opens the page', async ({ page }) => {
  await page.clock.install();
  await mockFiles(page);
  let away = true;
  await page.route('**/api/auth/me', (route) => (away ? route.abort() : route.fallback()));
  await page.goto(ASKED_FOR);
  const message = page.getByRole('heading', { name: 'Service Hub can’t be reached' });
  await expect.poll(async () => { await page.clock.fastForward(5000); return message.isVisible(); }, { intervals: [50] }).toBe(true);
  expect(new URL(page.url()).pathname).toBe(ASKED_FOR);

  for (const theme of ['light', 'dark']) {
    await page.evaluate((name) => { const { classList } = document.documentElement; classList.remove('light', 'dark'); classList.add(name); }, theme);
    expect(await faintText(page, '[role="status"]'), theme).toEqual({ checked: 2, out: [] });
  }
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeFocused();
  away = false;
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Find by name')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(ASKED_FOR);
});

test('the sign-in ran out: a reload renews it, also when the server is away for a moment', async ({ page }) => {
  await mockFiles(page);
  await page.goto(ASKED_FOR);
  await expect(page.getByLabel('Find by name')).toBeVisible();

  let ranOut = true;
  let renewals = 0;
  await page.route('**/api/auth/me', (route) => (ranOut ? route.fulfill(NOBODY) : route.fallback()));
  await page.route('**/api/auth/refresh', (route) => {
    renewals += 1;
    if (renewals === 1) return route.fulfill({ status: 500, body: '' });
    ranOut = false;
    return route.fulfill({ json: { message: 'Signed in' } });
  });
  const addresses = [];
  page.on('framenavigated', (frame) => addresses.push(new URL(frame.url()).pathname));
  await page.reload();
  await expect(page.getByLabel('Find by name')).toBeVisible();
  expect(renewals).toBe(2);
  expect([...new Set(addresses)]).toEqual([ASKED_FOR]);
});

test('the sign-in runs out while the server is away: the admin stays open, and goes on when it is back', async ({ page }) => {
  await mockFiles(page);
  await page.goto(ASKED_FOR);
  await expect(page.getByLabel('Find by name')).toBeVisible();

  let away = true;
  let ranOut = true;
  await page.route('**/api/web/**', (route) => (ranOut ? route.fulfill(NOBODY) : route.fallback()));
  await page.route('**/api/auth/refresh', (route) => {
    if (away) return route.abort();
    ranOut = false;
    return route.fulfill({ json: { message: 'Signed in' } });
  });
  const menu = page.getByLabel('Main navigation');
  await menu.getByRole('link', { name: 'Styles', exact: true }).click();
  await menu.getByRole('link', { name: 'Assets', exact: true }).click();
  await expect(page.getByText('Couldn’t load your files')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(ASKED_FOR);

  away = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByLabel('Find by name')).toBeVisible();
});

test('the link on the church members’ sign-in page opens the admin’s', async ({ page }) => {
  let nobody = true;
  await mockFiles(page);
  await page.route('**/api/directory/auth/helpers', (route) => route.fulfill({ json: { helpers: [] } }));
  await page.route('**/api/auth/me', (route) => (nobody ? route.fulfill(NOBODY) : route.fallback()));
  const link = page.getByRole('link', { name: 'Service Hub admin sign-in' });
  await page.goto('/directory/login');
  await link.click();
  await expect(page.getByLabel('Username')).toBeVisible();

  // Someone who is signed in goes right on.
  nobody = false;
  await page.goto('/directory/login');
  await link.click();
  await expect(page).toHaveURL(/\/hub-admin\/welcome$/);
});
