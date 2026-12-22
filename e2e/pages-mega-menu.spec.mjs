/** Pages-as-menu browser test. All mutation endpoints are route mocks; the
 * catch-all mutation guard turns any unmocked write into test failure. */
import { test, expect } from '@playwright/test';
import { authenticate } from './helpers.mjs';

const pages = [
  { id: 'mega', slug: 'explore', title: 'Explore', navLabel: 'Explore', href: null, parentId: null, order: 0, isPublished: true, isReserved: false, hideFromNav: false, navConfig: { display: 'mega', icon: 'star', badge: { text: 'New', tone: 'accent' }, promo: { imageUrl: '', eyebrow: 'Featured', title: 'Plan your visit', text: 'A short description', buttonText: 'Learn more', href: '/visit' } } },
  { id: 'col', slug: '__heading_abcd', title: 'Visit', navLabel: 'Visit', href: null, parentId: 'mega', order: 0, isPublished: true, isReserved: false, hideFromNav: false, navConfig: null },
  { id: 'grand', slug: 'plan', title: 'Plan a visit', navLabel: 'Plan a visit', href: null, parentId: 'col', order: 0, isPublished: true, isReserved: false, hideFromNav: false, navConfig: { description: 'What to expect' } },
  { id: 'tabs', slug: 'ministries', title: 'Ministries', navLabel: 'Ministries', href: null, parentId: null, order: 1, isPublished: true, isReserved: false, hideFromNav: false, navConfig: { display: 'tabs' } },
  { id: 'tab', slug: 'serve', title: 'Serve', navLabel: 'Serve', href: null, parentId: 'tabs', order: 0, isPublished: true, isReserved: false, hideFromNav: false, navConfig: null },
];
const clone = (v) => JSON.parse(JSON.stringify(v));

async function installMocks(page) {
  const state = { pages: clone(pages), settings: { openOn: 'hover', panelWidth: 'container', showViewAll: true }, posts: [], patches: [], reorders: [], settingsPuts: [], leaked: [] };
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const method = req.method();
    const path = new URL(req.url()).pathname;
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (path === '/api/web/pages' && method === 'GET') return json(state.pages);
    if (path === '/api/web/pages' && method === 'POST') {
      const body = req.postDataJSON(); state.posts.push(body);
      state.pages.push({ id: `new-${state.posts.length}`, order: 0, isReserved: false, hideFromNav: false, ...body });
      return json(body, 201);
    }
    if (path === '/api/web/pages/reorder' && method === 'PUT') {
      state.reorders.push(req.postDataJSON());
      return json({ ok: true });
    }
    if (path.startsWith('/api/web/pages/') && method === 'PATCH') {
      const body = req.postDataJSON(); state.patches.push({ id: path.split('/').pop(), body });
      state.pages = state.pages.map((p) => p.id === path.split('/').pop() ? { ...p, ...body } : p);
      return json(state.pages.find((p) => p.id === path.split('/').pop()));
    }
    if (path.startsWith('/api/web/pages/') && method === 'DELETE') {
      const gone = [path.split('/').pop()];
      for (const p of state.pages) if (gone.includes(p.parentId)) gone.push(p.id);
      state.pages = state.pages.filter((p) => !gone.includes(p.id));
      return json({ ok: true });
    }
    if (path === '/api/web/nav-settings' && method === 'GET') return json({ navSettings: state.settings });
    if (path === '/api/web/nav-settings' && method === 'PUT') {
      const body = req.postDataJSON(); state.settingsPuts.push(body); state.settings = body.navSettings;
      return json({ navSettings: state.settings });
    }
    if (path === '/api/web/page/home' && method === 'GET') return json({
      slug: 'home', title: 'Fixture Church', template: 'modern', isPublished: true, sections: [], blocks: [], siteStyle: null,
      header: { logo: { text: 'Fixture Church' }, styles: {} }, footer: { sections: [] }, navSettings: state.settings,
      nav: [{ id: 'mega', label: 'Explore', href: '/explore', display: 'mega', children: [{ id: 'grand', label: 'Plan a visit', href: '/plan' }], mega: { width: 'container', columns: [{ id: 'col', span: 1, type: 'links', heading: { id: 'col', label: 'Visit' }, links: [{ id: 'grand', label: 'Plan a visit', href: '/plan' }] }] } }],
    });
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      state.leaked.push(`${method} ${path}`);
      return json({ error: 'unmocked mutation' }, 599);
    }
    return route.continue();
  });
  return state;
}

test('Pages screen edits navigation settings, navConfig, headings and renders mega publicly', async ({ context, page }) => {
  const state = await installMocks(page);
  await authenticate(context);
  await page.goto('/hub-admin/web/pages');
  await expect(page.getByText('Mega menu settings')).toBeVisible();
  await page.screenshot({ path: 'scratch/menu-review/pages-tree.png' });
  await expect(page.locator('[data-nav-row="mega"]')).toContainText('Mega menu');
  await expect(page.locator('[data-nav-row="col"]')).toContainText('Heading');
  await expect(page.locator('[data-nav-row="col"]')).toContainText('Column');
  await expect(page.locator('[data-nav-row="grand"]')).toBeVisible();

  const headingSettings = page.locator('[data-nav-row="col"]').getByRole('button', { name: 'Heading settings' });
  await expect(headingSettings).toBeVisible();
  await headingSettings.click();
  await expect(page.locator('#item-modal-title')).toBeVisible();
  await expect(page.getByPlaceholder('About Us')).toBeVisible();
  await expect(page.getByText('URL Path')).toHaveCount(0);
  await expect(page.locator('input[type="url"]')).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.getByText('Mega menu settings').click();
  await page.getByRole('button', { name: 'Click', exact: true }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => state.settingsPuts.at(-1)?.navSettings?.openOn).toBe('click');

  await page.getByRole('button', { name: 'Add Item' }).click();
  await expect(page.getByText('Menu style')).toBeVisible();
  const more = page.locator('details', { hasText: 'More options' }).first();
  expect(await more.getAttribute('open')).toBeNull();
  await page.keyboard.press('Escape');

  await page.locator('[data-nav-row="col"]').getByRole('button', { name: 'Heading settings' }).click();
  await expect(page.locator('#item-modal-title')).toHaveText('Heading settings');
  await expect(page.getByText('Menu style')).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.locator('[data-nav-row="mega"]').getByRole('button', { name: 'Add sub-menu item' }).click();
  await page.getByRole('button', { name: 'Heading', exact: true }).click();
  await page.locator('input[placeholder="About Us"]').fill('New heading');
  await page.getByRole('button', { name: 'Add Item' }).last().click();
  await expect.poll(() => state.posts.at(-1)?.slug).toMatch(/^__heading_/);

  await page.locator('[data-nav-row="mega"]').getByRole('button', { name: 'Page settings' }).click();
  await page.locator('summary', { hasText: 'More options' }).click();
  await expect(page.getByText('Badge tone')).toBeVisible();
  await page.locator('details', { hasText: 'More options' }).evaluate((node) => node.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: 'scratch/menu-review/pages-edit-modal.png' });
  await page.getByPlaceholder('New').fill('Featured');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await expect.poll(() => state.patches.at(-1)?.body?.navConfig?.display).toBe('mega');
  expect(state.patches.at(-1).body.navConfig.badge.text).toBe('Featured');

  state.settings.openOn = 'hover';
  await page.goto('/');
  await page.getByRole('button', { name: /Explore/ }).hover();
  await expect(page.getByText('Plan a visit').first()).toBeVisible();
  expect(state.leaked).toEqual([]);
});

