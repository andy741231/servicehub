import api, { saysNobody } from './api';

const PATIENCE = 30000; // how long the server is asked again, in all
const ONE_TRY = 10000; // a try that gets no answer is given up, so the next can get through

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

async function ask(path, who) {
  const until = Date.now() + PATIENCE;
  for (let pause = 1000; ; pause += 1000) {
    try {
      const { data } = await api.get(path, { timeout: ONE_TRY });
      if (data?.[who]) return data;
    } catch (error) {
      if (saysNobody(error.response)) return null;
    }
    const left = until - Date.now();
    if (left <= 0) return undefined;
    await wait(Math.min(pause, left));
  }
}

const asking = {}; // by path, so that two who want to know at the same time ask once

/**
 * Asks the server who is signed in: its answer, which has `who` in it, or `null`
 * when it says nobody is. No answer, or a fault of the server's own (it restarts, an
 * update goes live), says nothing about the person. It is asked again then, each
 * time after a second more, and only after half a minute this is `undefined`: it
 * can't be reached.
 */
export default function whoIsSignedIn(path, who) {
  asking[path] ??= ask(path, who).finally(() => { delete asking[path]; });
  return asking[path];
}
