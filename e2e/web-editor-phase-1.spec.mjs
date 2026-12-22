import { test, expect } from '@playwright/test';

const SLUG = 'phase-one-synthetic';
const NAV_SETTINGS = { openOn: 'hover', panelWidth: 'container', showViewAll: true };
const GRID = (minHeight) => ({
  gridColumns: 24,
  rowHeight: 80,
  gap: { horizontal: 8, vertical: 8 },
  fillScreen: true,
  minHeight,
  verticalAlignment: 'top',
});
const full = (rowStart, rowEnd) => ({ colStart: 1, colEnd: 25, rowStart, rowEnd, zIndex: 0 });

const textBlock = (id, sectionId, order, content, fluid) => ({
  id,
  pageId: 'page-phase-1',
  sectionId,
  type: 'text',
  order,
  content: { content },
  fluid,
  fluidMobile: null,
});

const editorSections = () => [
  {
    id: 'section-1', pageId: 'page-phase-1', order: 0, columns: 1, gap: 24,
    fluidConfig: GRID(700), paddingTop: 48, paddingBottom: 48, paddingLeft: 0, paddingRight: 0,
    marginTop: 0, marginBottom: 0, backgroundColor: null,
    blocks: [textBlock('block-first', 'section-1', 0, 'Base draft copy', full(1, 4))],
  },
  {
    id: 'section-2', pageId: 'page-phase-1', order: 1, columns: 1, gap: 24,
    fluidConfig: GRID(700), paddingTop: 48, paddingBottom: 48, paddingLeft: 0, paddingRight: 0,
    marginTop: 0, marginBottom: 0, backgroundColor: null,
    blocks: [textBlock('block-middle', 'section-2', 0, 'Middle draft copy', full(1, 4))],
  },
  {
    id: 'section-3', pageId: 'page-phase-1', order: 2, columns: 1, gap: 24,
    fluidConfig: GRID(700), paddingTop: 48, paddingBottom: 48, paddingLeft: 0, paddingRight: 0,
    marginTop: 0, marginBottom: 0, backgroundColor: null,
    blocks: [
      textBlock('block-penultimate', 'section-3', 0, 'Penultimate copy', full(1, 4)),
      textBlock('block-last', 'section-3', 1, 'Last copy', full(6, 9)),
    ],
  },
];

const pageFixture = ({ sections = editorSections(), ...overrides } = {}) => ({
  id: 'page-phase-1',
  slug: SLUG,
  title: 'Phase One Synthetic',
  template: 'modern',
  isPublished: true,
  hideFromNav: false,
  header: { logo: { text: 'Synthetic Site', imageUrl: '' }, navigation: [], styles: {} },
  footer: { sections: [], copyright: 'Synthetic footer', styles: {} },
  siteHeader: { logo: { text: 'Synthetic Site', imageUrl: '' }, navigation: [], styles: {} },
  siteFooter: { sections: [], copyright: 'Synthetic footer', styles: {} },
  headerFooterLive: true,
  sections,
  blocks: [],
  hasPublishedSnapshot: true,
  hasUnpublishedChanges: false,
  siteStyle: { tokens: {} },
  nav: [],
  navSettings: NAV_SETTINGS,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const versionsFixture = [
  { id: 'version-2', pageId: 'page-phase-1', versionNumber: 2, title: 'Draft checkpoint two', createdAt: '2026-01-02T12:00:00.000Z', savedByName: 'Editor One', snapshot: {} },
  { id: 'version-1', pageId: 'page-phase-1', versionNumber: 1, title: 'Draft checkpoint one', createdAt: '2026-01-01T12:00:00.000Z', savedByName: 'Editor One', snapshot: {} },
];

async function mockEditorApi(page, { sections = editorSections(), restoredSections = null, beforeSave = null } = {}) {
  const log = {
    requests: [],
    saves: [],
    restores: [],
    publishAttempts: [],
    unexpected: [],
  };
  const fulfill = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const method = request.method();
    const path = new URL(request.url()).pathname;
    if (!path.startsWith('/api/')) return route.continue();
    log.requests.push({ method, path });
    const unexpected = () => {
      log.unexpected.push({ method, path });
      return fulfill(route, 418, { error: `Unexpected mocked API request: ${method} ${path}` });
    };

    if (method === 'GET' && path === '/api/auth/me') {
      return fulfill(route, 200, {
        user: {
          id: 'user-phase-1', username: 'phase-one-admin', email: 'phase-one@example.test', name: 'Phase One Admin',
          roles: ['admin'], permissions: ['web'], preferences: {},
        },
      });
    }
    if (method === 'GET' && path === `/api/web/admin/${SLUG}`) return fulfill(route, 200, pageFixture({ sections }));
    if (method === 'GET' && path === `/api/web/page/${SLUG}/versions`) return fulfill(route, 200, { versions: versionsFixture });
    if (method === 'PUT' && path === `/api/web/${SLUG}`) {
      const body = request.postDataJSON();
      log.saves.push(body);
      await beforeSave?.();
      return fulfill(route, 200, pageFixture({ sections: body.sections || sections, hasUnpublishedChanges: true }));
    }
    if (method === 'POST' && path === `/api/web/page/${SLUG}/versions/version-2/restore`) {
      const body = request.postData() ? request.postDataJSON() : {};
      log.restores.push(body);
      return fulfill(route, 200, {
        page: pageFixture({
          sections: restoredSections || sections,
          hasUnpublishedChanges: false,
        }),
      });
    }
    if (method === 'POST' && path === `/api/web/${SLUG}/publish`) {
      const body = request.postData() ? request.postDataJSON() : {};
      log.publishAttempts.push(body);
      log.unexpected.push({ method, path });
      return fulfill(route, 418, { error: 'Unexpected publish request' });
    }
    return unexpected();
  });
  return log;
}