test('an item moves with "Shown under", and a promo card survives a switch to Simple list', async ({ context, page }) => {
  const state = await installMocks(page);
  await authenticate(context);
  await page.goto('/hub-admin/web/pages');
  const settings = (id) => page.locator(`[data-nav-row="${id}"]`).getByRole('button', { name: 'Page settings' });
  const lastPatch = () => state.patches.at(-1);

  await settings('mega').click();
  await page.getByRole('button', { name: 'Simple list' }).click();
  await expect(page.getByText('The promo card is kept')).toBeVisible();
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await expect.poll(() => lastPatch()?.body.navConfig.display).toBe('flyout');
  expect(lastPatch().body.navConfig.promo.title).toBe('Plan your visit');
  expect(lastPatch().body).not.toHaveProperty('parentId'); // an ordinary save never moves anything
  await settings('mega').click();
  await page.getByRole('button', { name: 'Mega menu', exact: true }).click();
  await expect(page.getByPlaceholder('Plan your visit')).toHaveValue('Plan your visit');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await expect.poll(() => lastPatch()?.body.navConfig.display).toBe('mega');

  await settings('tab').click();
  const under = page.getByLabel('Shown under');
  await expect(under).toHaveValue('tabs');
  await under.selectOption('mega');
  await expect(page.getByText('Shows as a column in the “Explore” mega menu.')).toBeVisible();
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await expect.poll(() => lastPatch()?.id).toBe('tab');
  expect(lastPatch().body).toMatchObject({ parentId: 'mega', order: 1 });
  await expect(page.locator('[data-nav-row="tab"]')).toContainText('Column');
  expect(state.leaked).toEqual([]);
});

test('public menu: the drawer and tall panels scroll, dark dropdowns stay readable, slow pointers reach the panel', async ({ page }) => {
  const links = (n) => Array.from({ length: 22 }, (_, i) => ({ id: `${n}-${i}`, label: `Link ${n}.${i + 1}`, href: `/l${n}-${i}` }));
  const columns = [1, 2, 3].map((n) => ({ id: `c${n}`, span: 1, type: 'links', heading: { id: `c${n}`, label: `Column ${n}` }, links: links(n) }));
  const colors = { dropdown: { background: '#0f1c2e', text: '#eadfc9' } };
  await page.route((url) => url.pathname.startsWith('/api/'), (route) => route.fulfill({ json: {
    slug: 'menu-synthetic', title: 'Fixture Church', template: 'modern', isPublished: true, blocks: [], siteStyle: null, footer: { sections: [] },
    sections: [{ id: 's', columns: 1, paddingTop: 900, paddingBottom: 900, fluidConfig: null, blocks: [] }],
    navSettings: { openOn: 'hover', panelWidth: 'container', showViewAll: true },
    header: { fluid: true, styles: {}, sections: [{ id: 'h', columns: 1, paddingTop: 0, paddingBottom: 0, fluidConfig: { gridColumns: 24, rowHeight: 82, gap: { horizontal: 8, vertical: 8 }, minHeight: 0 }, blocks: [{ id: 'n', type: 'nav', order: 0, content: { logo: { text: 'Fixture Church' }, ctas: [], ...colors }, fluid: { colStart: 1, colEnd: 25, rowStart: 1, rowEnd: 2, zIndex: 0 } }] }] },
    nav: [
      { id: 'mega', label: 'Explore', href: '/explore', display: 'mega', children: [], mega: { width: 'container', columns } },
      { id: 'give', label: 'Give', href: '/give', icon: 'gift', display: 'link', children: [] },
    ],
  } }));
  await page.setViewportSize({ width: 1366, height: 650 });
  await page.goto('/menu-synthetic');
  const bar = page.getByRole('navigation', { name: 'Site navigation' });
  const trigger = bar.getByRole('button', { name: /Explore/ });
  const last = bar.getByRole('link', { name: 'Link 1.22', exact: true });

  // The icon and its label share a line.
  const give = bar.getByRole('link', { name: 'Give' });
  expect((await give.boundingBox()).height).toBeLessThan(44);

  // A slow pointer crosses the strip between the bar and the panel.
  await trigger.hover();
  const from = await trigger.boundingBox();
  const panel = page.locator('[data-menu-open] .hf-dd-panel');
  const top = (await panel.boundingBox()).y;
  const x = from.x + from.width / 2;
  for (let y = from.y + from.height - 2; y < top + 8; y += 2) { await page.mouse.move(x, y); await page.waitForTimeout(40); }
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');

  // The panel ends inside the window and scrolls to its last link.
  const box = await panel.boundingBox();
  expect(box.y + box.height).toBeLessThanOrEqual(650);
  await expect(last).not.toBeInViewport();
  await page.mouse.wheel(0, 3000);
  await expect(last).toBeInViewport();

  // Headings take the dropdown's text colour, not the theme's dark one.
  for (const name of ['.hf-mega-heading', '.hf-mega-parent-link']) await expect(panel.locator(name).first()).toHaveCSS('color', 'rgb(234, 223, 201)');

  await page.setViewportSize({ width: 375, height: 667 });
  const toggle = page.getByRole('button', { name: 'Toggle menu' });
  await toggle.click();
  const drawer = page.locator('[data-mobile-menu]:visible');
  await expect(drawer).toHaveCSS('background-color', 'rgb(15, 28, 46)');
  await drawer.getByRole('button', { name: 'Toggle Explore menu' }).click();
  await drawer.getByRole('button', { name: 'Column 1' }).click();
  const giveRow = drawer.getByRole('link', { name: 'Give' });
  await expect(giveRow).not.toBeInViewport();
  await drawer.hover();
  await page.mouse.wheel(0, 5000);
  await expect(giveRow).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await expect(toggle).toBeFocused();
});

