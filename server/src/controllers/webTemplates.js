import prisma from '../db/client.js';
import { isBlank } from 'shared/webPage.js';
import { addVersion, changePage, pageAnswer, writePage } from './webPageSaving.js';
import { parseJsonField, stringifyJsonField } from './webPageContent.js';

const getSavedBy = async (tx, userId) => {
  if (!userId) return { savedById: '', savedByName: 'Unknown' };
  const user = await tx.user.findUnique({ where: { id: userId }, select: { name: true } });
  return { savedById: userId, savedByName: user?.name || 'Unknown' };
};

// Saved sections share this table: their snapshot is { kind: 'section',
// sections: [one section] }. ?kind=section lists those; the default list is
// page templates only (so the Templates screen never shows a section).
const templateKind = (snapshot) => (snapshot?.kind === 'section' ? 'section' : 'page');

export const listWebTemplates = async (req, res) => {
  try {
    const kind = req.query.kind === 'section' ? 'section' : 'page';
    const templates = await prisma.webPageTemplate.findMany({ orderBy: { updatedAt: 'desc' } });
    res.json({ templates: templates
      .map((template) => ({ ...template, snapshot: parseJsonField(template.snapshot) }))
      .filter((template) => templateKind(template.snapshot) === kind) });
  } catch (error) {
    console.error('Error listing web page templates:', error);
    res.status(500).json({ error: 'Failed to list web page templates' });
  }
};

export const createWebTemplate = async (req, res) => {
  try {
    const { name, description = null, snapshot } = req.body;
    if (!name?.trim() || !snapshot || !Array.isArray(snapshot.sections)) {
      return res.status(400).json({ error: 'name and a valid page snapshot are required' });
    }
    if (templateKind(snapshot) === 'section' && snapshot.sections.length !== 1) {
      return res.status(400).json({ error: 'a saved section holds exactly one section' });
    }
    const savedBy = await getSavedBy(prisma, req.user?.id);
    const template = await prisma.webPageTemplate.create({
      data: { name: name.trim(), description: description?.trim() || null, snapshot: stringifyJsonField(snapshot), createdById: savedBy.savedById, createdByName: savedBy.savedByName },
    });
    res.status(201).json({ ...template, snapshot: parseJsonField(template.snapshot) });
  } catch (error) {
    console.error('Error creating web page template:', error);
    res.status(500).json({ error: 'Failed to create web page template' });
  }
};

export const deleteWebTemplate = async (req, res) => {
  try {
    await prisma.webPageTemplate.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (error) {
    res.status(404).json({ error: 'Template not found' });
  }
};

/** The header and footer a version can bring back: an empty one never replaces a real one. */
const ownHeaderFooter = (snapshot) => ({
  header: isBlank(snapshot.header) ? undefined : snapshot.header,
  footer: isBlank(snapshot.footer) ? undefined : snapshot.footer,
});

/** 'none', the 'same' as today's, or 'other'. */
const headerFooterOf = (snapshot, page) => {
  const parts = Object.entries(ownHeaderFooter(snapshot)).filter(([, value]) => value !== undefined);
  if (!parts.length) return 'none';
  return parts.every(([part, value]) => JSON.stringify(value) === JSON.stringify(parseJsonField(page[part]))) ? 'same' : 'other';
};

/**
 * The versions, newest first. `headerFooter` says what each has for a header and
 * footer (headerFooterOf); `lastWithIt`: the one after it has another. So these
 * are the versions of the header and footer alone.
 */
export const listWebPageVersions = async (req, res) => {
  try {
    const page = await prisma.webPage.findUnique({ where: { slug: req.params.slug }, select: { id: true, header: true, footer: true } });
    if (!page) return res.status(404).json({ error: 'Page not found' });
    const versions = await prisma.webPageVersion.findMany({ where: { pageId: page.id }, orderBy: { versionNumber: 'desc' } });
    let newer = null;
    res.json({
      versions: versions.map(({ snapshot, ...version }) => {
        const content = parseJsonField(snapshot);
        const own = JSON.stringify(ownHeaderFooter(content));
        const lastWithIt = own !== newer;
        newer = own;
        return { ...version, headerFooter: headerFooterOf(content, page), lastWithIt };
      }),
    });
  } catch (error) {
    console.error('Error listing web page versions:', error);
    res.status(500).json({ error: 'Failed to list web page versions' });
  }
};

/**
 * Brings back a version's content. The header and footer kept with the home
 * page are the whole site's, so they stay as they are today, unless they are
 * what is asked for: `part: 'headerFooter'` brings back those, and nothing else.
 */
export const restoreWebPageVersion = async (req, res) => {
  try {
    const { slug, versionId } = req.params;
    const version = await prisma.webPageVersion.findUnique({ where: { id: versionId } });
    const snapshot = version && parseJsonField(version.snapshot);
    const onlyHeaderFooter = req.body?.part === 'headerFooter';
    if (onlyHeaderFooter && snapshot && headerFooterOf(snapshot, {}) === 'none') {
      return res.status(400).json({ error: 'This version has no header or footer.' });
    }
    const restored = await changePage(slug, async (tx, page) => {
      if (!version || version.pageId !== page.id) return null;
      await addVersion(tx, page, req.user);
      return writePage(tx, page, onlyHeaderFooter ? ownHeaderFooter(snapshot) : { template: snapshot.template, sections: snapshot.sections || [] });
    });
    if (!restored) return res.status(404).json({ error: 'Version not found' });
    res.json({ page: pageAnswer(restored) });
  } catch (error) {
    console.error('Error restoring web page version:', error);
    res.status(500).json({ error: 'Failed to restore web page version' });
  }
};

/**
 * POST /page/:slug/versions — keep `sections`, or `header` and `footer`, in the
 * history without changing the page: the version somebody gave up for another.
 * The page as it is goes in too, so the history has both.
 */
export const keepWebPageCopy = async (req, res) => {
  try {
    const { sections, header, footer } = req.body || {};
    if (!Array.isArray(sections) && !header && !footer) return res.status(400).json({ error: 'Nothing to keep' });
    const kept = await changePage(req.params.slug, async (tx, page) => {
      await addVersion(tx, page, req.user);
      return addVersion(tx, { ...page, ...(Array.isArray(sections) ? { sections } : { header: header ?? null, footer: footer ?? null }) }, req.user);
    });
    if (!kept) return res.status(404).json({ error: 'Page not found' });
    res.status(201).json({ versionNumber: kept.versionNumber });
  } catch (error) {
    console.error('Error keeping a copy of a web page:', error);
    res.status(500).json({ error: 'Failed to keep a copy' });
  }
};

export const applyWebTemplate = async (req, res) => {
  try {
    const template = await prisma.webPageTemplate.findUnique({ where: { id: req.params.id } });
    const snapshot = template && parseJsonField(template.snapshot);
    // A saved section is inserted from the editor, never applied as a whole page.
    if (snapshot && templateKind(snapshot) === 'section') {
      return res.status(400).json({ error: 'This is a saved section — add it from Add section in the editor' });
    }
    // Sections only: the home page's header and footer are the whole site's.
    const updated = snapshot && await changePage(req.params.slug, async (tx, page) => {
      await addVersion(tx, page, req.user);
      return writePage(tx, page, { template: snapshot.template, sections: snapshot.sections || [] });
    });
    if (!updated) return res.status(404).json({ error: 'Template or page not found' });
    res.json({ page: pageAnswer(updated) });
  } catch (error) {
    console.error('Error applying web page template:', error);
    res.status(500).json({ error: 'Failed to apply web page template' });
  }
};
