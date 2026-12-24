/**
 * Shared helpers for the end-to-end tests.
 *
 * The tests run against a local dev stack (client + server + database). They
 * authenticate by minting a short-lived session cookie for E2E_USERNAME with
 * the local JWT_SECRET (dev only), and work on a temporary page that is
 * created unpublished + hidden from the nav and deleted afterwards — real
 * site pages are never touched.
 */
import fs from 'node:fs';
import { expect } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jwt from 'jsonwebtoken';
import prismaPkg from '@prisma/client';

const { PrismaClient } = prismaPkg;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Load .env (without overriding real environment variables).
const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

export const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:3000';
const prisma = new PrismaClient();

let cachedToken = null;
/** Session cookie value for E2E_USERNAME (must be an admin). */
export async function sessionToken() {
  if (cachedToken) return cachedToken;
  const username = process.env.E2E_USERNAME;
  if (!username) throw new Error('Set E2E_USERNAME to the username of a local admin account (see e2e/README.md).');
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not set (.env).');
  const user = await prisma.user.findFirst({ where: { username } });
  if (!user) throw new Error(`E2E_USERNAME "${username}" not found in the database.`);
  cachedToken = jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: '30m' });
  return cachedToken;
}

/**
 * Sign the browser in, with the editor's settings panel open: most suites look
 * at it. (By itself the editor starts without it.)
 */
export async function authenticate(context) {
  const { hostname } = new URL(BASE_URL);
  await context.addCookies([{ name: 'token', value: await sessionToken(), domain: hostname, path: '/' }]);
  await context.addInitScript(() => {
    try { if (!localStorage.getItem('webEditor.settingsPanel')) localStorage.setItem('webEditor.settingsPanel', '1'); } catch { /* ignore */ }
  });
}

export async function api(method, url, body) {
  const res = await fetch(`${BASE_URL}/api/web${url}`, {
    method,
    headers: { cookie: `token=${await sessionToken()}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${url} → ${res.status} ${JSON.stringify(data)}`);
  return data;
}

// ── Fixture page ──────────────────────────────────────────────────────────
const full = (rowStart, rows) => ({ colStart: 1, colEnd: 25, rowStart, rowEnd: rowStart + rows, zIndex: 0 });
const GRID = { gridColumns: 24, rowHeight: 80, gap: { horizontal: 8, vertical: 8 }, fillScreen: false, minHeight: 320, verticalAlignment: 'top' };

export const FIXTURE_SECTIONS = [
  { fluidConfig: GRID, paddingTop: 80, paddingBottom: 80, blocks: [
    { type: 'hero', fluid: full(1, 5), content: { title: 'A place to <i>belong.</i>', subtitle: 'A welcoming community for every generation.' } },
  ] },
  { fluidConfig: GRID, paddingTop: 0, paddingBottom: 0, blocks: [
    { type: 'trust-bar', fluid: full(1, 2), content: { items: [{ number: '01', label: 'One community' }, { number: '03', label: 'Ways to connect' }, { number: '∞', label: 'Room for you' }] } },
  ] },
  { fluidConfig: GRID, paddingTop: 0, paddingBottom: 0, blocks: [
    { type: 'features', fluid: full(1, 8), content: { eyebrow: 'Life together', title: 'Find your place.', subtitle: 'A next step for everyone.', numbered: true, items: [
      { number: '01', title: 'Worship', text: 'Music, teaching and prayer.' },
      { number: '02', title: 'Groups', text: 'Friendships around shared meals.' },
      { number: '03', title: 'Serve', text: 'Make a difference nearby.' },
    ] } },
  ] },
  { fluidConfig: GRID, paddingTop: 30, paddingBottom: 30, blocks: [
    { type: 'split-banner', fluid: full(1, 6), content: { eyebrow: 'Your first Sunday', title: 'Come curious.', body: 'No pressure.', buttonText: 'What to expect', buttonLink: '/visit', buttonVariant: 'gold', times: [{ label: 'Sunday', value: '9:00 AM' }] } },
  ] },
  { fluidConfig: GRID, paddingTop: 0, paddingBottom: 0, blocks: [
    { type: 'events', fluid: full(1, 6), content: { eyebrow: 'Coming up', title: 'Make room.', items: [
      { date: 'AUG 18', title: 'Picnic', description: 'Bring a blanket.', time: '12:30 PM' },
      { date: 'AUG 28', title: 'Midweek', description: 'A meal together.', time: '6:30 PM' },
    ] } },
  ] },
];

/** Create the temporary page (unpublished, hidden from nav). */
export async function createFixturePage() {
  const slug = `e2e-editor-${Date.now()}`;
  const page = await prisma.webPage.create({
    data: { slug, title: 'E2E editor page', template: 'modern', isPublished: false, hideFromNav: true },
  });
  await resetFixturePage(slug);
  return { slug, id: page.id };
}

/** Put the fixture content back (one explicit save). */
export async function resetFixturePage(slug) {
  await api('PUT', `/${slug}`, { header: {}, footer: {}, sections: FIXTURE_SECTIONS });
}

/**
 * Put an older kind of block (Quote, Contact, Features, Spacer…) below what is
 * in section `n` of the fixture page: these are no longer in the block list,
 * but pages that have one keep it. Open the editor after this.
 */
export async function putBlock(slug, n, type, content, rows = 4) {
  const sections = JSON.parse(JSON.stringify(FIXTURE_SECTIONS));
  const { blocks } = sections[n - 1];
  blocks.push({ type, content, fluid: full(Math.max(...blocks.map((b) => b.fluid.rowEnd)), rows) });
  await api('PUT', `/${slug}`, { header: {}, footer: {}, sections });
}

export async function deleteFixturePage(id) {
  try { await api('DELETE', `/pages/${id}`); } finally { await prisma.$disconnect(); }
}

export const getPage = (slug) => api('GET', `/admin/${slug}`);

/** Paths where two values differ (for "exactly this changed" assertions). */
export function diffPaths(a, b, p = '') {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].flatMap((k) => diffPaths(a[k], b[k], p ? `${p}.${k}` : k));
  }
  return [p];
}

