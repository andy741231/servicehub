import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const memoryPrismaUrl = new URL('./fixtures/memoryPrisma.mjs', import.meta.url).href;
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '../db/client.js') return { url: memoryPrismaUrl, shortCircuit: true };
    return nextResolve(specifier, context);
  },
});
const { memoryDb, resetMemoryDb } = await import(memoryPrismaUrl);
const { APP_ADDRESSES, createPage, deletePage, listPages, updatePageMeta } = await import('../src/controllers/webPages.js');
const { getPageBySlug, publishPage, updatePage } = await import('../src/controllers/web.js');
const { applyWebTemplate, restoreWebPageVersion } = await import('../src/controllers/webTemplates.js');
const { getDraftTemplates, updateDraftTemplates } = await import('../src/controllers/webDraftTemplates.js');
const { getNavSettings, updateNavSettings } = await import('../src/controllers/webNavSettings.js');
hooks.deregister();

const call = async (handler, req) => {
  const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  await handler(req, res);
  return res;
};
const patch = (id, body) => call(updatePageMeta, { params: { id }, body });
const visit = (slug) => call(getPageBySlug, { params: { slug } });
const page = (id, extra = {}) => ({
  id, slug: id, title: id, navLabel: null, href: null, parentId: null, order: 0, isPublished: true, hideFromNav: false,
  navConfig: null, template: 'modern', header: null, footer: null, publishedSnapshot: null, ...extra,
});
const home = (extra) => page('h', { slug: 'home', title: 'Home', header: JSON.stringify({ logo: { text: 'Site' } }), ...extra });
const text = (content) => [{ columns: 1, blocks: [{ type: 'text', content: { content } }] }];
const shows = (res, words) => JSON.stringify([res.body.sections, res.body.blocks]).includes(words);

test('the home page can go offline, but never be deleted or given another address', async () => {
  resetMemoryDb({ webPages: [page('group'), home({ parentId: 'group' }), page('about')] });
  for (const id of ['h', 'group']) {
    const res = await call(deletePage, { params: { id } });
    assert.equal(res.statusCode, 400);
    assert.match(res.body.error, /home page/);
  }
  assert.equal(memoryDb.webPages.size, 3);
  assert.equal((await patch('h', { slug: 'welcome', title: 'Changed' })).statusCode, 400);
  assert.equal(memoryDb.webPages.get('h').title, 'Home');
  assert.equal((await patch('h', { slug: 'home', title: 'Welcome' })).statusCode, 200);
  assert.equal((await patch('h', { isPublished: false })).statusCode, 200);
  assert.deepEqual((await visit('about')).body.header, { logo: { text: 'Site' } });
  assert.equal((await call(deletePage, { params: { id: 'about' } })).statusCode, 200);
  assert.equal(memoryDb.webPages.has('about'), false);
});

test('a new page is a draft unless asked otherwise; links and headings are not', async () => {
  resetMemoryDb({ webPages: [home()] });
  const make = async (body) => (await call(createPage, { body: { title: 'New', ...body } })).body.isPublished;
  assert.equal(await make({ slug: 'new' }), false);
  assert.equal(await make({ slug: 'now', isPublished: true }), true);
  assert.equal(await make({ slug: '__link_1', href: '/visit' }), true);
  assert.equal(await make({ slug: '__heading_1' }), true);
  assert.equal((await visit('new')).statusCode, 404);
});

test('visitors keep seeing the live text until the page is published, from the first edit on', async () => {
  resetMemoryDb({ webPages: [home()] });
  const created = (await call(createPage, { body: { slug: 'new', title: 'First', isPublished: true } })).body;
  assert.ok(shows(await visit('new'), 'First'));
  const save = (words) => call(updatePage, { params: { slug: 'new' }, body: { autosave: true, template: 'modern', header: null, footer: null, sections: text(words) } });
  const saved = await save('Half written');
  assert.equal(saved.body.hasPublishedSnapshot, true);
  assert.equal(saved.body.hasUnpublishedChanges, true);
  await save('Still writing');
  const seen = await visit('new');
  assert.ok(shows(seen, 'First'));
  assert.ok(!shows(seen, 'Half written') && !shows(seen, 'Still writing'));
  await call(publishPage, { params: { slug: 'new' } });
  assert.ok(shows(await visit('new'), 'Still writing'));

  // Restoring an old version is an edit too.
  memoryDb.webPages.get(created.id).publishedSnapshot = null;
  memoryDb.webPageVersions.set('old', { id: 'old', pageId: created.id, versionNumber: 9, snapshot: JSON.stringify({ template: 'modern', sections: text('Old version') }) });
  const restored = await call(restoreWebPageVersion, { params: { slug: 'new', versionId: 'old' } });
  assert.equal(restored.body.page.hasUnpublishedChanges, true);
  assert.ok(shows(await visit('new'), 'Still writing') && !shows(await visit('new'), 'Old version'));
});

test('editing a draft does not make a published copy', async () => {
  resetMemoryDb({ webPages: [page('new', { isPublished: false })] });
  const saved = await call(updatePage, { params: { slug: 'new' }, body: { sections: text('Draft') } });
  assert.equal(saved.body.hasPublishedSnapshot, false);
  assert.equal(memoryDb.webPages.get('new').publishedSnapshot, null);
});

test('an address in use is refused with the name of the page that has it', async () => {
  resetMemoryDb({ webPages: [page('about', { navLabel: 'About us' }), page('contact')] });
  for (const res of [await patch('contact', { slug: 'about' }), await call(createPage, { body: { slug: 'about', title: 'X' } })]) {
    assert.equal(res.statusCode, 409);
    assert.match(res.body.error, /\/about is already used by “About us”/);
  }
  assert.equal((await patch('about', { slug: 'about', title: 'About' })).statusCode, 200);
});

