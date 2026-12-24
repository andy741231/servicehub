// The church members' own sign-in, asked when their directory opens. How often and
// for how long: store/authStore.test.js, it is the same question.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AxiosError } from 'axios';
import api from '../../../utils/api';
import useDirectoryStore from './directoryStore';

vi.mock('../../../store/themeStore', () => ({ default: { getState: () => ({}) } }));

const LEE = { account: { id: 'a' }, member: { id: 'm', firstName: 'Lee', lastName: 'Park' } };
let answers;
const says = (status, data = '') => (config) => {
  const response = { status, data, headers: {}, config };
  if (status < 400) return response;
  throw new AxiosError(`Request failed with status code ${status}`, 'ERR', config, {}, response);
};
const { checkSession, setSession } = useDirectoryStore.getState();
const now = () => { const { session, unreachable } = useDirectoryStore.getState(); return { session, unreachable }; };
const seconds = (n) => vi.advanceTimersByTimeAsync(n * 1000);

beforeEach(() => {
  vi.useFakeTimers();
  api.defaults.adapter = async (config) => (answers.length > 1 ? answers.shift() : answers[0])(config);
  useDirectoryStore.setState({ session: undefined, unreachable: false });
});
afterEach(() => vi.useRealTimers());

it.each([
  ['no sign-in', says(401, { error: 'Access denied. No token provided.' })],
  ['one that has ended', says(401, { error: 'Your directory session has ended. Please sign in again.' })],
  ['one for the Hub only', says(403, { error: 'Requires a directory sign-in' })],
])('the server says that nobody is signed in: %s', async (_, no) => {
  answers = [no];
  await checkSession();
  expect(now()).toEqual({ session: null, unreachable: false });
});

it.each([
  ['no connection', (config) => { throw new AxiosError('Network Error', 'ERR_NETWORK', config); }],
  ['an empty 500', says(500)],
  ['503', says(503, '<!DOCTYPE html>')],
  ['some page instead of an answer', says(200, '<!DOCTYPE html>')],
])('the server is away for a moment (%s): not signed out, and asked again', async (_, away) => {
  answers = [away, says(200, LEE)];
  const done = checkSession();
  await seconds(0.5);
  expect(now()).toEqual({ session: undefined, unreachable: false });
  await seconds(0.5);
  await done;
  expect(now()).toEqual({ session: LEE, unreachable: false });
});

it('it stays away: it can’t be reached, and "Try again" asks from the start', async () => {
  answers = [says(500)];
  checkSession();
  await seconds(31);
  expect(now()).toEqual({ session: undefined, unreachable: true });
  answers = [says(200, LEE)];
  const again = checkSession();
  expect(now()).toEqual({ session: undefined, unreachable: false });
  await again;
  expect(now()).toEqual({ session: LEE, unreachable: false });
});

it('someone who signs in while it is still being asked stays signed in', async () => {
  answers = [says(500), says(401, { error: 'Access denied. No token provided.' })];
  const done = checkSession();
  setSession(LEE);
  await seconds(1);
  await done;
  expect(now()).toEqual({ session: LEE, unreachable: false });
});