/** Comparable section data (drops server-generated ids/order/timestamps). */
export function comparable(sections) {
  return sections.map((s) => ({
    fluidConfig: s.fluidConfig, paddingTop: s.paddingTop, paddingBottom: s.paddingBottom, backgroundColor: s.backgroundColor ?? null,
    blocks: (s.blocks || []).map((b) => ({ type: b.type, content: b.content, fluid: b.fluid, fluidMobile: b.fluidMobile ?? null, style: b.style ?? null })),
  }));
}

// ── Editor page helpers ───────────────────────────────────────────────────
export const canvas = (page) => page.frameLocator('iframe[title="Page canvas"]');

/** Open the editor top bar's More menu (and prove it opened). */
export async function openEditorMoreMenu(page) {
  await page.getByRole('button', { name: 'More actions' }).click();
  const menu = page.getByRole('menu', { name: 'More actions' });
  await expect(menu).toBeVisible();
  return menu;
}

/** Choose an item from the editor top bar's More menu. */
export async function clickEditorMoreMenuItem(page, name, options = {}) {
  const menu = await openEditorMoreMenu(page);
  await menu.getByRole('menuitem', { name, exact: true, ...options }).click();
}

export async function openEditor(page, slug) {
  await page.goto(`/hub-admin/web/editor/${slug}`);
  await canvas(page).locator('.public-site.site-editor').waitFor();
}

export const block = (page, label) => canvas(page).locator(`[role="group"][aria-label^="${label} block"]`).first();
export const section = (page, n) => canvas(page).locator(`[role="group"][aria-label^="Section ${n}"]`);
/**
 * What the inspector is showing, from its breadcrumb (Page › Section 2 ›
 * Trust bar): "Trust bar block", "Section 2" or "Page" — the wording the
 * tests have always matched.
 */
