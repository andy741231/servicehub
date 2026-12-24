/**
 * The website's files (Assets): what kind each is, what it is called, and where
 * the website shows it, in the words of the screen and of the editor.
 */
import { FileText, Film, Image, Music } from 'lucide-react';
import { ALL_FILE_TYPES, FILE_TYPES, MAX_FILE_BYTES, kindOfFile } from 'shared/webFiles.js';
import { HEADER_FOOTER_PATH } from './editorRoute.js';
import { plain } from './pageList.js';

export const KINDS = {
  image: { an: 'an image', many: 'Images', formats: 'JPG, PNG, GIF, WebP, AVIF or SVG', Icon: Image },
  video: { an: 'a video', many: 'Videos', formats: 'MP4 or WebM', Icon: Film },
  audio: { an: 'an audio file', many: 'Audio', formats: 'MP3, M4A, WAV or OGG', Icon: Music },
  document: { an: 'a document', many: 'Documents', formats: 'PDF, Word, Excel or PowerPoint', Icon: FileText },
};
export const kindOf = (file) => kindOfFile(file.mimeType);

/** For a file input: all kinds, or one. */
export const accepted = (kind) => (kind ? FILE_TYPES[kind] : ALL_FILE_TYPES).join(',');

const MB = 1024 * 1024;
/** 240 KB, 1.8 MB, 48 MB */
export const sizeText = (bytes) => (bytes < MB ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${Number((bytes / MB).toFixed(bytes < 10 * MB ? 1 : 0))} MB`);

/** 'Our choir.final.JPG' → ['Our choir.final', '.JPG'] */
export function nameParts(name) {
  const [, base, ending] = /^(.+?)(\.[a-z0-9]{1,5})?$/is.exec(name) || [null, name, ''];
  return [base, ending || ''];
}
/** Its kind in letters: JPG, PDF. An upload keeps its ending in its address, whatever it is called later. */
export const formatOf = (file) => (nameParts(file.filename || '')[1] || nameParts(file.originalName)[1]).slice(1).toUpperCase().replace('JPEG', 'JPG');

/** The name in the address of an uploaded file ('…/1700000000000-7-Camp%202026.pdf' → 'Camp 2026.pdf'), or null. */
export function fileNameIn(address) {
  try { return decodeURIComponent(/\/\d{13}-\d{1,10}-([^/?#]+)$/.exec(address)[1]); } catch { return null; }
}

/** Why it can't be uploaded, or null. `kind`: the one that is wanted. */
export function whyNot({ name, type, size }, kind) {
  const called = `“${name}”`;
  if (!(kind ? FILE_TYPES[kind] : ALL_FILE_TYPES).includes(type)) {
    const ending = nameParts(name)[1].toLowerCase();
    if (/^\.hei[cf]$/.test(ending)) return `${called} is an iPhone photo (HEIC), which many browsers can’t show. Save it as JPG first.`;
    if (ending === '.mov') return `${called} is a MOV video, which many browsers can’t play. Save it as MP4 first.`;
    if (!kind) return `${called} is a kind of file the website can’t use.`;
    return `${called} is not ${KINDS[kind].an} the website can use. It takes ${KINDS[kind].formats}.`;
  }
  if (size > MAX_FILE_BYTES) return `${called} is ${sizeText(size)}, and ${sizeText(MAX_FILE_BYTES)} is the most.${kindOfFile(type) === 'video' ? ' Put longer videos on YouTube or Vimeo, and use their link.' : ''}`;
  return null;
}

// ── Where it is used ───────────────────────────────────────────────────────
const PLACES = {
  page: ({ title }) => title,
  headerFooter: () => 'Header & footer',
  menu: () => 'the menu',
  template: ({ title }) => `the template “${title}”`,
};
export const placeName = (place) => PLACES[place.kind](place);
export const placePath = ({ kind, slug }) => ({ page: `/hub-admin/web/editor/${slug}`, headerFooter: HEADER_FOOTER_PATH, menu: '/hub-admin/web/pages', template: '/hub-admin/web/templates' }[kind]);
/** Where the page and what visitors see of it aren't the same. */
export const placeNote = ({ draft, live }) => (draft && live ? '' : draft ? 'Not live yet' : 'Live until you publish');

const some = (count, one) => (count ? [`${count} ${one}${count === 1 ? '' : 's'}`] : []);
/** The emails and forms somebody pasted its address into: ['2 emails', '1 form'] */
export const elsewhere = ({ emails = 0, forms = 0 }) => [...some(emails, 'email'), ...some(forms, 'form')];
export const isUsed = (use) => use.usedOn.length > 0 || elsewhere(use).length > 0;

/** Under its picture, in a few words. */
export const usedText = (usedOn) => (usedOn.length ? `On ${placeName(usedOn[0])}${usedOn.length > 1 ? ` and ${usedOn.length - 1} more` : ''}` : 'Not used');

/** Before it is deleted: who would miss it? */
export function deleteQuestion(use) {
  const names = [...new Set(use.usedOn.map(placeName)), ...elsewhere(use)];
  const last = names.length > 4 ? `${names.length - 3} more` : names.pop();
  const users = names.length ? `${names.slice(0, 3).join(', ')} and ${last}` : last;
  return `${users ? `It is used by ${users}, and would be missing there.` : 'Nothing uses it.'} A deleted file can’t be brought back.`;
}

// ── Finding one ────────────────────────────────────────────────────────────
export const SHOW = [
  ['all', 'All files', () => true],
  ...Object.entries(KINDS).map(([kind, { many }]) => [kind, many, (file) => kindOf(file) === kind]),
  ['unused', 'Not used', (file) => !file.usedOn.length],
];
/** The files with every word typed in their name, among those to show. */
export function findFiles(files, text, show = 'all') {
  const words = plain(text).split(/\s+/).filter(Boolean);
  const test = SHOW.find(([value]) => value === show)[2];
  return files.filter((file) => test(file) && words.every((word) => plain(file.originalName).includes(word)));
}
