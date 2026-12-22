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
const { updatePage } = await import('../src/controllers/web.js');
const { restoreWebPageVersion, applyWebTemplate } = await import('../src/controllers/webTemplates.js');
hooks.deregister();

const response = () => ({
  statusCode: 200,
  body: null,
  status(code) { this.statusCode = code; return this; },
  json(payload) { this.body = payload; return this; },
});

const request = ({ slug = 'home', body = {}, params = {} } = {}) => ({
  params: { slug, ...params },
  body,
  user: { id: 'user-1' },
});

const publishedSnapshot = () => JSON.stringify({
  template: 'modern',
  header: { logo: 'Live header' },
  footer: { sections: [] },
  sections: [{ columns: 1, blocks: [{ type: 'text', content: { text: 'Published public copy' }, fluid: null, fluidMobile: null }] }],
});

const basePage = () => ({
  id: 'page-1', slug: 'home', title: 'Home', navLabel: 'Home', href: null,
  parentId: null, order: 0, isPublished: true, isReserved: false, hideFromNav: false,
  template: 'modern', header: JSON.stringify({ logo: 'Draft header' }), footer: JSON.stringify({ columns: [] }),
  publishedSnapshot: publishedSnapshot(), createdAt: new Date('2026-01-01T00:00:00Z'), updatedAt: new Date('2026-01-01T00:00:00Z'),
});

const seedUsers = () => [{ id: 'user-1', name: 'Editor One' }];

const versionByNumber = (number) => [...memoryDb.webPageVersions.values()].find((version) => version.versionNumber === number);
const storedSection = () => [...memoryDb.webSections.values()][0];
const storedBlocks = () => [...memoryDb.webBlocks.values()].sort((a, b) => a.order - b.order);

function seedWithDraft({ section, blocks }) {
  resetMemoryDb({
    users: seedUsers(),
    webPages: [basePage()],
    webSections: [section],
    webBlocks: blocks,
  });
}

