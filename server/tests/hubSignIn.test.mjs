/**
 * Tries to get into the Hub the way an outsider would: with a church member's
 * sign-in, with a copy of the user table, by guessing, and with an account that
 * was switched off. Runs the real routes on a stand-in database.
 */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import bcrypt from 'bcrypt';
import cookieParser from 'cookie-parser';
import express from 'express';
import jwt from 'jsonwebtoken';

process.env.JWT_SECRET = 'secret-for-this-test';
process.env.JWT_REFRESH_SECRET = 'refresh-secret-for-this-test';

const PASSWORD = 'right-password';
const user = (id, extra = {}) => ({
  id, username: id, name: id, email: `${id}@x.test`, isActive: true, refreshToken: null, preferences: null,
  password: bcrypt.hashSync(PASSWORD, 4), roles: [], permissions: [], ...extra,
});
const users = [user('owner'), user('editor'), user('guest'), user('leaver'), user('forgetful'), user('old', { password: 'kept-as-plain-text' })];
const userRoles = [{ userId: 'owner', role: { name: 'super_admin' } }];
const appPermissions = [{ userId: 'editor', appId: 'web', canAccess: true }];

// Like Prisma: a filter that is undefined is no filter, so it returns every row.
const rows = (table, where = {}) => table.filter((row) => Object.entries(where).every(([key, value]) => value === undefined || row[key] === value));
const one = (table, where = {}) => {
  if (!Object.values(where).some((value) => value !== undefined)) throw new Error('findUnique needs a value');
  return rows(table, where)[0] ?? null;
};
globalThis.hubTestDb = {
  user: {
    findUnique: async ({ where }) => one(users, where),
    findFirst: async ({ where }) => rows(users, where)[0] ?? null,
    findMany: async () => users,
    update: async ({ where, data }) => Object.assign(one(users, where), data),
    updateMany: async ({ where, data }) => ({ count: rows(users, where).map((row) => Object.assign(row, data)).length }),
  },
  userRole: { findMany: async ({ where }) => rows(userRoles, where) },
  appPermission: {
    findUnique: async ({ where }) => one(appPermissions, where.userId_appId),
    findMany: async ({ where }) => rows(appPermissions, where),
  },
  webPage: { findMany: async () => [] },
};
const hooks = registerHooks({
  resolve: (specifier, context, next) => (/(^|\/)db\/client\.js$/.test(specifier)
    ? { url: 'data:text/javascript,export default globalThis.hubTestDb', shortCircuit: true }
    : next(specifier, context)),
});
const { default: routes } = await import('../src/routes/index.js');
const { userHasRole } = await import('../src/middleware/permissions.js');
hooks.deregister();

