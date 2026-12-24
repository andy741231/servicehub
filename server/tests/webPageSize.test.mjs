/** Big pages: over real HTTP, with the same readers and routes as the server. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import cookieParser from 'cookie-parser';
import express from 'express';
import jwt from 'jsonwebtoken';

const memoryPrismaUrl = new URL('./fixtures/memoryPrisma.mjs', import.meta.url).href;
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('/db/client.js')) return { url: memoryPrismaUrl, shortCircuit: true };
    return nextResolve(specifier, context);
  },
});
process.env.JWT_SECRET ||= 'only for this test';
const { memoryDb, resetMemoryDb } = await import(memoryPrismaUrl);
const { default: webRoutes } = await import('../src/routes/web.js');
const { jsonBody, requestErrors } = await import('../src/middleware/jsonBody.js');
hooks.deregister();

const app = express();
app.use(jsonBody, cookieParser());
app.use('/api/web', webRoutes);
app.post('/api/other', (req, res) => res.json({ got: Object.keys(req.body) }));
app.use(requestErrors);
const server = app.listen(0);
await new Promise((ready) => { server.once('listening', ready); });
test.after(() => server.close());

const cookie = `token=${jwt.sign({ id: 'ann' }, process.env.JWT_SECRET)}`;
const send = async (method, path, body, headers = { cookie }) => {
  const res = await fetch(`http://localhost:${server.address().port}${path}`, {
    method, headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};
const pageOf = (kb) => ({ sections: [{ blocks: [{ type: 'text', content: { content: 'x'.repeat(kb * 1024) } }] }] });
test.beforeEach(() => resetMemoryDb({
  users: [{ id: 'ann', name: 'Ann' }],
  webPages: [{ id: 'about', slug: 'about', title: 'About', isPublished: false, template: 'modern', header: null, footer: null, publishedSnapshot: null }],
}));

test('a long page is saved, and one that is far too long is refused with the reason', async () => {
  assert.equal((await send('PUT', '/api/web/about', pageOf(300))).status, 200);
  assert.equal((await send('PUT', '/api/web/about', pageOf(4900))).status, 200);
  const refused = await send('PUT', '/api/web/about', pageOf(5200));
  assert.equal(refused.status, 413);
  assert.deepEqual([refused.body.code, refused.body.limit], ['TOO_LARGE', 5 * 1024 * 1024]);
  assert.equal([...memoryDb.webBlocks.values()][0].content.length > 4900 * 1024, true);
});

test('nobody else gets that room', async () => {
  assert.equal((await send('PUT', '/api/web/about', pageOf(300), {})).status, 401);
  assert.equal((await send('POST', '/api/other', pageOf(300))).status, 413);
  assert.deepEqual((await send('POST', '/api/other', { a: 1 })).body.got, ['a']);
});

test('a request that can’t be read is the sender’s mistake, and an empty one is fine', async () => {
  assert.equal((await send('PUT', '/api/web/about', '{"half')).status, 400);
  const res = await fetch(`http://localhost:${server.address().port}/api/web/about/publish`, { method: 'POST', headers: { cookie } });
  assert.equal(res.status, 200);
});

test('the server itself is set up like this', () => {
  const source = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(source, /app\.use\(jsonBody\);/);
  assert.match(source, /app\.use\(requestErrors\);/);
  assert.doesNotMatch(source, /express\.json\(/);
});
