import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// ── Stand-ins for the email service and the database: nothing real is used ──
process.env.AZURE_COMMUNICATION_CONNECTION_STRING = 'fake';
process.env.AZURE_COMMUNICATION_SENDER_EMAIL = 'from@example.com';
const mail = (globalThis.fakeMail = { sent: [], send: null });

const matches = (row, where = {}) => Object.entries(where).every(([key, want]) => {
  if (key === 'OR') return want.some((option) => matches(row, option));
  if (key === 'logs') return !db.logs.some((log) => log.campaignId === row.id && matches(log, want.none));
  const value = row[key] ?? null;
  if (want === null || typeof want !== 'object') return value === want;
  if ('notIn' in want) return !want.notIn.includes(value);
  return value !== null && (!want.lt || value < want.lt) && (!want.lte || value <= want.lte) && (!want.gte || value >= want.gte);
});
const db = (globalThis.fakeDb = {
  campaigns: [], people: [], logs: [], figures: [],
  emailCampaign: {
    findFirst: async ({ where }) => { const row = db.campaigns.find((c) => matches(c, where)); return row ? { ...row } : null; },
    findUnique: async ({ where }) => ({ ...db.campaigns.find((c) => c.id === where.id) }),
    findMany: async ({ where }) => db.campaigns.filter((c) => matches(c, where)).map((c) => ({ ...c })),
    create: async ({ data }) => { const row = { id: `c${db.campaigns.length + 1}`, deletedAt: null, ...data }; db.campaigns.push(row); return { ...row }; },
    update: async ({ where, data }) => Object.assign(db.campaigns.find((c) => c.id === where.id), data),
    updateMany: async ({ where, data }) => {
      const rows = db.campaigns.filter((c) => matches(c, where));
      rows.forEach((row) => Object.assign(row, data, { updatedAt: new Date() }));
      return { count: rows.length };
    },
  },
  recipient: { findMany: async ({ where }) => db.people.filter((p) => matches(p, where)) },
  emailLog: {
    findMany: async ({ where }) => db.logs.filter((l) => matches(l, where)),
    create: async ({ data }) => { db.logs.push({ sentAt: new Date(), ...data }); },
  },
  campaignMetrics: { upsert: async (args) => { db.figures.push(args.create); }, create: async () => {} },
});
const fakes = {
  '/db/client.js': 'export default globalThis.fakeDb;',
  '@azure/communication-email': `export class EmailClient {
    async beginSend(message) { await globalThis.fakeMail.send?.(message); globalThis.fakeMail.sent.push(message); }
  }`,
};
const hooks = registerHooks({
  resolve: (specifier, context, next) => {
    const fake = Object.keys(fakes).find((name) => specifier.endsWith(name));
    return fake ? { url: `data:text/javascript,${encodeURIComponent(fakes[fake])}`, shortCircuit: true } : next(specifier, context);
  },
});
const { createCampaign, updateCampaign, sendCampaign } = await import('../src/controllers/email.js');
const { sendDueCampaigns, startScheduledCampaigns } = await import('../src/jobs/scheduledCampaigns.js');
hooks.deregister();

const NOW = new Date('2026-12-24T15:00:00Z');
const minutes = (n) => new Date(NOW.getTime() + n * 60_000);
const campaign = (more) => {
  const row = { id: 'c1', name: 'News', subject: 'Hello', bodyHtml: '<p>Hi {{firstName}}</p>', mailingListId: 'news', status: 'draft', scheduledAt: null, sentAt: null, deletedAt: null, updatedAt: NOW, ...more };
  db.campaigns.push(row);
  return row;
};
const call = async (handler, body, id = 'c1') => {
  const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(data) { this.body = data; return this; } };
  await handler({ params: { id }, body }, res);
  return res;
};
const sentTo = () => mail.sent.map((message) => message.recipients.to[0].address);
const quiet = (t) => { t.mock.method(console, 'error', () => {}); t.mock.method(console, 'log', () => {}); };

beforeEach(() => {
  Object.assign(db, { campaigns: [], logs: [], figures: [], people: [
    { email: 'ann@example.com', firstName: 'Ann', status: 'active', mailingListId: 'news' },
    { email: 'bob@example.com', firstName: 'Bob', status: 'active', mailingListId: 'news' },
    { email: 'gone@example.com', status: 'unsubscribed', mailingListId: 'news' },
    { email: 'other@example.com', status: 'active', mailingListId: 'other' },
  ] });
  Object.assign(mail, { sent: [], send: null });
  process.env.EMAIL_SCHEDULE_ENABLED = 'true';
});