let server;
let base;
before(async () => {
  const app = express();
  app.set('trust proxy', 1); // as in src/index.js
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api', routes);
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

const send = async (method, path, { cookie, body, from = '198.51.100.1' } = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: { 'x-forwarded-for': from, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => null), cookies: res.headers.getSetCookie() };
};
const pass = (claims) => `token=${jwt.sign(claims, process.env.JWT_SECRET)}`;
const signIn = (username, password, from) => send('POST', '/auth/login', { body: { username, password }, from });
const refreshCookie = (res) => res.cookies.find((c) => c.startsWith('refreshToken=')).split(';')[0];

const HUB_ADDRESSES = [
  ['GET', '/web/pages'], ['GET', '/web/admin/home'], ['PUT', '/web/page/home'], ['POST', '/web/home/publish'],
  ['PUT', '/web/styles'], ['GET', '/web/assets'], ['GET', '/users'], ['POST', '/users'], ['GET', '/auth/me'], ['PUT', '/auth/profile'],
];

test("a church member's directory sign-in opens nothing in the Hub", async () => {
  const cookie = pass({ kind: 'directory', accountId: 'a1', memberId: 'm1', sv: 1 });
  for (const [method, path] of HUB_ADDRESSES) {
    const res = await send(method, path, { cookie, body: method === 'GET' ? undefined : {} });
    assert.equal(res.status, 401, `${method} ${path}`);
  }
});

test('a sign-in that names no Hub user opens nothing, whatever else it says', async () => {
  for (const claims of [{}, { id: '' }, { id: null }, { id: 7 }, { id: { not: 'x' } }, { kind: 'directory', id: 'owner' }]) {
    assert.equal((await send('GET', '/web/pages', { cookie: pass(claims) })).status, 401, JSON.stringify(claims));
  }
  for (const id of [undefined, null, '']) assert.equal(await userHasRole(id, 'admin'), false);
});

test('Hub users still get exactly what they had', async () => {
  const status = async (id, path) => (await send('GET', path, { cookie: pass({ id }) })).status;
  assert.equal(await status('owner', '/web/pages'), 200);
  assert.equal(await status('owner', '/users'), 200);
  assert.equal(await status('editor', '/web/pages'), 200);
  assert.equal(await status('editor', '/users'), 403);
  assert.equal(await status('guest', '/web/pages'), 403);
  assert.equal(await status('guest', '/auth/me'), 200);
  assert.equal((await send('GET', '/web/pages')).status, 401);
});

test('only the password signs you in, never what is stored about it', async () => {
  const stored = (id) => users.find((u) => u.id === id).password;
  assert.equal((await signIn('owner', PASSWORD)).status, 200);
  assert.equal((await signIn('owner', stored('owner'))).status, 401);
  assert.equal((await signIn('old', stored('old'))).status, 401);
  assert.equal((await signIn('nobody', PASSWORD)).status, 401);
  for (const body of [{}, { username: 'owner' }, { username: 'owner', password: { a: 1 } }, { username: { a: 1 }, password: PASSWORD }]) {
    const res = await send('POST', '/auth/login', { body });
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.deepEqual(Object.keys(res.body), ['error']);
  }
});

test('guessing stops after 10 wrong passwords, also when every try comes over a new connection', async () => {
  const tries = [];
  for (let i = 0; i < 12; i += 1) tries.push((await signIn('Owner ', `guess-${i}`, `203.0.113.5:${50000 + i}`)).status);
  assert.deepEqual(tries, [...Array(10).fill(401), 429, 429]);
  const blocked = await signIn('owner', PASSWORD, '203.0.113.5:61000');
  assert.equal(blocked.status, 429);
  assert.match(blocked.body.error, /15 minutes/);
  // Nobody else is locked out.
  assert.equal((await signIn('editor', PASSWORD, '203.0.113.5:61001')).status, 200);
  assert.equal((await signIn('owner', PASSWORD, '203.0.113.6:50000')).status, 200);
  assert.equal((await signIn('owner', PASSWORD, '[2001:db8::1]:443')).status, 200);
});

test('many guesses sent at the same moment are stopped too', async () => {
  const all = await Promise.all(Array.from({ length: 40 }, (_, i) => signIn('owner', `burst-${i}`, '203.0.113.20')));
  assert.equal(all.filter((res) => res.status === 401).length, 10);
  assert.equal(all.filter((res) => res.status === 429).length, 30);
});

test('trying one password on many usernames is stopped', async () => {
  let refused = 0;
  for (let i = 0; i < 60; i += 1) if ((await signIn(`name-${i}`, 'Spring2026', '203.0.113.30')).status === 429) refused += 1;
  assert.equal(refused, 10);
});

test('signing in with the right password never counts', async () => {
  for (let i = 0; i < 30; i += 1) assert.equal((await signIn('editor', PASSWORD, '203.0.113.40')).status, 200);
  for (let round = 0; round < 3; round += 1) {
    for (let i = 0; i < 9; i += 1) assert.equal((await signIn('editor', 'typo', '203.0.113.41')).status, 401);
    assert.equal((await signIn('editor', PASSWORD, '203.0.113.41')).status, 200);
  }
});

test('a session ends when the account is switched off or an admin resets the password', async () => {
  const owner = pass({ id: 'owner' });
  for (const [id, change] of [['leaver', { isActive: false }], ['forgetful', { password: 'brand-new-password' }]]) {
    const cookie = refreshCookie(await signIn(id, PASSWORD, '203.0.113.50'));
    const kept = await send('POST', '/auth/refresh', { cookie });
    assert.equal(kept.status, 200);
    assert.equal(JSON.stringify(kept.body).includes(refreshCookie(kept).split('=')[1]), false, 'the page itself never gets to see it');
    assert.equal((await send('PUT', `/users/${id}`, { cookie: owner, body: change })).status, 200);
    assert.equal((await send('POST', '/auth/refresh', { cookie: refreshCookie(kept) })).status, 403);
  }
  assert.equal((await signIn('leaver', PASSWORD, '203.0.113.51')).status, 403);
  assert.equal((await signIn('forgetful', 'brand-new-password', '203.0.113.51')).status, 200);
});

test('switching an account off ends its session even where nothing else was cleared', async () => {
  const cookie = refreshCookie(await signIn('guest', PASSWORD, '203.0.113.60'));
  users.find((u) => u.id === 'guest').isActive = false;
  assert.equal((await send('POST', '/auth/refresh', { cookie })).status, 403);
  users.find((u) => u.id === 'guest').isActive = true;
});

test('admins who reset their own password stay signed in', async () => {
  const signedIn = await signIn('owner', PASSWORD, '203.0.113.70');
  assert.equal((await send('PUT', '/users/owner', { cookie: pass({ id: 'owner' }), body: { password: 'another-password' } })).status, 200);
  assert.equal((await send('POST', '/auth/refresh', { cookie: refreshCookie(signedIn) })).status, 200);
});
