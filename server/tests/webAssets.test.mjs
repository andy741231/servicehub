/** Files of the website: over real HTTP, into a store and a database that only exist here. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import cookieParser from 'cookie-parser';
import express from 'express';
import jwt from 'jsonwebtoken';

const memoryPrismaUrl = new URL('./fixtures/memoryPrisma.mjs', import.meta.url).href;
const store = new Map(); // what lies in the store: name → { type, size }
globalThis.madeUpStore = store;
const storeUrl = `data:text/javascript,${encodeURIComponent(`
  let count = 0;
  export const uploadBlob = async (buffer, name, type) => {
    const blobName = \`\${1700000000000 + (count += 1)}-\${count}-\${name}\`;
    globalThis.madeUpStore.set(blobName, { type, size: buffer.length });
    return { blobName, url: \`https://files.example/\${encodeURIComponent(blobName)}\` };
  };
  export const deleteBlob = async (name) => { globalThis.madeUpStore.delete(name); };
`)}`;
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('/db/client.js')) return { url: memoryPrismaUrl, shortCircuit: true };
    if (specifier.endsWith('/blobStorage.js')) return { url: storeUrl, shortCircuit: true };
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
app.use(requestErrors);
const server = app.listen(0);
await new Promise((ready) => { server.once('listening', ready); });
test.after(() => server.close());

const cookie = `token=${jwt.sign({ id: 'ann' }, process.env.JWT_SECRET)}`;
const ask = async (method, path, body, headers = { cookie }) => {
  const json = body && !(body instanceof FormData);
  const res = await fetch(`http://localhost:${server.address().port}/api/web/assets${path}`, { method, headers: { ...headers, ...(json && { 'content-type': 'application/json' }) }, body: json ? JSON.stringify(body) : body });
  return { status: res.status, body: await res.json() };
};
const upload = (name, type, size = 10, headers) => {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(size)], { type }), name);
  return ask('POST', '', form, headers);
};

const file = (n, name = `file-${n}.jpg`) => ({ id: `f${n}`, filename: `170000000000${n}-${n}-${name}`, originalName: name, mimeType: 'image/jpeg', size: 10, url: `https://files.example/170000000000${n}-${n}-${encodeURIComponent(name)}`, createdAt: new Date(2026, 0, n) });
const FILES = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => file(n, n === 3 ? 'our choir (1).jpg' : undefined));
const url = (n) => FILES[n - 1].url;
const image = (address) => ({ type: 'image', content: JSON.stringify({ url: address, _fluid: { colStart: 1 } }) });
const published = (address, more = {}) => JSON.stringify({ template: 'modern', header: null, footer: null, sections: [{ blocks: [{ type: 'image', content: { url: address } }] }], ...more });
test.beforeEach(() => {
  store.clear();
  FILES.forEach((f) => store.set(f.filename, {}));
  resetMemoryDb({
    users: [{ id: 'ann', name: 'Ann' }],
    webAssets: FILES,
    webPages: [
      // Its copy of the header is an old one, and counts for nothing.
      { id: 'about', slug: 'about', title: 'About us', navLabel: 'About', order: 1, isPublished: true, header: JSON.stringify({ logo: { imageUrl: url(8) } }), publishedSnapshot: published(url(2), { header: { logo: { imageUrl: url(8) } } }) },
      { id: 'home', slug: 'home', title: 'Home', order: 2, isPublished: true, header: JSON.stringify({ logo: { imageUrl: url(4) } }), publishedSnapshot: null },
      { id: 'news', slug: 'news', title: 'News', order: 3, isPublished: false, publishedSnapshot: published(url(5)), navConfig: JSON.stringify({ card: { imageUrl: url(6) } }) },
    ],
    webSections: [{ id: 's1', pageId: 'home', order: 0, fluidConfig: JSON.stringify({ backgroundImage: url(1) }) }],
    webBlocks: [{ id: 'b1', pageId: 'home', sectionId: 's1', order: 0, ...image(url(3)) }, { id: 'b2', pageId: 'about', sectionId: null, order: 0, ...image(url(3)) }],
    webPageTemplates: [{ id: 't', name: 'Event', snapshot: published(url(3)) }],
  });
});
const usesOf = async (n) => (await ask('GET', '?use=1')).body.find((f) => f.id === `f${n}`).usedOn.map(({ kind, title, draft, live }) => [kind, title, `${draft ? 'draft' : ''}${live ? ' live' : ''}`.trim()]);

test('files are taken with their names as they are, and listed with the newest first', async () => {
  const { status, body } = await upload('Año nuevo – 主日.jpg', 'image/jpeg');
  assert.equal(status, 201);
  assert.equal(body.originalName, 'Año nuevo – 主日.jpg');
  assert.deepEqual([...store.keys()].filter((name) => name.endsWith(body.originalName)).length, 1);
  const { body: list } = await ask('GET', '');
  assert.deepEqual(list.map((f) => f.id).slice(0, 3), [body.id, 'f9', 'f8']);
  assert.equal('usedOn' in list[0], false); // the editor doesn't wait for that
  for (const type of ['application/pdf', 'video/mp4', 'audio/x-m4a', 'image/avif', 'application/vnd.openxmlformats-officedocument.presentationml.presentation']) assert.equal((await upload('x', type)).status, 201, type);
});

test('what the website can’t use is refused with the reason, and nothing is stored', async () => {
  const kind = await upload('IMG_2041.heic', 'image/heic');
  assert.deepEqual([kind.status, kind.body.code], [415, 'FILE_KIND']);
  const page = await upload('page.html', 'text/html');
  assert.deepEqual([page.status, page.body.code], [415, 'FILE_KIND']);
  const big = await upload('sermon.mp4', 'video/mp4', 50 * 1024 * 1024 + 1);
  assert.deepEqual([big.status, big.body.code], [413, 'TOO_LARGE']);
  assert.equal((await upload('x.jpg', 'image/jpeg', 10, {})).status, 401);
  assert.equal(store.size, FILES.length);
});

test('each file says where it is: in the draft, on the site, or both', async () => {
  assert.deepEqual(await usesOf(1), [['page', 'Home', 'draft live']]); // the photo behind a section
  assert.deepEqual(await usesOf(2), [['page', 'About', 'live']]); // taken out of the draft, still seen by visitors
  assert.deepEqual(await usesOf(3), [['page', 'Home', 'draft live'], ['page', 'About', 'draft'], ['template', 'Event', 'draft live']]);
  assert.deepEqual(await usesOf(4), [['headerFooter', undefined, 'draft live']]);
  assert.deepEqual(await usesOf(5), []); // that page is offline, and its draft doesn't have it
  assert.deepEqual(await usesOf(6), [['menu', undefined, 'draft live']]);
  assert.deepEqual([await usesOf(7), await usesOf(8)], [[], []]);
});

test('links to a file count as well: from the menu, and from the page for a wrong address', async () => {
  memoryDb.webPages.set('bulletin', { id: 'bulletin', slug: 'bulletin', title: 'Bulletin', order: 4, isPublished: true, href: url(9), navConfig: null, publishedSnapshot: null });
  memoryDb.webSiteStyles.set('style', { id: 'style', tokens: '{}', navSettings: null, draftTemplates: JSON.stringify({ pageDraft: { backLinkHref: url(7) } }) });
  assert.deepEqual(await usesOf(9), [['menu', undefined, 'draft live']]);
  assert.deepEqual(await usesOf(7), [['template', 'Page not found', 'draft live']]);
});

test('a new name is only a name: the address stays', async () => {
  const { status, body } = await ask('PATCH', '/f3', { name: '  Choir at Easter.jpg ' });
  assert.deepEqual([status, body], [200, { id: 'f3', originalName: 'Choir at Easter.jpg' }]);
  assert.equal(memoryDb.webAssets.get('f3').url, url(3));
  assert.equal((await ask('PATCH', '/f3', { name: '  ' })).status, 400);
  assert.equal((await ask('PATCH', '/gone', { name: 'x' })).status, 404);
});

test('a file in use is only deleted by somebody who knows', async () => {
  const refused = await ask('DELETE', '/f3');
  assert.deepEqual([refused.status, refused.body.code, refused.body.usedOn.length], [409, 'IN_USE', 3]);
  assert.equal(store.has(FILES[2].filename), true);
  assert.equal((await ask('DELETE', '/f3?used=ok')).status, 200);
  assert.deepEqual([store.has(FILES[2].filename), memoryDb.webAssets.has('f3')], [false, false]);
  assert.equal((await ask('DELETE', '/f7')).status, 200); // nobody uses it
  assert.equal((await ask('DELETE', '/f7')).status, 404);
});

test('emails and forms count too: its address was pasted there', async () => {
  memoryDb.emailCampaigns.set('c', { id: 'c', deletedAt: null, bodyHtml: `<img src="${url(7)}">` });
  memoryDb.emailCampaigns.set('d', { id: 'd', deletedAt: new Date(), bodyHtml: `<img src="${url(7)}">` });
  memoryDb.emailTemplates.set('e', { id: 'e', bodyHtml: '', document: JSON.stringify({ blocks: [{ src: url(7) }] }) });
  memoryDb.forms.set('f', { id: 'f', deletedAt: null, schema: JSON.stringify({ image: url(7) }) });
  const { status, body } = await ask('DELETE', '/f7');
  assert.deepEqual([status, body.usedOn, body.emails, body.forms], [409, [], 2, 1]);
  assert.deepEqual((await ask('GET', '/f7/use')).body, { usedOn: [], emails: 2, forms: 1 });
  assert.equal((await ask('GET', '/f1/use')).body.usedOn[0].title, 'Home');
  assert.equal((await ask('GET', '/gone/use')).status, 404);
});
