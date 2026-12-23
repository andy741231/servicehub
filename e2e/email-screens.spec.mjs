// Email: campaigns and Import CSV. Made-up lists; nothing is saved or sent.
import { test, expect } from '@playwright/test';
import { authenticate } from './helpers.mjs';

const setUp = async (context, page) => {
  const state = { saved: [], leaked: [], errors: [], lists: [{ id: 'news', name: 'Newsletter', description: '', count: 2 }], importFails: false };
  page.on('pageerror', (error) => state.errors.push(error.message));
  await page.route('**/api/**', (route) => {
    const request = route.request(); const path = new URL(request.url()).pathname; const method = request.method();
    const json = (body, status = 200) => route.fulfill({ status, json: body });
    if (path === '/api/email/lists' && method === 'GET') return json(state.lists);
    if (path === '/api/email/templates' && method === 'GET') return json([]);
    if (path === '/api/email/campaigns' && method === 'GET') return json([]);
    if (path === '/api/email/campaigns' && method === 'POST') { state.saved.push(request.postDataJSON()); return json({ ...request.postDataJSON(), id: 'c1', status: 'draft' }, 201); }
    if (path === '/api/email/campaigns/c1' && method === 'GET') return json(state.campaign);
    if (path === '/api/email/campaigns/c1' && method === 'PUT') {
      if (state.refuse) return json({ error: state.refuse }, 409);
      const body = request.postDataJSON(); state.saved.push(body);
      state.campaign = { ...state.campaign, ...body, id: 'c1', status: body.scheduledAt ? 'scheduled' : 'draft' };
      return json(state.campaign);
    }
    if (path === '/api/email/campaigns/c1/send') {
      state.saved.push('send');
      return state.sendFails ? json({ error: 'Mailing list has no active recipients' }, 400) : json({ id: 'c1', status: 'sent' });
    }
    if (path === '/api/email/lists/news/import') {
      if (state.importFails) return json({ error: 'no' }, 500);
      const { recipients } = request.postDataJSON(); state.saved.push(recipients);
      const count = recipients.filter((r) => r.email !== 'old@example.com').length; state.lists = [{ ...state.lists[0], count: 2 + count }];
      return json({ count }, 201);
    }
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) { state.leaked.push(`${method} ${path}`); return json({ error: 'unmocked' }, 599); }
    return route.fallback();
  });
  await authenticate(context);
  return state;
};
const csv = (name, text) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });

test('New Campaign opens, says what is missing, and saves a draft without a list', async ({ context, page }) => {
  const state = await setUp(context, page);
  await page.goto('/hub-admin/email/campaigns');
  await page.getByText('New Campaign').first().click();
  await expect(page).toHaveURL(/\/email\/campaigns\/new$/);
  await expect(page.getByRole('option', { name: /^Newsletter/ })).toBeAttached();
  for (const field of ['name', 'firstName', 'lastName', 'email']) await expect(page.locator('code', { hasText: `{{${field}}}` })).toBeVisible(); // what the server fills in

  await page.getByRole('button', { name: 'Save Draft' }).click();
  await expect(page.getByText('Missing Information')).toBeVisible();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.getByText('Missing Information')).toBeHidden();
  expect(state.saved).toEqual([]);

  await page.getByPlaceholder('e.g., Summer Newsletter').fill('Spring news');
  await page.getByPlaceholder('e.g., Your Summer Updates Are Here').fill('Hello');
  await page.locator('.ProseMirror').click();
  await page.keyboard.type('Dear all');
  await page.getByRole('button', { name: 'Save Draft' }).click();
  await expect(page).toHaveURL(/\/email\/dashboard$/);
  expect(state.saved).toHaveLength(1);
  expect(state.saved[0]).toMatchObject({ name: 'Spring news', subject: 'Hello', mailingListId: null });
  expect(state.saved[0].bodyHtml).toContain('Dear all');
  expect([state.leaked, state.errors]).toEqual([[], []]);
});