const canvas = (page) => page.frameLocator('iframe[title="Page canvas"]');
// These tests cover the classic layout (⋯ → Use classic layout); the default
// one has its own spec (web-editor-default-layout.spec.mjs).
const openEditor = async (page) => {
  await page.addInitScript(() => localStorage.setItem('webEditor.layout', 'classic'));
  await page.goto(`/hub-admin/web/editor/${SLUG}`);
  await canvas(page).locator('.public-site.site-editor').waitFor();
};
const canvasBlockTop = (page, blockId) => page.evaluate((id) => {
  const iframe = document.querySelector('iframe[title="Page canvas"]');
  const element = iframe?.contentDocument?.querySelector(`[data-block-id="${id}"]`);
  if (!iframe || !element) return Number.NaN;
  const frame = iframe.getBoundingClientRect();
  const scale = Number(iframe.dataset.canvasScale) || 1;
  return frame.top + element.getBoundingClientRect().top * scale;
}, blockId);

test('entry focus, inert chrome, and outline selection reveal the off-screen block', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const mock = await mockEditorApi(page);
  await openEditor(page);

  await expect(page.getByRole('button', { name: 'Exit editor' })).toBeFocused();
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toHaveCount(0);
  await expect(page.locator('aside[aria-label="Main navigation"]')).toHaveAttribute('inert', '');
  await expect(canvas(page).locator('.site-editor-frame-content').first()).toHaveAttribute('inert', '');
  await expect(canvas(page).locator('.site-editor-frame-content').first()).toHaveAttribute('aria-hidden', 'true');

  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Outline', exact: true }).click();
  const outline = page.getByRole('complementary', { name: 'Outline panel' });
  await expect(outline).toBeVisible();

  await outline.locator('[data-section-row="0"]').click();
  await expect(outline.locator('[role="treeitem"][aria-selected="true"]')).toHaveCount(1);

  const lastRow = outline.locator('[role="treeitem"][aria-level="2"]').last();
  await lastRow.scrollIntoViewIfNeeded();
  await lastRow.focus();
  await lastRow.press('Enter');
  await expect(lastRow).toBeFocused();
  await expect(outline.locator('[role="treeitem"][aria-selected="true"]')).toHaveCount(1);
  await expect(outline.locator('[role="treeitem"][aria-selected="true"]')).toHaveAttribute('aria-level', '2');

  await expect.poll(() => canvasBlockTop(page, 'block-last')).toBeGreaterThan(52);
  await expect.poll(() => canvasBlockTop(page, 'block-last')).toBeLessThan(900);
  expect(mock.unexpected).toEqual([]);
  expect(mock.saves).toEqual([]);
});

