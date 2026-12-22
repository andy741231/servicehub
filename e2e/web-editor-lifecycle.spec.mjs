/**
 * Web editor lifecycle — one real-DB browser pass over the whole flow:
 * draft edit → autosave → undo/redo → reload → publish → public visitor →
 * mobile-width edit → preview vs live → version-history restore → republish.
 *
 * Runs against the local dev stack only (see e2e/README.md): a temporary
 * page (`e2e-editor-<ts>`, unpublished + hidden from nav) is created,
 * exercised, and deleted. No other rows or settings are touched; any
 * browser-side /api/web write outside this fixture is blocked by a route
 * guard so an unexpected mutation fails loudly instead of slipping through.
 *
 * Version-history note: every save snapshots the PRE-save state, and
 * autosaves only snapshot when the newest version is ≥10 min old
 * (AUTOSAVE_VERSION_INTERVAL_MS). The browser autosaves in this test are
 * all within that window, so the ONLY way a restorable snapshot of the
 * baseline exists is an extra explicit PUT — that's why the baseline body
 * is sent twice below.
 */
import { test, expect } from '@playwright/test';
import {
  authenticate, createFixturePage, deleteFixturePage, getPage, api,
  FIXTURE_SECTIONS, comparable, canvas, openEditor, block, selectBlock,
  nextSave, clickEditorMoreMenuItem, openEditorMoreMenu, BASE_URL,
} from './helpers.mjs';

/**
 * Reads pass through. Writes are allowed only on the fixture's own save,
 * publish, and version-restore routes; anything else under /api/web is
 * recorded in `blocked` and 403'd so unexpected IO fails loudly.
 */
const guardWrites = (slug, blocked) => (route) => {
  const request = route.request();
  const method = request.method();
  const path = new URL(request.url()).pathname;
  if (method === 'GET' || method === 'HEAD') return route.continue();
  const allowed = (method === 'PUT' && path === `/api/web/${slug}`)
    || (method === 'POST' && path === `/api/web/${slug}/publish`)
    || (method === 'POST' && new RegExp(`^/api/web/page/${slug}/versions/[^/]+/restore$`).test(path));
  if (allowed) return route.continue();
  blocked.push({ method, path });
  return route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: `e2e guard blocked ${method} ${path}` }) });
};