test('an old address leads to the page’s current one', async () => {
  resetMemoryDb({ webPages: [home(), page('a', { slug: 'about' })] });
  await patch('a', { slug: 'about-us' });
  await patch('a', { slug: 'our-story' });
  for (const slug of ['about', 'about-us']) {
    const res = await visit(slug);
    assert.equal(res.statusCode, 404);
    assert.equal(res.body.movedTo, 'our-story');
  }
  assert.equal((await visit('nothing')).body.movedTo, undefined);
  assert.equal((await visit('constructor')).body.movedTo, undefined);

  // Menu settings share the column: saving them keeps the addresses, and neither shows them.
  await call(updateNavSettings, { body: { navSettings: { openOn: 'click' } } });
  assert.equal((await visit('about')).body.movedTo, 'our-story');
  assert.equal((await call(getNavSettings, {})).body.navSettings.openOn, 'click');
  assert.ok(!JSON.stringify([(await call(getNavSettings, {})).body, (await visit('our-story')).body]).includes('forwards'));

  // A draft isn't given away, and a page at the address itself wins.
  await patch('a', { isPublished: false });
  assert.equal((await visit('about')).body.movedTo, undefined);
  await patch('a', { isPublished: true });
  await call(createPage, { body: { slug: 'about', title: 'New about', isPublished: true } });
  assert.equal((await visit('about')).statusCode, 200);
});

test('a page can’t take an address the app itself uses', async () => {
  resetMemoryDb({ webPages: [home(), page('about'), page('old', { slug: 'login' })] });
  for (const slug of APP_ADDRESSES) {
    for (const res of [await call(createPage, { body: { slug, title: 'x' } }), await patch('about', { slug })]) {
      assert.equal(res.statusCode, 409, slug);
      assert.ok(res.body.error.includes(`/${slug},`), res.body.error);
    }
  }
  assert.equal(memoryDb.webPages.size, 3);
  // One that already has such an address can still be changed, and moved away.
  assert.equal((await patch('old', { slug: 'login', title: 'Sign in' })).statusCode, 200);
  assert.equal((await patch('old', { slug: 'sign-in' })).statusCode, 200);
});

test('every one-word address in the app is on that list', () => {
  const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const screens = [...source('../../client/src/App.jsx').matchAll(/<Route path="\/([a-z-]+)["/]/g)].map((m) => m[1]);
  // /form/<name> is a screen, but /form alone is a normal page address.
  for (const slug of screens.filter((name) => name !== 'form')) assert.ok(APP_ADDRESSES.has(slug), `/${slug} is a screen`);
  const saves = [...source('../src/routes/web.js').matchAll(/router\.put\('\/([a-z-]+)'/g)].map((m) => m[1]);
  for (const slug of saves) assert.ok(APP_ADDRESSES.has(slug), `PUT /api/web/${slug} is a setting`);
  assert.ok(screens.includes('login') && saves.includes('styles')); // the patterns still find something
});

test('the list says which live pages have edits visitors can’t see', async () => {
  resetMemoryDb({ webPages: [home(), page('edited'), page('same'), page('draft', { isPublished: false })] });
  for (const slug of ['edited', 'same']) {
    await call(updatePage, { params: { slug }, body: { sections: text('Live words') } });
    await call(publishPage, { params: { slug } });
  }
  for (const slug of ['edited', 'draft']) await call(updatePage, { params: { slug }, body: { sections: text('New words') } });
  const flags = async (query) => Object.fromEntries((await call(listPages, { query })).body.map((row) => [row.slug, row.hasUnpublishedChanges]));
  assert.deepEqual(await flags({ changes: '1' }), { home: false, edited: true, same: false, draft: false });
  assert.deepEqual(await flags({}), { home: undefined, edited: undefined, same: undefined, draft: undefined });
  await call(publishPage, { params: { slug: 'edited' } });
  assert.equal((await flags({ changes: '1' })).edited, false);
});

test('a template brings its sections, never a header or footer: those are the whole site’s', async () => {
  const template = (id, extra) => ({ id, name: id, snapshot: JSON.stringify({ template: 'modern', sections: text('From the template'), ...extra }) });
  resetMemoryDb({
    webPages: [home({ footer: JSON.stringify({ copyright: 'Ours' }) }), page('about')],
    webPageTemplates: [template('empty', { header: { logo: { text: '' }, navigation: [] }, footer: { sections: [] } }), template('without')],
  });
  for (const id of ['empty', 'without']) {
    assert.equal((await call(applyWebTemplate, { params: { id, slug: 'home' } })).statusCode, 200);
    await call(publishPage, { params: { slug: 'home' } });
    assert.ok(shows(await visit('home'), 'From the template'));
    for (const slug of ['home', 'about']) {
      const { header, footer } = (await visit(slug)).body;
      assert.deepEqual([header, footer], [{ logo: { text: 'Site' } }, { copyright: 'Ours' }]);
    }
  }
});

test('saving one system template leaves the other one, and what was not sent, as it was', async () => {
  resetMemoryDb();
  const now = async () => (await call(getDraftTemplates, {})).body;
  const before = await now();
  assert.equal(before.pageDraft.heading, 'Page Not Found');
  await call(updateDraftTemplates, { body: { pageDraft: { ...before.pageDraft, heading: 'Lost?' } } });
  await call(updateDraftTemplates, { body: { homeDraft: { heading: 'Soon' } } });
  assert.deepEqual(await now(), { homeDraft: { ...before.homeDraft, heading: 'Soon' }, pageDraft: { ...before.pageDraft, heading: 'Lost?' } });
});