test('Import CSV explains a wrong file, keeps your choices on an error, and adds the contacts', async ({ context, page }) => {
  const state = await setUp(context, page);
  await page.goto('/hub-admin/email/lists');
  await page.getByRole('button', { name: 'Import CSV' }).click();
  const box = page.getByRole('dialog', { name: 'Import Contacts' });
  const go = box.getByRole('button', { name: 'Import', exact: true });
  const file = box.locator('input[type=file]');
  await expect(go).toBeDisabled();
  await box.getByRole('combobox').selectOption({ label: 'Newsletter' });

  await file.setInputFiles(csv('names.csv', 'Name,Phone\nAnn,555-0100\n'));
  await go.click();
  await expect(box.getByRole('alert')).toContainText('no Email column');

  await file.setInputFiles(csv('people.csv', 'First Name,E-mail Address,Phone\nAnn,ann@example.com,1\nBob,old@example.com,2\nCy,,3\n'));
  await expect(box.getByRole('alert')).toBeHidden();
  await expect(box.getByRole('cell', { name: 'ann@example.com' })).toBeVisible();
  state.importFails = true;
  await go.click();
  await expect(box.getByRole('alert')).toContainText('couldn’t be added');
  await expect(box.getByText('people.csv')).toBeVisible();

  state.importFails = false;
  await go.click();
  await expect(box).toBeHidden();
  await expect(page.getByText('1 contact added to “Newsletter”. 2 rows were skipped')).toBeVisible();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.getByText('Import finished')).toBeHidden();
  expect(state.saved).toEqual([[{ email: 'ann@example.com', firstName: 'Ann' }, { email: 'old@example.com', firstName: 'Bob' }]]);
  expect([state.leaked, state.errors]).toEqual([[], []]);
});

const draft = { id: 'c1', name: 'Spring news', subject: 'Hello', bodyHtml: '<p>Dear all</p>', mailingListId: 'news', status: 'draft', scheduledAt: null };