test('Pages screen: changes are not lost, bad links are caught, failures are shown', async ({ context, page }) => {
  const state = await installMocks(page);
  state.pages.push({ id: 'link', slug: '__link_1', title: 'abc', navLabel: 'abc', href: 'hth', parentId: null, order: 2, isPublished: true, isReserved: false, hideFromNav: false, navConfig: null });
  await authenticate(context);
  await page.goto('/hub-admin/web/pages');
  const row = (id) => page.locator(`[data-nav-row="${id}"]`);
  const dialog = page.locator('[role="dialog"]', { has: page.locator('#item-modal-title') });
  const label = page.getByLabel('Navigation Label');

  // The label and the page title are separate; closing with changes asks first.
  await row('grand').getByRole('button', { name: 'Page settings' }).click();
  await label.fill('Come and see');
  await page.keyboard.press('Escape');
  await expect(page.getByText('Discard your changes?')).toBeVisible();
  await page.getByRole('button', { name: 'Keep editing' }).click();
  await expect(label).toHaveValue('Come and see');
  await page.locator('summary', { hasText: 'More options' }).click();
  await page.getByRole('button', { name: 'Choose' }).click();
  await page.keyboard.press('Escape'); // only the icon grid
  await expect(page.getByRole('button', { name: /^Use .* icon$/ })).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await expect.poll(() => state.patches.at(-1)?.body.navLabel).toBe('Come and see');
  expect(state.patches.at(-1).body.title).toBe('Plan a visit');

  // A link nobody could open is flagged, and not saved until it is fixed.
  await expect(row('link')).toContainText('Broken link');
  await row('link').getByRole('button', { name: 'Link settings' }).click();
  const before = state.patches.length;
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await expect(dialog.getByRole('alert')).toContainText('use /hth');
  expect(state.patches).toHaveLength(before);
  await dialog.getByPlaceholder('https://example.com or /visit').fill('/visit');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await expect.poll(() => state.patches.at(-1)?.body.href).toBe('/visit');
  await expect(row('link')).not.toContainText('Broken link');

  // The icon buttons appear for the keyboard, and a failed delete says so.
  const remove = row('link').getByRole('button', { name: 'Delete' });
  await remove.focus();
  await expect(remove.locator('..')).toHaveCSS('opacity', '1');
  await page.route('**/api/web/pages/link', (route) => route.fulfill({ status: 500, json: { error: 'no' } }));
  await remove.press('Enter');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Couldn’t delete the item')).toBeVisible();
  await expect(row('link')).toBeVisible();

  // A failed load offers a retry instead of an empty menu.
  let down = true;
  await page.route((url) => url.pathname === '/api/web/pages', (route) => (down ? route.fulfill({ status: 500, json: {} }) : route.fallback()));
  await page.reload();
  await expect(page.getByText('Couldn’t load your pages')).toBeVisible();
  down = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(row('mega')).toBeVisible();
  expect(state.leaked).toEqual([]);
});

test('public menu: a crowded bar tightens, then collapses; sparse menus are short lists', async ({ page }) => {
  const link = (id, label) => ({ id, label, href: `/${id}`, display: 'link', children: [] });
  const sparse = { id: 'explore', label: 'Explore', href: '/explore', display: 'mega', children: [], mega: { width: 'container', columns: ['Our story', 'Staff', 'Beliefs'].map((label, i) => ({ id: `s${i}`, span: 1, type: 'links', heading: { id: `s${i}`, label, href: `/s${i}` }, links: [] })) } };
  const nav = [sparse, link('about', 'About'), link('about-us', 'About us'), link('sermons', 'Sermons'), link('events', 'Events calendar'), link('contact', 'Contact us'), link('groups', 'Small groups'), link('give', 'Give')];
  await page.route((url) => url.pathname.startsWith('/api/'), (route) => route.fulfill({ json: {
    slug: 'about-us', title: 'Fixture Church', template: 'modern', isPublished: true, blocks: [], sections: [], siteStyle: null, footer: { sections: [] },
    navSettings: { openOn: 'hover', panelWidth: 'container', showViewAll: true }, nav,
    header: { fluid: true, styles: {}, sections: [{ id: 'h', columns: 1, paddingTop: 0, paddingBottom: 0, fluidConfig: { gridColumns: 24, rowHeight: 82, gap: { horizontal: 8, vertical: 8 }, minHeight: 0 }, blocks: [{ id: 'n', type: 'nav', order: 0, content: { logo: { text: 'Fixture Church' }, ctas: [{ text: 'Plan a visit', href: '/visit' }] }, fluid: { colStart: 1, colEnd: 25, rowStart: 1, rowEnd: 2, zIndex: 0 } }] }] },
  } }));
  const bar = page.getByRole('navigation', { name: 'Site navigation' });
  const toggle = page.getByRole('button', { name: 'Toggle menu' });
  const pageWidth = () => page.evaluate(() => document.documentElement.scrollWidth);

  await page.setViewportSize({ width: 1440, height: 800 });
  await page.goto('/about-us');
  await expect(bar).toBeVisible();
  await expect(toggle).toHaveCount(0);
  // Only the page itself is current, not /about.
  await expect(bar.locator('[aria-current="page"]')).toHaveText(['About us']);
  // Three sub-items without links: a narrow list of links under the menu item.
  await bar.getByRole('button', { name: /Explore/ }).click();
  const panel = page.locator('[data-menu-open] .hf-dd-panel');
  expect((await panel.boundingBox()).width).toBeLessThan(400);
  await expect(panel.locator('.hf-mega-link')).toHaveText(['Our story', 'Staff', 'Beliefs']);

  await page.setViewportSize({ width: 1024, height: 800 });
  await expect(toggle).toBeVisible();
  await expect(bar).toHaveCount(0);
  expect(await pageWidth()).toBe(1024);
  await expect(page.getByRole('link', { name: 'Plan a visit' })).toBeInViewport();
  await toggle.click();
  await expect(page.locator('[data-mobile-menu]:visible').getByRole('link', { name: 'Give' })).toBeVisible();

  await page.setViewportSize({ width: 1440, height: 800 });
  await expect(bar).toBeVisible(); // and back
});