test('version history is a modal dialog with wrapped focus and save-before-restore ordering', async ({ page }) => {
  const restoredSections = editorSections().map((section) => section.id === 'section-1'
    ? { ...section, blocks: [textBlock('block-first', 'section-1', 0, 'Restored draft copy', full(1, 4))] }
    : section);
  let releaseSave;
  const saveGate = new Promise((resolve) => { releaseSave = resolve; });
  const mock = await mockEditorApi(page, { restoredSections, beforeSave: () => saveGate });
  try {
    await openEditor(page);

    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Version history', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Page version history' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Restoring replaces your draft. Your published page is not republished.')).toBeVisible();
    const close = dialog.getByRole('button', { name: 'Close history' });
    const refresh = dialog.getByRole('button', { name: 'Refresh history' });
    const firstVersion = dialog.getByRole('button', { name: /Draft checkpoint two/ });
    const lastVersion = dialog.getByRole('button', { name: /Draft checkpoint one/ });
    await expect(close).toBeFocused();
    await expect(firstVersion).toBeVisible();
    await expect(lastVersion).toBeVisible();

    await refresh.focus();
    await page.keyboard.press('Shift+Tab');
    await expect(lastVersion).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(refresh).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'More actions' })).toBeFocused();

    const firstBlock = canvas(page).locator('[data-block-id="block-first"]');
    const editable = firstBlock.locator('[contenteditable="true"]').first();
    await firstBlock.evaluate((element) => element.scrollIntoView({ block: 'center' }));
    await firstBlock.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await expect(editable).toBeFocused();
    await page.keyboard.press('End');
    await page.keyboard.type('X');
    await expect(page.getByText('Unsaved changes')).toBeVisible();

    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Version history', exact: true }).click();
    await expect(dialog).toBeVisible();
    await firstVersion.click();
    const restore = dialog.getByRole('button', { name: 'Restore this version' });
    await expect(restore).toBeVisible();
    await restore.click();

    await expect(dialog.getByRole('button', { name: 'Restoring…' })).toBeDisabled();
    await expect.poll(() => mock.saves.length).toBe(1);
    expect(mock.restores).toEqual([]);
    releaseSave();

    await expect.poll(() => mock.requests.filter(({ method }) => method !== 'GET').map(({ method, path }) => `${method} ${path}`)).toEqual([
      `PUT /api/web/${SLUG}`,
      `POST /api/web/page/${SLUG}/versions/version-2/restore`,
    ]);
    expect(mock.saves[0].sections[0].blocks[0].content.content).toContain('X');
    expect(mock.restores).toHaveLength(1);
    await expect(dialog).toHaveCount(0);
    await expect(canvas(page).locator('[data-block-id="block-first"]')).toContainText('Restored draft copy');
    await expect(page.getByTestId('page-subtitle')).toHaveText('Live');
    await expect(page.getByRole('button', { name: 'More actions' })).toBeFocused();
    expect(mock.unexpected).toEqual([]);
  } finally {
    releaseSave();
  }
});

test('legacy starter text warns before publish, while a new Text block stays empty', async ({ page }) => {
  const starter = 'Start writing your content here...';
  const sections = editorSections();
  sections[0].blocks = [textBlock('legacy-text', 'section-1', 0, starter, full(1, 4))];
  const mock = await mockEditorApi(page, { sections });
  await openEditor(page);

  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  const confirm = page.getByRole('dialog').filter({ hasText: 'Publish this page?' });
  await expect(confirm).toBeVisible();
  await expect(confirm).toContainText('Your draft still contains the starter text "Start writing your content here...". It will appear on the public page if you publish.');
  await expect(confirm.getByRole('button', { name: 'Publish anyway' })).toBeVisible();
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(confirm).toHaveCount(0);
  expect(mock.publishAttempts).toHaveLength(0);

  const firstSection = canvas(page).locator('[data-section-index="0"]');
  await firstSection.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  const firstBox = await firstSection.boundingBox();
  await page.mouse.move(firstBox.x + 8, firstBox.y + Math.min(firstBox.height / 2, 160));
  await expect(canvas(page).getByRole('toolbar', { name: 'Section tools' })).toBeVisible();
  await canvas(page).getByRole('button', { name: 'Add Block', exact: true }).click();
  const picker = page.getByRole('complementary', { name: 'Add block' });
  await picker.getByRole('searchbox', { name: 'Search blocks' }).fill('Text');
  await picker.getByRole('button', { name: 'Add Text block', exact: true }).click();

  await expect.poll(() => mock.saves.length).toBe(1);
  const savedTextBlocks = mock.saves[0].sections.flatMap((section) => section.blocks || []).filter((block) => block.type === 'text');
  const added = savedTextBlocks.find((block) => block.id !== 'legacy-text');
  expect(added).toBeTruthy();
  expect(added.content.content).toBe('');
  await expect(canvas(page).locator(`[data-block-id="${added.id}"] [data-placeholder="Start writing…"]`)).toHaveCount(1);

  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const preview = canvas(page).locator('.public-site.site-preview');
  await preview.waitFor();
  await expect(preview.getByText(starter, { exact: true }).filter({ visible: true })).toHaveCount(1);
  await expect(preview.locator('[data-placeholder]')).toHaveCount(0);
  expect(mock.publishAttempts).toHaveLength(0);
  expect(mock.unexpected).toEqual([]);
});