test('normal saves checkpoint fluid layout and restore round-trips normalized content', async () => {
  seedWithDraft({
    section: {
      id: 'section-1', pageId: 'page-1', order: 0, columns: 1, gap: 24,
      fluidConfig: null, paddingTop: 48, paddingBottom: 48, paddingLeft: 0, paddingRight: 0,
      marginTop: 0, marginBottom: 0, backgroundColor: null,
    },
    blocks: [{
      id: 'block-1', pageId: 'page-1', sectionId: 'section-1', type: 'text', order: 0,
      content: JSON.stringify({ text: 'Seed copy' }),
    }],
  });

  const originalFluid = { colStart: 1, colEnd: 13, rowStart: 1, rowEnd: 4 };
  const originalMobile = { colStart: 1, colEnd: 25, rowStart: 1, rowEnd: 8 };
  const originalStyle = { textColor: '#123456' };
  const original = {
    template: 'modern',
    header: { logo: 'Draft header' },
    footer: { columns: [] },
    sections: [{
      columns: 2,
      gap: 12,
      fluidConfig: { columns: 2, hidden: true },
      paddingTop: 10,
      paddingBottom: 20,
      blocks: [{
        type: 'text',
        content: { text: 'Original editor copy' },
        fluid: originalFluid,
        fluidMobile: originalMobile,
        style: originalStyle,
      }],
    }],
  };
  let res = response();
  await updatePage(request({ body: original }), res);
  assert.equal(res.statusCode, 200);

  const changedFluid = { colStart: 2, colEnd: 10, rowStart: 2, rowEnd: 5 };
  const changed = {
    ...original,
    sections: [{
      ...original.sections[0],
      fluidConfig: { columns: 4 },
      blocks: [{
        type: 'text',
        content: { text: 'Changed draft copy' },
        fluid: changedFluid,
        fluidMobile: { rowStart: 9 },
        style: { textColor: '#654321' },
      }],
    }],
  };
  res = response();
  await updatePage(request({ body: changed }), res);
  assert.equal(res.statusCode, 200);

  const checkpoint = versionByNumber(2);
  assert.ok(checkpoint, 'second save should checkpoint the first saved draft');
  const checkpointSnapshot = JSON.parse(checkpoint.snapshot);
  assert.deepEqual(checkpointSnapshot.sections[0].fluidConfig, { columns: 2, hidden: true });
  assert.deepEqual(checkpointSnapshot.sections[0].blocks[0].fluid, originalFluid);
  assert.deepEqual(checkpointSnapshot.sections[0].blocks[0].fluidMobile, originalMobile);
  assert.deepEqual(checkpointSnapshot.sections[0].blocks[0].style, originalStyle);
  assert.equal(checkpointSnapshot.sections[0].blocks[0].content.text, 'Original editor copy');

  res = response();
  await restoreWebPageVersion(request({ params: { versionId: checkpoint.id } }), res);
  assert.equal(res.statusCode, 200);
  const restored = res.body.page;
  assert.equal(restored.hasPublishedSnapshot, true);
  assert.equal(restored.hasUnpublishedChanges, true);
  assert.deepEqual(restored.sections[0].fluidConfig, { columns: 2, hidden: true });
  assert.equal(restored.sections[0].blocks[0].content.text, 'Original editor copy');
  assert.deepEqual(restored.sections[0].blocks[0].fluid, originalFluid);
  assert.deepEqual(restored.sections[0].blocks[0].fluidMobile, originalMobile);
  assert.deepEqual(restored.sections[0].blocks[0].style, originalStyle);

  assert.deepEqual(JSON.parse(storedSection().fluidConfig), { columns: 2, hidden: true });
  const storedContent = JSON.parse(storedBlocks()[0].content);
  assert.equal(storedContent.text, 'Original editor copy');
  assert.deepEqual(storedContent._fluid, originalFluid);
  assert.deepEqual(storedContent._fluidMobile, originalMobile);
  assert.deepEqual(storedContent._style, originalStyle);
  assert.equal(memoryDb.webPages.get('page-1').publishedSnapshot, publishedSnapshot());

  const preRestoreCheckpoint = versionByNumber(3);
  assert.ok(preRestoreCheckpoint, 'restore should checkpoint the changed draft first');
  const preRestoreSnapshot = JSON.parse(preRestoreCheckpoint.snapshot);
  assert.equal(preRestoreSnapshot.sections[0].blocks[0].content.text, 'Changed draft copy');
  assert.deepEqual(preRestoreSnapshot.sections[0].blocks[0].fluid, changedFluid);
  assert.deepEqual(preRestoreSnapshot.sections[0].fluidConfig, { columns: 4 });

  res = response();
  await restoreWebPageVersion(request({ params: { versionId: preRestoreCheckpoint.id } }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.page.sections[0].blocks[0].content.text, 'Changed draft copy');
  assert.deepEqual(res.body.page.sections[0].blocks[0].fluid, changedFluid);
});

test('template apply normalizes decoded and legacy content without touching the public snapshot', async () => {
  const previousFluid = { rowStart: 3, rowEnd: 6 };
  const previousConfig = JSON.stringify({ columns: 5, hidden: true });
  seedWithDraft({
    section: {
      id: 'section-1', pageId: 'page-1', order: 0, columns: 1, gap: 24,
      fluidConfig: previousConfig, paddingTop: 48, paddingBottom: 48, paddingLeft: 0, paddingRight: 0,
      marginTop: 0, marginBottom: 0, backgroundColor: null,
    },
    blocks: [{
      id: 'block-1', pageId: 'page-1', sectionId: 'section-1', type: 'text', order: 0,
      content: JSON.stringify({ text: 'Before template', _fluid: previousFluid, _fluidMobile: { rowStart: 7 }, _style: { bold: true } }),
    }],
  });

  const templateConfig = JSON.stringify({ columns: 3, hidden: false });
  const topLevelFluid = { colStart: 1, colEnd: 9, rowStart: 1, rowEnd: 3 };
  const legacyFluid = { colStart: 3, colEnd: 12, rowStart: 2, rowEnd: 4 };
  resetMemoryDb({
    users: seedUsers(),
    webPages: [memoryDb.webPages.get('page-1')],
    webSections: [memoryDb.webSections.get('section-1')],
    webBlocks: [memoryDb.webBlocks.get('block-1')],
    webPageTemplates: [{
      id: 'template-1', name: 'Mixed fixture', snapshot: JSON.stringify({
        template: 'modern',
        header: { logo: 'Template header' },
        footer: { columns: [{ title: 'Template footer' }] },
        sections: [{
          columns: 2,
          gap: 16,
          fluidConfig: templateConfig,
          blocks: [
            {
              type: 'text',
              content: { text: 'Modern decoded', _fluid: { rowStart: 99 } },
              fluid: topLevelFluid,
              fluidMobile: { rowStart: 11 },
              style: { textColor: '#abcdef' },
            },
            {
              type: 'text',
              content: JSON.stringify({ text: 'Legacy encoded', _fluid: legacyFluid, _fluidMobile: { rowStart: 12 }, _style: { italic: true } }),
            },
            {
              type: 'text',
              content: JSON.stringify({ text: 'Truly legacy' }),
            },
          ],
        }],
      }),
      createdById: 'user-1', createdByName: 'Editor One',
    }],
  });

  const res = response();
  await applyWebTemplate(request({ params: { id: 'template-1' } }), res);
  assert.equal(res.statusCode, 200);

  const applied = res.body.page;
  assert.equal(applied.hasPublishedSnapshot, true);
  assert.equal(applied.hasUnpublishedChanges, true);
  assert.deepEqual(applied.sections[0].fluidConfig, { columns: 3, hidden: false });
  assert.equal(applied.sections[0].blocks.length, 3);
  assert.equal(applied.sections[0].blocks[0].content.text, 'Modern decoded');
  assert.deepEqual(applied.sections[0].blocks[0].fluid, topLevelFluid);
  assert.deepEqual(applied.sections[0].blocks[1].fluid, legacyFluid);
  assert.deepEqual(applied.sections[0].blocks[1].fluidMobile, { rowStart: 12 });
  assert.deepEqual(applied.sections[0].blocks[1].style, { italic: true });
  assert.equal(applied.sections[0].blocks[2].fluid, null);
  assert.equal(applied.sections[0].blocks[2].fluidMobile, null);
  assert.equal(applied.sections[0].blocks[2].style, undefined);

  const stored = storedBlocks();
  assert.equal(storedSection().fluidConfig, templateConfig);
  assert.deepEqual(JSON.parse(stored[0].content)._fluid, topLevelFluid, 'top-level decoded fluid wins over nested _fluid');
  assert.deepEqual(JSON.parse(stored[1].content)._fluid, legacyFluid);
  assert.equal(JSON.parse(stored[2].content)._fluid, null);
  assert.equal(memoryDb.webPages.get('page-1').publishedSnapshot, publishedSnapshot());

  const checkpoint = versionByNumber(1);
  assert.ok(checkpoint, 'template apply should checkpoint the previous page');
  const checkpointSnapshot = JSON.parse(checkpoint.snapshot);
  assert.deepEqual(checkpointSnapshot.sections[0].fluidConfig, { columns: 5, hidden: true });
  assert.deepEqual(checkpointSnapshot.sections[0].blocks[0].fluid, previousFluid);
  assert.equal(checkpointSnapshot.sections[0].blocks[0].content.text, 'Before template');
});
