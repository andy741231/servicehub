/**
 * Everything that changes what is on a page goes through here: a save, a
 * restored version, an applied template, publishing. One at a time per page,
 * and never over a change the person hasn't seen.
 */
import { createHash } from 'node:crypto';
import { pageText } from 'shared/webPage.js';
import prisma from '../db/client.js';
import {
  buildSnapshot, hasUnpublishedChanges, headerFooterIsLive, keepLiveContent, parseBlock, parseJsonField, parseSection, serializeBlockContent, stringifyJsonField,
} from './webPageContent.js';

export const WITH_CONTENT = {
  sections: { orderBy: { order: 'asc' }, include: { blocks: { orderBy: { order: 'asc' } } } },
  blocks: { orderBy: { order: 'asc' } },
};

// ── Which version is this? ─────────────────────────────────────────────────
// Taken from the content, so publishing, a new title or another place in the
// menu don't count as a change, and no column is needed for it.
const short = (text) => createHash('sha1').update(text).digest('base64url').slice(0, 16);
const ofSections = (sections) => short(pageText(sections));
const ofHeaderFooter = ({ header, footer }) => short(JSON.stringify([parseJsonField(header ?? null), parseJsonField(footer ?? null)]));

export const revisions = (page) => ({
  revision: ofSections(page.sections.map(parseSection)),
  headerFooterRevision: ofHeaderFooter(page),
});

/** A page as the editor gets it. */
export const pageAnswer = (page) => ({
  ...page,
  header: parseJsonField(page.header),
  footer: parseJsonField(page.footer),
  sections: page.sections.map(parseSection),
  blocks: page.blocks.map(parseBlock),
  hasPublishedSnapshot: !!page.publishedSnapshot,
  hasUnpublishedChanges: hasUnpublishedChanges(page),
  headerFooterLive: page.slug === 'home' ? headerFooterIsLive(page) : undefined, // they are kept with that one
  ...revisions(page),
});

// ── Changing a page ────────────────────────────────────────────────────────
/**
 * Runs `work(tx, page)` with the page to itself, and gives back its result, or
 * null when there is no such page. The write comes before the read on purpose:
 * it locks the page's row until the end, so of two saves at the same moment
 * the second waits, and then reads what the first one made of the page.
 */
export const changePage = (slug, work) => prisma.$transaction(async (tx) => {
  const before = await tx.webPage.findUnique({ where: { slug }, select: { updatedAt: true } });
  if (!before) return null;
  await tx.webPage.updateMany({ where: { slug }, data: { updatedAt: new Date() } });
  const page = await tx.webPage.findUnique({ where: { slug }, include: WITH_CONTENT });
  return page && work(tx, { ...page, updatedAt: before.updatedAt });
}, { maxWait: 5000, timeout: 20000 });

/** Writes what is given; what is left out (undefined) stays as it is. */
export async function writePage(tx, page, { template, header, footer, sections }) {
  const field = (value) => (value === undefined ? undefined : stringifyJsonField(value));
  await tx.webPage.update({
    where: { id: page.id },
    data: { template, header: field(header), footer: field(footer), ...keepLiveContent(page) },
  });
  if (Array.isArray(sections)) {
    await tx.webBlock.deleteMany({ where: { pageId: page.id } });
    await tx.webSection.deleteMany({ where: { pageId: page.id } });
    for (const [order, section] of sections.entries()) {
      const { id: sectionId } = await tx.webSection.create({
        data: {
          pageId: page.id, order, columns: section.columns ?? 1, gap: section.gap ?? 24,
          fluidConfig: stringifyJsonField(section.fluidConfig || null),
          paddingTop: section.paddingTop ?? 48, paddingBottom: section.paddingBottom ?? 48,
          paddingLeft: section.paddingLeft ?? 0, paddingRight: section.paddingRight ?? 0,
          marginTop: section.marginTop ?? 0, marginBottom: section.marginBottom ?? 0,
          backgroundColor: section.backgroundColor ?? null,
        },
      });
      const blocks = Array.isArray(section.blocks) ? section.blocks : [];
      if (!blocks.length) continue;
      await tx.webBlock.createMany({
        // Layout and style ride along in the content JSON (no columns for them).
        data: blocks.map((block, i) => ({ pageId: page.id, sectionId, type: block.type, order: i, content: serializeBlockContent(block) })),
      });
    }
  }
  return tx.webPage.findUnique({ where: { id: page.id }, include: WITH_CONTENT });
}

// ── The history ────────────────────────────────────────────────────────────
export const lastVersion = (tx, page) => tx.webPageVersion.findFirst({
  where: { pageId: page.id }, orderBy: { versionNumber: 'desc' }, select: { createdAt: true, savedById: true },
});

/** `user` is about to change the page: keep it as it is now. */
export async function addVersion(tx, page, user) {
  const versions = await tx.webPageVersion.count({ where: { pageId: page.id } });
  const saver = user?.id ? await tx.user.findUnique({ where: { id: user.id }, select: { name: true } }) : null;
  return tx.webPageVersion.create({
    data: {
      pageId: page.id, title: page.title, snapshot: JSON.stringify(buildSnapshot(page)), versionNumber: versions + 1,
      savedById: user?.id || '', savedByName: saver?.name || 'Unknown',
    },
  });
}

// ── Somebody else was faster ───────────────────────────────────────────────
export class PageChanged extends Error {
  constructor(part, page, changed) {
    super('The page was changed in the meantime');
    Object.assign(this, { part, page, changed });
  }
}

/**
 * Stops the change when the page isn't the one this person started from
 * (`seen`: its revisions; none = don't compare), unless what they send is what
 * is already there.
 */
export async function refuseIfChanged(tx, page, user, seen, sent = {}) {
  const now = revisions(page);
  const refuse = async (part) => { throw new PageChanged(part, page, await whoChanged(tx, page, part, user)); };
  if (seen.revision && seen.revision !== now.revision
    && !(Array.isArray(sent.sections) && ofSections(sent.sections) === now.revision)) await refuse('sections');
  if (seen.headerFooterRevision && seen.headerFooterRevision !== now.headerFooterRevision
    && !(sent.header !== undefined && ofHeaderFooter(sent) === now.headerFooterRevision)) await refuse('headerFooter');
}

/**
 * Whoever changes a page first keeps it as it was, under their own name. So
 * the newest version that differs from the page now names who made it so.
 */
async function whoChanged(tx, page, part, user) {
  const ofPart = part === 'sections' ? (p) => ofSections((p.sections || []).map(parseSection)) : ofHeaderFooter;
  const versions = await tx.webPageVersion.findMany({ where: { pageId: page.id }, orderBy: { versionNumber: 'desc' }, take: 5 });
  const version = versions.find((v) => ofPart(JSON.parse(v.snapshot)) !== ofPart(page)) || versions[0];
  return {
    by: version?.savedByName || null,
    you: !!version && version.savedById === (user?.id || ''),
    // The page's own time also counts what is on it. So for the header and
    // footer it is that of the version: when this person began to change them.
    at: part === 'headerFooter' && version ? version.createdAt : page.updatedAt,
  };
}

export const answerChanged = (res, { part, page, changed }) => res.status(409).json({
  code: 'CHANGED', error: 'This page was changed in the meantime.', part, page: pageAnswer(page), changed,
});
