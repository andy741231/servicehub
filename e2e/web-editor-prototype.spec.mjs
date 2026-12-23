/**
 * The standalone demo page (/editor-preview.html): the editor on a made-up page
 * that is kept in the tab. It must never call the real API.
 */
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const SCREENSHOT_DIR = path.resolve('scratch/editor-prototype');
const canvas = (page) => page.frameLocator('iframe[title="Page canvas"]');

async function guardApi(page) {
  const calls = [];
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    calls.push({ method: request.method(), path: new URL(request.url()).pathname });
    await route.fulfill({ status: 418, contentType: 'application/json', body: JSON.stringify({ error: 'The demo must not call the real API' }) });
  });
  return calls;
}

async function openDemo(page) {
  await page.goto('/editor-preview.html');
  await canvas(page).locator('.public-site.site-editor').waitFor();
}

async function expectNoHorizontalOverflow(page) {
  const metrics = await page.evaluate(() => ({
    documentWidth: document.documentElement.scrollWidth,
    viewportWidth: document.documentElement.clientWidth,
    bodyWidth: document.body.scrollWidth,
  }));
  expect(metrics.documentWidth).toBeLessThanOrEqual(metrics.viewportWidth);
  expect(metrics.bodyWidth).toBeLessThanOrEqual(metrics.viewportWidth);
}

async function expectButtonsFit(page, names) {
  for (const name of names) {
    const button = page.getByRole('button', { name, exact: true });
    await expect(button).toBeVisible();
    const box = await button.boundingBox();
    expect(box).toBeTruthy();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
    expect(box.height).toBeGreaterThanOrEqual(40);
    const hit = await button.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const target = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return element === target || element.contains(target);
    });
    expect(hit).toBeTruthy();
  }
}

test.beforeAll(() => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
});

