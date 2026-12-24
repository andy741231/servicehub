/** Pages-as-menu browser test. All mutation endpoints are route mocks; the
 * catch-all mutation guard turns any unmocked write into test failure. */
import { test, expect } from '@playwright/test';
import { authenticate, faintText } from './helpers.mjs';

const item = (id, name, extra = {}) => ({ id, slug: id, title: name, navLabel: name, href: null, parentId: null, order: 50, isPublished: true, isReserved: false, hideFromNav: false, navConfig: null, ...extra });
const promo = { imageUrl: '', eyebrow: 'Featured', title: 'Plan your visit', text: 'A short description', buttonText: 'Learn more', href: '/visit' };
const pages = [
  item('mega', 'Explore', { slug: 'explore', order: 0, navConfig: { display: 'mega', icon: 'star', badge: { text: 'New', tone: 'accent' }, promo } }),
  item('col', 'Visit', { slug: '__heading_abcd', parentId: 'mega', order: 0 }),
  item('grand', 'Plan a visit', { slug: 'plan', parentId: 'col', order: 0, navConfig: { description: 'What to expect' } }),
  item('tabs', 'Ministries', { slug: 'ministries', order: 1, navConfig: { display: 'tabs' } }),
  item('tab', 'Serve', { slug: 'serve', parentId: 'tabs', order: 0 }),
];
const clone = (v) => JSON.parse(JSON.stringify(v));

