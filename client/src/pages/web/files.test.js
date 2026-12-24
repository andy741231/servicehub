import { describe, expect, it } from 'vitest';
import { SHOW, deleteQuestion, fileNameIn, findFiles, formatOf, isUsed, nameParts, placeNote, placePath, sizeText, usedText, whyNot } from './files.js';

const MB = 1024 * 1024;
const page = (title, more) => ({ kind: 'page', title, slug: title.toLowerCase(), draft: true, live: true, ...more });
const file = (originalName, mimeType, usedOn = []) => ({ originalName, mimeType, usedOn });

it('says sizes the way people do', () => {
  expect([0, 300, 240 * 1024, 1.84 * MB, 2 * MB, 48.4 * MB, 120 * MB].map(sizeText)).toEqual(['1 KB', '1 KB', '240 KB', '1.8 MB', '2 MB', '48 MB', '120 MB']);
});

it('tells a name from its ending', () => {
  expect(['Our choir.final.JPG', 'poster', '.htaccess', 'v1.2 plan for St. Mary'].map(nameParts)).toEqual([['Our choir.final', '.JPG'], ['poster', ''], ['.htaccess', ''], ['v1.2 plan for St. Mary', '']]);
  expect(formatOf({ filename: '1700000000000-1-a.jpeg', originalName: 'Choir' })).toBe('JPG');
  expect(formatOf({ originalName: 'plan.docx' })).toBe('DOCX');
});

it('finds the name in the address of an upload, and in no other', () => {
  expect(fileNameIn('https://files.example/uploads/1700000000000-812-Camp%202026%20%E2%80%93%20plan.pdf')).toBe('Camp 2026 – plan.pdf');
  for (const other of ['/visit', 'https://example.com/a.pdf', 'https://files.example/1700000000000-812-50%.pdf', '', undefined]) expect(fileNameIn(other)).toBeNull();
});

describe('what can’t be uploaded says why, and what helps', () => {
  it.each([
    [{ name: 'a.jpg', type: 'image/jpeg', size: 1 }, undefined, null],
    [{ name: 'a.pptx', type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', size: 1 }, undefined, null],
    [{ name: 'IMG_1.HEIC', type: 'image/heic', size: 1 }, undefined, '“IMG_1.HEIC” is an iPhone photo (HEIC), which many browsers can’t show. Save it as JPG first.'],
    [{ name: 'IMG_1.heic', type: '', size: 1 }, 'image', '“IMG_1.heic” is an iPhone photo (HEIC), which many browsers can’t show. Save it as JPG first.'],
    [{ name: 'clip.mov', type: 'video/quicktime', size: 1 }, 'video', '“clip.mov” is a MOV video, which many browsers can’t play. Save it as MP4 first.'],
    [{ name: 'app.exe', type: 'application/x-msdownload', size: 1 }, undefined, '“app.exe” is a kind of file the website can’t use.'],
    [{ name: 'plan.pdf', type: 'application/pdf', size: 1 }, 'image', '“plan.pdf” is not an image the website can use. It takes JPG, PNG, GIF, WebP, AVIF or SVG.'],
    [{ name: 'a.jpg', type: 'image/jpeg', size: 50 * MB }, undefined, null],
    [{ name: 'big.jpg', type: 'image/jpeg', size: 61 * MB }, undefined, '“big.jpg” is 61 MB, and 50 MB is the most.'],
    [{ name: 'sermon.mp4', type: 'video/mp4', size: 120 * MB }, undefined, '“sermon.mp4” is 120 MB, and 50 MB is the most. Put longer videos on YouTube or Vimeo, and use their link.'],
  ])('%o', (given, kind, answer) => { expect(whyNot(given, kind)).toBe(answer); });
});

describe('where a file is used', () => {
  const header = { kind: 'headerFooter', draft: true, live: true };
  const event = { kind: 'template', title: 'Event', draft: true, live: true };
  it('is said in a few words under its picture', () => {
    expect([[], [page('Home')], [header], [page('Home'), header, event]].map(usedText)).toEqual(['Not used', 'On Home', 'On Header & footer', 'On Home and 2 more']);
  });
  it('leads to where it can be changed, and says when visitors see something else', () => {
    expect([page('Home'), header, { kind: 'menu' }, event].map(placePath)).toEqual(['/hub-admin/web/editor/home', '/hub-admin/web/pages/header-footer', '/hub-admin/web/pages', '/hub-admin/web/templates']);
    expect([page('Home'), page('Home', { live: false }), page('Home', { draft: false })].map(placeNote)).toEqual(['', 'Not live yet', 'Live until you publish']);
  });
  it('is said before it is deleted', () => {
    const ask = (usedOn, more = {}) => deleteQuestion({ usedOn, ...more });
    expect(ask([])).toBe('Nothing uses it. A deleted file can’t be brought back.');
    expect(ask([page('Home')])).toBe('It is used by Home, and would be missing there. A deleted file can’t be brought back.');
    expect(ask([page('Home'), header, event], { emails: 2, forms: 0 })).toMatch('It is used by Home, Header & footer, the template “Event” and 2 emails, and would');
    expect(ask(['A', 'B', 'C', 'D', 'E'].map((title) => page(title)), { emails: 0, forms: 1 })).toMatch('It is used by A, B, C and 3 more, and would');
    expect([{ usedOn: [] }, { usedOn: [], emails: 0, forms: 1 }, { usedOn: [header] }].map(isUsed)).toEqual([false, true, true]);
  });
});

it('finds files by words of their name, kind and use', () => {
  const files = [file('Año nuevo Choir.jpg', 'image/jpeg', [page('Home')]), file('Choir practice.mp3', 'audio/mpeg'), file('Camp.pdf', 'application/pdf')];
  const names = (...ask) => findFiles(files, ...ask).map((f) => f.originalName);
  expect(names('choir')).toEqual(['Año nuevo Choir.jpg', 'Choir practice.mp3']);
  expect(names('  ANO choir ')).toEqual(['Año nuevo Choir.jpg']);
  expect(names('', 'audio')).toEqual(['Choir practice.mp3']);
  expect(names('choir', 'unused')).toEqual(['Choir practice.mp3']);
  expect(SHOW.map(([, label]) => label)).toEqual(['All files', 'Images', 'Videos', 'Audio', 'Documents', 'Not used']);
});