test('a scheduled campaign goes out when its time has come, once', async (t) => {
  quiet(t);
  const due = campaign({ status: 'scheduled', scheduledAt: minutes(-1) });
  const later = campaign({ id: 'c2', status: 'scheduled', scheduledAt: minutes(1) });
  const deleted = campaign({ id: 'c3', status: 'scheduled', scheduledAt: minutes(-1), deletedAt: NOW });
  const draft = campaign({ id: 'c4' });
  await sendDueCampaigns(NOW);
  await sendDueCampaigns(NOW);
  assert.deepEqual(sentTo(), ['ann@example.com', 'bob@example.com']);
  assert.equal(mail.sent[0].content.html, '<p>Hi Ann</p>');
  assert.deepEqual([due, later, deleted, draft].map((c) => c.status), ['sent', 'scheduled', 'scheduled', 'draft']);
  assert.ok(due.sentAt);
  assert.deepEqual(db.figures, [{ campaignId: 'c1', sent: 2, bounced: 0 }]);
});

test('placeholders are filled in for each person, in the text and the subject', async (t) => {
  quiet(t);
  db.people = [
    { email: 'ann@example.com', firstName: 'Ann', lastName: 'Lee', status: 'active', mailingListId: 'news' },
    { email: 'bob@example.com', firstName: 'Bob', lastName: null, status: 'active', mailingListId: 'news' },
    { email: 'who@example.com', firstName: null, lastName: null, status: 'active', mailingListId: 'news' },
    { email: 'odd@example.com', firstName: '$& <b>Al', lastName: "O'Neil\n& Co", status: 'active', mailingListId: 'news' },
  ];
  campaign({ subject: 'Hello {{name}}!', bodyHtml: '<p>{{name}}|{{ Name }}|{{firstName}}|{{lastName}}|{{email}}|{{other}}</p>' });
  assert.equal((await call(sendCampaign)).statusCode, 200);
  assert.deepEqual(mail.sent.map(({ content }) => [content.subject, content.html]), [
    ['Hello Ann Lee!', '<p>Ann Lee|Ann Lee|Ann|Lee|ann@example.com|{{other}}</p>'],
    ['Hello Bob!', '<p>Bob|Bob|Bob||bob@example.com|{{other}}</p>'],
    ['Hello !', '<p>||||who@example.com|{{other}}</p>'],
    ["Hello $& <b>Al O'Neil & Co!", "<p>$&#38; &#60;b&#62;Al O&#39;Neil\n&#38; Co|$&#38; &#60;b&#62;Al O&#39;Neil\n&#38; Co|$&#38; &#60;b&#62;Al|O&#39;Neil\n&#38; Co|odd@example.com|{{other}}</p>"],
  ]);
});

test('the server looks once a minute, and only where it is switched on', async (t) => {
  quiet(t);
  t.mock.timers.enable({ apis: ['setInterval'] });
  const minute = async () => { t.mock.timers.tick(60_000); await new Promise((resolve) => setTimeout(resolve, 20)); };
  campaign({ status: 'scheduled', scheduledAt: new Date(Date.now() - 1000) });
  for (const off of [undefined, 'false', '']) {
    delete process.env.EMAIL_SCHEDULE_ENABLED;
    if (off !== undefined) process.env.EMAIL_SCHEDULE_ENABLED = off;
    startScheduledCampaigns();
    await minute();
  }
  assert.deepEqual(sentTo(), []);
  process.env.EMAIL_SCHEDULE_ENABLED = 'true';
  startScheduledCampaigns();
  assert.deepEqual(sentTo(), []);
  await minute();
  await minute();
  assert.deepEqual(sentTo(), ['ann@example.com', 'bob@example.com']);
});

test('two senders at the same moment send it once', async (t) => {
  quiet(t);
  campaign({ status: 'scheduled', scheduledAt: minutes(-1) });
  await Promise.all([sendDueCampaigns(NOW), sendDueCampaigns(NOW), call(sendCampaign), call(sendCampaign)]);
  assert.deepEqual(sentTo(), ['ann@example.com', 'bob@example.com']);
});