test('header editor outlines the menu item that was clicked and keeps its colours clear of the panel', async ({ context, page }) => {
  const nav = [
    { id: 'about', label: 'About', href: '/about', display: 'flyout', children: [{ id: 'team', label: 'Team', href: '/team' }] },
    { id: 'explore', label: 'Explore', href: '/explore', display: 'flyout', children: [{ id: 'visit', label: 'Visit', href: '/visit' }] },
  ];
  await page.route('**/api/web/**', (route) => (route.request().method() === 'GET' ? route.continue() : route.abort()));
  await page.route('**/api/web/admin/home', (route) => route.fulfill({ json: { slug: 'home', nav, header: { logo: { text: 'E2E' }, navigation: [], styles: {} }, footer: { sections: [], styles: {} }, headerFooterLive: true } }));
  await authenticate(context);
  await page.goto('/hub-admin/web/header-footer');
  const frame = page.frameLocator('iframe[title="Header preview"]');
  await frame.getByRole('button', { name: /Explore/ }).click();
  await expect(frame.locator('.hfe-sel')).toHaveCount(1);
  await expect(frame.locator('.hfe-sel')).toContainText('Explore');
  const popover = page.getByRole('dialog', { name: 'Dropdown settings' });
  await expect(popover).toBeVisible();
  const [a, b] = [await popover.boundingBox(), await frame.locator('[data-menu-open] .hf-dd-panel').boundingBox()];
  expect(a.x >= b.x + b.width || b.x >= a.x + a.width || a.y >= b.y + b.height).toBe(true);
});

