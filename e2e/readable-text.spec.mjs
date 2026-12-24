// Text in the admin is readable: 4.5:1 against what is behind it (3:1 when
// large), in the light and the dark theme. White on the main button colour is
// the brand's own and left out. Only reads: every request that saves is refused.
import { test, expect } from '@playwright/test';
import { authenticate } from './helpers.mjs';

const SCREENS = ['welcome', 'web/dashboard', 'web/pages', 'web/pages/header-footer', 'web/styles', 'web/assets', 'forms/dashboard', 'forms/list', 'email/dashboard', 'email/lists', 'email/builder', 'directory/dashboard', 'admin/users', 'settings'];

const setTheme = (page, theme) => page.evaluate((name) => {
  document.documentElement.classList.remove('light', 'dark');
  document.documentElement.classList.add(name);
}, theme);

const faintText = (page) => page.evaluate(() => {
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const paint = (colours) => {
    canvas.clearRect(0, 0, 1, 1);
    for (const c of colours) { canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); }
    return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3);
  };
  const light = (rgb) => {
    const [r, g, b] = rgb.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const main = paint([`hsl(${getComputedStyle(document.documentElement).getPropertyValue('--primary')})`]).join();
  const out = new Set(); let checked = 0;
  const check = (el, words, colour) => {
    // The sample button in the email builder has the colours the author gave it.
    if (!el.getClientRects().length || el.closest('.sr-only, option, [aria-hidden=true], :disabled, .public-site, [style*="background-color: rgb(13, 148, 136)"]')) return;
    const behind = [];
    for (let up = el; up; up = up.parentElement) behind.unshift(getComputedStyle(up).backgroundColor);
    const back = paint(['#fff', ...behind]);
    if (back.join() === main) return;
    const [a, b] = [light(back), light(paint([`rgb(${back.join()})`, colour]))].sort((x, y) => y - x);
    const { fontSize, fontWeight } = getComputedStyle(el); const px = parseFloat(fontSize);
    const ratio = (a + 0.05) / (b + 0.05); checked += 1;
    if (ratio < (px >= 24 || (px >= 18.66 && Number(fontWeight) >= 700) ? 3 : 4.5) - 0.005) out.add(`${words.trim().slice(0, 40)}: ${ratio.toFixed(2)}`);
  };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    const el = node.parentElement;
    if (node.data.trim() && !['SCRIPT', 'STYLE'].includes(el.tagName)) check(el, node.data, getComputedStyle(el).color);
  }
  for (const field of document.querySelectorAll('input[placeholder], textarea[placeholder]')) {
    if (!field.value) check(field, field.placeholder, getComputedStyle(field, '::placeholder').color);
  }
  return { checked, out: [...out] };
});

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => (['GET', 'HEAD', 'OPTIONS'].includes(route.request().method()) ? route.fallback() : route.abort()));
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = '*, *::before, *::after { transition: none !important; }';
    document.head.append(style);
  }));
});

for (const screen of SCREENS) {
  test(`readable text: ${screen}`, async ({ context, page }) => {
    await authenticate(context);
    await page.goto(`/hub-admin/${screen}`);
    await expect(page.locator('main').first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    await expect.poll(async () => (await faintText(page)).checked, { message: 'the screen has its texts' }).toBeGreaterThan(8);
    for (const theme of ['light', 'dark']) {
      await setTheme(page, theme);
      expect((await faintText(page)).out, theme).toEqual([]);
    }
  });
}

test('readable text: the window for a new mailing list', async ({ context, page }) => {
  await authenticate(context);
  await page.goto('/hub-admin/email/lists');
  await page.getByRole('button', { name: 'New List' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  for (const theme of ['light', 'dark']) {
    await setTheme(page, theme);
    expect((await faintText(page)).out, theme).toEqual([]);
  }
});

test('visitor pages keep their own text colours', async ({ page }) => {
  const colours = () => page.evaluate(() => {
    const probe = document.body.appendChild(document.createElement('p'));
    const seen = ['text-primary', 'text-success', 'text-danger', 'text-muted', 'text-subtle'].map((c) => { probe.className = c; return getComputedStyle(probe).color; });
    const plain = ['--primary', '--success', '--danger'].map((v) => { probe.className = ''; probe.style.color = `hsl(var(${v}))`; return getComputedStyle(probe).color; });
    probe.remove(); return { seen, plain };
  });
  await page.goto('/directory/login');
  await expect(page.locator('body')).toHaveClass(/visitor-page/);
  const visitor = await colours();
  expect(visitor.seen.slice(0, 3)).toEqual(visitor.plain);
  await page.goto('/login');
  await expect(page.locator('form')).toBeVisible();
  await expect(page.locator('body')).not.toHaveClass(/visitor-page/);
  const admin = await colours();
  admin.seen.forEach((colour, i) => expect(colour).not.toBe(visitor.seen[i]));
});