for (const useNewLayout of [false, true]) {
test(`editor lifecycle (${useNewLayout ? 'default layout' : 'classic'}): draft → undo/redo → publish → mobile edit → restore → republish`, async ({ page, context, browser }) => {
  test.setTimeout(180_000);
  // Local-only: refuse to run real writes against anything but a localhost
  // web server and a local SQL Server (scheme check only — never prints the
  // connection string or credentials).
  const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
  if (!localHosts.has(new URL(BASE_URL).hostname)) {
    throw new Error('Lifecycle test requires a localhost web server.');
  }
  if (!/^sqlserver:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?;/i.test(process.env.DATABASE_URL || '')) {
    throw new Error('Lifecycle test requires a local SQL Server DATABASE_URL.');
  }
  const fixture = await createFixturePage();
  const slug = fixture.slug;
  const pageErrors = [];
  const blocked = [];
  let visitorContext = null;
  const visitorErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));

  try {
    await page.route('**/api/web/**', guardWrites(slug, blocked));
    // ── Fixture: one hidden section, hero with seeded placement + style ──
    const fixtureBody = {
      header: {}, footer: {},
      sections: [{
        ...structuredClone(FIXTURE_SECTIONS[0]),
        fluidConfig: { ...FIXTURE_SECTIONS[0].fluidConfig, name: 'Recovery fixture' },
        blocks: [{
          ...structuredClone(FIXTURE_SECTIONS[0].blocks[0]),
          fluidMobile: { colStart: 1, colEnd: 7, rowStart: 1, rowEnd: 8, zIndex: 0 },
          style: { textColor: '#234567' },
          content: { title: 'Lifecycle starting title', subtitle: 'Fixture only' },
        }],
      }],
    };
    await api('PUT', `/${slug}`, fixtureBody);
    // Second explicit save: snapshots the baseline so it is restorable (the
    // first PUT's snapshot captured the pre-baseline fixture content).
    await api('PUT', `/${slug}`, fixtureBody);
    const baseline = comparable((await getPage(slug)).sections);
    expect(baseline).toHaveLength(1);
    const seeded = baseline[0].blocks[0];
    expect(seeded.content.title).toBe('Lifecycle starting title');
    expect(seeded.fluid).toBeTruthy();
    expect(seeded.fluidMobile).toEqual({ colStart: 1, colEnd: 7, rowStart: 1, rowEnd: 8, zIndex: 0 });
    expect(seeded.style).toEqual({ textColor: '#234567' });

    await authenticate(context, { layout: useNewLayout ? 'default' : 'classic' });
    await openEditor(page, slug);

    if (useNewLayout) {
      // The layout the editor opens in; classic is a ⋯-menu choice.
      await expect(page.locator('[data-editor-prototype]')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Outline', exact: true })).toBeVisible();
      // Real page actions ride the new layout's menu — Save as template is
      // present but stays unclicked (the write guard only allows fixture
      // routes, so clicking would 403 anyway).
      const menu = await openEditorMoreMenu(page);
      await expect(menu.getByRole('menuitem', { name: 'Save as template' })).toBeVisible();
      await expect(menu.getByRole('menuitem', { name: 'Version history' })).toBeVisible();
      await page.keyboard.press('Escape');
    }

    // ── Draft edit: inline h1 append, autosave persists ──────────────────
    await selectBlock(page, 'Hero');
    const h1 = block(page, 'Hero').locator('h1[contenteditable="true"]');
    await h1.click();
    // Ctrl+End → caret to the end of the field; plain End stops at the end
    // of the wrapped line once the title wraps on the mobile canvas.
    await page.keyboard.press('Control+End');
    let save = nextSave(page, slug);
    await page.keyboard.type(' revised');
    await page.keyboard.press('Escape');
    await save;
    expect(comparable((await getPage(slug)).sections)[0].blocks[0].content.title).toBe('Lifecycle starting title revised');

    if (useNewLayout) {
      // Back to classic and into the new layout again — same page (the URL
      // never changes), same draft state and undo history.
      const editorUrl = page.url();
      await clickEditorMoreMenuItem(page, 'Use classic layout');
      await expect(page.locator('[data-editor-prototype]')).toHaveCount(0);
      await clickEditorMoreMenuItem(page, 'Use the new layout');
      await expect(page.locator('[data-editor-prototype]')).toBeVisible();
      expect(page.url()).toBe(editorUrl);
    }

    // ── Undo / redo round-trip through the saved draft ───────────────────
    // Classic: blur via a canvas-edge click then Ctrl+Z. New layout: the
    // outline panel is docked at the left edge, so use the toolbar history
    // buttons (same handlers the shortcut calls).
    if (!useNewLayout) await page.mouse.click(5, 880); // move focus off the text field
    save = nextSave(page, slug);
    if (useNewLayout) await page.getByRole('button', { name: 'Undo' }).click();
    else await page.keyboard.press('Control+z');
    await save;
    expect(comparable((await getPage(slug)).sections)).toEqual(baseline);
    save = nextSave(page, slug);
    if (useNewLayout) await page.getByRole('button', { name: 'Redo' }).click();
    else await page.keyboard.press('Control+Shift+Z');
    await save;
    expect(comparable((await getPage(slug)).sections)[0].blocks[0].content.title).toBe('Lifecycle starting title revised');

    // ── Reload: the canvas shows the persisted draft ─────────────────────
    await page.reload();
    await canvas(page).locator('.public-site.site-editor').waitFor();
    if (useNewLayout) await expect(page.locator('[data-editor-prototype]')).toBeVisible();
    await expect(block(page, 'Hero').locator('h1')).toContainText('Lifecycle starting title revised');

    // ── Publish through the normal confirmation ──────────────────────────
    await page.getByRole('button', { name: 'Publish', exact: true }).click();
    const confirm = page.getByRole('dialog').filter({ hasText: 'Publish this page?' });
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: 'Publish', exact: true }).click();
    await expect(page.getByTestId('page-subtitle')).toHaveText('Live');
    const published = await getPage(slug);
    expect(published.isPublished).toBe(true);
    expect(published.hasPublishedSnapshot).toBe(true);
    expect(published.hasUnpublishedChanges).toBe(false);

    // ── Visitor (separate context, no cookies) sees the snapshot ─────────
    visitorContext = await browser.newContext({ baseURL: BASE_URL });
    const visitorPage = await visitorContext.newPage();
    visitorPage.on('pageerror', (e) => visitorErrors.push(e.message));
    await visitorPage.route('**/api/web/**', guardWrites(slug, blocked));
    await visitorPage.goto(`/${slug}`);
    await expect(visitorPage.getByRole('heading', { name: 'Lifecycle starting title revised', exact: true })).toBeVisible();
    const pubRes = await visitorContext.request.get(`${BASE_URL}/api/web/page/${slug}`);
    expect(pubRes.ok()).toBe(true);
    const expectedRevised = structuredClone(baseline);
    expectedRevised[0].blocks[0].content.title = 'Lifecycle starting title revised';
    expect(comparable((await pubRes.json()).sections)).toEqual(expectedRevised);

    // ── Mobile breakpoint: real 375 canvas, another inline edit ──────────
    await page.getByRole('radio', { name: /Mobile/ }).first().click();
    const frame = page.locator('iframe[title="Page canvas"]');
    await expect.poll(() => frame.evaluate((el) => el.contentWindow.innerWidth)).toBeLessThanOrEqual(375);
    await selectBlock(page, 'Hero');
    await h1.click();
    await page.keyboard.press('Control+End');
    save = nextSave(page, slug);
    await page.keyboard.type(' phone');
    await page.keyboard.press('Escape');
    await save;
    expect(comparable((await getPage(slug)).sections)[0].blocks[0].content.title).toBe('Lifecycle starting title revised phone');

    // Preview shows the draft; the live snapshot is untouched.
    await page.getByRole('button', { name: 'Preview', exact: true }).click();
    await expect(canvas(page).locator('.public-site.site-preview')).toContainText('Lifecycle starting title revised phone');
    await visitorPage.reload();
    await expect(visitorPage.getByRole('heading', { name: 'Lifecycle starting title revised', exact: true })).toBeVisible();
    await page.getByRole('button', { name: useNewLayout ? 'Back to editor' : 'Close preview' }).click();
    await expect(canvas(page).locator('.public-site.site-editor')).toBeVisible();

    // ── Version history: restore the baseline snapshot ───────────────────
    await clickEditorMoreMenuItem(page, 'Version history');
    const dialog = page.getByRole('dialog', { name: 'Page version history' });
    await expect(dialog).toBeVisible();
    const { versions } = await api('GET', `/page/${slug}/versions`);
    const matches = versions.filter((v) => v.snapshot?.sections?.[0]?.blocks?.[0]?.content?.title === 'Lifecycle starting title');
    expect(matches.length).toBeGreaterThan(0);
    const version = matches[matches.length - 1]; // earliest baseline snapshot
    await dialog.getByRole('button', { name: new RegExp(`v${version.versionNumber}\\b`) }).click();
    await dialog.getByRole('button', { name: 'Restore this version' }).click();
    await expect(dialog).toHaveCount(0);

    await expect(block(page, 'Hero').locator('h1')).toHaveText('Lifecycle starting title');
    const restored = await getPage(slug);
    expect(comparable(restored.sections)).toEqual(baseline); // style + placements + section config included
    expect(restored.hasUnpublishedChanges).toBe(true); // the live copy is still "revised"
    await expect(page.getByTestId('page-subtitle')).toHaveText('Changes not published');
    await visitorPage.reload();
    await expect(visitorPage.getByRole('heading', { name: 'Lifecycle starting title revised', exact: true })).toBeVisible();

    // ── Republish: visitors get the restored original title ──────────────
    await page.getByRole('button', { name: /^Publish/ }).click();
    const confirm2 = page.getByRole('dialog').filter({ hasText: 'Publish this page?' });
    await expect(confirm2).toBeVisible();
    await confirm2.getByRole('button', { name: 'Publish', exact: true }).click();
    await expect(page.getByTestId('page-subtitle')).toHaveText('Live');
    await visitorPage.reload();
    await expect(visitorPage.getByRole('heading', { name: 'Lifecycle starting title', exact: true })).toBeVisible();

    expect(blocked, 'browser-side /api/web writes outside the fixture').toEqual([]);
    expect(pageErrors, 'uncaught errors in the editor page').toEqual([]);
    expect(visitorErrors, 'uncaught errors on the visitor page').toEqual([]);
  } finally {
    try { await visitorContext?.close(); } finally { await deleteFixturePage(fixture.id); }
  }
});
}
