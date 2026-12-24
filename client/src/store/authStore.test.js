// Who is signed in, asked when the admin opens: what each kind of answer does, and
// what no answer does. And renewing a sign-in, which is good for 15 minutes at a
// time. The server is made up, below the real api.js.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import axios, { AxiosError } from 'axios';
import api from '../utils/api';
import useAuthStore from './authStore';

const theme = vi.hoisted(() => ({ applyUserTheme: vi.fn() }));
vi.mock('./themeStore', () => ({ default: { getState: () => theme } }));

const ANN = { id: 'u', name: 'Ann', preferences: { theme: 'dark' } };
const PAGE = '<!DOCTYPE html><title>Not now</title>';

// ── A made-up server: gives the answers in `answers`, the last one for ever ──
let answers;
let renewals; // the answers when a sign-in is to be renewed
let asked; // seconds from the start
let renewed; // the same
let start;
const says = (status, data = '') => (config) => {
  const response = { status, data, headers: {}, config };
  if (status < 400) return response;
  throw new AxiosError(`Request failed with status code ${status}`, 'ERR', config, {}, response);
};
const noConnection = (config) => { throw new AxiosError('Network Error', 'ERR_NETWORK', config); };
const silence = (config) => new Promise((_, reject) => {
  if (config.timeout) setTimeout(() => reject(new AxiosError('timeout', 'ECONNABORTED', config)), config.timeout);
});
const user = says(200, { user: ANN });
const ranOut = says(401, { error: 'Access denied. No token provided.' }); // the browser has dropped it
const signedIn = says(200, { message: 'Signed in' });
const refused = says(403, { error: 'Invalid refresh token' });
const AWAY = [
  ['no connection', noConnection],
  ['no answer', silence],
  ['an empty 500, from the client server while the API restarts', says(500)],
  ['a fault of its own, without its database', says(500, { error: 'Server error' })],
  ['502', says(502, PAGE)],
  ['503', says(503, PAGE)],
  ['504', says(504, PAGE)],
  ['a page of the host’s, for a stopped site', says(403, PAGE)],
  ['a page of the host’s, for a site not in place yet', says(404, PAGE)],
];

const { checkAuth } = useAuthStore.getState();
const now = () => { const { isLoading, unreachable, isAuthenticated, showLoggedOutMessage } = useAuthStore.getState(); return { isLoading, unreachable, isAuthenticated, showLoggedOutMessage }; };
const LOADING = { isLoading: true, unreachable: false, isAuthenticated: false, showLoggedOutMessage: false };
const SIGNED_IN = { isLoading: false, unreachable: false, isAuthenticated: true, showLoggedOutMessage: false };
const SIGNED_OUT = { isLoading: false, unreachable: false, isAuthenticated: false, showLoggedOutMessage: true };
const kept = () => localStorage.getItem('auth-storage');
const seconds = (n) => vi.advanceTimersByTimeAsync(n * 1000);

beforeEach(() => {
  vi.useFakeTimers();
  start = Date.now();
  asked = [];
  renewed = [];
  renewals = [says(401, { error: 'Refresh token required' })];
  const answer = (list, times, config) => {
    times.push(Math.round((Date.now() - start) / 1000));
    return (list.length > 1 ? list.shift() : list[0])(config);
  };
  api.defaults.adapter = async (config) => answer(answers, asked, config);
  axios.defaults.adapter = async (config) => answer(renewals, renewed, config);
  localStorage.clear();
  theme.applyUserTheme.mockClear();
  // Ann was here before, in this browser.
  useAuthStore.setState({ user: null, isAuthenticated: false, isLoading: true, unreachable: false, wasLoggedIn: true, showLoggedOutMessage: false });
});
afterEach(() => vi.useRealTimers());

it('the user: signed in, with their own theme', async () => {
  answers = [user];
  await checkAuth();
  expect(now()).toEqual(SIGNED_IN);
  expect(useAuthStore.getState().user).toEqual(ANN);
  expect(theme.applyUserTheme).toHaveBeenCalledWith(ANN.preferences);
});

describe('the server says that nobody is signed in: that is so, at once', () => {
  it.each([
    ['no sign-in', says(401, { error: 'Access denied. No token provided.' })],
    ['one that ran out', says(401, { error: 'Token expired.', expired: true })],
    ['one that is not valid', says(400, { error: 'Invalid token.' })],
    ['of someone who is gone', says(404, { error: 'User not found' })],
    ['a 401 without a reason', says(401)],
  ])('%s', async (_, no) => {
    answers = [no];
    await checkAuth();
    expect(now()).toEqual(SIGNED_OUT);
    expect(asked).toEqual([0]);
    expect(JSON.parse(kept()).showLoggedOutMessage).toBe(true);
  });
});

