/**
 * How much a request may send. A web page is one save, so it gets more room
 * than the rest, but only from someone who is signed in: its routes read the
 * body after that check (routes/web.js), and the general reader skips them.
 */
import express from 'express';
import { MAX_PAGE_BYTES } from 'shared/webPage.js';

const small = express.json();
export const jsonBody = (req, res, next) => (/^\/api\/web(\/|$)/i.test(req.path) ? next() : small(req, res, next));

export const pageBody = [
  express.json({ limit: MAX_PAGE_BYTES }),
  (req, res, next) => { req.body ??= {}; next(); },
];

/** Last in line: what a request that couldn't be read, or went wrong, is told. */
export function requestErrors(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ code: 'TOO_LARGE', error: 'This is too much to save in one go.', limit: err.limit });
  }
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ code: 'TOO_LARGE', error: 'This file is too big.' }); // multer
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'The request could not be read.' });
  console.error(err.stack);
  res.status(500).json({ error: 'Something went wrong!' });
}
