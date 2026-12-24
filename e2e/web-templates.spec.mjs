/**
 * The Templates screen (page templates and the two system templates), and what
 * the system templates make visitors see. Everything is made up: no request
 * reaches the server.
 */
import { test, expect } from '@playwright/test';
import { faintText } from './helpers.mjs';
import { at, sec, text } from './made-up-editor.mjs';

test.use({ actionTimeout: 8000 });

const item = (id, name, extra = {}) => ({ id, slug: id, title: name, navLabel: name, href: null, parentId: null, order: 50, isPublished: true, isReserved: false, hideFromNav: false, navConfig: null, ...extra });
const template = (id, name, ...sections) => ({ id, name, description: null, createdByName: 'Sam', updatedAt: '2026-12-18T10:00:00Z', snapshot: { template: 'modern', sections } });
const words = (id, html) => sec(id, [text(`${id}-t`, html, at(1, 25, 1, 3))]);

const DATA = () => ({
  templates: [
    template('event', 'Event page', words('a', '<h1>Summer picnic</h1><p>By the lake.</p>'), words('b', '<h2>What to bring</h2>')),
    template('kids', 'Kids page', words('c', '<h1>Kids</h1>')),
    template('plain', 'Plain page', words('d', '<h1>Plain</h1>')),
  ],
  system: {
    homeDraft: { title: 'Back soon', heading: 'We’ll be back soon', message: 'Thank you for your patience.', bgColor: '#1e293b', textColor: '#f1f5f9', accentColor: '#3b82f6', showLogo: true, logoText: '', showContactEmail: false, contactEmail: '' },
    pageDraft: { title: 'Not here', heading: 'Page Not Found', message: 'This page isn’t there.', bgColor: '#f9fafb', textColor: '#111827', accentColor: '#2563eb', showBackLink: true, backLinkLabel: 'Go back home', backLinkHref: '/' },
  },
  pages: [
    item('home', 'Home', { order: 0 }),
    item('visit', 'Visit', { order: 1 }),
    item('park', 'Parking', { slug: 'parking', parentId: 'visit', order: 0, isPublished: false }),
    item('head', 'Explore', { slug: '__heading_ab', order: 2 }),
    item('give', 'Give', { slug: '__link_ab', href: 'https://example.test/give', order: 3 }),
  ],
  // What the server answers to a request, e.g. { 'GET /web/pages': 500 } or [404, body]
  answers: {},
  sent: [],
  errors: [],
});

async function open(page, { path = '/hub-admin/web/templates', width = 1440, height = 900, prepare = () => {} } = {}) {
  const state = DATA();
  prepare(state);
  page.on('pageerror', (e) => state.errors.push(e.message));
  await page.route((url) => url.pathname.startsWith('/api/'), (route) => {
    const req = route.request();
    const [method, at] = [req.method(), new URL(req.url()).pathname.replace('/api', '')];
    const json = (body, status = 200) => route.fulfill({ status, json: body });
    if (method !== 'GET') state.sent.push([`${method} ${at}`, req.postDataJSON()].filter((part) => part != null));
    const answer = state.answers[`${method} ${at}`];
    if (answer) return Array.isArray(answer) ? json(answer[1], answer[0]) : json({ error: '' }, answer);
    if (at === '/auth/me') return json({ user: { id: 'u', username: 'made-up', email: 'a@example.test', name: 'Made Up', roles: ['admin'], permissions: ['web'], preferences: {} } });
    if (at === '/web/pages') return json(method === 'POST' ? req.postDataJSON() : state.pages, method === 'POST' ? 201 : 200);
    if (at === '/web/page-templates') return json({ templates: state.templates });
    if (at === '/web/draft-templates') {
      if (method === 'PUT') Object.assign(state.system, req.postDataJSON());
      return json(state.system);
    }
    if (at === '/web/styles') return json({ tokens: {} });
    if (at.startsWith('/web/admin/')) return json({ id: 'p', slug: at.split('/').pop(), title: 'Made up', template: 'modern', isPublished: false, siteStyle: null, nav: [], header: null, footer: null, blocks: [], sections: DATA().templates[0].snapshot.sections });
    return json(method === 'GET' ? { error: 'not here' } : { ok: true }, method === 'GET' ? 404 : 200);
  });
  await page.setViewportSize({ width, height });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(path);
  return state;
}
const card = (page, id) => page.locator(`[data-template="${id}"]`);
const button = (page, name) => page.getByRole('button', { name, exact: true });
const theWindow = (page, name) => page.getByRole('dialog', { name, exact: true });