describe('the server is away: that says nothing about the person', () => {
  it.each([...AWAY, ['some page instead of an answer', says(200, PAGE)]])('%s: still loading, and asked again', async (_, away) => {
    answers = [away, away, user];
    const done = checkAuth();
    await seconds(0.5);
    expect(now()).toEqual(LOADING);
    expect(kept()).toBeNull(); // other tabs read it: they would say "logged out"
    await seconds(29);
    await done;
    expect(now()).toEqual(SIGNED_IN);
    expect(asked).toHaveLength(3);
  });

  it('it comes back and says that nobody is signed in: then that is so', async () => {
    answers = [says(503, PAGE), says(401, { error: 'Token expired.', expired: true })];
    const done = checkAuth();
    await seconds(1);
    await done;
    expect(now()).toEqual(SIGNED_OUT);
  });

  it('it stays away: the pauses grow, for half a minute, and then it can’t be reached', async () => {
    answers = [says(500)];
    const done = checkAuth();
    await seconds(29.5);
    expect(now()).toEqual(LOADING);
    await seconds(0.5);
    await done;
    expect(asked).toEqual([0, 1, 3, 6, 10, 15, 21, 28, 30]);
    expect(now()).toEqual({ ...LOADING, unreachable: true });
    expect(kept()).toBeNull();
    await seconds(60);
    expect(asked).toHaveLength(9);

    // "Try again": loading, and from the start.
    answers = [says(500), user];
    const again = checkAuth();
    expect(now()).toEqual(LOADING);
    await seconds(1);
    await again;
    expect(now()).toEqual(SIGNED_IN);
  });

  it('it never answers at all: about as long', async () => {
    answers = [silence];
    checkAuth();
    await seconds(29);
    expect(now()).toEqual(LOADING);
    await seconds(6);
    expect(now()).toEqual({ ...LOADING, unreachable: true });
    expect(asked).toEqual([0, 11, 23]);
  });

  it('two who want to know at the same time ask once', async () => {
    answers = [says(500), user];
    const both = Promise.all([checkAuth(), checkAuth()]);
    await seconds(1);
    await both;
    expect(asked).toEqual([0, 1]);
    expect(now()).toEqual(SIGNED_IN);
  });
});

describe('the 15 minutes were over when the admin opened', () => {
  it('the sign-in is renewed, and the user is signed in', async () => {
    answers = [ranOut, user];
    renewals = [signedIn];
    await checkAuth();
    expect(now()).toEqual(SIGNED_IN);
    expect({ asked, renewed }).toEqual({ asked: [0, 0], renewed: [0] });
  });

  it.each(AWAY)('the server is away when it is to be renewed (%s): still loading, and asked again', async (_, away) => {
    answers = [ranOut, ranOut, user];
    renewals = [away, signedIn];
    const done = checkAuth();
    await seconds(0.5);
    expect(now()).toEqual(LOADING);
    expect(kept()).toBeNull();
    await seconds(10);
    await done;
    expect(now()).toEqual(SIGNED_IN);
    expect(renewed).toHaveLength(2);
  });

  it('the server refuses: signed out, at once', async () => {
    answers = [ranOut];
    renewals = [refused];
    await checkAuth();
    expect(now()).toEqual(SIGNED_OUT);
    expect({ asked, renewed }).toEqual({ asked: [0], renewed: [0] });
  });

  it('someone who signed out here is not signed in again, even if the server never heard of it', async () => {
    useAuthStore.setState({ user: ANN, isAuthenticated: true, isLoading: false });
    answers = [noConnection];
    await useAuthStore.getState().logout();
    answers = [ranOut, user];
    renewals = [signedIn];
    await checkAuth();
    expect(now()).toEqual(SIGNED_OUT);
    expect(renewed).toEqual([]);
  });
});

describe('the 15 minutes are over while a page is open', () => {
  const files = says(200, ['photo.jpg']);
  beforeEach(() => useAuthStore.setState({ user: ANN, isAuthenticated: true, isLoading: false }));

  it('the page gets what it asked for; two requests at the same time renew the sign-in once', async () => {
    answers = [ranOut, ranOut, files];
    renewals = [signedIn];
    const both = await Promise.all([api.get('/web/assets'), api.get('/web/pages')]);
    expect(both.map(({ data }) => data)).toEqual([['photo.jpg'], ['photo.jpg']]);
    expect(renewed).toHaveLength(1);
  });

  it.each(AWAY)('the server is away when it is to be renewed (%s): the request fails, nobody is signed out, and the next one renews it', async (_, away) => {
    answers = [ranOut, ranOut, files];
    renewals = [away, signedIn];
    const failed = api.get('/web/assets').catch((error) => error.response?.status ?? 'no answer');
    await seconds(6);
    expect(await failed).not.toBe(401); // pages take that for "signed out"
    expect(now()).toEqual(SIGNED_IN);
    expect(kept()).toBeNull();
    expect((await api.get('/web/assets')).data).toEqual(['photo.jpg']);
  });

  it('the server refuses: signed out', async () => {
    answers = [ranOut];
    renewals = [refused];
    await api.get('/web/assets').catch(() => {});
    expect(now()).toEqual(SIGNED_OUT);
    expect(JSON.parse(kept()).showLoggedOutMessage).toBe(true);
  });
});

it('a church member’s sign-in is another one: nothing of the Hub’s is renewed for it', async () => {
  answers = [ranOut];
  renewals = [signedIn];
  await api.get('/directory/auth/me').catch(() => {});
  expect(renewed).toEqual([]);
});
