/**
 * What the editor sends of a page, and what it says when that can't be saved.
 */
import { MAX_PAGE_BYTES, sectionText } from 'shared/webPage.js';

export const contentToSend = (sections) => sections.map((section, order) => ({
  ...section, order, blocks: (section.blocks || []).map((block, i) => ({ ...block, order: i })),
}));

const bytes = (value) => new TextEncoder().encode(JSON.stringify(value) ?? '').length;
const mb = (n) => `${(n / 1024 / 1024).toFixed(1).replace(/\.0$/, '')} MB`;

/** Don't send what the server won't take: a big page would go up for nothing. */
export function refuseTooBig(body) {
  const size = bytes(body);
  if (size > MAX_PAGE_BYTES) throw Object.assign(new Error('Too big to save'), { code: 'TOO_LARGE', size });
}

const largestBlock = (sections) => sections.flatMap((s) => s.blocks || [])
  .map((block) => ({ block, size: bytes(block.content) }))
  .reduce((most, one) => (one.size > (most?.size ?? 0) ? one : most), null);

export const codeOf = (error) => error?.response?.data?.code || (error?.response ? null : error?.code) || null;

/** What is being edited, in a sentence. (The header and footer: editor/subject.jsx.) */
export const PAGE_WORDS = { this: 'this page', either: 'this page', the: 'the page', it: 'it', them: 'it', is: 'is' };
const capital = (word) => word[0].toUpperCase() + word.slice(1);

/**
 * Why a save failed: { code, retry, text, blockId, template }.
 *  retry     trying again by itself can help
 *  text      "Your changes since 5:01 PM aren’t saved: …"
 *  blockId   the block to look at
 *  template  this page can't take them any more; keep them as a template
 */
export function saveProblem(error, sections, nameOf = () => null, words = PAGE_WORDS) {
  const status = error?.response?.status;
  const data = error?.response?.data;
  const code = codeOf(error);
  const called = (block) => nameOf(block?.type) || 'block';
  if (code === 'TOO_LARGE' || status === 413) {
    const most = largestBlock(sections);
    const size = error.size || bytes({ sections });
    const mostly = most && most.size > size / 3 ? `Most of it is in a ${called(most.block)} block (${mb(most.size)}).` : `The largest block is a ${called(most?.block)} block (${mb(most?.size || 0)}).`;
    // Something on the way to the server can allow less than the server does.
    const limits = size > MAX_PAGE_BYTES ? `${capital(words.it)} ${words.is} ${mb(size)}, and ${mb(MAX_PAGE_BYTES)} is the most. ${mostly}` : `The largest block is a ${called(most?.block)} block.`;
    return {
      code: 'TOO_LARGE', retry: false, blockId: most?.block.id || null,
      text: `${words.this} ${words.is} too big. ${limits} Pictures pasted into text make ${words.them} big: take them out and add them as an Image block.`,
    };
  }
  if (code === 'TOO_LONG') {
    return { code, retry: false, blockId: data.blockId || null, text: `the ${called({ type: data.blockType })} block is too long to save. Shorten it, or undo the last change.` };
  }
  if (status === 401) return { code: 'SIGNED_OUT', retry: false, text: 'you are signed out. Sign in again in another tab, then come back and press Retry. Keep this tab open.' };
  if (status === 403) return { code: 'NOT_ALLOWED', retry: false, text: `you may no longer change ${words.this}. Ask an administrator.` };
  if (status === 404) return { code: 'GONE', retry: false, template: true, text: 'this page has been deleted. Save it as a template to keep your work.' };
  if (status && status < 500) return { code: code || 'REFUSED', retry: false, text: `something ${words === PAGE_WORDS ? 'on' : 'in'} ${words.this} can’t be saved. Undo the last change, or try again.` };
  return status
    ? { code: 'SERVER', retry: true, text: 'something went wrong on the server. Trying again every 10 seconds. Keep this tab open.' }
    : { code: 'OFFLINE', retry: true, text: 'the server can’t be reached. Trying again every 10 seconds. Keep this tab open.' };
}

/** "5:05 PM", with the day when that isn't today. */
export function timeOf(value, today = new Date()) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return '';
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return date.toDateString() === today.toDateString() ? time : `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${time}`;
}

/** The places of the sections of `list` that `other` doesn't have like this. */
export function differentSections(list, other) {
  const there = new Set(other.map(sectionText));
  return list.map((section, i) => (there.has(sectionText(section)) ? -1 : i)).filter((i) => i >= 0);
}

/** Who made the other version. `whose` goes before "version". */
export const otherPerson = ({ by, you } = {}) => (you
  ? { who: 'You', whose: 'the other', title: 'From your other tab' }
  : by ? { who: by, whose: `${by}’s`, title: `${by}’s version` } : { who: 'Somebody', whose: 'the other', title: 'The other version' });