test('Send Now asks first: it names the list, starts on Cancel, and Cancel saves and sends nothing', async ({ context, page }) => {
  const state = await setUp(context, page);
  state.lists = [{ id: 'news', name: 'Newsletter', count: 1204 }, { id: 'one', name: 'Just me', count: 1 }];
  state.campaign = draft;
  await page.goto('/hub-admin/email/campaigns/c1/edit');
  await expect(page.getByPlaceholder('e.g., Summer Newsletter')).toHaveValue('Spring news');
  const send = page.getByRole('button', { name: 'Send Now' });
  const box = page.getByRole('dialog');
  await page.getByPlaceholder('e.g., Your Summer Updates Are Here').fill('Changed');

  await send.click();
  await expect(box).toContainText('“Spring news” will be emailed to everyone subscribed to “Newsletter” (up to 1,204 people).');
  await expect(box.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Enter'); // a stray Enter
  await expect(box).toBeHidden();
  await expect(send).toBeFocused();
  await send.click();
  await page.keyboard.press('Escape');
  await expect(box).toBeHidden();
  await expect(page.getByPlaceholder('e.g., Your Summer Updates Are Here')).toHaveValue('Changed');
  await expect(page).toHaveURL(/\/campaigns\/c1\/edit$/);

  // It asks about the list chosen on the screen, not the saved one.
  await page.locator('select').filter({ hasText: 'Select a list' }).selectOption('one');
  await send.click();
  await expect(box).toContainText('“Just me” (up to 1 person).');
  expect(state.saved).toEqual([]);
  await box.getByRole('button', { name: 'Send Now' }).click();
  await expect(page).toHaveURL(/\/email\/dashboard$/);
  expect(state.saved).toEqual([expect.objectContaining({ subject: 'Changed', mailingListId: 'one' }), 'send']);
  expect([state.leaked, state.errors]).toEqual([[], []]);
});

test('Send Now saves what is on the screen first, and a new campaign only once', async ({ context, page }) => {
  const state = await setUp(context, page);
  const yes = page.getByRole('dialog').getByRole('button', { name: 'Send Now' });
  state.campaign = { ...draft, status: 'paused' };
  await page.goto('/hub-admin/email/campaigns/c1/edit');
  await expect(page.getByPlaceholder('e.g., Summer Newsletter')).toHaveValue('Spring news');
  await expect(page.getByRole('note')).toContainText('Only people who haven’t received it yet');
  await page.getByPlaceholder('e.g., Your Summer Updates Are Here').fill('Hello again');
  await page.getByRole('button', { name: 'Send Now' }).click();
  await expect(page.getByRole('dialog')).toContainText('“Newsletter” (up to 2 people) who hasn’t received it yet.');
  await yes.click();
  await expect(page).toHaveURL(/\/email\/dashboard$/);
  expect(state.saved).toEqual([expect.objectContaining({ subject: 'Hello again', bodyHtml: '<p>Dear all</p>', scheduledAt: null }), 'send']);

  // A new one: sending fails, and trying again doesn't make a second copy.
  state.saved.length = 0;
  state.sendFails = true;
  await page.goto('/hub-admin/email/campaigns/new');
  await page.getByPlaceholder('e.g., Summer Newsletter').fill('New one');
  await page.getByPlaceholder('e.g., Your Summer Updates Are Here').fill('First');
  await page.locator('.ProseMirror').click();
  await page.keyboard.type('Text');
  await page.locator('select').filter({ hasText: 'Select a list' }).selectOption('news');
  await page.getByRole('button', { name: 'Send Now' }).click();
  await yes.click();
  await expect(page.getByText('Mailing list has no active recipients')).toBeVisible();
  await page.getByRole('button', { name: 'OK' }).click();
  state.sendFails = false;
  await page.getByPlaceholder('e.g., Your Summer Updates Are Here').fill('Second');
  await page.getByRole('button', { name: 'Send Now' }).click();
  await yes.click();
  await expect(page).toHaveURL(/\/email\/dashboard$/);
  expect(state.saved.map((s) => s.subject || s)).toEqual(['First', 'send', 'Second', 'send']);
  expect([state.leaked, state.errors]).toEqual([[], []]);
});

test.describe('scheduling, in Houston', () => {
  test.use({ timezoneId: 'America/Chicago' });

  test('sends the chosen time with its time zone, keeps it on saving, and can be cancelled', async ({ context, page }) => {
    const state = await setUp(context, page);
    state.campaign = draft;
    await page.goto('/hub-admin/email/campaigns/c1/edit');
    await expect(page.getByPlaceholder('e.g., Summer Newsletter')).toHaveValue('Spring news');
    await page.getByRole('button', { name: 'Schedule' }).click();
    const box = page.getByRole('dialog', { name: 'Schedule Campaign' });
    const go = box.getByRole('button', { name: 'Schedule', exact: true });
    await expect(box.getByText('America/Chicago')).toBeVisible();
    await expect(box.getByRole('button', { name: 'Don’t send' })).toBeHidden();

    await box.getByLabel('Send Date & Time').fill('2020-01-02T09:00');
    await go.click();
    await expect(box.getByRole('alert')).toContainText('still to come');
    await box.getByLabel('Send Date & Time').fill('2099-01-02T09:00');
    state.refuse = 'Scheduled sending is turned off on this server';
    await go.click();
    await expect(box.getByRole('alert')).toContainText('turned off on this server');
    expect(state.saved).toEqual([]);
    state.refuse = null;
    await go.click();
    await expect(page).toHaveURL(/\/email\/dashboard$/);
    expect(state.saved.pop().scheduledAt).toBe('2099-01-02T15:00:00.000Z'); // 9:00 in Houston

    await page.goto('/hub-admin/email/campaigns/c1/edit');
    await expect(page.getByText('Scheduled for Fri, Jan 2, 9:00 AM')).toBeVisible();
    await page.getByPlaceholder('e.g., Your Summer Updates Are Here').fill('Changed');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(() => state.saved.pop()).toMatchObject({ subject: 'Changed', scheduledAt: '2099-01-02T15:00:00.000Z' });

    await page.getByRole('button', { name: 'Send Now' }).click();
    await expect(page.getByRole('dialog')).toContainText('It won’t wait for Fri, Jan 2, 9:00 AM.');
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
    expect(state.saved).toEqual([]);

    await page.getByRole('button', { name: 'Schedule' }).click();
    await expect(box.getByLabel('Send Date & Time')).toHaveValue('2099-01-02T09:00');
    await box.getByRole('button', { name: 'Don’t send' }).click();
    await expect(box).toBeHidden();
    await expect(page.getByText('Email campaign draft')).toBeVisible();
    expect(state.saved.pop().scheduledAt).toBe(null);
    expect([state.leaked, state.errors]).toEqual([[], []]);
  });
});

// The drag and drop library takes a drop as done when a transition ends, and
// index.css turns those off for people who have animations off.
test('email builder: a block can be dragged to another place with animations off', async ({ context, page }) => {
  const state = await setUp(context, page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/hub-admin/email/templates/new');
  const blocks = page.locator('[data-rfd-draggable-id]'); // a new email has a text and a button
  await expect(blocks).toHaveCount(2);
  const [first, second] = await blocks.evaluateAll((els) => els.map((el) => el.dataset.rfdDraggableId));

  await blocks.first().hover();
  const grip = await blocks.first().locator('[data-rfd-drag-handle-draggable-id]').boundingBox();
  const next = await blocks.last().boundingBox();
  await page.mouse.move(grip.x + 6, grip.y + 6);
  await page.mouse.down();
  await page.mouse.move(grip.x + 6, next.y + next.height - 6, { steps: 12 });
  await expect.poll(async () => (await blocks.last().boundingBox()).y).toBeLessThan(next.y); // it has made room
  await page.mouse.up();
  await expect.poll(() => blocks.evaluateAll((els) => els.map((el) => `${el.dataset.rfdDraggableId} ${el.style.position}`))).toEqual([`${second} `, `${first} `]);
  expect([state.leaked, state.errors]).toEqual([[], []]);
});