test('one screen for both kinds of templates, with real pictures; the old address leads to it', async ({ page }) => {
  const state = await open(page, { path: '/hub-admin/web/page-templates' });
  await expect(page).toHaveURL(/\/hub-admin\/web\/templates$/);
  await expect(page.locator('a[href^="/hub-admin/web/"]').filter({ hasText: /template/i })).toHaveText(['Templates']);
  const list = (name) => page.getByRole('region', { name }).getByRole('heading', { level: 3 });
  await expect(list('Page templates')).toHaveText(['Event page', 'Kids page', 'Plain page']);
  await expect(list('System templates')).toHaveText(['Home page offline', 'Page not found']);
  await expect(card(page, 'event')).toContainText('2 sections · ');
  await expect(card(page, 'kids')).toContainText('1 section · ');

  // Each picture is the page itself, drawn small, and all have the same shape.
  for (const [id, shows] of [['event', 'Summer picnic'], ['homeDraft', 'We’ll be back soon'], ['pageDraft', 'Page Not Found']]) {
    const picture = card(page, id).locator('[inert]');
    const [box, line] = [await picture.boundingBox(), await picture.getByText(shows, { exact: true }).filter({ visible: true }).boundingBox()];
    expect(box.height / box.width).toBeCloseTo(0.6, 1);
    expect(line.height).toBeLessThan(40);
    expect(line.y).toBeGreaterThan(box.y);
    expect(line.y + line.height).toBeLessThan(box.y + box.height);
  }
  // The home page is live, so nobody sees its stand-in.
  await expect(page.getByText('Visitors see this now')).toHaveCount(0);
  expect([state.sent, state.errors]).toEqual([[], []]);
});

test('the stand-in for the home page says when visitors see it; without templates there is a way to make one', async ({ page }) => {
  await open(page, { prepare: (state) => { state.pages[0].isPublished = false; state.templates = []; } });
  await expect(card(page, 'homeDraft')).toContainText('Visitors see this now');
  await expect(card(page, 'pageDraft')).not.toContainText('Visitors see this now');
  await expect(page.getByRole('region', { name: 'Page templates' })).toContainText('None yet. Open a page in the editor, and choose Save as template');
  await page.getByRole('link', { name: 'Go to Pages' }).click();
  await expect(page).toHaveURL(/\/web\/pages$/);
});

test('a page template makes a new page; a try that fails halfway doesn’t make it twice', async ({ page }) => {
  const state = await open(page, { prepare: (s) => { s.answers['POST /web/pages'] = [409, { error: 'The address /spring-fair is taken by “Spring fair”.' }]; } });
  await card(page, 'event').locator('[inert]').click({ force: true, position: { x: 20, y: 20 } }); // the whole card can be pressed
  const dialog = theWindow(page, 'Event page');
  await expect(dialog).toContainText('2 sections, saved by Sam on ');
  await expect(dialog.getByRole('region', { name: 'The whole template' })).toContainText('What to bring');
  const name = dialog.getByLabel('Name of the new page');
  await expect(name).toBeFocused();
  const make = dialog.getByRole('button', { name: 'Make the page' });
  await make.click();
  await expect(dialog.getByRole('alert')).toHaveText('Give the new page a name.');
  await expect(name).toBeFocused();
  expect(state.sent).toEqual([]);

  await name.fill(' Spring Fair! ');
  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('alert')).toHaveText('The address /spring-fair is taken by “Spring fair”.');
  delete state.answers['POST /web/pages'];
  state.answers['POST /web/page-templates/event/apply/spring-fair'] = 500;
  await make.click();
  await expect(dialog.getByRole('alert')).toHaveText('Couldn’t make the page. Please try again.');
  delete state.answers['POST /web/page-templates/event/apply/spring-fair'];
  state.sent = [];
  await make.click();
  await expect(page).toHaveURL(/\/web\/editor\/spring-fair$/);
  await expect(page.frameLocator('iframe[title="Page canvas"]').getByText('Summer picnic').filter({ visible: true })).toBeVisible();
  expect(state.sent).toEqual([['POST /web/page-templates/event/apply/spring-fair']]);
  expect(state.errors).toEqual([]);
});

