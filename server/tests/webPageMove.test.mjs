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
const { createPage, reorderPages, updatePageMeta } = await import('../src/controllers/webPages.js');
hooks.deregister();

test('an item cannot be shown under itself', async () => {
  resetMemoryDb({ webPages: [{ id: 'a', slug: 'a', title: 'A', parentId: null, order: 0, isPublished: true, hideFromNav: false }] });
  const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  await updatePageMeta({ params: { id: 'a' }, body: { parentId: 'a' } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /under itself/);
});

test('a link address visitors cannot open is refused, on create and on update', async () => {
  const response = () => ({ statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } });
  for (const href of ['hth', 'javascript:alert(1)', '//example.com', 'data:text/html,x']) {
    resetMemoryDb({ webPages: [{ id: 'a', slug: '__link_1', title: 'A', href: '/ok', parentId: null, order: 0, isPublished: true, hideFromNav: false }] });
    const patched = response();
    await updatePageMeta({ params: { id: 'a' }, body: { href } }, patched);
    assert.equal(patched.statusCode, 400, href);
    assert.match(patched.body.error, /link address/);
    const created = response();
    await createPage({ body: { slug: '__link_2', title: 'B', href } }, created);
    assert.equal(created.statusCode, 400, href);
  }
});

test('items move together, or not at all', async () => {
  const page = (id, parentId = null, order = 0) => ({ id, slug: id, title: id, parentId, order, isPublished: true, hideFromNav: false, navConfig: '{"display":"mega","promo":{"title":"Hi"}}' });
  const seed = [page('about'), page('who', 'about'), page('story', 'who'), page('visit', null, 1), page('kids', 'visit')];
  const move = async (items) => {
    const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
    await reorderPages({ body: { items } }, res);
    return res;
  };
  const places = () => [...memoryDb.webPages.values()].map(({ id, parentId, order, hideFromNav }) => [id, parentId, order, hideFromNav]);
  resetMemoryDb({ webPages: seed });
  const start = places();

  for (const [items, why] of [
    [[{ id: 'who', order: 3 }, { id: 'about', parentId: 'visit' }], /three levels/],
    [[{ id: 'visit', order: 3 }, { id: 'about', parentId: 'story' }], /three levels/], // under one of its own sub-items
    [[{ id: 'visit', parentId: 'visit' }], /three levels/],
    [[{ id: 'visit', parentId: 'gone' }], /not found/],
    [[{ id: 'visit', order: 3 }, { id: 'gone', order: 1 }], /no longer exists/],
    [[{ id: 'visit', order: 'first' }], /valid place/],
    [[{ id: 'visit', hideFromNav: 'yes' }], /valid place/],
    [[{ id: 'visit', parentId: 5 }], /valid place/],
    [[null], /valid place/],
    [undefined, /items array/],
  ]) {
    const res = await move(items);
    assert.equal(res.statusCode, 400, JSON.stringify(items));
    assert.match(res.body.error, why);
    assert.deepEqual(places(), start);
  }

  // Fine because of where another item goes at the same time.
  assert.equal((await move([{ id: 'about', parentId: 'visit', order: 1 }, { id: 'story', parentId: null, order: 5, hideFromNav: true }])).statusCode, 200);
  assert.deepEqual(places(), [['about', 'visit', 1, false], ['who', 'about', 0, false], ['story', null, 5, true], ['visit', null, 1, false], ['kids', 'visit', 0, false]]);
  assert.equal(memoryDb.webPages.get('about').navConfig, seed[0].navConfig); // its card is there again when it moves back
  assert.equal((await move([{ id: 'kids', order: 7 }])).statusCode, 200);
  assert.deepEqual(places().at(-1), ['kids', 'visit', 7, false]);
});
