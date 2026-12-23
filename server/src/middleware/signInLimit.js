/**
 * Slows down password guessing on the Hub sign-in. Only wrong passwords count,
 * so people who share one office connection never block each other by signing in.
 * Kept in memory: the site runs as a single process.
 */
const WINDOW_MS = 15 * 60 * 1000;
const PER_USERNAME = 10; // one visitor trying one username
const PER_VISITOR = 50; // one visitor trying any username
const wrongTries = new Map(); // key → times

const recent = (key, now) => (wrongTries.get(key) || []).filter((time) => now - time < WINDOW_MS);

setInterval(() => {
  const now = Date.now();
  for (const key of wrongTries.keys()) {
    const times = recent(key, now);
    if (times.length) wrongTries.set(key, times);
    else wrongTries.delete(key);
  }
}, 5 * 60 * 1000).unref();

/** The visitor's address without a port. Azure can add one, and it changes with
 *  every connection, so each try would look like a new visitor. */
const visitorAddress = (req) => String(req.ip || '')
  .replace(/^(\d+(?:\.\d+){3}):\d+$/, '$1')
  .replace(/^\[([^\]]+)\](?::\d+)?$/, '$1');

export const limitWrongPasswords = (req, res, next) => {
  const now = Date.now();
  const visitor = visitorAddress(req);
  const username = `${visitor} ${String(req.body?.username ?? '').trim().toLowerCase().slice(0, 100)}`;
  if (recent(username, now).length >= PER_USERNAME || recent(visitor, now).length >= PER_VISITOR) {
    return res.status(429).json({ error: 'Too many wrong passwords. Wait 15 minutes, then try again.' });
  }
  // Counted before the password is checked, so many tries at the same moment
  // can't slip through, and taken back unless the password turns out wrong.
  const keys = [username, visitor];
  keys.forEach((key) => wrongTries.set(key, [...recent(key, now), now]));
  res.on('finish', () => {
    if (res.statusCode === 401) return;
    keys.forEach((key) => {
      const times = wrongTries.get(key) || [];
      const mine = times.indexOf(now);
      if (mine >= 0) wrongTries.set(key, times.filter((_, i) => i !== mine));
    });
    if (res.statusCode === 200) wrongTries.delete(username);
  });
  next();
};