test('more than a day late, without a time, a list or people: paused, not sent', async (t) => {
  quiet(t);
  campaign({ status: 'scheduled', scheduledAt: minutes(-24 * 60 - 1) });
  campaign({ id: 'c2', status: 'scheduled' });
  campaign({ id: 'c3', status: 'scheduled', scheduledAt: minutes(-1), mailingListId: null });
  campaign({ id: 'c4', status: 'scheduled', scheduledAt: minutes(-1), mailingListId: 'empty' });
  await sendDueCampaigns(NOW);
  assert.deepEqual(db.campaigns.map((c) => c.status), ['paused', 'paused', 'paused', 'paused']);
  assert.deepEqual(sentTo(), []);
});

test('after an interruption, Send Now goes on with those who have not had it', async (t) => {
  quiet(t);
  const row = campaign({ status: 'sending', updatedAt: new Date(Date.now() - 3600_000) });
  db.logs.push({ campaignId: 'c1', recipient: 'Ann@example.com', status: 'sent', sentAt: new Date(Date.now() - 60_000) });
  assert.equal((await call(sendCampaign)).statusCode, 409); // the last one went out a minute ago: still busy
  db.logs[0].sentAt = new Date(Date.now() - 3600_000);
  assert.equal((await call(sendCampaign)).statusCode, 200);
  assert.deepEqual(sentTo(), ['bob@example.com']);
  assert.equal(row.status, 'sent');
});

test('it stops when it can no longer note who has had it', async (t) => {
  quiet(t);
  const row = campaign({});
  t.mock.method(db.emailLog, 'create', async () => { throw new Error('database gone'); });
  assert.equal((await call(sendCampaign)).statusCode, 500);
  assert.deepEqual([sentTo(), row.status], [['ann@example.com'], 'paused']);
});

test('some failures do not stop the rest; all failing is reported', async (t) => {
  quiet(t);
  const row = campaign({});
  mail.send = (message) => { if (message.recipients.to[0].address.startsWith('ann')) throw new Error('no such address'); };
  const res = await call(sendCampaign);
  assert.deepEqual([res.statusCode, res.body.sendResult.sent, res.body.sendResult.bounced, row.status], [200, 1, 1, 'sent']);

  const second = campaign({ id: 'c2' });
  mail.send = () => { throw new Error('email account not set up'); };
  const failed = await call(sendCampaign, {}, 'c2');
  assert.equal(failed.statusCode, 502);
  assert.match(failed.body.error, /email account not set up/);
  assert.equal(second.status, 'draft');
});

test('a sent campaign can not be sent or changed again, not even from a page left open', async (t) => {
  quiet(t);
  const row = campaign({ status: 'sent', scheduledAt: minutes(-5) });
  assert.equal((await call(sendCampaign)).statusCode, 409);
  const res = await call(updateCampaign, { name: 'Old page', scheduledAt: minutes(-5).toISOString() });
  assert.match(res.body.error, /already sent/);
  assert.deepEqual([res.statusCode, row.name, row.status], [409, 'News', 'sent']);
  await sendDueCampaigns(NOW);
  assert.deepEqual(sentTo(), []);
});

test('saving: a time makes it scheduled, no time a draft, and paused stays paused', async () => {
  const row = campaign({ status: 'paused' });
  await call(updateCampaign, { name: 'A' });
  assert.equal(row.status, 'paused');
  await call(updateCampaign, { name: 'A', scheduledAt: minutes(60).toISOString() });
  assert.deepEqual([row.status, row.scheduledAt], ['scheduled', minutes(60)]);
  await call(updateCampaign, { name: 'B', scheduledAt: null });
  assert.deepEqual([row.name, row.status, row.scheduledAt], ['B', 'draft', null]);
  assert.equal((await call(updateCampaign, { name: 'C' }, 'nope')).statusCode, 404);
});

test('where scheduled sending is off, scheduling is refused, but other changes are not', async () => {
  delete process.env.EMAIL_SCHEDULE_ENABLED;
  const time = minutes(60).toISOString();
  const res = await call(createCampaign, { name: 'A', subject: 'A', bodyHtml: 'A', scheduledAt: time });
  assert.equal(res.statusCode, 409);
  assert.match(res.body.error, /turned off on this server/);
  assert.equal(db.campaigns.length, 0);
  const row = campaign({ status: 'scheduled', scheduledAt: minutes(60) });
  assert.equal((await call(updateCampaign, { name: 'New name', scheduledAt: time })).statusCode, 200);
  assert.equal((await call(updateCampaign, { name: 'X', scheduledAt: minutes(90).toISOString() })).statusCode, 409);
  assert.deepEqual([row.name, row.status], ['New name', 'scheduled']);
});