test('Pages screen: going live, going offline and deleting are never one careless click', async ({ context, page }) => {
  const state = await installMocks(page);
  state.pages.unshift({ id: 'home', slug: 'home', title: 'Home', navLabel: 'Home', href: null, parentId: null, order: -1, isPublished: true, isReserved: false, hideFromNav: false, navConfig: null });
  await authenticate(context);
  await page.goto('/hub-admin/web/pages');
  const row = (id) => page.locator(`[data-nav-row="${id}"]`);
  const question = page.getByRole('dialog');

  // Offline: asks, says what happens, and Cancel changes nothing.
  await row('mega').getByRole('button', { name: 'Published' }).click();
  await expect(question).toContainText('Take “Explore” offline?');
  await expect(question).toContainText('Visitors who open /explore will see your “page not found” message. It also leaves the menu, along with the 2 items under it.');
  await question.getByRole('button', { name: 'Cancel' }).click();
  expect(state.patches).toEqual([]);
  await row('mega').getByRole('button', { name: 'Published' }).click();
  await question.getByRole('button', { name: 'Take offline' }).click();
  await expect.poll(() => state.patches.at(-1)).toEqual({ id: 'mega', body: { isPublished: false } });
  await row('mega').getByRole('button', { name: 'Draft' }).click();
  await expect(question).toContainText('Visitors will be able to see it at /explore.');
  await question.getByRole('button', { name: 'Publish' }).click();
  await expect.poll(() => state.patches.at(-1)).toEqual({ id: 'mega', body: { isPublished: true } });

  // Delete: names the item and what goes with it.
  await row('mega').hover();
  await row('mega').getByRole('button', { name: 'Delete' }).click();
  await expect(question).toContainText('Delete “Explore”?');
  await expect(question).toContainText('This also deletes the 2 items under it: “Visit”, “Plan a visit”.');
  await expect(question.getByRole('button', { name: 'Delete all 3' })).toBeVisible();
  await question.getByRole('button', { name: 'Cancel' }).click();

  // Home: no delete, and its address isn't a field.
  await expect(row('home').getByRole('button', { name: 'Delete' })).toBeDisabled();
  await row('home').hover();
  await row('home').getByRole('button', { name: 'Page settings' }).click();
  await expect(question).toContainText('The home page is always at your site’s main address.');
  await expect(question.locator('#item-slug')).toHaveCount(0);
  await question.getByRole('switch', { name: 'Published' }).click();
  await expect(question).toContainText('“back soon” message');
  await question.getByRole('button', { name: 'Cancel' }).click();

  // A new page is a draft; a link has no draft state.
  await page.getByRole('button', { name: 'Add Item' }).click();
  await expect(question).toContainText('Starts as a draft.');
  await page.getByLabel('Navigation Label').fill('Our team');
  await question.getByRole('button', { name: 'Add Item' }).click();
  await expect(page.getByText('Page added as a draft.')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({ slug: 'our-team', isPublished: false });
  await page.getByRole('button', { name: 'Add Item' }).click();
  await question.getByRole('button', { name: 'Link', exact: true }).click();
  await page.getByLabel('Navigation Label').fill('Podcast');
  await question.getByPlaceholder('https://example.com or /visit').fill('https://example.com');
  await question.getByRole('button', { name: 'Add Item' }).click();
  await expect.poll(() => state.posts.at(-1)?.href).toBe('https://example.com');
  expect(state.posts.at(-1).isPublished).toBe(true);
  expect(state.leaked).toEqual([]);
});

test('Pages screen: a save error is in view, in plain words, at the field to fix', async ({ context, page }) => {
  await page.setViewportSize({ width: 1280, height: 640 });
  await installMocks(page);
  await page.route('**/api/web/pages/mega', (route) => route.fulfill({ status: 409, json: { error: 'The address /plan is already used by “Plan a visit”. Choose a different one.' } }));
  await authenticate(context);
  await page.goto('/hub-admin/web/pages');
  await page.locator('[data-nav-row="mega"]').getByRole('button', { name: 'Page settings' }).click();
  const dialog = page.getByRole('dialog');
  const alert = dialog.getByRole('alert');

  await page.getByLabel('Navigation Label').fill('');
  await dialog.getByRole('button', { name: 'Save Changes' }).click();
  await expect(alert).toHaveText('Enter a navigation label.');
  await expect(alert).toBeInViewport({ ratio: 1 });
  await expect(page.getByLabel('Navigation Label')).toBeFocused();

  await page.getByLabel('Navigation Label').fill('Explore');
  await page.getByLabel('URL Path').fill('plan');
  await expect(dialog).toContainText('Links to /explore will still work');
  await dialog.getByRole('button', { name: 'Save Changes' }).click();
  await expect(alert).toContainText('/plan is already used by “Plan a visit”');
  await expect(alert).toBeInViewport({ ratio: 1 });
  await expect(page.getByLabel('URL Path')).toBeFocused();
});

test('Pages screen: a menu can be looked at before it is saved', async ({ context, page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const state = await installMocks(page);
  state.pages.push({ ...pages[2], id: 'kids', slug: 'kids', title: 'Kids', navLabel: 'Kids', parentId: 'mega', order: 1, isPublished: false, navConfig: null });
  // A header as Header & Footer saves it, with its own copy of the menu for phones.
  const nav = (id) => ({ id, type: 'nav', order: 0, content: { logo: { text: 'Fixture Church' }, ctas: [] }, fluid: { colStart: 1, colEnd: 25, rowStart: 1, rowEnd: 2, zIndex: 0 } });
  const home = { slug: 'home', title: 'Fixture Church', siteStyle: null, sections: [], nav: [], navSettings: { openOn: 'click', panelWidth: 'container', showViewAll: false },
    header: { fluid: true, styles: { backgroundColor: 'rgb(1, 2, 3)', textColor: '#ffffff' }, sections: [{ id: 'h', columns: 1, paddingTop: 0, paddingBottom: 0, fluidConfig: { gridColumns: 24, rowHeight: 82, gap: { horizontal: 8, vertical: 8 }, minHeight: 0 }, blocks: [nav('n')] }] } };
  let down = true;
  await page.route(/\/api\/web\/(page|admin)\/home$/, (route) => (down ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ json: home })));
  const errors = []; page.on('pageerror', (error) => errors.push(error.message));
  await authenticate(context);
  await page.goto('/hub-admin/web/pages');
  await page.locator('[data-nav-row="mega"]').getByRole('button', { name: 'Page settings' }).click();
  const settings = page.getByRole('dialog', { name: 'Page settings' });
  const box = page.getByRole('dialog', { name: 'Menu preview' });
  const site = page.frameLocator('iframe[title="Menu preview"]');
  const look = settings.getByRole('button', { name: 'Preview' });
  await settings.getByLabel('Navigation Label').fill('Discover');
  await settings.getByLabel('Title', { exact: true }).fill('A new promo');

  // The header can't be loaded: it says so, and trying again works.
  await look.click();
  await expect(box.getByRole('alert')).toContainText('Couldn’t load your site’s header');
  down = false;
  await box.getByRole('button', { name: 'Try again' }).click();

  // The site's own header, with the changed menu open.
  const panel = site.locator('[data-menu-open]');
  await expect(panel).toContainText('Plan a visit');
  await expect(panel).toContainText('A new promo');
  await expect(site.getByRole('button', { name: /^Discover/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(site.locator('header')).toHaveCSS('background-color', 'rgb(1, 2, 3)');
  await expect(box.getByRole('note')).toHaveText('1 item under “Discover” is a draft or hidden, so it isn’t shown here.');
  await expect(site.getByText('Kids')).toHaveCount(0);
  await panel.getByRole('link', { name: /Plan a visit/ }).click(); // links stay put
  await expect(panel).toContainText('A new promo');

  await box.getByRole('button', { name: 'Phone' }).click();
  const drawer = site.locator('[data-mobile-menu]').filter({ visible: true });
  await expect(drawer).toContainText('Discover');
  await expect(drawer).toContainText('A new promo');
  await expect(drawer.getByRole('button', { name: 'Toggle Discover menu' })).toHaveAttribute('aria-expanded', 'true');

  // Escape closes the preview only, and everything typed is still there.
  await page.keyboard.press('Escape');
  await expect(box).toBeHidden();
  await expect(look).toBeFocused();
  await expect(settings.getByLabel('Navigation Label')).toHaveValue('Discover');
  await settings.getByRole('button', { name: 'Tabs', exact: true }).click();
  await look.click();
  await expect(panel.getByRole('tab', { name: 'Visit' })).toBeVisible();
  await panel.getByRole('tab', { name: 'Visit' }).press('Escape'); // from inside: first the menu…
  await expect(panel).toHaveCount(0);
  await expect(box).toBeVisible();
  await page.keyboard.press('Escape'); // …then the preview
  await expect(box).toBeHidden();

  // Seen before it's live, and it says so.
  await settings.getByRole('switch', { name: 'Hide from Main Nav' }).click();
  await look.click();
  await expect(box.getByRole('note')).toContainText('Visitors won’t see this item: it’s hidden from the menu in its settings.');
  await expect(panel).toBeVisible();
  expect(state.patches).toEqual([]);
  await box.getByRole('button', { name: 'Save Changes' }).click();
  await expect(settings).toBeHidden();
  expect(state.patches).toHaveLength(1);
  expect(state.patches[0]).toMatchObject({ id: 'mega', body: { navLabel: 'Discover', hideFromNav: true, navConfig: { display: 'tabs', promo: { title: 'A new promo' } } } });

  // A new item: shown in its place, and a problem is shown at its field.
  await page.getByRole('button', { name: 'Add Item' }).click();
  const add = page.getByRole('dialog', { name: 'Add Navigation Item' });
  await add.getByRole('button', { name: 'Preview' }).click();
  await expect(add.getByRole('alert')).toHaveText('Enter a navigation label.');
  await add.getByRole('button', { name: 'Link', exact: true }).click();
  await add.getByLabel('Navigation Label').fill('Give');
  await add.getByRole('button', { name: 'Preview' }).click();
  await expect(site.getByRole('link', { name: 'Give' })).toBeVisible();
  await box.getByRole('button', { name: 'Add Item' }).click();
  await expect(box).toBeHidden();
  await expect(add.getByRole('alert')).toHaveText('URL is required.');
  expect([state.posts, state.leaked, errors]).toEqual([[], [], []]);
});

test('Pages screen: mega menu settings can be looked at before they are saved', async ({ context, page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const state = await installMocks(page);
  let refuse = true;
  await page.route('**/api/web/nav-settings', (route) => (route.request().method() === 'PUT' && refuse ? route.fulfill({ status: 500, json: {} }) : route.fallback()));
  const errors = []; page.on('pageerror', (error) => errors.push(error.message));
  await authenticate(context);
  await page.goto('/hub-admin/web/pages');
  const panel = page.locator('details', { hasText: 'Mega menu settings' });
  const summary = panel.locator('summary');
  const press = (name) => panel.getByRole('button', { name, exact: true }).click();
  await summary.click();

  // Trying something out saves nothing, and going back leaves nothing to save.
  await press('Click');
  await expect(summary).toContainText('Opens on click');
  await expect(summary).toContainText('Not saved yet');
  await press('Hover');
  await expect(summary).not.toContainText('Not saved yet');
  await expect(panel.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0);

  // The real menu, with the settings that aren't saved.
  await press('Click');
  await press('Full width');
  await panel.getByLabel('Show “View all” link in panels').uncheck();
  await press('Preview');
  const box = page.getByRole('dialog', { name: 'Menu preview' });
  const site = page.frameLocator('iframe[title="Menu preview"]');
  const open = site.locator('[data-menu-open]');
  await expect(open).toContainText('Plan a visit');
  await expect(open.locator('.hf-mega-full')).toBeVisible();
  await expect(open.getByText('View Explore')).toHaveCount(0);
  await expect(box).toContainText('Click a menu to open it.');
  await expect(box.getByRole('button', { name: 'Phone' })).toHaveCount(0);
  const other = site.getByRole('button', { name: /^Ministries/ });
  await other.hover();
  await page.waitForTimeout(400); // longer than a menu takes to open on hover
  await expect(open).toContainText('Plan a visit');
  await other.click();
  await expect(open).toContainText('Serve');
  await box.getByRole('button', { name: 'Back to settings' }).click();
  await expect(panel.getByRole('button', { name: 'Preview' })).toBeFocused();
  await press('Undo changes');
  await expect(summary).toHaveText(/Opens on hover · Content width · “View all” links$/);
  await expect(summary).toBeFocused();

  // Opening on hover can be tried too, and it closes again.
  await press('Full width');
  await press('Preview');
  await expect(open.getByText('View Explore')).toBeVisible();
  await expect(box).toContainText('Point at a menu to open it.');
  await other.hover();
  await expect(open).toContainText('Serve');
  await box.getByRole('heading', { name: 'Menu preview' }).hover();
  await expect(open).toHaveCount(0);
  expect(state.settingsPuts).toEqual([]);

  // A save that fails keeps the changes.
  await box.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Couldn’t save the menu settings.')).toBeVisible();
  await expect(box).toBeHidden();
  await expect(summary).toContainText('Full width');
  await expect(summary).toContainText('Not saved yet');
  await expect(summary).toBeFocused();

  // So does leaving, until you say otherwise.
  const assets = page.getByRole('link', { name: 'Assets' }).first();
  const question = page.getByRole('dialog').filter({ hasText: 'Leave without saving?' });
  await assets.click();
  await question.getByRole('button', { name: 'Stay' }).click();
  await expect(summary).toContainText('Not saved yet');
  await expect(page).toHaveURL(/web\/pages$/);

  refuse = false;
  await press('Save');
  await expect(summary).not.toContainText('Not saved yet');
  await expect(summary).toBeFocused();
  expect(state.settingsPuts).toEqual([{ navSettings: { openOn: 'hover', panelWidth: 'full', showViewAll: true } }]);

  await press('Click');
  await assets.click();
  await question.getByRole('button', { name: 'Leave without saving' }).click();
  await expect(page).not.toHaveURL(/web\/pages$/);
  expect(state.settingsPuts).toHaveLength(1);
  expect([state.leaked, errors]).toEqual([[], []]);
});

test('public site: an old address goes to the page’s new one', async ({ page }) => {
  await page.route((url) => url.pathname.startsWith('/api/'), (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/api/web/page/old-story') return route.fulfill({ status: 404, json: { error: 'Page not found', movedTo: 'our-story' } });
    if (pathname === '/api/web/page/our-story') return route.fulfill({ json: { slug: 'our-story', title: 'Our story', template: 'modern', isPublished: true, sections: [], blocks: [], siteStyle: null, header: { logo: { text: 'Fixture Church' }, styles: {} }, footer: { sections: [] }, nav: [] } });
    return route.fulfill({ json: {} });
  });
  await page.goto('/old-story?from=email#team');
  await expect(page).toHaveURL(/\/our-story\?from=email#team$/);
  await expect(page.getByText('Fixture Church').first()).toBeVisible();
});

test('Pages screen: you keep your place, labels tell the whole story, and each button means one thing', async ({ context, page }) => {
  await page.setViewportSize({ width: 1280, height: 640 });
  const state = await installMocks(page);
  const add = (id, extra = {}) => state.pages.push({ id, slug: id, title: id, navLabel: id, href: null, parentId: null, order: state.pages.length, isPublished: true, isReserved: false, hideFromNav: false, navConfig: null, ...extra });
  for (let i = 1; i <= 12; i += 1) add(`page-${i}`);
  add('group', { isPublished: false });
  add('member', { parentId: 'group' });
  add('quiet', { hideFromNav: true });
  add('edited', { hasUnpublishedChanges: true });
  add('flagged', { isReserved: true }); // was in a list of its own
  add('last', { order: 99 });
  await authenticate(context);
  await page.goto('/hub-admin/web/pages');
  const row = (id) => page.locator(`[data-nav-row="${id}"]`);
  const dialog = page.getByRole('dialog');
  await expect(row('flagged')).toBeVisible();
  await expect(page.getByText(/reserved/i)).toHaveCount(0);

  // Labels: published, but not in the menu or not up to date, and why.
  await expect(row('member')).toContainText('Published');
  await expect(row('member')).toContainText('Not in menu: “group” is a draft, so nothing under it is in the menu.');
  await expect(row('quiet')).toContainText('Not in menu: It’s hidden from the menu in its settings.');
  await expect(row('edited')).toContainText('Unpublished edits');
  for (const id of ['mega', 'grand', 'group', 'page-1']) await expect(row(id)).not.toContainText(/Not in menu|Unpublished edits/);

  // Edit = the editor; settings have one name; View is for what visitors can open.
  await expect(row('edited').getByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/hub-admin/web/editor/edited');
  await expect(row('edited').getByRole('link', { name: 'View', exact: true })).toHaveAttribute('href', '/edited');
  await expect(row('group').getByRole('link', { name: 'View', exact: true })).toHaveCount(0);
  await expect(row('group').getByRole('link', { name: 'Preview' })).toHaveAttribute('href', '/hub-admin/web/editor/group?preview=1');
  await expect(row('col').getByText('Edit')).toHaveCount(0);
  await expect(row('col').getByRole('button', { name: 'Heading settings' })).toBeVisible();

  // Changing an item far down leaves the list where it was, on screen all along.
  await row('last').scrollIntoViewIfNeeded();
  await page.evaluate(() => {
    window.rowGone = false;
    const list = document.querySelector('[data-nav-row="last"]');
    new MutationObserver(() => { if (!list.isConnected) window.rowGone = true; }).observe(document.body, { childList: true, subtree: true });
  });
  const top = () => row('last').evaluate((node) => Math.round(node.getBoundingClientRect().top));
  const before = await top();
  await row('last').getByRole('button', { name: 'Page settings' }).click();
  await expect(page.locator('#item-modal-title')).toHaveText('Page settings');
  await page.getByLabel('Navigation Label').fill('Renamed');
  await dialog.getByRole('button', { name: 'Save Changes' }).click();
  await expect(row('last')).toContainText('Renamed');
  await expect(dialog).toHaveCount(0);
  await row('last').getByRole('button', { name: 'Published' }).click();
  await dialog.getByRole('button', { name: 'Take offline' }).click();
  await expect(row('last').getByRole('button', { name: 'Draft' })).toBeVisible();
  await expect(page.getByText('“Renamed” is offline.')).toBeVisible();
  expect(await page.evaluate(() => window.rowGone)).toBe(false);
  expect(Math.abs(await top() - before)).toBeLessThanOrEqual(2);

  // The settings window warns when the place chosen isn't in the menu.
  await row('last').getByRole('button', { name: 'Page settings' }).click();
  await page.getByLabel('Shown under').selectOption('group');
  await expect(dialog).toContainText('For now it won’t show: “group” is a draft');
  expect(state.leaked).toEqual([]);
});

test('Pages screen: dragging still saves the new order', async ({ context, page }) => {
  const state = await installMocks(page);
  state.pages.push({ id: 'give', slug: 'give', title: 'Give', navLabel: 'Give', href: null, parentId: null, order: 2, isPublished: true, isReserved: true, hideFromNav: false, navConfig: null });
  await authenticate(context);
  await page.goto('/hub-admin/web/pages');
  const handle = page.locator('[data-nav-row="give"] [data-rfd-drag-handle-draggable-id]').first();
  await handle.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Space');
  await expect.poll(() => state.reorders.at(-1)?.items).toEqual([{ id: 'mega', order: 0 }, { id: 'give', order: 1 }, { id: 'tabs', order: 2 }]);
  expect(state.leaked).toEqual([]);
});

/** `n` more top-level pages. */
const more = (state, n, extra = {}) => {
  for (let i = 1; i <= n; i += 1) state.pages.push({ id: `page-${i}`, slug: `page-${i}`, title: `Page ${i}`, navLabel: `Page ${i}`, href: null, parentId: null, order: 10 + i, isPublished: true, isReserved: false, hideFromNav: false, navConfig: null, ...extra });
};

test('Pages screen: a long list can be searched, narrowed down and folded', async ({ context, page }) => {
  const state = await installMocks(page);
  more(state, 12);
  Object.assign(state.pages.find((p) => p.id === 'page-7'), { isPublished: false });
  await authenticate(context);
  await page.goto('/hub-admin/web/pages');
  const row = (id) => page.locator(`[data-nav-row="${id}"]`);
  const rows = page.locator('[data-nav-row]');
  const find = page.getByRole('searchbox', { name: 'Find by name or address' });
  await expect(rows).toHaveCount(17);
  expect((await row('page-1').boundingBox()).height).toBeLessThanOrEqual(46); // was 69

  // Each level starts further in than the one above, on a phone too.
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 720 });
    const [top, sub, third] = await Promise.all([['mega', 'Explore'], ['col', 'Visit'], ['grand', 'Plan a visit']].map(async ([id, name]) => (await row(id).getByText(name, { exact: true }).boundingBox()).x));
    expect(sub - top).toBeGreaterThan(10);
    expect(third - sub).toBeGreaterThan(10);
  }
  await page.setViewportSize({ width: 1280, height: 720 });

  // A match keeps the items it sits under; nothing can be dragged meanwhile.
  await find.fill('plan');
  await expect(rows).toHaveCount(3);
  await expect(page.getByText('1 of 17 items')).toBeVisible();
  await expect(row('grand')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Move/ })).toHaveCount(0);
  await find.fill('zzz');
  await expect(page.getByText('No items match')).toBeVisible();
  await page.getByRole('button', { name: 'Show all items' }).click();
  await expect(rows).toHaveCount(17);
  await expect(find).toBeFocused();
  await page.getByLabel('Show', { exact: true }).selectOption({ label: 'Drafts (1)' });
  await expect(rows).toHaveCount(1);

  // A new item is never hidden by the search.
  await page.getByRole('button', { name: 'Add Item' }).click();
  await page.getByLabel('Navigation Label').fill('Brand new');
  await page.getByRole('dialog').getByRole('button', { name: 'Add Item' }).click();
  await expect(rows).toHaveCount(18);

  // Folding, remembered after a reload; adding to a folded item opens it.
  const fold = row('mega').getByRole('button', { name: 'Items under “Explore”' });
  await expect(fold).toHaveAttribute('aria-expanded', 'true');
  await fold.click();
  await expect(row('col')).toHaveCount(0);
  await expect(row('mega')).toContainText('2 items');
  await page.reload();
  await expect(row('mega')).toBeVisible();
  await expect(row('col')).toHaveCount(0);
  await row('mega').hover();
  await row('mega').getByRole('button', { name: 'Add sub-menu item' }).click();
  await page.getByLabel('Navigation Label').fill('Parking');
  await page.getByRole('dialog').getByRole('button', { name: 'Add Item' }).click();
  await expect(row('col')).toBeVisible();
  await expect(page.locator('[data-nav-row]', { hasText: 'Parking' })).toBeVisible();
  await page.getByRole('button', { name: 'Collapse all' }).click();
  await expect(row('grand')).toHaveCount(0);
  await page.getByRole('button', { name: 'Expand all' }).click();
  await expect(row('grand')).toBeVisible();
  expect(state.leaked).toEqual([]);
});

for (const theme of ['light', 'dark']) {
  test(`Pages screen: small text is readable (${theme})`, async ({ context, page }) => {
    const state = await installMocks(page);
    more(state, 3, { isPublished: false, hideFromNav: true });
    state.pages.push({ id: 'link', slug: '__link_1', title: 'abc', navLabel: 'abc', href: 'hth', parentId: null, order: 50, isPublished: true, isReserved: false, hideFromNav: false, navConfig: null });
    Object.assign(state.pages.find((p) => p.id === 'tab'), { hasUnpublishedChanges: true });
    await authenticate(context);
    await page.goto('/hub-admin/web/pages');
    await expect(page.locator('[data-nav-row="mega"]')).toBeVisible();
    await page.evaluate((name) => { document.documentElement.classList.remove('light', 'dark'); document.documentElement.classList.add(name); }, theme);
    await page.waitForTimeout(400); // colour transitions
    // Contrast of every bit of text against the background really behind it.
    const faint = (selector) => page.evaluate((sel) => {
      const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const paint = (colours) => { canvas.clearRect(0, 0, 1, 1); for (const c of colours) { canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); } return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3); };
      const light = (rgb) => { const [r, g, b] = rgb.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const out = []; let checked = 0;
      for (const root of document.querySelectorAll(sel)) {
        const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = walk.nextNode(); node; node = walk.nextNode()) {
          const el = node.parentElement;
          if (!node.data.trim() || el.closest('.sr-only, option') || !el.getClientRects().length || el.closest('.bg-primary, .btn-primary')) continue; // the app's main button colour is shared
          const behind = []; for (let up = el; up; up = up.parentElement) behind.unshift(getComputedStyle(up).backgroundColor);
          const back = paint(['#fff', ...behind]); const text = paint([`rgb(${back.join(',')})`, getComputedStyle(el).color]);
          const [a, b] = [light(back), light(text)].sort((x, y) => y - x); const ratio = (a + 0.05) / (b + 0.05);
          checked += 1; if (ratio < 4.5) out.push(`${node.data.trim().slice(0, 30)}: ${ratio.toFixed(2)}`);
        }
      }
      return { checked, out: [...new Set(out)] };
    }, selector);
    const list = await faint('main [data-nav-row], main details, main p');
    expect(list.checked).toBeGreaterThan(30);
    expect(list.out).toEqual([]);
    await page.locator('[data-nav-row="mega"]').getByRole('button', { name: 'Page settings' }).click();
    await page.getByRole('dialog').getByRole('switch', { name: 'Published' }).click();
    await page.waitForTimeout(300);
    const dialog = await faint('[role="dialog"]');
    expect(dialog.checked).toBeGreaterThan(10);
    expect(dialog.out).toEqual([]);
  });
}