test('a new page is a draft, and a name without letters gets an address too', async ({ page }) => {
  const state = await open(page);
  await button(page, 'Use Kids page').click();
  await theWindow(page, 'Kids page').getByLabel('Name of the new page').fill('夏祭り');
  await theWindow(page, 'Kids page').getByRole('button', { name: 'Make the page' }).click();
  await expect(page).toHaveURL(/\/web\/editor\/page-[a-z0-9]+$/);
  const slug = page.url().split('/').pop();
  expect(state.sent).toEqual([['POST /web/pages', { slug, title: '夏祭り', navLabel: '夏祭り', isPublished: false }], [`POST /web/page-templates/kids/apply/${slug}`]]);
});

test('a page template in place of what is on a page: it says what happens to that', async ({ page }) => {
  const state = await open(page);
  await button(page, 'Use Event page').click();
  const dialog = theWindow(page, 'Event page');
  const target = dialog.getByLabel('Use it for');
  // Only pages: a heading or a link in the menu has nothing on it.
  await expect(target.getByRole('option')).toHaveText(['A new page', 'Home (/)', 'Visit (/visit)', 'Parking (/parking, draft)']);
  await target.selectOption('parking');
  await expect(dialog.getByRole('status')).toHaveText('What is on “Parking” now goes to its version history.');
  await target.selectOption('visit');
  await expect(dialog.getByRole('status')).toHaveText('What is on “Visit” now goes to its version history. Visitors keep seeing it until you publish the page.');
  await expect(dialog.getByLabel('Name of the new page')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(button(page, 'Use Event page')).toBeFocused();
  expect(state.sent).toEqual([]);

  await button(page, 'Use Event page').click();
  await target.selectOption('visit');
  state.answers['POST /web/page-templates/event/apply/visit'] = 500;
  await dialog.getByRole('button', { name: 'Replace and open' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Couldn’t use the template. The page is still as it was.');
  delete state.answers['POST /web/page-templates/event/apply/visit'];
  await dialog.getByRole('button', { name: 'Replace and open' }).click();
  await expect(page).toHaveURL(/\/web\/editor\/visit$/);
  expect(state.sent).toEqual([['POST /web/page-templates/event/apply/visit'], ['POST /web/page-templates/event/apply/visit']]);
});

test('deleting a template asks first, and the keyboard stays in the list', async ({ page }) => {
  const state = await open(page, { prepare: (s) => { s.answers['DELETE /web/page-templates/kids'] = 500; } });
  const names = page.getByRole('region', { name: 'Page templates' }).getByRole('heading', { level: 3 });
  const question = (name) => page.getByRole('dialog').filter({ hasText: `Delete “${name}”?` });
  await button(page, 'Delete Kids page').click();
  await expect(question('Kids page')).toContainText('Pages made with it stay as they are.');
  await question('Kids page').getByRole('button', { name: 'Cancel' }).click();
  await expect(button(page, 'Delete Kids page')).toBeFocused();
  expect(state.sent).toEqual([]);

  await button(page, 'Delete Kids page').click();
  await question('Kids page').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Couldn’t delete “Kids page”. Please try again.')).toBeVisible();
  await expect(names).toHaveCount(3);
  delete state.answers['DELETE /web/page-templates/kids'];
  for (const [name, left, next] of [['Kids page', ['Event page', 'Plain page'], 'Use Plain page'], ['Plain page', ['Event page'], 'Use Event page']]) {
    await button(page, `Delete ${name}`).click();
    await question(name).getByRole('button', { name: 'Delete' }).click();
    await expect(names).toHaveText(left);
    await expect(button(page, next)).toBeFocused();
  }
  await button(page, 'Delete Event page').click();
  await question('Event page').getByRole('button', { name: 'Delete' }).click();
  await expect(names).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Page templates' })).toBeFocused();
});

test('a system template is set up next to its picture, and saved on its own', async ({ page }) => {
  const state = await open(page);
  const was = structuredClone(state.system);
  await button(page, 'Edit Page not found').click();
  const dialog = theWindow(page, 'Page not found');
  const picture = dialog.locator('[inert]');
  const heading = dialog.getByLabel('Heading', { exact: true });
  await expect(heading).toBeFocused();
  await heading.fill('Lost your way?');
  await dialog.getByRole('textbox', { name: 'Text', exact: true }).fill('Let’s get you back.');
  await expect(picture).toHaveText('Lost your way?Let’s get you back.Go back home');

  // Colors: one of the site's, and a word of warning when the text can't be read on it.
  await dialog.getByRole('button', { name: 'Pick Background color' }).click();
  const colors = page.getByRole('dialog', { name: 'Color picker' });
  await expect.poll(async () => { const b = await colors.boundingBox(); return b.y + b.height; }).toBeLessThanOrEqual(900); // all of it on the screen
  await colors.getByRole('button', { name: 'Ink #0f1c2e' }).click();
  await expect(dialog.getByRole('status')).toContainText('Hard to read');
  await colors.getByRole('button', { name: 'Sand #eadfc9' }).focus();
  await page.keyboard.press('Escape'); // closes the colors, not the window
  await expect(colors).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Pick Background color' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Pick Text color' }).click();
  await colors.getByLabel('Hex').fill('#ffffff');
  await colors.getByRole('button', { name: 'Done' }).click();
  await expect(dialog.getByRole('status')).toHaveCount(0);
  await expect(picture.getByText('Lost your way?')).toHaveCSS('color', 'rgb(255, 255, 255)');

  // The link back: what it says and where it goes, or none.
  await dialog.getByLabel('Words on the link').fill('To the home page');
  await expect(picture).toContainText('To the home page');
  await dialog.getByLabel('Where the link goes').fill('visit');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog.getByRole('alert')).toContainText('For a page on this site, use /visit');
  await expect(dialog.getByLabel('Where the link goes')).toBeFocused();
  await dialog.getByRole('checkbox', { name: 'Link back' }).uncheck();
  await expect(picture).not.toContainText('To the home page');

  // Leaving asks first.
  await page.keyboard.press('Escape');
  const question = page.getByRole('dialog').filter({ hasText: 'Discard your changes?' });
  await question.getByRole('button', { name: 'Keep editing' }).click();
  await dialog.getByText('More', { exact: true }).click();
  await dialog.getByLabel('Name in the browser’s tab').fill('Lost');
  expect(state.sent).toEqual([]);

  state.answers['PUT /web/draft-templates'] = 500;
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Couldn’t save. Please try again.');
  delete state.answers['PUT /web/draft-templates'];
  state.sent = [];
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('“Page not found” is saved.')).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect(card(page, 'pageDraft').locator('[inert]')).toContainText('Lost your way?');
  const [[address, body]] = state.sent;
  expect([address, Object.keys(body)]).toEqual(['PUT /web/draft-templates', ['pageDraft']]);
  expect(body.pageDraft).toMatchObject({ title: 'Lost', heading: 'Lost your way?', textColor: '#ffffff', accentColor: was.pageDraft.accentColor, showBackLink: false, backLinkHref: 'visit' });
  expect(state.errors).toEqual([]);

  // Nothing changed: it closes at once.
  await button(page, 'Edit Page not found').click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('the stand-in for the home page: its letter and an email address', async ({ page }) => {
  const state = await open(page);
  await button(page, 'Edit Home page offline').click();
  const dialog = theWindow(page, 'Home page offline');
  const picture = dialog.locator('[inert]');
  await expect(picture).toHaveText('SWe’ll be back soonThank you for your patience.');
  await dialog.getByLabel('Letter', { exact: true }).fill('c');
  await expect(picture).toContainText('CWe’ll be back soon');
  await dialog.getByRole('checkbox', { name: 'Letter above the heading' }).uncheck();
  await expect(picture).toHaveText('We’ll be back soonThank you for your patience.');
  await dialog.getByRole('checkbox', { name: 'Email address' }).check();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Enter the email address, or switch it off.');
  await expect(dialog.getByLabel('Email address to show')).toBeFocused();
  await dialog.getByLabel('Email address to show').fill('hello@example.test');
  await expect(picture).toContainText('hello@example.test');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.sent).toHaveLength(1);
  expect(state.sent[0][1].homeDraft).toMatchObject({ showLogo: false, showContactEmail: true, contactEmail: 'hello@example.test', heading: 'We’ll be back soon' });
});