async function installMocks(page) {
  const state = { pages: clone(pages), settings: { openOn: 'hover', panelWidth: 'container', showViewAll: true }, posts: [], patches: [], reorders: [], settingsPuts: [], leaked: [] };
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const method = req.method();
    const path = new URL(req.url()).pathname;
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (path === '/api/web/pages' && method === 'GET') return json([...state.pages].sort((a, b) => a.order - b.order));
    if (path === '/api/web/pages' && method === 'POST') {
      const body = req.postDataJSON(); state.posts.push(body);
      state.pages.push({ id: `new-${state.posts.length}`, order: 90 + state.posts.length, isReserved: false, hideFromNav: false, ...body });
      return json(body, 201);
    }
    if (path === '/api/web/pages/reorder' && method === 'PUT') {
      const { items } = req.postDataJSON(); state.reorders.push(items);
      for (const { id, ...place } of items) Object.assign(state.pages.find((p) => p.id === id), place);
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

/** The Pages screen with made-up pages, and what the tests point at in it. `prepare(state)` can change the data first. */
async function openPages({ context, page }, prepare = () => {}) {
  const state = await installMocks(page);
  await prepare(state);
  await authenticate(context);
  await page.goto('/hub-admin/web/pages');
  const row = (id) => page.locator(`[data-nav-row="${id}"]`);
  await expect(row('mega')).toBeVisible();
  const dialog = page.getByRole('dialog');
  return {
    state,
    row,
    dialog,
    settings: (id) => row(id).getByRole('button', { name: 'Settings', exact: true }),
    grip: (id) => row(id).locator('[data-control="move"]'),
    add: page.locator('main').getByRole('button', { name: 'Add', exact: true }),
    name: dialog.getByLabel('Name', { exact: true }),
    save: dialog.getByRole('button', { name: 'Save', exact: true }),
    where: dialog.getByRole('group', { name: 'Where it shows' }),
    under: dialog.getByRole('group', { name: 'Under which item' }),
    alert: dialog.getByRole('alert'),
    /** The list as drawn: a dot for each level in, -- for the line between the two parts. */
    drawn: () => page.evaluate(() => [...document.querySelectorAll('[data-nav-row], [data-nav-line]')]
      .map((el) => (el.dataset.navRow ? '.'.repeat(Number(el.style.getPropertyValue('--level'))) + el.dataset.navRow : '--')).join(' ')),
    /** Drags an item by its grip to a row: `part` 0 is its top edge, 1 its bottom; `levels` further in or out. */
    drag: async (id, onto, { part = 0.9, levels = 0, drop = true } = {}) => {
      const grip = await row(id).locator('[data-control="move"]').boundingBox();
      const [x, y] = [grip.x + grip.width / 2, grip.y + grip.height / 2];
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y + 8, { steps: 2 });
      const to = await row(onto).boundingBox();
      await page.mouse.move(x + levels * 28, to.y + to.height * part, { steps: 8 });
      await page.waitForTimeout(60); // the next frame
      if (drop) await page.mouse.up();
    },
  };
}

test('Pages screen: the list says what each item is, and each kind has its own settings', async ({ context, page }) => {
  const { state, row, dialog, settings, add, name, save } = await openPages({ context, page });
  await expect(page.getByRole('heading', { name: 'In your menu', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Not in your menu' })).toBeVisible();
  await expect(row('mega').getByRole('button', { name: 'Menu style of Explore: Mega menu' })).toBeVisible();
  await expect(row('tabs').getByRole('button', { name: 'Menu style of Ministries: Tabs' })).toBeVisible();
  await expect(row('col').locator('[data-control="style"]')).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Visit, under Explore' })).toContainText('(heading)');

  // A heading has no address, nothing to publish, and here no menu of its own.
  await settings('col').click();
  await expect(dialog.getByRole('heading', { name: 'Visit' })).toBeVisible();
  await expect(name).toHaveValue('Visit');
  for (const part of [dialog.getByLabel('Address'), dialog.getByRole('group', { name: 'Page', exact: true }), dialog.getByText('Menu style')]) await expect(part).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  await row('mega').getByRole('button', { name: 'Add an item under this' }).click();
  await dialog.getByRole('button', { name: 'Heading', exact: true }).click();
  await name.fill('New heading');
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect.poll(() => state.posts.at(-1)?.slug).toMatch(/^__heading_/);
  expect(state.posts.at(-1)).toMatchObject({ navLabel: 'New heading', parentId: 'mega', hideFromNav: false, href: null, isPublished: true });

  await add.click();
  await expect(dialog.getByText('More', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Heading', exact: true }).click();
  await expect(dialog.getByText('More', { exact: true })).toBeHidden(); // nothing in it for this one
  await page.keyboard.press('Escape');
  await dialog.getByRole('button', { name: 'Discard' }).click();
  await expect(dialog).toHaveCount(0);

  // Icon and badge are looks: you pick them as they are. Nothing else about the item changes.
  await settings('mega').click();
  await dialog.getByRole('button', { name: 'Icon: star' }).click();
  await dialog.getByRole('button', { name: 'Use heart icon' }).click();
  await expect(dialog.getByRole('button', { name: 'Icon: heart' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Grey badge' }).click();
  await dialog.getByLabel('Words on the badge').fill('Featured');
  await save.click();
  await expect.poll(() => state.patches.at(-1)?.body.navConfig).toEqual({ display: 'mega', icon: 'heart', badge: { text: 'Featured', tone: 'neutral' }, promo });
  for (const key of ['parentId', 'order', 'hideFromNav']) expect(state.patches.at(-1).body).not.toHaveProperty(key);
  await expect(row('mega')).toContainText('Featured');
  await settings('mega').click();
  await dialog.getByRole('button', { name: 'No badge' }).click();
  await save.click();
  await expect.poll(() => state.patches).toHaveLength(2);
  expect(state.patches[1].body.navConfig).not.toHaveProperty('badge');

  await page.goto('/');
  await page.getByRole('button', { name: /Explore/ }).hover();
  await expect(page.getByText('Plan a visit').first()).toBeVisible();
  expect(state.leaked).toEqual([]);
});

test('Pages screen: a menu style is picked from pictures, and a promo card survives a simple list', async ({ context, page }) => {
  const { state, row, dialog, settings, save } = await openPages({ context, page });
  const style = row('mega').locator('[data-control="style"]');
  const choices = row('mega').getByRole('group', { name: 'Menu style of Explore' });

  // On the row. Escape puts it away, and so does a click somewhere else.
  await style.click();
  await expect(choices.getByRole('button', { name: 'Mega menu' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(choices).toHaveCount(0);
  await expect(style).toBeFocused();
  await style.click();
  await page.getByRole('heading', { name: 'In your menu', exact: true }).click();
  await expect(choices).toHaveCount(0);
  await style.click();
  await choices.getByRole('button', { name: 'Simple list' }).click();
  await expect(page.getByText('“Explore” now opens as a simple list.')).toBeVisible();
  expect(state.patches).toEqual([{ id: 'mega', body: { navConfig: { ...pages[0].navConfig, display: 'flyout' } } }]);
  await expect(style).toHaveAccessibleName('Menu style of Explore: Simple list');
  await expect(style).toBeFocused();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(style).toHaveAccessibleName('Menu style of Explore: Mega menu');
  expect(state.patches.at(-1).body).toEqual({ navConfig: pages[0].navConfig });

  // What stops it from looking like the picture is said right there.
  await row('tabs').locator('[data-control="style"]').click();
  await expect(row('tabs')).toContainText('None of its sub-items have links of their own yet, so visitors see one short list instead of tabs.');
  await page.keyboard.press('Escape');

  // In the window. A simple list has no card, but the card is kept for later.
  const card = dialog.getByRole('group', { name: 'Promo card' });
  await settings('mega').click();
  await dialog.getByRole('button', { name: 'Simple list' }).click();
  await expect(card).toHaveCount(0);
  await save.click();
  await expect.poll(() => state.patches.at(-1).body.navConfig.display).toBe('flyout');
  expect(state.patches.at(-1).body.navConfig.promo).toEqual(promo);
  await settings('mega').click();
  await dialog.getByRole('button', { name: 'Tabs' }).click();
  await dialog.getByLabel('Title', { exact: true }).fill('Come along');
  await save.click();
  await expect.poll(() => state.patches.at(-1).body.navConfig).toMatchObject({ display: 'tabs', promo: { ...promo, title: 'Come along' } });
  await settings('mega').click();
  await card.getByRole('checkbox', { name: 'Promo card' }).uncheck();
  await expect(dialog.getByLabel('Title', { exact: true })).toHaveCount(0);
  await save.click();
  await expect.poll(() => state.patches.at(-1).body.navConfig.promo).toBeUndefined();
  expect(state.leaked).toEqual([]);
});

test('Pages screen: “Where it shows” moves an item, and says when it can’t', async ({ context, page }) => {
  const { state, dialog, settings, save, where, under, alert, drawn } = await openPages({ context, page }, ({ pages: list }) => list.push(item('group', 'Groups', { isPublished: false })));
  await settings('tab').click();
  await expect(where.getByRole('button', { name: 'Under another item' })).toHaveAttribute('aria-pressed', 'true');
  await expect(under.getByRole('button', { name: 'Ministries' })).toHaveAttribute('aria-pressed', 'true');
  await under.getByRole('button', { name: 'Explore' }).click();
  await save.click();
  await expect.poll(drawn).toBe('mega .col ..grand .tab tabs group --');
  expect(state.patches.at(-1)).toMatchObject({ id: 'tab', body: { parentId: 'mega', order: 1, hideFromNav: false } });

  await settings('tab').click();
  await under.getByRole('button', { name: /^Groups/ }).click();
  await expect(dialog).toContainText('For now visitors won’t see it: “Groups” is a draft, so nothing under it is in the menu.');
  await where.getByRole('button', { name: 'Not in the menu' }).click();
  await expect(under).toHaveCount(0);
  await save.click();
  await expect.poll(drawn).toBe('mega .col ..grand tabs group -- tab');
  expect(state.patches.at(-1).body).toMatchObject({ parentId: null, hideFromNav: true });

  await settings('tab').click();
  await where.getByRole('button', { name: 'Under another item' }).click();
  await save.click();
  await expect(alert).toHaveText('Choose the item it goes under.');
  await expect(under).toBeFocused();
  await where.getByRole('button', { name: 'In the menu bar' }).click();
  await save.click();
  await expect.poll(drawn).toBe('mega .col ..grand tabs group tab --');

  // Two levels under it already: there is no room under another item.
  await settings('mega').click();
  await expect(where.getByRole('button', { name: 'Under another item' })).toBeDisabled();
  await expect(dialog).toContainText('It has two levels of items under it, so it can’t go under another one: only three levels fit.');
  expect(state.leaked).toEqual([]);
});

test('Pages screen: changes are not lost, bad links are caught, failures are shown', async ({ context, page }) => {
  const { state, row, dialog, settings, name, save, alert } = await openPages({ context, page }, ({ pages: list }) => list.push(item('link', 'abc', { slug: '__link_1', href: 'hth' })));

  // The name and the page's title are separate; closing with changes asks first.
  await settings('grand').click();
  await name.fill('Come and see');
  await page.keyboard.press('Escape');
  await expect(page.getByText('Discard your changes?')).toBeVisible();
  await page.getByRole('button', { name: 'Keep editing' }).click();
  await expect(name).toHaveValue('Come and see');
  await dialog.getByRole('button', { name: 'Icon: none' }).click();
  await page.keyboard.press('Escape'); // only the icons
  await expect(page.getByRole('button', { name: /^Use .* icon$/ })).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await save.click();
  await expect.poll(() => state.patches.at(-1)?.body.navLabel).toBe('Come and see');
  expect(state.patches.at(-1).body).toMatchObject({ title: 'Plan a visit', navConfig: { description: 'What to expect' } });

  // A link nobody could open is flagged, and not saved until it is fixed.
  await expect(row('link')).toContainText('Broken link');
  await settings('link').click();
  const before = state.patches.length;
  await save.click();
  await expect(alert).toContainText('use /hth');
  await expect(dialog.getByLabel('Where the link goes')).toBeFocused();
  expect(state.patches).toHaveLength(before);
  await dialog.getByLabel('Where the link goes').fill('/visit');
  await save.click();
  await expect.poll(() => state.patches.at(-1)?.body.href).toBe('/visit');
  await expect(row('link')).not.toContainText('Broken link');

  // The icon buttons appear for the keyboard, and a failed delete says so.
  const remove = row('link').getByRole('button', { name: 'Delete' });
  await remove.focus();
  await expect(remove.locator('..')).toHaveCSS('opacity', '1');
  await page.route('**/api/web/pages/link', (route) => route.fulfill({ status: 500, json: { error: 'no' } }));
  await remove.press('Enter');
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Couldn’t delete the item')).toBeVisible();
  await expect(row('link')).toBeVisible();

  // So does a menu style, and the row goes back to the real one, also when the
  // list can't be loaded either.
  let down = true;
  await page.route((url) => url.pathname === '/api/web/pages', (route) => (down ? route.fulfill({ status: 500, json: {} }) : route.fallback()));
  await page.route('**/api/web/pages/tabs', (route) => route.fulfill({ status: 500, json: {} }));
  await row('tabs').locator('[data-control="style"]').click();
  await row('tabs').getByRole('button', { name: 'Mega menu', exact: true }).click();
  await expect(page.getByText('Couldn’t change the menu style. Please try again.')).toBeVisible();
  await expect(row('tabs').locator('[data-control="style"]')).toHaveAccessibleName('Menu style of Ministries: Tabs');

  // A failed load offers a retry instead of an empty menu.
  await page.reload();
  await expect(page.getByText('Couldn’t load your pages')).toBeVisible();
  down = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(row('mega')).toBeVisible();
  expect(state.leaked).toEqual([]);
});

test('Pages screen: going live, going offline and deleting are never one careless click', async ({ context, page }) => {
  const { state, row, dialog, settings, name, save, add } = await openPages({ context, page }, ({ pages: list }) => {
    list.push(item('home', 'Home', { order: -1 }), item('soon', 'Coming soon', { isPublished: false }));
  });

  // Live: asks, says where, and Cancel changes nothing.
  await row('soon').getByRole('button', { name: 'Draft' }).click();
  await expect(dialog).toContainText('Publish “Coming soon”?');
  await expect(dialog).toContainText('Visitors will be able to see it at /soon.');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  expect(state.patches).toEqual([]);
  await row('soon').getByRole('button', { name: 'Draft' }).click();
  await dialog.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('“Coming soon” is live.')).toBeVisible();
  expect(state.patches).toEqual([{ id: 'soon', body: { isPublished: true } }]);
  await expect(row('soon').getByRole('button', { name: 'Draft' })).toHaveCount(0);

  // Offline: the window says what happens before anything is saved.
  await settings('mega').click();
  const live = dialog.getByRole('group', { name: 'Page', exact: true });
  await live.getByRole('button', { name: 'Draft' }).click();
  await expect(dialog).toContainText('Visitors who open /explore will see your “page not found” message. It also leaves the menu, along with the 2 items under it.');
  await save.click();
  await expect.poll(() => state.patches.at(-1)).toMatchObject({ id: 'mega', body: { isPublished: false } });
  await expect(row('mega').getByRole('button', { name: 'Draft' })).toBeVisible();

  // Delete: names the item and what goes with it.
  await row('mega').hover();
  await row('mega').getByRole('button', { name: 'Delete' }).click();
  await expect(dialog).toContainText('Delete “Explore”?');
  await expect(dialog).toContainText('This also deletes the 2 items under it: “Visit”, “Plan a visit”.');
  await expect(dialog.getByRole('button', { name: 'Delete all 3' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  // Home: no delete, and its address isn't a field.
  await expect(row('home').getByRole('button', { name: 'Delete' })).toBeDisabled();
  await settings('home').click();
  await expect(dialog).toContainText('The home page is always at your site’s main address.');
  await expect(dialog.getByLabel('Address')).toHaveCount(0);
  await live.getByRole('button', { name: 'Draft' }).click();
  await expect(dialog).toContainText('“back soon” message');
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  // A new page is a draft; a link has no draft state.
  await add.click();
  await expect(live.getByRole('button', { name: 'Draft' })).toHaveAttribute('aria-pressed', 'true');
  await name.fill('Our team');
  await expect(dialog.getByLabel('Address')).toHaveValue('our-team');
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('Page added as a draft.')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({ slug: 'our-team', title: 'Our team', isPublished: false, parentId: null, hideFromNav: false });
  await add.click();
  await dialog.getByRole('button', { name: 'Link', exact: true }).click();
  await name.fill('Podcast');
  await dialog.getByLabel('Where the link goes').fill('https://example.com');
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect.poll(() => state.posts.at(-1)?.href).toBe('https://example.com');
  expect(state.posts.at(-1)).toMatchObject({ isPublished: true, slug: expect.stringMatching(/^__link_/) });
  expect(state.leaked).toEqual([]);
});

test('Pages screen: only what is under an item in the list is deleted with it', async ({ context, page }) => {
  // "Hide from Main Nav" used to leave an item stored under its parent.
  const { state, row, dialog, drawn } = await openPages({ context, page }, ({ pages: list }) => list.push(item('quiet', 'Quiet page', { parentId: 'tabs', hideFromNav: true })));
  expect(await drawn()).toBe('mega .col ..grand tabs .tab -- quiet');
  await row('tabs').getByRole('button', { name: 'Delete' }).focus();
  await page.keyboard.press('Enter');
  await expect(dialog).toContainText('This also deletes the 1 item under it: “Serve”.');
  await dialog.getByRole('button', { name: 'Delete all 2' }).click();
  await expect.poll(drawn).toBe('mega .col ..grand -- quiet');
  expect(state.reorders).toEqual([[expect.objectContaining({ id: 'quiet', parentId: null })]]);
  expect(state.leaked).toEqual([]);
});

test('Pages screen: a save error is in view, in plain words, at the field to fix', async ({ context, page }) => {
  await page.setViewportSize({ width: 1280, height: 640 });
  const { dialog, settings, name, save, alert } = await openPages({ context, page });
  await page.route('**/api/web/pages/mega', (route) => route.fulfill({ status: 409, json: { error: 'The address /plan is already used by “Plan a visit”. Choose a different one.' } }));
  await settings('mega').click();
  const address = dialog.getByLabel('Address');

  await name.fill('');
  await save.click();
  await expect(alert).toHaveText('Give it a name.');
  await expect(alert).toBeInViewport({ ratio: 1 });
  await expect(name).toBeFocused();

  await name.fill('Explore');
  await address.fill('plan');
  await expect(dialog).toContainText('Links to /explore will still work');
  await save.click();
  await expect(alert).toContainText('/plan is already used by “Plan a visit”');
  await expect(alert).toBeInViewport({ ratio: 1 });
  await expect(address).toBeFocused();
});

test('Pages screen: the window shows the menu as it will be, on a computer and on a phone', async ({ context, page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  // A header as its editor saves it, with its own copy of the menu for phones.
  const nav = (id) => ({ id, type: 'nav', order: 0, content: { logo: { text: 'Fixture Church' }, ctas: [] }, fluid: { colStart: 1, colEnd: 25, rowStart: 1, rowEnd: 2, zIndex: 0 } });
  const home = { slug: 'home', title: 'Fixture Church', siteStyle: null, sections: [], nav: [], navSettings: { openOn: 'click', panelWidth: 'container', showViewAll: false },
    header: { fluid: true, styles: { backgroundColor: 'rgb(1, 2, 3)', textColor: '#ffffff' }, sections: [{ id: 'h', columns: 1, paddingTop: 0, paddingBottom: 0, fluidConfig: { gridColumns: 24, rowHeight: 82, gap: { horizontal: 8, vertical: 8 }, minHeight: 0 }, blocks: [nav('n')] }] } };
  let down = true;
  const errors = []; page.on('pageerror', (error) => errors.push(error.message));
  const { state, dialog, settings, name, save, where, add } = await openPages({ context, page }, async ({ pages: list }) => {
    list.push(item('kids', 'Kids', { parentId: 'mega', order: 1, isPublished: false }));
    await page.route(/\/api\/web\/(page|admin)\/home$/, (route) => (down ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ json: home })));
  });
  const window = page.getByRole('dialog').filter({ has: page.locator('#item-window-title') });
  const box = page.getByRole('dialog', { name: 'Menu preview' });
  const computer = page.frameLocator('iframe[title="On a computer"]');
  const phone = page.frameLocator('iframe[title="On a phone"]');
  const panel = computer.locator('[data-menu-open]');

  // The header can't be loaded: it says so, and trying again works.
  await settings('mega').click();
  await expect(window.getByRole('alert')).toContainText('Couldn’t load your site’s header');
  down = false;
  await window.getByRole('button', { name: 'Try again' }).click();

  // The site's own header with this menu open, changing along with what is typed.
  await expect(panel).toContainText('Plan a visit');
  await name.fill('Discover');
  await dialog.getByLabel('Title', { exact: true }).fill('A new promo');
  await expect(panel).toContainText('A new promo');
  await expect(computer.getByRole('button', { name: /^Discover/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(computer.locator('header')).toHaveCSS('background-color', 'rgb(1, 2, 3)');
  const drawer = phone.locator('[data-mobile-menu]').filter({ visible: true });
  await expect(drawer).toContainText('A new promo');
  await expect(drawer.getByRole('button', { name: 'Toggle Discover menu' })).toHaveAttribute('aria-expanded', 'true');
  await expect(window).toContainText('1 item under “Discover” isn’t shown: drafts stay out of the menu.');
  await expect(computer.getByText('Kids')).toHaveCount(0);

  // A closer look: full size, with the same menu. Escape closes that only.
  const closer = window.getByRole('button', { name: 'Look closer' });
  await closer.click();
  const site = page.frameLocator('iframe[title="Menu preview"]');
  await expect(site.locator('[data-menu-open]')).toContainText('A new promo');
  await site.locator('[data-menu-open]').getByRole('link', { name: /Plan a visit/ }).click(); // links stay put
  await expect(site.locator('[data-menu-open]')).toContainText('A new promo');
  await box.getByRole('button', { name: 'Phone' }).click();
  await expect(site.locator('[data-mobile-menu]').filter({ visible: true })).toContainText('A new promo');
  await page.keyboard.press('Escape');
  await expect(box).toBeHidden();
  await expect(closer).toBeFocused();
  await expect(name).toHaveValue('Discover');
  await window.getByRole('button', { name: 'Tabs', exact: true }).click();
  await expect(panel.getByRole('tab', { name: 'Visit' })).toBeVisible();
  await closer.click();
  await site.getByRole('tab', { name: 'Visit' }).press('Escape'); // from inside: first the menu…
  await expect(site.locator('[data-menu-open]')).toHaveCount(0);
  await expect(box).toBeVisible();
  await page.keyboard.press('Escape'); // …then the preview
  await expect(box).toBeHidden();

  // Out of the menu, it is gone from it, and back it comes.
  await where.getByRole('button', { name: 'Not in the menu' }).click();
  await expect(computer.getByText('Ministries').filter({ visible: true })).toBeVisible();
  await expect(computer.getByText('Discover')).toHaveCount(0);
  await expect(window).toContainText('Visitors won’t see this item: it’s not in your menu.');
  await where.getByRole('button', { name: 'In the menu bar' }).click();
  await expect(panel).toBeVisible();
  expect(state.patches).toEqual([]);
  await save.click();
  await expect(window).toBeHidden();
  expect(state.patches).toHaveLength(1);
  expect(state.patches[0]).toMatchObject({ id: 'mega', body: { navLabel: 'Discover', navConfig: { display: 'tabs', promo: { title: 'A new promo' } } } });

  // Another item's own tab is the one that opens.
  await settings('grand').click();
  await expect(panel.getByRole('tab', { name: 'Visit' })).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Escape');

  // A new item: shown in its place, and a problem is shown at its field.
  await add.click();
  await window.getByRole('button', { name: 'Link', exact: true }).click();
  await name.fill('Give');
  await expect(computer.getByText('Give').filter({ visible: true })).toBeVisible();
  await closer.click();
  await box.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(box).toBeHidden();
  await expect(window.getByRole('alert')).toHaveText('Enter where the link goes.');

  // No room for previews next to the settings: a button instead.
  await page.setViewportSize({ width: 390, height: 780 });
  await expect(page.locator('iframe')).toHaveCount(0);
  await window.getByRole('button', { name: 'Preview' }).click();
  await expect(site.locator('[data-mobile-menu]').filter({ visible: true })).toContainText('Give');
  expect([state.posts, state.leaked, errors]).toEqual([[], [], []]);
});

test('Pages screen: how menus open is one line, with an example while something is tried out', async ({ context, page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const errors = []; page.on('pageerror', (error) => errors.push(error.message));
  let refuse = true;
  const { state } = await openPages({ context, page });
  await page.route('**/api/web/nav-settings', (route) => (route.request().method() === 'PUT' && refuse ? route.fulfill({ status: 500, json: {} }) : route.fallback()));
  const strip = page.getByRole('region', { name: 'How menus open and look' });
  const press = (name) => strip.getByRole('button', { name, exact: true }).click();
  const viewAll = strip.getByRole('checkbox', { name: '“View all” link' });
  const chosen = async () => [...await strip.locator('[aria-pressed="true"]').allTextContents(), await viewAll.isChecked()];
  const save = strip.getByRole('button', { name: 'Save' });
  await expect.poll(chosen).toEqual(['Point at them', 'Content', true]);
  expect((await strip.boundingBox()).height).toBeLessThan(80); // was 215
  await expect(strip).not.toContainText('Explore');

  // The example is the user's own menu, and follows what is chosen.
  await press('Full width');
  await expect(strip).toContainText('Explore');
  await expect(strip).toContainText('Plan a visit');
  await expect(strip).toContainText('View Explore →');
  await viewAll.uncheck();
  await expect(strip).not.toContainText('View Explore →');

  // Trying something out saves nothing, and going back leaves nothing to save.
  await expect(strip).toContainText('Visitors see this once you save it.');
  await viewAll.check();
  await press('Content');
  await expect(save).toHaveCount(0);

  // The real menu, with the settings that aren't saved.
  await press('Click them');
  await press('Full width');
  await viewAll.uncheck();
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
  await expect(strip.getByRole('button', { name: 'Preview' })).toBeFocused();
  await press('Undo');
  await expect.poll(chosen).toEqual(['Point at them', 'Content', true]);
  await expect(strip).toBeFocused();

  // Opening when pointed at can be tried too, and it closes again.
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
  await expect.poll(chosen).toEqual(['Point at them', 'Full width', true]);
  await expect(save).toBeEnabled();
  await expect(strip).toBeFocused();

  // So does leaving, until you say otherwise.
  const assets = page.getByRole('link', { name: 'Assets' }).first();
  const question = page.getByRole('dialog').filter({ hasText: 'Leave without saving?' });
  await assets.click();
  await question.getByRole('button', { name: 'Stay' }).click();
  await expect(save).toBeVisible();
  await expect(page).toHaveURL(/web\/pages$/);

  refuse = false;
  await press('Save');
  await expect(save).toHaveCount(0);
  await expect(strip).toBeFocused();
  expect(state.settingsPuts).toEqual([{ navSettings: { openOn: 'hover', panelWidth: 'full', showViewAll: true } }]);

  await press('Click them');
  await assets.click();
  await question.getByRole('button', { name: 'Leave without saving' }).click();
  await expect(page).not.toHaveURL(/web\/pages$/);
  expect(state.settingsPuts).toHaveLength(1);
  expect([state.leaked, errors]).toEqual([[], []]);
});

test('Pages screen: you keep your place, labels say what is different, and each button means one thing', async ({ context, page }) => {
  await page.setViewportSize({ width: 1280, height: 640 });
  const { state, row, dialog, settings, name, save } = await openPages({ context, page }, ({ pages: list }) => {
    for (let i = 1; i <= 12; i += 1) list.push(item(`page-${i}`, `Page ${i}`, { order: 10 + i }));
    list.push(item('group', 'group', { isPublished: false }), item('member', 'member', { parentId: 'group' }), item('quiet', 'quiet', { hideFromNav: true }),
      item('edited', 'edited', { hasUnpublishedChanges: true }), item('flagged', 'flagged', { isReserved: true }), item('last', 'last', { order: 99 }));
  });
  await expect(row('flagged')).toBeVisible(); // was in a list of its own
  await expect(page.getByText(/reserved/i)).toHaveCount(0);

  // Labels: only what is out of the ordinary, and why.
  await expect(row('member')).toContainText('Not in the menu: “group” is a draft, so nothing under it is in the menu.');
  await expect(row('edited')).toContainText('Unpublished edits');
  await expect(row('group')).toContainText('Draft');
  for (const id of ['mega', 'grand', 'group', 'page-1', 'quiet']) await expect(row(id)).not.toContainText(/Not in the menu|Unpublished edits/);

  // Edit = the editor; settings have one name; View is for what visitors can open.
  await expect(row('edited').getByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/hub-admin/web/editor/edited');
  await expect(row('edited').getByRole('link', { name: 'View', exact: true })).toHaveAttribute('href', '/edited');
  await expect(row('group').getByRole('link', { name: 'View', exact: true })).toHaveCount(0);
  await expect(row('group').getByRole('link', { name: 'Preview' })).toHaveAttribute('href', '/hub-admin/web/editor/group?preview=1');
  await expect(row('col').getByRole('link')).toHaveCount(0); // a heading has no page
  await expect(settings('col')).toBeVisible();

  // Changing an item far down leaves the list where it was, on screen all along.
  await row('last').scrollIntoViewIfNeeded();
  await page.evaluate(() => {
    window.rowGone = false;
    const list = document.querySelector('[data-nav-row="last"]');
    new MutationObserver(() => { if (!list.isConnected) window.rowGone = true; }).observe(document.body, { childList: true, subtree: true });
  });
  const top = () => row('last').evaluate((node) => Math.round(node.getBoundingClientRect().top));
  const before = await top();
  await settings('last').click();
  await name.fill('Renamed');
  await dialog.getByRole('group', { name: 'Page', exact: true }).getByRole('button', { name: 'Draft' }).click();
  await save.click();
  await expect(row('last')).toContainText('Renamed');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('“Renamed” saved.')).toBeVisible();
  await row('last').getByRole('button', { name: 'Draft' }).click();
  await dialog.getByRole('button', { name: 'Publish' }).click();
  await expect(row('last').getByRole('button', { name: 'Draft' })).toHaveCount(0);
  expect(await page.evaluate(() => window.rowGone)).toBe(false);
  expect(Math.abs(await top() - before)).toBeLessThanOrEqual(2);
  expect(state.leaked).toEqual([]);
});

test('Pages screen: an item is dragged to any place, under any item, in or out of the menu', async ({ context, page }) => {
  await page.setViewportSize({ width: 1280, height: 1000 });
  const { state, row, drawn, drag, grip } = await openPages({ context, page }, ({ pages: list }) => list.push(item('give', 'Give', { order: 2 }), item('thanks', 'Thank you', { order: 3, hideFromNav: true })));
  const label = page.locator('.fixed.pointer-events-none', { hasText: 'Serve' });
  expect(await drawn()).toBe('mega .col ..grand tabs .tab give -- thanks');

  // To another parent, which lights up; a label says so before it is dropped.
  await drag('tab', 'col', { part: 0.1, drop: false });
  await expect(label).toContainText('Under “Explore”');
  await expect(row('mega')).toHaveClass(/bg-surface-tertiary/);
  expect(state.reorders).toEqual([]);
  await page.mouse.up();
  await expect(page.getByText('“Serve” is now under “Explore”.')).toBeVisible();
  expect(await drawn()).toBe('mega .tab .col ..grand tabs give -- thanks');
  await expect.poll(() => state.reorders).toEqual([[{ id: 'tab', parentId: 'mega' }, { id: 'col', order: 1 }]]);

  // Undo puts everything back.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(drawn).toBe('mega .col ..grand tabs .tab give -- thanks');
  await expect.poll(() => state.reorders.at(-1)).toEqual([{ id: 'tab', parentId: 'tabs' }, { id: 'col', order: 0 }]);

  // A hand that drifts a little on the way doesn't change the level.
  await drag('give', 'grand', { levels: 0.8 });
  expect(await drawn()).toBe('mega .col ..grand give tabs .tab -- thanks');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(drawn).toBe('mega .col ..grand tabs .tab give -- thanks');

  // A top-level item under another one, with what is under it: to the right is further in.
  await drag('tabs', 'grand', { levels: 1 });
  expect(await drawn()).toBe('mega .col ..grand .tabs ..tab give -- thanks');
  // One level out again, straight from where it is.
  await drag('tabs', 'tabs', { levels: -1, part: 0.5 });
  expect(await drawn()).toBe('mega .col ..grand tabs .tab give -- thanks');
  await drag('give', 'tab', { levels: 2 });
  expect(await drawn()).toBe('mega .col ..grand tabs .tab ..give -- thanks');

  // No fourth level: it says why, and stays where it is.
  await expect.poll(() => state.reorders.length).toBe(7);
  await drag('tabs', 'mega', { drop: false });
  await expect(page.locator('.fixed.pointer-events-none', { hasText: 'Ministries' })).toContainText('Only three levels fit');
  await page.mouse.up();
  expect(await drawn()).toBe('mega .col ..grand tabs .tab ..give -- thanks');

  // Out of the menu, and into it.
  await drag('mega', 'thanks');
  expect(await drawn()).toBe('tabs .tab ..give -- thanks mega .col ..grand');
  await expect(page.getByText('“Explore” is now outside your menu.')).toBeVisible();
  await expect.poll(() => state.reorders.at(-1)).toContainEqual(expect.objectContaining({ id: 'mega', hideFromNav: true }));
  await drag('thanks', 'tabs', { part: 0.1 });
  expect(await drawn()).toBe('thanks tabs .tab ..give -- mega .col ..grand');
  await expect.poll(() => state.reorders.at(-1)).toContainEqual(expect.objectContaining({ id: 'thanks', hideFromNav: false }));

  // A change of mind: Escape, a drop next to the list, or no more than a click.
  const saved = state.reorders.length;
  await drag('give', 'thanks', { part: 0.1, drop: false });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await drag('give', 'thanks', { part: 0.1, drop: false });
  await page.mouse.move(100, 300, { steps: 3 });
  await page.waitForTimeout(60);
  await page.mouse.up();
  await grip('give').click();
  expect(await drawn()).toBe('thanks tabs .tab ..give -- mega .col ..grand');
  expect(state.reorders).toHaveLength(saved);
  expect(state.leaked).toEqual([]);
});

test('Pages screen: moves are saved one after another, and a failed one goes back', async ({ context, page }) => {
  await page.setViewportSize({ width: 1280, height: 1000 });
  const { state, row, dialog, settings, name, save, alert, drawn, drag } = await openPages({ context, page }, ({ pages: list }) => list.push(item('give', 'Give', { order: 2 })));
  let going = 0; let most = 0;
  let fail = false; let delay = 300;
  await page.route('**/api/web/pages/reorder', async (route) => {
    going += 1; most = Math.max(most, going);
    await new Promise((done) => setTimeout(done, delay));
    going -= 1;
    return fail ? route.fulfill({ status: 500, json: {} }) : route.fallback();
  });
  await drag('give', 'mega', { part: 0.1 });
  await drag('tab', 'col', { part: 0.1 });
  await drag('give', 'tabs');
  expect(await drawn()).toBe('mega .tab .col ..grand tabs give --');
  await expect.poll(() => state.pages.find((p) => p.id === 'tab').parentId).toBe('mega');
  await expect.poll(() => going).toBe(0);
  expect(most).toBe(1);
  await page.reload();
  await expect(row('mega')).toBeVisible();
  expect(await drawn()).toBe('mega .tab .col ..grand tabs give --');

  fail = true;
  await drag('give', 'mega', { part: 0.1 });
  expect(await drawn()).toBe('give mega .tab .col ..grand tabs --');
  await expect(page.getByText('Couldn’t save the move, so it’s back where it was.')).toBeVisible();
  expect(await drawn()).toBe('mega .tab .col ..grand tabs give --');

  // The window waits for a move that is still being saved, and stays open when that fails.
  delay = 2000;
  await drag('give', 'mega', { part: 0.1 });
  await settings('tabs').click();
  await name.fill('Groups');
  await save.click();
  await expect(dialog.getByRole('button', { name: 'Saving…' })).toBeDisabled();
  await expect(alert).toHaveText('Couldn’t save. Please try again.');
  expect(state.patches).toEqual([]);
  await save.click();
  await expect(dialog).toHaveCount(0);
  expect(state.patches).toMatchObject([{ id: 'tabs', body: { navLabel: 'Groups' } }]);
  expect(await drawn()).toBe('mega .tab .col ..grand tabs give --');
  expect(state.leaked).toEqual([]);
});

test('Pages screen: a folded item opens for what is dragged over it, and a long list scrolls along', async ({ context, page }) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  const { row, drawn, drag } = await openPages({ context, page }, ({ pages: list }) => { for (let i = 1; i <= 14; i += 1) list.push(item(`page-${i}`, `Page ${i}`, { order: 10 + i })); });
  await row('mega').getByRole('button', { name: 'Items under Explore' }).click();
  await expect(row('col')).toHaveCount(0);
  await expect(row('mega')).toContainText('2 items under it');
  await drag('tab', 'mega', { part: 0.5, drop: false });
  await expect(row('col')).toBeVisible(); // after a moment
  await page.mouse.up();

  const grip = await row('mega').locator('[data-control="move"]').boundingBox();
  await page.mouse.move(grip.x + 10, grip.y + 20);
  await page.mouse.down();
  await page.mouse.move(grip.x + 10, 690, { steps: 5 });
  await expect(row('page-14')).toBeInViewport();
  await page.waitForTimeout(200);
  await page.mouse.up();
  await expect.poll(drawn).toMatch(/-- mega \.col \.\.grand/);
});

test('Pages screen: the arrow keys on a grip move an item, and one Undo takes all of it back', async ({ context, page }) => {
  const { state, row, drawn, grip } = await openPages({ context, page }, ({ pages: list }) => list.push(item('give', 'Give', { order: 2 })));
  await grip('tab').focus();
  await expect(grip('tab')).toHaveAccessibleName('Move Serve');
  await expect(grip('tab')).toHaveAccessibleDescription('Up and down change the order, left and right the level.');
  for (const [key, list, says] of [
    ['ArrowLeft', 'mega .col ..grand tabs tab give --', '“Serve” is now in the menu bar.'],
    ['ArrowDown', 'mega .col ..grand tabs give tab --', '“Serve” now comes after “Give”.'],
    ['ArrowRight', 'mega .col ..grand tabs give .tab --', '“Serve” is now under “Give”.'],
    ['ArrowUp', 'mega .col ..grand tabs .tab give --', '“Serve” is now under “Ministries”.'],
    ['ArrowUp', 'mega .col ..grand .tab tabs give --', '“Serve” is now under “Explore”.'],
  ]) {
    await page.keyboard.press(key);
    await expect(page.getByText(says)).toBeVisible();
    expect(await drawn()).toBe(list);
    await expect(grip('tab')).toBeFocused();
  }
  await page.getByRole('button', { name: 'Undo' }).click();
  expect(await drawn()).toBe('mega .col ..grand tabs .tab give --');
  await expect(grip('tab')).toBeFocused();

  // It says why when it can't go further in, and leaves the menu below the last item.
  await grip('tabs').focus();
  await page.keyboard.press('ArrowRight');
  await expect(row('tabs')).toHaveAccessibleName('Ministries, under Explore');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('Only three levels fit.')).toBeVisible();
  await grip('give').press('ArrowDown');
  await expect(page.getByText('“Give” is now outside your menu.')).toBeVisible();
  await expect.poll(() => state.pages.find((p) => p.id === 'give').hideFromNav).toBe(true);
  expect(state.leaked).toEqual([]);
});

/** `n` more top-level pages. */
const more = (n, extra = {}) => Array.from({ length: n }, (_, i) => item(`page-${i + 1}`, `Page ${i + 1}`, { order: 11 + i, ...extra }));

test('Pages screen: a long list can be searched, narrowed down and folded', async ({ context, page }) => {
  const { state, row, dialog, name, add } = await openPages({ context, page }, ({ pages: list }) => {
    list.push(...more(12), item('quiet', 'Quiet page', { hideFromNav: true }));
    list.find((p) => p.id === 'page-7').isPublished = false;
  });
  const rows = page.locator('[data-nav-row]');
  const find = page.getByRole('searchbox', { name: 'Find by name or address' });
  await expect(rows).toHaveCount(18);
  for (const id of ['page-1', 'mega']) expect((await row(id).boundingBox()).height).toBeLessThanOrEqual(46); // was 69

  // Each level starts further in than the one above, on a phone too.
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 720 });
    const [top, sub, third] = await Promise.all([['mega', /^Explore/], ['col', /^Visit/], ['grand', /^Plan a visit/]].map(async ([id, text]) => (await row(id).getByText(text).boundingBox()).x));
    expect(sub - top).toBeGreaterThan(10);
    expect(third - sub).toBeGreaterThan(10);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 1280, height: 720 });

  // A match keeps the items it sits under; nothing can be dragged meanwhile.
  await find.fill('plan');
  await expect(rows).toHaveCount(3);
  await expect(page.getByText('1 of 19 items')).toBeVisible(); // the header and footer count as one
  await expect(row('grand')).toContainText('/plan');
  await expect(page.getByRole('button', { name: /^Move/ })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Not in your menu' })).toHaveCount(0);
  await find.fill('quiet');
  await expect(page.getByRole('heading', { name: 'Not in your menu' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'In your menu', exact: true })).toHaveCount(0);
  await find.fill('zzz');
  await expect(page.getByText('No items match')).toBeVisible();
  await page.getByRole('button', { name: 'Show all items' }).click();
  await expect(rows).toHaveCount(18);
  await expect(find).toBeFocused();
  await page.getByLabel('Show', { exact: true }).selectOption({ label: 'Drafts (1)' });
  await expect(rows).toHaveCount(1);

  // A new item is never hidden by the search.
  await add.click();
  await name.fill('Brand new');
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(rows).toHaveCount(19);

  // Folding, remembered after a reload; adding to a folded item opens it.
  const fold = row('mega').getByRole('button', { name: 'Items under Explore' });
  await expect(fold).toHaveAttribute('aria-expanded', 'true');
  await fold.click();
  await expect(row('col')).toHaveCount(0);
  await page.reload();
  await expect(row('mega')).toBeVisible();
  await expect(row('col')).toHaveCount(0);
  await row('mega').hover();
  await row('mega').getByRole('button', { name: 'Add an item under this' }).click();
  await name.fill('Parking');
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(row('col')).toBeVisible();
  await expect(rows.filter({ hasText: 'Parking' })).toBeVisible();
  await page.getByRole('button', { name: 'Collapse all' }).click();
  await expect(row('grand')).toHaveCount(0);
  await page.getByRole('button', { name: 'Expand all' }).click();
  await expect(row('grand')).toBeVisible();
  expect(state.leaked).toEqual([]);
});

test('Pages screen: on a phone a row is one line, with Edit and a menu', async ({ context, page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const { state, row, dialog, add } = await openPages({ context, page }, ({ pages: list }) => {
    list.push(...more(4), item('home', 'Home', { order: -1 }));
    list.find((p) => p.id === 'page-2').isPublished = false;
  });
  for (const id of ['home', 'mega', 'grand', 'page-1']) expect((await row(id).boundingBox()).height).toBeLessThanOrEqual(46); // was about 90
  const menu = (name) => page.getByRole('button', { name: `More for ${name}`, exact: true });
  const items = page.getByRole('menuitem');
  await expect(row('page-1').getByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/hub-admin/web/editor/page-1');

  // Each kind of item has what fits it.
  for (const [name, ...has] of [['Home', 'View', 'Settings', 'Add an item under this'], ['Page 2', 'Preview', 'Settings', 'Add an item under this', 'Delete'], ['Visit', 'Settings', 'Add an item under this', 'Delete'], ['Plan a visit', 'View', 'Settings', 'Delete']]) {
    await menu(name).click();
    await expect(items).toHaveText(has);
    await page.keyboard.press('Escape');
    await expect(menu(name)).toBeFocused();
  }

  // The window closes back to the row it came from.
  await menu('Page 1').click();
  await items.filter({ hasText: 'Settings' }).click();
  await expect(dialog).toContainText('Page 1');
  await page.keyboard.press('Escape');
  await expect(menu('Page 1')).toBeFocused();
  await menu('Page 1').click();
  await items.filter({ hasText: 'Delete' }).click();
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect(row('page-1')).toHaveCount(0);
  await expect(menu('Page 2')).toBeFocused();

  // How menus open is folded away here, until something in it is changed.
  const strip = page.getByRole('region', { name: 'How menus open and look' });
  const fold = strip.getByRole('button', { name: 'How menus open and look' });
  await expect(strip.getByRole('checkbox')).toHaveCount(0);
  await fold.click();
  await strip.getByRole('button', { name: 'Click them' }).click();
  await expect(fold).toBeDisabled();
  await expect(strip.getByRole('button', { name: 'Save' })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await strip.getByRole('button', { name: 'Undo' }).click();
  await fold.click();
  await expect(strip.getByRole('checkbox')).toHaveCount(0);

  // Nothing in the window is wider than the screen.
  await add.click();
  await expect(dialog.getByRole('button', { name: 'Under another item' })).toBeVisible();
  expect(await dialog.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).overflowX !== 'visible' && !n.matches('input, .sr-only')).map((n) => n.className))).toEqual([]);
  expect(state.leaked).toEqual([]);
});

for (const theme of ['light', 'dark']) {
  test(`Pages screen: small text is readable (${theme})`, async ({ context, page }) => {
    const { row, dialog, settings, drag } = await openPages({ context, page }, ({ pages: list }) => {
      list.push(...more(3, { isPublished: false, hideFromNav: true }), item('link', 'abc', { slug: '__link_1', href: 'hth' }));
      list.find((p) => p.id === 'tab').hasUnpublishedChanges = true;
    });
    await page.evaluate((name) => { document.documentElement.classList.remove('light', 'dark'); document.documentElement.classList.add(name); }, theme);
    await page.waitForTimeout(400); // colour transitions
    const faint = (selector) => faintText(page, selector);
    const list = await faint('main [data-nav-row], main section, main h2, main p');
    expect(list.checked).toBeGreaterThan(30);
    expect(list.out).toEqual([]);
    for (const [id, onto] of [['tab', 'col'], ['tabs', 'mega']]) { // the label at the pointer: where it goes, and why it can't
      await drag(id, onto, { drop: false });
      expect(await faint('.fixed.pointer-events-none[aria-hidden]')).toEqual({ checked: expect.any(Number), out: [] });
      await page.keyboard.press('Escape');
      await page.mouse.up();
    }
    await row('mega').locator('[data-control="style"]').click();
    expect((await faint('main [data-nav-row="mega"]')).out).toEqual([]);
    await page.keyboard.press('Escape');
    await settings('mega').click();
    await dialog.getByRole('group', { name: 'Page', exact: true }).getByRole('button', { name: 'Draft' }).click();
    await dialog.locator('summary').click();
    await page.waitForTimeout(300);
    const window = await faint('[role="dialog"]');
    expect(window.checked).toBeGreaterThan(20);
    expect(window.out).toEqual([]);
  });
}

test('Pages screen: the keyboard never loses its place', async ({ context, page }) => {
  const { state, row, dialog, settings, name, save, where, under } = await openPages({ context, page }, ({ pages: list }) => {
    list.push(...more(4));
    list.find((p) => p.id === 'page-2').isPublished = false;
  });

  // The window starts in its first field and gives the focus back.
  await settings('page-1').focus();
  await page.keyboard.press('Enter');
  await expect(name).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(settings('page-1')).toBeFocused();
  await page.keyboard.press('Enter');
  await name.fill('First page');
  await page.keyboard.press('Escape'); // asks; Enter keeps editing
  await expect(dialog.getByRole('button', { name: 'Keep editing' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(name).toHaveValue('First page');
  await expect(name).toBeFocused();
  await save.press('Enter');
  await expect(row('page-1')).toContainText('First page');
  await expect(settings('page-1')).toBeFocused();

  // Moved somewhere else: the focus goes along.
  await page.keyboard.press('Enter');
  await where.getByRole('button', { name: 'Under another item' }).press('Enter');
  await under.getByRole('button', { name: 'Ministries' }).press('Enter');
  await save.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(row('page-1')).toHaveAccessibleName('First page, under Ministries');
  await expect(settings('page-1')).toBeFocused();

  // Questions start on Cancel, and afterwards you're where you were.
  const draft = row('page-2').getByRole('button', { name: 'Draft' });
  await draft.focus();
  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(draft).toBeFocused();
  expect(state.patches.filter((patch) => patch.id === 'page-2')).toEqual([]);

  // Published, the label is gone: on to that row's settings. Deleted: on to the
  // next row, or the one before when it was the last. Also when the list is
  // still being refreshed for the change before.
  await page.route('**/api/web/pages?changes=1', async (route) => { await new Promise((done) => setTimeout(done, 400)); await route.fallback(); });
  await page.keyboard.press('Enter');
  await dialog.getByRole('button', { name: 'Publish' }).press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(settings('page-2')).toBeFocused();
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

  // A save that fails keeps you in the window.
  await settings('mega').press('Enter');
  await expect(dialog.getByRole('button', { name: 'Mega menu', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.route('**/api/web/pages/mega', (route) => route.fulfill({ status: 500, json: {} }));
  await save.press('Enter');
  await expect(dialog.getByRole('alert')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeFocused();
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

test('header editor opens the dropdown that was clicked and keeps the menu’s colours clear of it', async ({ context, page }) => {
  const nav = [
    { id: 'about', label: 'About', href: '/about', display: 'flyout', children: [{ id: 'team', label: 'Team', href: '/team' }] },
    { id: 'explore', label: 'Explore', href: '/explore', display: 'flyout', children: [{ id: 'visit', label: 'Visit', href: '/visit' }] },
  ];
  await page.route('**/api/web/**', (route) => (route.request().method() === 'GET' ? route.continue() : route.abort()));
  await page.route('**/api/web/admin/home', (route) => route.fulfill({ json: { slug: 'home', nav, header: { logo: { text: 'E2E' }, navigation: [], styles: {} }, footer: { sections: [], styles: {} }, headerFooterLive: true } }));
  await authenticate(context);
  await page.goto('/hub-admin/web/pages/header-footer');
  const header = page.frameLocator('iframe[title="Page canvas"]').locator('[data-part="header"]');
  await header.locator('.hf-nav').getByText('Explore').locator('visible=true').first().click();
  const panel = header.locator('[data-menu-open] .hf-dd-panel');
  await expect(panel).toHaveCount(1);
  await expect(panel).toContainText('Visit');
  const popover = page.getByRole('dialog', { name: 'Menu settings' });
  await expect(popover).toBeVisible();
  const [a, b] = [await popover.boundingBox(), await panel.boundingBox()];
  expect(a.x >= b.x + b.width || b.x >= a.x + a.width || a.y >= b.y + b.height).toBe(true);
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
