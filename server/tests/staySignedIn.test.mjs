/**
 * What must not cost anyone their sign-in: the database is away for a moment, two
 * tabs renew at the same time, an answer gets lost on the way. And what still ends
 * it. Runs the real routes on a stand-in database.
 */
import test, { after, before, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import bcrypt from 'bcrypt';
import cookieParser from 'cookie-parser';
import express from 'express';
import jwt from 'jsonwebtoken';

process.env.JWT_SECRET = 'secret-for-this-test';
process.env.JWT_REFRESH_SECRET = 'refresh-secret-for-this-test';

const PASSWORD = 'right-password';
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const ann = { id: 'ann', username: 'ann', name: 'Ann', email: 'ann@x.test', isActive: true, refreshToken: null, preferences: null, password: bcrypt.hashSync(PASSWORD, 4) };
const lee = { id: 'a1', memberId: 'm1', email: 'lee@x.test', sessionVersion: 1, disabledAt: null, member: { id: 'm1', firstName: 'Lee', lastName: 'Park', district: 'Central', role: 'saint', status: 'active' } };

let away; // the database can't be reached
let answerIsHere; // how long the way back from the database takes
const does = (work) => async (args) => {
  if (away) throw new Error("Can't reach database server");
  const answer = work(args);
  await answerIsHere();
  return answer;
};
const isAnn = (where) => Object.entries(where).every(([key, value]) => ann[key] === value);
const write = (data) => { mock.timers.tick(1000); Object.assign(ann, data); }; // takes a second
globalThis.stayTestDb = {
  user: {
    findUnique: does(({ where }) => (isAnn(where) ? { ...ann } : null)),
    update: does(({ data }) => { write(data); return { ...ann }; }),
    updateMany: does(({ where, data }) => { if (!isAnn(where)) return { count: 0 }; write(data); return { count: 1 }; }),
  },
  userRole: { findMany: does(() => []) },
  appPermission: { findMany: does(() => []) },
  directoryAccount: { findUnique: does(() => lee) },
};
const hooks = registerHooks({
  resolve: (specifier, context, next) => (/(^|\/)db\/client\.js$/.test(specifier)
    ? { url: 'data:text/javascript,export default globalThis.stayTestDb', shortCircuit: true }
    : next(specifier, context)),
});
const { default: routes } = await import('../src/routes/index.js');
hooks.deregister();

let server;
let base;
before(async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api', routes);
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => { server.close(); mock.timers.reset(); });
beforeEach(() => { away = false; answerIsHere = async () => {}; });

const send = async (method, path, cookie = '', body = undefined) => {
  const res = await fetch(base + path, {
    method,
    headers: { cookie, 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(3000),
  });
  return { status: res.status, body: await res.json().catch(() => null), cookies: res.headers.getSetCookie() };
};
const cookieOf = (res, name = 'refreshToken') => res.cookies.find((c) => c.startsWith(`${name}=`))?.split(';')[0];
const signIn = async (rememberMe = false) => cookieOf(await send('POST', '/auth/login', '', { username: 'ann', password: PASSWORD, rememberMe }));
const renew = (cookie) => send('POST', '/auth/refresh', cookie);
const later = (ms) => mock.timers.tick(ms);

test('the database is away when a church member opens the directory: they are told, and the server goes on', async () => {
  const cookie = `directoryToken=${jwt.sign({ kind: 'directory', accountId: lee.id, memberId: lee.memberId, sv: 1 }, process.env.JWT_SECRET)}`;
  away = true;
  const failed = await send('GET', '/directory/auth/me', cookie);
  assert.equal(failed.status, 500);
  assert.deepEqual(failed.cookies, [], 'the sign-in is left alone');
  away = false;
  assert.equal((await send('GET', '/directory/auth/me', cookie)).body.member.firstName, 'Lee');
});

test('the database is away when a sign-in is renewed: that is no word against the sign-in', async () => {
  const cookie = await signIn();
  away = true;
  const failed = await renew(cookie);
  assert.equal(failed.status, 500);
  assert.deepEqual(failed.cookies, []);
  away = false;
  assert.equal((await renew(cookie)).status, 200);
});

test('two tabs renew at the same moment: both stay signed in', async () => {
  const cookie = await signIn();
  const waiting = [];
  answerIsHere = () => new Promise((go) => { // the database hears from both before either gets its answer
    waiting.push(go);
    if (waiting.length >= 2) waiting.forEach((one) => one());
  });
  const both = await Promise.all([renew(cookie), renew(cookie)]);
  assert.deepEqual(both.map((res) => res.status), [200, 200]);
  assert.equal(cookieOf(both[0]), cookieOf(both[1]), 'whichever answer the browser gets last');
  for (const res of both) assert.equal((await send('GET', '/auth/me', cookieOf(res, 'token'))).body.user.id, 'ann');
  later(HOUR);
  assert.equal((await renew(cookieOf(both[0]))).status, 200);
});

test('the answer to a renewal got lost: asking again works, for a minute', async () => {
  const cookie = await signIn();
  await renew(cookie);
  const again = await renew(cookie);
  assert.equal(again.status, 200);
  later(61 * 1000);
  assert.equal((await renew(cookie)).status, 403, 'the minute is over');
  assert.equal((await renew(cookieOf(again))).status, 200);
});

test('what ends a sign-in still ends it at once', async () => {
  const first = await signIn();
  const second = cookieOf(await renew(first));
  const third = await renew(second);
  assert.equal((await renew(first)).status, 403, 'only the one just before still counts');

  await send('POST', '/auth/logout', cookieOf(third, 'token'));
  for (const cookie of [second, cookieOf(third)]) assert.equal((await renew(cookie)).status, 403, 'signed out');

  const here = await signIn();
  await signIn();
  assert.equal((await renew(here)).status, 403, 'signed in somewhere else');

  assert.equal((await renew('')).status, 401);
  assert.equal((await renew('refreshToken=made-up')).status, 403);
});

test('"remember me" lasts 7 days from the last visit, any other sign-in one day', async () => {
  const lasts = (res) => Number(res.cookies.find((c) => c.startsWith('refreshToken=')).match(/Max-Age=(\d+)/)[1]) * 1000;
  let cookie = await signIn(true);
  for (let visit = 0; visit < 3; visit += 1) {
    later(6 * DAY);
    const res = await renew(cookie);
    assert.equal(res.status, 200);
    assert.equal(lasts(res), 7 * DAY);
    cookie = cookieOf(res);
  }
  later(7 * DAY);
  assert.equal((await renew(cookie)).status, 403);

  cookie = await signIn();
  later(23 * HOUR);
  const res = await renew(cookie);
  assert.equal(lasts(res), DAY);
  later(DAY);
  assert.equal((await renew(cookieOf(res))).status, 403);
});
