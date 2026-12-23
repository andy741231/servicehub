import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// What a new page starts with: a Hero section with its title (webPageStart.js).
const memoryPrismaUrl = new URL('./fixtures/memoryPrisma.mjs', import.meta.url).href;
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '../db/client.js') return { url: memoryPrismaUrl, shortCircuit: true };
    return nextResolve(specifier, context);
  },
});
const { memoryDb, resetMemoryDb } = await import(memoryPrismaUrl);
const { createPage } = await import('../src/controllers/webPages.js');
const { getAdminPage } = await import('../src/controllers/web.js');
hooks.deregister();

const call = async (handler, req) => {
  const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  await handler({ body: {}, params: {}, query: {}, ...req }, res);
  return res;
};
const open = async (slug) => (await call(getAdminPage, { params: { slug } })).body;

test('a new page starts with a Hero made of its title, in one Text block', async () => {
  resetMemoryDb();
  const made = await call(createPage, { body: { slug: 'youth', title: 'Kids & <Youth>' } });
  assert.equal(made.statusCode, 201);
  const { sections } = await open('youth');
  assert.equal(sections.length, 1);
  const [section] = sections;
  assert.equal(section.fluidConfig.name, 'Hero');
  assert.equal(section.fluidConfig.columns, 1);
  assert.deepEqual([section.paddingTop, section.paddingBottom], [96, 96]);
  assert.equal(section.blocks.length, 1);
  const [block] = section.blocks;
  assert.equal(block.type, 'text');
  assert.equal(block.pageId, made.body.id);
  assert.equal(block.sectionId, section.id);
  assert.equal(block.content.content, '<h1>Kids &amp; &lt;Youth&gt;</h1>');
  assert.equal(block.style.textAlign, 'center');
  assert.deepEqual([block.fluid.colStart, block.fluid.colEnd, block.fluid.rowStart, block.fluid.rowEnd], [1, 25, 1, 2]);
  // Everything is in the section: nothing is left loose on the page.
  assert.ok([...memoryDb.webBlocks.values()].every((b) => b.sectionId));
});

test('a long title gets the rows it needs', async () => {
  resetMemoryDb();
  await call(createPage, { body: { slug: 'long', title: 'Everything you need to know before your first Sunday with us' } });
  const { fluid } = (await open('long')).sections[0].blocks[0];
  assert.equal(fluid.rowEnd - fluid.rowStart, 3);
});

test('a link or a heading in the menu has nothing on it', async () => {
  resetMemoryDb();
  for (const slug of ['__link_1', '__heading_1']) {
    const made = await call(createPage, { body: { slug, title: 'Give', href: slug.includes('link') ? 'https://example.com' : null } });
    assert.equal(made.statusCode, 201, slug);
  }
  assert.equal(memoryDb.webSections.size, 0);
  assert.equal(memoryDb.webBlocks.size, 0);
});

test('the home page of a new site starts the same way, not published', async () => {
  resetMemoryDb();
  const page = await open('home');
  assert.equal(page.isPublished, false);
  assert.equal(page.sections.length, 1);
  assert.equal(page.sections[0].blocks[0].content.content, '<h1>Welcome</h1>');
  assert.equal(memoryDb.webSections.size, 1);
  await open('home'); // opening it again adds nothing
  assert.equal(memoryDb.webSections.size, 1);
});