test('desktop: outline, settings, page and their actions side by side', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const apiCalls = await guardApi(page);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await openDemo(page);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop-initial.png'), fullPage: true });

  const outline = page.getByRole('complementary', { name: 'Outline panel' });
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await expect(outline).toBeVisible();
  await expect(inspector).toBeVisible();
  await expect(outline.getByRole('heading', { name: 'Outline' })).toBeVisible();
  await expect(outline.getByRole('button', { name: '+ Section' })).toBeVisible();
  await expect(inspector.getByRole('heading', { name: 'Page', exact: true })).toBeVisible();
  await expect(page.getByTestId('page-subtitle')).toHaveText('Draft saved');

  await outline.getByText('Illustrated green harbor path under a muted sienna sun').click();
  await expect(inspector.getByRole('heading', { name: 'Image', exact: true })).toBeVisible();
  await expect(inspector.getByRole('navigation', { name: 'Selection' })).toHaveText('PageSection 2 · Gather');
  await expect(inspector.getByRole('textbox', { name: 'Image URL' })).toHaveValue(/harbor-path\.svg/);

  // The selected block's buttons: edit what is on the page, Settings, copy and
  // delete, and a ⋯ menu for the rest.
  const blockActions = canvas(page).getByRole('toolbar', { name: 'Block actions' });
  await expect(blockActions.getByRole('button', { name: 'Replace image' })).toBeVisible();
  await expect(blockActions.getByRole('button', { name: 'Block settings' })).toBeVisible();
  const blockMore = blockActions.getByRole('button', { name: 'More block actions' });
  await expect(blockMore).toBeVisible();
  await expect(blockActions.getByRole('button', { name: 'Duplicate block' })).toBeVisible();
  await expect(blockActions.getByRole('button', { name: 'Delete block' })).toBeVisible();
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop-block-actions.png') });

  await blockMore.click();
  const blockMenu = canvas(page).getByRole('menu', { name: 'More block actions' });
  await expect(blockMenu.getByRole('menuitem', { name: 'Select section' })).toBeVisible();
  await expect(blockMenu.getByRole('menuitem', { name: 'Copy style' })).toBeVisible();
  await expect(blockMenu.getByRole('menuitem', { name: 'Delete block' })).toHaveCount(0); // a button already
  await page.keyboard.press('Escape');
  await expect(blockMore).toBeFocused();

  // "Select section" walks up; the section's toolbar has its direct actions,
  // and the menu under its name the rest.
  await blockMore.click();
  await blockMenu.getByRole('menuitem', { name: 'Select section' }).click();
  const sectionTools = canvas(page).getByRole('toolbar', { name: 'Section tools' });
  const addBlockButton = sectionTools.getByRole('button', { name: 'Add Block' });
  await expect(addBlockButton).toBeVisible();
  await expect(sectionTools.getByRole('button', { name: 'Section settings' })).toBeVisible();
  await expect(canvas(page).getByRole('button', { name: 'Duplicate section' })).toHaveCount(0);
  await expect(canvas(page).getByRole('button', { name: 'Remove section' })).toHaveCount(0);
  await canvas(page).getByRole('button', { name: 'Section menu: Section 2 · Gather' }).click();
  const sectionMenu = canvas(page).getByRole('menu', { name: 'Section menu' });
  await expect(sectionMenu.getByRole('menuitem', { name: 'Move section up' })).toBeVisible();
  await expect(sectionMenu.getByRole('menuitem', { name: 'Move section down' })).toBeVisible();
  await expect(sectionMenu.getByRole('menuitem', { name: 'Duplicate section' })).toBeVisible();
  await expect(sectionMenu.getByRole('menuitem', { name: 'Remove section' })).toBeVisible();
  await page.keyboard.press('Escape');

  // The Add-block picker opens beside the control with the search focused;
  // Esc returns focus to the opener; adding a block keeps the picker open.
  await addBlockButton.click();
  const picker = page.getByRole('complementary', { name: 'Add block' });
  await expect(picker).toBeVisible();
  await expect(picker.getByRole('searchbox', { name: 'Find a block or a section' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(addBlockButton).toBeFocused();
  await addBlockButton.click();
  await picker.getByRole('button', { name: 'Add Text block' }).click();
  await expect(picker.getByText(/Added Text to/)).toBeVisible();
  await expect(canvas(page).locator('[data-section-index="1"] [data-block-id]')).toHaveCount(3);
  await page.keyboard.press('Escape');
  // The opener left the DOM when the new block took the selection — focus
  // falls back to the toolbar's Outline button.
  await expect(page.getByRole('button', { name: 'Outline', exact: true })).toBeFocused();

  await page.getByRole('button', { name: 'More actions' }).click();
  const menu = page.getByRole('menu', { name: 'More actions' });
  await expect(menu.getByRole('menuitem', { name: 'Keyboard shortcuts' })).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Version history' })).toHaveCount(0);
  await expect(menu.getByRole('menuitem', { name: 'Save as template' })).toHaveCount(0);
  await expect(menu.getByRole('menuitem', { name: 'View live page' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(outline).toHaveCount(0);
  await expect(inspector).toHaveCount(0);
  await expect(canvas(page).locator('.public-site.site-preview')).toContainText('Good things grow together.');
  await page.getByRole('button', { name: 'Back to editor' }).click();
  await expect(canvas(page).locator('.site-editor')).toBeVisible();

  await expectNoHorizontalOverflow(page);
  expect(apiCalls).toEqual([]);
  expect(pageErrors).toEqual([]);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop.png'), fullPage: true });
});

test.describe('phone', () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 812 } });

test('375px phone flow edits text and image, previews, and simulates publish without API calls', async ({ page }) => {
  const apiCalls = await guardApi(page);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await openDemo(page);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'phone-initial.png'), fullPage: true });

  await expect(page.locator('[data-editor-mode]')).toHaveCSS('height', '104px');
  // Actions keep visible words on the phone — no icon-only controls.
  const previewButton = page.getByRole('button', { name: 'Preview', exact: true });
  const publishButton = page.getByRole('button', { name: 'Publish', exact: true });
  await expect(previewButton).toContainText('Preview');
  await expect(publishButton).toContainText('Publish');
  await expectButtonsFit(page, ['Outline', 'Settings', 'Preview', 'Publish', 'More actions']);
  await expect(page.getByRole('radio', { name: /Mobile — editable/ })).toBeChecked();
  await expectNoHorizontalOverflow(page);

  // The panel comes up from the bottom, however deep in the page you are.
  // (The editor's own root is the scrolling element, not the document.)
  await page.evaluate(() => {
    const scroller = document.querySelector('[data-web-editor]');
    scroller.scrollTo(0, scroller.scrollHeight);
  });
  await page.getByRole('button', { name: 'Outline', exact: true }).tap();
  const outline = page.getByRole('complementary', { name: 'Outline panel' });
  await expect(outline).toBeVisible();
  const outlineBox = await outline.boundingBox();
  expect(Math.round(outlineBox.width)).toBe(375);
  expect(Math.round(outlineBox.y + outlineBox.height)).toBe(812);
  expect(outlineBox.y).toBeGreaterThan(300); // and leaves the page in view
  // The outline shows the sections' own names.
  await expect(outline.getByText('Welcome', { exact: true })).toBeVisible();
  await expect(outline.getByText('Gather', { exact: true })).toBeVisible();
  await expect(outline.getByText('Grow', { exact: true })).toBeVisible();
  await outline.getByText('Illustrated green harbor path under a muted sienna sun').tap();
  await expect(outline).toHaveCount(0);

  await page.getByRole('button', { name: 'Settings', exact: true }).tap();
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await expect(inspector).toBeVisible();
  const inspectorBox = await inspector.boundingBox();
  expect(Math.round(inspectorBox.width)).toBe(375);
  await page.getByRole('button', { name: 'Settings', exact: true }).tap();
  await expect(inspector).toHaveCount(0);

  // Quick edit: select the hero block in the outline, then the block's own
  // "Edit text" action focuses the field — no canvas tap needed.
  await page.getByRole('button', { name: 'Outline', exact: true }).tap();
  await outline.getByText('Good things grow together.', { exact: true }).tap();
  await expect(outline).toHaveCount(0);
  const blockActions = canvas(page).getByRole('toolbar', { name: 'Block actions' });
  await blockActions.getByRole('button', { name: 'Edit text' }).tap();
  const heroTitle = canvas(page).locator('[data-block-id="block-hero"] [contenteditable="true"]').first();
  await expect(heroTitle).toBeFocused();
  await page.keyboard.press('Control+A');
  // The inline toolbar tracks the selection — check it while select-all is
  // still active (it wraps under 600px).
  await expect(page.locator('[data-inline-toolbar]')).toBeVisible();
  const toolbarBox = await page.locator('[data-inline-toolbar]').boundingBox();
  expect(toolbarBox.width).toBeLessThanOrEqual(359);
  await page.keyboard.type('Good things grow together, always.');
  await expect(heroTitle).toContainText('Good things grow together, always.');
  // Focus and the formatting bar must survive the autosave cycle — wait on
  // the real save status rather than a fixed delay.
  await expect(page.getByTestId('page-subtitle')).toContainText('Unsaved changes');
  await expect(page.getByTestId('page-subtitle')).toHaveText('Draft saved');
  await expect(heroTitle).toBeFocused();
  await expect(page.locator('[data-inline-toolbar]')).toBeVisible();
  await page.keyboard.press('Escape');
  // Escape commits the edit and returns to the selected block's chrome.
  await expect(page.locator('[data-inline-toolbar]')).toHaveCount(0);
  await expect(blockActions.getByRole('button', { name: 'Edit text' })).toBeVisible();

  // Replace image goes through the same shared dialog as tapping the image.
  await page.getByRole('button', { name: 'Outline', exact: true }).tap();
  await outline.getByText('Illustrated green harbor path under a muted sienna sun').tap();
  await expect(outline).toHaveCount(0);
  await canvas(page).getByRole('toolbar', { name: 'Block actions' }).getByRole('button', { name: 'Replace image' }).tap();
  await canvas(page).getByRole('button', { name: 'Choose…' }).tap();
  const imageDialog = page.getByRole('dialog', { name: 'Replace image' });
  await imageDialog.getByRole('button', { name: 'Use Golden field illustration' }).tap();
  await expect(imageDialog).toHaveCount(0);
  await expect(canvas(page).locator('[data-block-id="block-harbor-image"] img')).toHaveAttribute('src', /golden-field\.svg/);

  await page.getByRole('button', { name: 'Preview', exact: true }).tap();
  const preview = canvas(page).locator('.public-site.site-preview');
  await expect(preview).toContainText('Good things grow together, always.');
  await expect(preview.locator('img[src*="golden-field.svg"]:visible')).toHaveCount(1);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'phone-preview.png'), fullPage: true });

  await page.getByRole('button', { name: 'Back to editor' }).tap();
  await page.getByRole('button', { name: 'Publish', exact: true }).tap();
  const confirm = page.getByRole('dialog').filter({ hasText: 'Publish in this demo?' });
  await expect(confirm).toContainText('No live site or database changes');
  await confirm.getByRole('button', { name: 'Publish in demo' }).tap();
  await expect(page.getByTestId('page-subtitle')).toHaveText('Live in demo');

  await expectNoHorizontalOverflow(page);
  expect(apiCalls).toEqual([]);
  expect(pageErrors).toEqual([]);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'phone-editor.png'), fullPage: true });
});
});

test('320px: the block list stays under the top bar', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const apiCalls = await guardApi(page);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await openDemo(page);

  await page.getByRole('button', { name: 'Outline', exact: true }).click();
  const outline = page.getByRole('complementary', { name: 'Outline panel' });
  await outline.getByText('Gather', { exact: true }).click();
  await expect(outline).toHaveCount(0); // it makes way for the section
  await page.getByRole('button', { name: 'Outline', exact: true }).click();
  await outline.getByRole('button', { name: '+ Block' }).click();

  const picker = page.getByRole('complementary', { name: 'Add block' });
  await expect(picker).toBeVisible();
  const box = await picker.boundingBox();
  expect(box).toBeTruthy();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  expect(box.y).toBeGreaterThanOrEqual(100); // below the bar's two rows
  expect(box.y + box.height).toBeLessThanOrEqual(700);

  await page.keyboard.press('Escape');
  // The opener left the DOM with the closed panel — focus falls back to the
  // toolbar's Outline button.
  await expect(page.getByRole('button', { name: 'Outline', exact: true })).toBeFocused();

  await expectNoHorizontalOverflow(page);
  expect(apiCalls).toEqual([]);
  expect(pageErrors).toEqual([]);
});