test('Pages screen: the keyboard never loses its place', async ({ context, page }) => {
  const state = await installMocks(page);
  more(state, 4);
  await authenticate(context);
  await page.goto('/hub-admin/web/pages');
  const row = (id) => page.locator(`[data-nav-row="${id}"]`);
  const settings = (id) => row(id).getByRole('button', { name: /settings$/ });
  const dialog = page.getByRole('dialog');
  const label = page.getByLabel('Navigation Label');

  // The window starts in its first field and gives the focus back.
  await settings('page-1').focus();
  await page.keyboard.press('Enter');
  await expect(label).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(settings('page-1')).toBeFocused();
  await page.keyboard.press('Enter');
  await label.fill('First page');
  await page.keyboard.press('Escape'); // asks; Enter keeps editing
  await expect(dialog.getByRole('button', { name: 'Keep editing' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(label).toHaveValue('First page');
  await expect(label).toBeFocused();
  await dialog.getByRole('button', { name: 'Save Changes' }).press('Enter');
  await expect(row('page-1')).toContainText('First page');
  await expect(settings('page-1')).toBeFocused();

  // Moved somewhere else: the focus goes along.
  await page.keyboard.press('Enter');
  await page.getByLabel('Shown under').selectOption('tabs');
  await dialog.getByRole('button', { name: 'Save Changes' }).press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(settings('page-1')).toBeFocused();

  // Questions start on Cancel, and afterwards you're where you were.
  const status = row('page-2').getByRole('button', { name: 'Published' });
  await status.focus();
  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(status).toBeFocused();
  expect(state.patches.filter((patch) => patch.id === 'page-2')).toEqual([]);
  await page.keyboard.press('Enter');
  await dialog.getByRole('button', { name: 'Take offline' }).press('Enter');
  await expect(row('page-2').getByRole('button', { name: 'Draft' })).toBeFocused();

  // Deleted: on to the next row, or the one before when it was the last. Also
  // when the list is still being refreshed for the change before.
  await page.route('**/api/web/pages?changes=1', async (route) => { await new Promise((done) => setTimeout(done, 400)); await route.fallback(); });
  await row('page-2').getByRole('button', { name: 'Draft' }).press('Enter');
  await dialog.getByRole('button', { name: 'Publish' }).press('Enter');
  await expect(dialog).toHaveCount(0);
  for (const [gone, next] of [['page-3', 'page-4'], ['page-4', 'page-2']]) {
    await row(gone).getByRole('button', { name: 'Delete' }).focus();
    await page.keyboard.press('Enter');
    await dialog.getByRole('button', { name: 'Delete' }).press('Enter');
    await expect(row(gone)).toHaveCount(0);
    await expect(settings(next)).toBeFocused();
  }

  // Up and down keep to one kind of button, past rows that don't have it.
  await row('mega').getByRole('link', { name: 'Edit' }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(settings('col')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(row('grand').getByRole('link', { name: 'Edit' })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(row('mega').getByRole('link', { name: 'Edit' })).toBeFocused();

  // Names and states for screen readers.
  await expect(row('grand').getByRole('button', { name: 'Move “Plan a visit”' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Plan a visit' })).toBeVisible();
  await settings('mega').press('Enter');
  await expect(dialog.getByRole('switch', { name: 'Published' })).toHaveAttribute('aria-checked', 'true');
  await expect(dialog.getByRole('switch', { name: 'Hide from Main Nav' })).toHaveAttribute('aria-checked', 'false');
  await expect(dialog.getByRole('button', { name: 'Mega menu', exact: true })).toHaveAttribute('aria-pressed', 'true');
  // A save that fails keeps you in the window.
  await page.route('**/api/web/pages/mega', (route) => route.fulfill({ status: 500, json: {} }));
  await dialog.getByRole('button', { name: 'Save Changes' }).press('Enter');
  await expect(dialog.getByRole('alert')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
  expect(state.leaked).toEqual([]);
});

test('Pages screen: dragging with the mouse reorders within a list, at every level', async ({ context, page }) => {
  const state = await installMocks(page);
  const add = (id, parentId, order) => state.pages.push({ id, slug: id, title: id, navLabel: id, href: null, parentId, order, isPublished: true, isReserved: false, hideFromNav: false, navConfig: null });
  add('grand-2', 'col', 1); add('col-2', 'mega', 1); add('give', null, 2);
  await authenticate(context);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/hub-admin/web/pages');
  const row = (id) => page.locator(`[data-nav-row="${id}"]`);
  const drag = async (id, onto, below) => {
    const grip = await row(id).locator('[data-control="move"]').boundingBox();
    const target = await row(onto).boundingBox();
    const x = grip.x + grip.width / 2; const y = grip.y + grip.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 8, { steps: 3 });
    await expect(page.locator(`[data-rfd-draggable-id="${id}"]`)).toHaveCSS('position', 'fixed');
    await page.mouse.move(x, target.y + target.height / 2 + below, { steps: 15 });
    await page.waitForTimeout(250); // the rows make room
    await page.mouse.up();
  };
  const order = () => state.reorders.at(-1)?.items.map((item) => item.id);
  await expect(row('give')).toBeVisible();
  await drag('grand-2', 'grand', -10);
  await expect.poll(order).toEqual(['grand-2', 'grand']);
  await expect(page.getByText('Order updated.').first()).toBeVisible();
  await drag('col-2', 'col', -10);
  await expect.poll(order).toEqual(['col-2', 'col']);
  await drag('give', 'tabs', -10); // past the sub-items of its neighbour
  await expect.poll(order).toEqual(['mega', 'give', 'tabs']);

  // Out of its own list: nothing is saved, and it says how to move an item.
  const saved = state.reorders.length;
  await drag('tab', 'mega', 0);
  await expect(page.getByText('Dragging only changes the order.')).toBeVisible();
  expect(state.reorders).toHaveLength(saved);
  expect(state.leaked).toEqual([]);
});
