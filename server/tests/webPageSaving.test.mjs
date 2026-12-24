/**
 * Nothing on a page may be lost without a word: two people (or two tabs) at the
 * same page, an old version brought back, and the site's header and footer,
 * which are kept with the home page but aren't part of its content.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const memoryPrismaUrl = new URL('./fixtures/memoryPrisma.mjs', import.meta.url).href;
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '../db/client.js') return { url: memoryPrismaUrl, shortCircuit: true };
    return nextResolve(specifier, context);
  },
});
const { memoryDb, resetMemoryDb } = await import(memoryPrismaUrl);
const web = await import('../src/controllers/web.js');
const { listPages } = await import('../src/controllers/webPages.js');
const templates = await import('../src/controllers/webTemplates.js');
hooks.deregister();

const call = async (handler, params, body = {}, user = 'ann') => {
  const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(data) { this.body = data; return this; } };
  await handler({ params, body, query: {}, user: { id: user } }, res);
  return res;
};
const read = async (slug = 'about') => (await call(web.getAdminPage, { slug })).body;
const save = (slug, body, user) => call(web.updatePage, { slug }, body, user);
const text = (content) => [{ columns: 1, blocks: [{ type: 'text', content: { content }, fluid: { colStart: 1, colEnd: 25, rowStart: 1, rowEnd: 2 } }] }];
const words = (page) => page.sections.map((s) => s.blocks.map((b) => b.content.content).join()).join('|');
const HEADER = { sections: [{ blocks: [{ type: 'nav', content: { logo: { text: 'Today' } } }] }] };
const FOOTER = { sections: [{ blocks: [{ type: 'footer-text', content: { content: 'Today' } }] }] };
const EMPTY = { header: { logo: { text: '', imageUrl: '' }, navigation: [], styles: {} }, footer: { sections: [], copyright: '', styles: {} } };
const page = (slug, extra = {}) => ({
  id: slug, slug, title: slug, parentId: null, order: 0, isPublished: false, hideFromNav: false, navConfig: null,
  template: 'modern', header: null, footer: null, publishedSnapshot: null, updatedAt: new Date('2026-05-01T10:00:00Z'), ...extra,
});
const version = (id, versionNumber, snapshot) => ({ id, pageId: 'home', title: 'Home', versionNumber, savedById: 'ann', savedByName: 'Ann', snapshot: JSON.stringify({ template: 'modern', sections: text(id), ...snapshot }) });
const history = () => [...memoryDb.webPageVersions.values()].map((v) => ({ by: v.savedByName, n: v.versionNumber, ...JSON.parse(v.snapshot) }));
const reset = (versions = []) => resetMemoryDb({
  users: [{ id: 'ann', name: 'Ann' }, { id: 'ben', name: 'Ben' }],
  webPages: [page('home', { title: 'Home', header: JSON.stringify(HEADER), footer: JSON.stringify(FOOTER) }), page('about')],
  webPageVersions: versions,
});

test('a save that says nothing about the header and footer leaves them alone', async () => {
  reset();
  const res = await save('home', { sections: text('New'), autosave: true });
  assert.equal(res.statusCode, 200);
  const now = await read('home');
  assert.deepEqual([now.header, now.footer, words(now)], [HEADER, FOOTER, 'New']);
  await save('home', { header: null, footer: null }); // said on purpose
  assert.deepEqual([(await read('home')).header, words(await read('home'))], [null, 'New']);
});

test('an old version brings back the page, not its header and footer', async () => {
  reset([version('v1', 1, EMPTY), version('v2', 2, { header: { sections: [{ blocks: [{ type: 'nav' }] }] }, footer: null })]);
  for (const versionId of ['v1', 'v2']) {
    const res = await call(templates.restoreWebPageVersion, { slug: 'home', versionId });
    assert.equal(res.statusCode, 200);
    assert.equal(words(res.body.page), versionId);
    const now = await read('home');
    assert.deepEqual([now.header, now.footer], [HEADER, FOOTER]);
  }
});

test('the old header and footer come back when asked for, and only they', async () => {
  const old = { sections: [{ blocks: [{ type: 'nav', content: { logo: { text: 'Before' } } }] }] };
  reset([version('empty', 1, EMPTY), version('half', 2, { ...EMPTY, header: old }), version('now', 3, { header: HEADER, footer: FOOTER })]);
  await save('home', { sections: text('Page') });
  const restore = (versionId) => call(templates.restoreWebPageVersion, { slug: 'home', versionId }, { part: 'headerFooter' });
  assert.equal((await restore('empty')).statusCode, 400); // nothing there to bring back
  assert.deepEqual((await read('home')).header, HEADER);
  assert.equal((await restore('half')).statusCode, 200);
  const now = await read('home');
  assert.deepEqual([now.header, now.footer, words(now)], [old, FOOTER, 'Page']); // an empty half never replaces a real one
  assert.deepEqual(history().at(-1).header, HEADER); // and today's is in the history
});

test('the version list says what each has for a header and footer, without sending the pages', async () => {
  reset([version('v1', 1, EMPTY), version('v2', 2, { header: HEADER, footer: null }), version('v3', 3, { header: { x: 'old' }, footer: FOOTER })]);
  const { versions } = (await call(templates.listWebPageVersions, { slug: 'home' })).body;
  assert.deepEqual(versions.map((v) => [v.versionNumber, v.headerFooter]), [[3, 'other'], [2, 'same'], [1, 'none']]);
  assert.ok(versions.every((v) => v.id && v.title && v.savedByName && v.createdAt && !('snapshot' in v)));
});

test('of versions with the same header and footer the list marks the last one', async () => {
  const [old, newer] = [{ header: { x: 'old' }, footer: FOOTER }, { header: { x: 'newer' }, footer: FOOTER }];
  reset([version('v1', 1, old), version('v2', 2, old), version('v3', 3, newer), version('v4', 4, newer), version('v5', 5, old)]);
  const { versions } = (await call(templates.listWebPageVersions, { slug: 'home' })).body;
  assert.deepEqual(versions.filter((v) => v.lastWithIt).map((v) => v.versionNumber), [5, 4, 2]);
});

test('a save from an outdated page is refused, and says whose version is there now', async () => {
  reset();
  const mine = await read();
  assert.ok(mine.revision);
  const first = await save('about', { sections: text('By Ben'), revision: mine.revision, autosave: true }, 'ben');
  assert.equal(first.statusCode, 200);
  assert.notEqual(first.body.revision, mine.revision);

  const late = await save('about', { sections: text('By Ann'), revision: mine.revision, autosave: true });
  assert.equal(late.statusCode, 409);
  assert.equal(late.body.code, 'CHANGED');
  assert.equal(words(late.body.page), 'By Ben');
  assert.equal(late.body.page.revision, first.body.revision);
  assert.deepEqual([late.body.changed.by, late.body.changed.you], ['Ben', false]);
  assert.ok(late.body.changed.at);
  assert.equal(words(await read()), 'By Ben');

  // Having seen it, Ann keeps hers: Ben's stays in the history.
  const kept = await save('about', { sections: text('By Ann'), revision: late.body.page.revision });
  assert.equal(kept.statusCode, 200);
  assert.equal(words(await read()), 'By Ann');
  assert.ok(history().some((v) => words(v) === 'By Ben'));

  // Another tab of her own is told as such.
  assert.equal((await save('about', { sections: text('Tab'), revision: mine.revision })).body.changed.you, true);
});

test('nobody is asked anything when nothing is at stake', async () => {
  reset();
  const start = (await read()).revision;
  const saved = (await save('about', { sections: text('One'), revision: start })).body;
  assert.equal((await read()).revision, saved.revision); // a save makes new rows, not a new version
  assert.equal((await save('about', { sections: text('One'), revision: start })).statusCode, 200); // the same page twice (the answer got lost)
  assert.equal((await save('about', { sections: text('Two') })).statusCode, 200); // no version sent
  // Publishing and the site's header and footer don't touch the content.
  await save('home', { sections: text('Home') });
  const home = await read('home');
  await save('home', { header: { x: 1 }, footer: null, headerFooterRevision: home.headerFooterRevision }, 'ben');
  await call(web.publishPage, { slug: 'home' });
  assert.equal((await save('home', { sections: text('Home 2'), revision: home.revision })).statusCode, 200);
});

test('the header and footer are checked in the same way', async () => {
  reset();
  const { headerFooterRevision } = await read('home');
  assert.equal((await save('home', { header: { by: 'Ben' }, footer: FOOTER, headerFooterRevision }, 'ben')).statusCode, 200);
  await save('home', { sections: text('Ann was here') }); // the page itself is something else
  const late = await save('home', { header: { by: 'Ann' }, footer: FOOTER, headerFooterRevision });
  assert.equal(late.statusCode, 409);
  assert.equal(late.body.part, 'headerFooter');
  assert.deepEqual([late.body.page.header, late.body.changed.by], [{ by: 'Ben' }, 'Ben']);
  assert.equal((await call(web.publishHeaderFooter, { slug: 'home' }, { headerFooterRevision })).statusCode, 409);
});

test('the header and footer are live or not by themselves, whatever the page they are kept with is', async () => {
  reset();
  await save('home', { sections: text('Home') });
  await call(web.publishPage, { slug: 'home' });
  const list = async () => {
    const res = { json(data) { this.body = data; return this; } };
    await listPages({ query: { changes: '1' } }, res);
    return Object.fromEntries(res.body.map((p) => [p.slug, [p.hasUnpublishedChanges, p.headerFooterLive]]));
  };
  assert.deepEqual(await list(), { home: [false, true], about: [false, undefined] });

  // They save by themselves too: one version for a stretch of work.
  const before = history().length;
  let seen = (await read('home')).headerFooterRevision;
  for (const name of ['One', 'Two', 'Three']) {
    const { statusCode, body } = await save('home', { header: { name }, footer: FOOTER, headerFooterRevision: seen, autosave: true }, 'ben');
    assert.equal(statusCode, 200);
    assert.deepEqual([body.headerFooterLive, body.hasUnpublishedChanges], [false, false]);
    seen = body.headerFooterRevision;
  }
  assert.equal(history().length, before + 1);
  assert.deepEqual(await list(), { home: [false, false], about: [false, undefined] });

  // The page has edits of its own: publishing the header and footer leaves those a draft.
  assert.equal((await save('home', { sections: text('Home 2') }, 'ben')).body.headerFooterLive, false);
  assert.ok(!('headerFooterLive' in JSON.parse(JSON.stringify((await save('about', { sections: text('About 2') }, 'ben')).body)))); // not a matter of other pages
  assert.deepEqual(await list(), { home: [true, false], about: [false, undefined] });
  assert.equal((await call(web.publishHeaderFooter, { slug: 'home' }, { headerFooterRevision: seen })).statusCode, 200);
  assert.deepEqual(await list(), { home: [true, true], about: [false, undefined] });

  // Changed back to what is live, there is nothing to publish.
  assert.equal((await save('home', { header: { name: 'Four' }, footer: FOOTER }, 'ben')).body.headerFooterLive, false);
  assert.equal((await save('home', { header: { name: 'Three' }, footer: FOOTER }, 'ben')).body.headerFooterLive, true);
});

test('of two saves at the same moment one is told', async () => {
  reset();
  const { revision } = await read();
  const both = await Promise.all(['ann', 'ben'].map((user) => save('about', { sections: text(user), revision, autosave: true }, user)));
  assert.deepEqual(both.map((r) => r.statusCode).sort(), [200, 409]);
  assert.equal(words(await read()), both[0].statusCode === 200 ? 'ann' : 'ben');
});

test('nobody publishes changes they have not seen', async () => {
  reset();
  const { revision } = await read();
  await save('about', { sections: text('Half done') }, 'ben');
  const res = await call(web.publishPage, { slug: 'about' }, { revision });
  assert.equal(res.statusCode, 409);
  assert.equal(words(res.body.page), 'Half done');
  assert.equal(memoryDb.webPages.get('about').isPublished, false);
  assert.equal((await call(web.publishPage, { slug: 'about' }, { revision: res.body.page.revision })).statusCode, 200);
});

test('someone else taking over puts the page as it was in the history, also within ten minutes', async () => {
  reset();
  for (const words of ['Ann 1', 'Ann 2']) await save('about', { sections: text(words), autosave: true });
  await save('about', { sections: text('Ben 1'), autosave: true }, 'ben');
  await save('about', { sections: text('Ben 2'), autosave: true }, 'ben');
  assert.deepEqual(history().map((v) => [v.by, words(v)]), [['Ann', ''], ['Ben', 'Ann 2']]);
});

test('a version given up goes to the history without changing the page', async () => {
  reset();
  await save('about', { sections: text('Theirs') }, 'ben');
  const res = await call(templates.keepWebPageCopy, { slug: 'about' }, { sections: text('Mine') });
  assert.equal(res.statusCode, 201);
  assert.equal(words(await read()), 'Theirs');
  assert.deepEqual(history().slice(-2).map(words), ['Theirs', 'Mine']);
  assert.equal(res.body.versionNumber, history().at(-1).n);
  assert.equal((await call(templates.keepWebPageCopy, { slug: 'home' }, { header: { x: 'mine' }, footer: null })).statusCode, 201);
  assert.deepEqual(history().at(-1).header, { x: 'mine' });
  assert.deepEqual((await read('home')).header, HEADER);
  assert.equal((await call(templates.keepWebPageCopy, { slug: 'about' }, {})).statusCode, 400);
  assert.equal((await call(templates.keepWebPageCopy, { slug: 'nope' }, { sections: [] })).statusCode, 404);
});
