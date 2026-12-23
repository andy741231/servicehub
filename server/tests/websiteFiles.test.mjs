/** What the website hands out: uploaded files, and nothing from its own folder. */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import { uploadedFiles } from '../src/middleware/uploadedFiles.js';

const NAMES = ['photo.jpg', 'talk.mp3', 'clip.mp4', 'leaflet.pdf', 'page.html', 'PAGE.HTML', 'old.htm', 'drawing.svg', 'feed.xml', 'code.js', 'letter.docx', 'noname', 'index.html'];
let folder;
let server;
let base;
before(async () => {
  folder = mkdtempSync(join(tmpdir(), 'uploads-'));
  NAMES.forEach((name) => writeFileSync(join(folder, name), '<script>alert(1)</script>'));
  const app = express();
  app.use('/uploads', uploadedFiles(folder));
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}/uploads/`;
});
after(() => { server.close(); rmSync(folder, { recursive: true, force: true }); });

test('pictures, sound, video and PDFs open as before', async () => {
  for (const name of ['photo.jpg', 'talk.mp3', 'clip.mp4', 'leaflet.pdf']) {
    const res = await fetch(base + name);
    assert.equal(res.status, 200, name);
    assert.equal(res.headers.get('content-disposition'), null, name);
    assert.equal(res.headers.get('content-security-policy'), null, name);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff', name);
  }
});

test('an uploaded web page, drawing or script can only be downloaded, never run', async () => {
  for (const name of NAMES.slice(4)) {
    const res = await fetch(base + name);
    assert.equal(res.status, 200, name);
    assert.match(res.headers.get('content-disposition') || '', /^attachment/, name);
    assert.match(res.headers.get('content-security-policy') || '', /sandbox/, name);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff', name);
  }
  assert.equal((await fetch(base)).status, 404, 'the folder itself shows nothing');
});

test('the live server sends every request to the app instead of handing out files itself', () => {
  const config = readFileSync(new URL('../../web.config', import.meta.url), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  const rules = [...config.matchAll(/<rule\b[\s\S]*?<\/rule>/g)].map((m) => m[0]);
  const toApp = rules.find((rule) => /<action type="Rewrite" url="app\.cjs"\s*\/>/.test(rule));
  assert.ok(toApp, 'a rule that sends requests to app.cjs');
  assert.doesNotMatch(toApp, /IsFile|IsDirectory|<conditions/i, 'no exception for files that exist: that is how the code was served');
  const { url, negate } = toApp.match(/<match url="(?<url>[^"]+)" negate="(?<negate>true)"\s*\/>/).groups;
  const sentToApp = (path) => new RegExp(url, 'i').test(path) !== (negate === 'true');
  for (const path of ['', 'src/index.js', 'src/controllers/auth.js', 'scripts/check-column-drift.mjs', 'prisma/seed.js', 'node_modules/express/index.js', 'package.json', 'about', 'api/health', 'src/app.cjs']) {
    assert.equal(sentToApp(path), true, path);
  }
  assert.equal(sentToApp('app.cjs'), false, 'the app itself is started by IIS');
});
