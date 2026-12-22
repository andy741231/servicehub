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
const { resetMemoryDb } = await import(memoryPrismaUrl);
const { createPage, updatePageMeta } = await import('../src/controllers/webPages.js');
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