export const inspectorTitle = async (page) => {
  const crumbs = page.getByRole('complementary', { name: 'Inspector' }).locator('nav[aria-label="Selection"] li');
  const texts = (await crumbs.allTextContents().catch(() => [])).map((t) => t.trim());
  if (texts.length === 3) return `${texts[2]} block`;
  return texts[texts.length - 1] ?? null;
};

/**
 * The section controls ("+ Add block", "Settings", …) — on the section
 * under the pointer, else on the selected section (in the canvas).
 */
export const sectionTools = (page) => canvas(page).getByRole('toolbar', { name: 'Section tools' });

/** The buttons of the selected block. "+ Add …" has what the block doesn't have yet. */
export const blockBar = (page) => canvas(page).getByRole('toolbar', { name: 'Block actions' });

/** Select a block by clicking near its bottom-right corner (clear of text and handles). */
export async function selectBlock(page, label) {
  const b = block(page, label);
  // Centre it: a block at the top edge sits under the sticky editor toolbar.
  await b.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const box = await b.boundingBox();
  await page.mouse.click(box.x + box.width - 30, box.y + box.height - 20);
  return b;
}

/**
 * Select a section — by keyboard (sections are focusable and Enter selects
 * them), which works even when blocks cover every pixel — and point at it,
 * so its controls show there (they follow the pointer from section to
 * section).
 */
export async function selectSection(page, s) {
  await s.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await s.focus();
  await s.press('Enter');
  await expect(s).toHaveAttribute('aria-current', 'true');
  await hoverSection(page, s);
}

/** Point at a section (its left edge, half-way down), showing its controls. */
export async function hoverSection(page, s) {
  const box = await s.boundingBox();
  await page.mouse.move(box.x + 6, box.y + Math.min(box.height / 2, 120));
  await expect(s.getByRole('toolbar', { name: 'Section tools' })).toBeVisible();
}

/** A tile in the block list, searched for first so that it is on screen. */
export async function pickBlock(page, name) {
  const picker = page.getByRole('complementary', { name: 'Add block' });
  await picker.getByRole('searchbox').fill(name);
  return picker.getByRole('button', { name: `Add ${name} block`, exact: true });
}

/** Resolves when the next save of `slug` has completed. */
export const nextSave = (page, slug) => page.waitForResponse(
  (r) => r.request().method() === 'PUT' && r.url().endsWith(`/api/web/${slug}`) && r.ok(),
  { timeout: 15000 },
);

/** Open a collapsed group in the settings panel (it stays open for the next block). */
export async function openSettingsGroup(page, title) {
  const head = page.getByRole('complementary', { name: 'Inspector' }).getByRole('button', { name: new RegExp(`^${title}`) });
  if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click();
}

/**
 * Text that is hard to read: every bit of it under `selector` against the
 * background really behind it. { checked, out: ['words: ratio'] }. `skip`
 * leaves elements out (e.g. a picture of the site, in the site's own colours).
 */
export const faintText = (page, selector, skip = '') => page.evaluate(([sel, not]) => {
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const paint = (colours) => { canvas.clearRect(0, 0, 1, 1); for (const c of colours) { canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); } return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const light = (rgb) => { const [r, g, b] = rgb.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const left = ['.sr-only', 'option', ':disabled', '.bg-primary', '.btn-primary', not].filter(Boolean).join(', '); // the app's main button colour is shared
  const out = []; let checked = 0;
  for (const root of document.querySelectorAll(sel)) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      const el = node.parentElement;
      if (!node.data.trim() || el.closest(left) || !el.getClientRects().length) continue;
      const behind = []; for (let up = el; up; up = up.parentElement) behind.unshift(getComputedStyle(up).backgroundColor);
      const back = paint(['#fff', ...behind]); const text = paint([`rgb(${back.join(',')})`, getComputedStyle(el).color]);
      const [a, b] = [light(back), light(text)].sort((x, y) => y - x); const ratio = (a + 0.05) / (b + 0.05);
      checked += 1; if (ratio < 4.5) out.push(`${node.data.trim().slice(0, 30)}: ${ratio.toFixed(2)}`);
    }
  }
  return { checked, out: [...new Set(out)] };
}, [selector, skip]);