test('what couldn’t be loaded can’t be saved over; the rest of the screen still works', async ({ page }) => {
  const state = await open(page, { prepare: (s) => { for (const at of ['page-templates', 'draft-templates', 'styles', 'pages']) s.answers[`GET /web/${at}`] = 500; } });
  const [mine, system] = [page.getByRole('region', { name: 'Page templates' }), page.getByRole('region', { name: 'System templates' })];
  await expect(mine.getByRole('alert')).toContainText('Couldn’t load your page templates.');
  await expect(system.getByRole('alert')).toContainText('Couldn’t load the system templates.');
  await expect(page.locator('[data-template]')).toHaveCount(0);
  delete state.answers['GET /web/draft-templates'];
  await system.getByRole('button', { name: 'Try again' }).click();
  await expect(card(page, 'homeDraft')).toContainText('We’ll be back soon');
  delete state.answers['GET /web/page-templates'];
  await mine.getByRole('button', { name: 'Try again' }).click();
  // Without the list of pages a template still makes a new one.
  await button(page, 'Use Event page').click();
  await expect(page.getByLabel('Use it for').getByRole('option')).toHaveText(['A new page']);
  expect(state.errors).toEqual([]);
});

test('on a phone the cards and windows fit, with the picture on top', async ({ page }) => {
  await open(page, { width: 375, height: 740 });
  await expect(card(page, 'event')).toBeVisible();
  for (const [name, title, action] of [['Use Event page', 'Event page', 'Make the page'], ['Edit Home page offline', 'Home page offline', 'Save'], ['Edit Page not found', 'Page not found', 'Save']]) {
    await button(page, name).click();
    const dialog = theWindow(page, title);
    const [box, picture, field] = [await dialog.boundingBox(), await dialog.locator('[inert]').first().boundingBox(), await dialog.locator('input, select').first().boundingBox()];
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
    expect(picture.y).toBeLessThan(field.y);
    await expect(dialog.getByRole('button', { name: action })).toBeInViewport({ ratio: 1 });
    expect(await dialog.evaluate((el) => [...el.querySelectorAll('div, form')].filter((n) => n.scrollWidth > n.clientWidth + 1 && !n.closest('[inert]') && getComputedStyle(n).overflowX !== 'visible').map((n) => n.className))).toEqual([]);
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toHaveCount(0);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

for (const theme of ['light', 'dark']) {
  test(`small text on the Templates screen is readable (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await open(page, { prepare: (s) => { s.pages[0].isPublished = false; } });
    await expect(card(page, 'event')).toBeVisible();
    await page.evaluate((name) => { document.documentElement.classList.remove('light', 'dark'); document.documentElement.classList.add(name); }, theme);
    await page.waitForTimeout(400); // color transitions
    const found = [await faintText(page, 'main section', '[inert]')];
    for (const name of ['Use Event page', 'Edit Home page offline']) {
      await button(page, name).click();
      if (name.startsWith('Use')) await page.getByLabel('Use it for').selectOption('visit');
      await page.waitForTimeout(250);
      found.push(await faintText(page, '[role="dialog"]', '[inert]'));
      await page.keyboard.press('Escape');
    }
    expect(found.reduce((sum, one) => sum + one.checked, 0)).toBeGreaterThan(30);
    expect(found.flatMap((one) => one.out)).toEqual([]);
  });
}

test('visitors get the two pages as they were set up, with their name in the tab', async ({ page }) => {
  const state = await open(page, { path: '/', prepare: (s) => { Object.assign(s.system.homeDraft, { showContactEmail: true, contactEmail: 'hello@example.test', logoText: 'church' }); } });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('We’ll be back soon');
  await expect(page).toHaveTitle('Back soon');
  await expect(page.getByText('C', { exact: true })).toBeVisible();
  await expect(page.getByRole('link')).toHaveAttribute('href', 'mailto:hello@example.test');
  await page.goto('/nowhere');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page Not Found');
  await expect(page).toHaveTitle('Not here');
  await expect(page.getByRole('link', { name: 'Go back home' })).toHaveAttribute('href', '/');
  // It fills the screen.
  expect(await page.getByRole('heading', { level: 1 }).evaluate((el) => el.parentElement.getBoundingClientRect().height)).toBe(900);
  expect(state.errors).toEqual([]);
});
