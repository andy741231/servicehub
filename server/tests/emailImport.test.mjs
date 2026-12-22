import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Stands in for the database: one list with people already on it.
globalThis.emailImportDb = {
  recipients: [],
  recipient: {
    findMany: async ({ where }) => globalThis.emailImportDb.recipients.filter((r) => r.mailingListId === where.mailingListId),
    createMany: async (args) => {
      assert.deepEqual(Object.keys(args), ['data'], 'SQL Server accepts nothing else here');
      globalThis.emailImportDb.recipients.push(...args.data);
      return { count: args.data.length };
    },
  },
};
const client = `data:text/javascript,${encodeURIComponent('export default globalThis.emailImportDb;')}`;
const hooks = registerHooks({
  resolve: (specifier, context, next) => (specifier.endsWith('/db/client.js') ? { url: client, shortCircuit: true } : next(specifier, context)),
});
const { importRecipients } = await import('../src/controllers/email.js');
hooks.deregister();

const send = async (recipients) => {
  const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  await importRecipients({ params: { listId: 'news' }, body: { recipients } }, res);
  return res;
};

test('import adds new people and leaves out who is on the list already', async () => {
  const db = globalThis.emailImportDb;
  db.recipients = [{ email: 'Gone@example.com', status: 'unsubscribed', mailingListId: 'news' }, { email: 'b@example.com', mailingListId: 'other' }];
  const res = await send([
    { email: ' a@example.com ', firstName: 'Ann', lastName: '' },
    { email: 'A@example.com' }, // twice in the file
    { email: 'gone@example.com' }, // unsubscribed before
    { email: 'b@example.com', surprise: 'column' }, // on another list only
    { email: '' }, {}, null,
  ]);
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.count, 2);
  assert.deepEqual(db.recipients.slice(2), [
    { email: 'a@example.com', firstName: 'Ann', lastName: null, customFields: null, mailingListId: 'news' },
    { email: 'b@example.com', firstName: null, lastName: null, customFields: null, mailingListId: 'news' },
  ]);
  assert.equal(db.recipients[0].status, 'unsubscribed');
  assert.equal((await send([{ email: 'a@example.com' }])).body.count, 0);
});

test('import refuses a request without contacts', async () => {
  assert.equal((await send(undefined)).statusCode, 400);
});
