import prisma from '../db/client.js';

// Azure SQL doesn't support Prisma's Json type — content is stored as a JSON string.
// These helpers handle serialization/deserialization at the controller boundary.
const parseJsonField = (value) => {
  if (value == null) return null;
  return typeof value === 'string' ? JSON.parse(value) : value;
};

const stringifyJsonField = (value) => {
  if (value == null) return null;
  return typeof value === 'string' ? value : JSON.stringify(value);
};

const parseBlock = (block) => {
  const content = typeof block.content === 'string' ? JSON.parse(block.content) : (block.content || {});
  const { _fluid, _fluidMobile, _style, ...restContent } = content;
  // Preserve existing block.fluid/style if already extracted (e.g. when
  // parseBlock runs again on an already-parsed snapshot). Only set from the
  // underscore keys when extracting from a raw DB row.
  const existingFluid = block.fluid;
  const existingFluidMobile = block.fluidMobile;
  const style = block.style || _style;
  return {
    ...block,
    content: restContent,
    fluid: existingFluid || _fluid || null,
    fluidMobile: existingFluidMobile || _fluidMobile || null,
    ...(style ? { style } : {}),
  };
};

// Parse a full section (including its nested blocks)
const parseSection = (section) => ({
  ...section,
  fluidConfig: section.fluidConfig ? (typeof section.fluidConfig === 'string' ? JSON.parse(section.fluidConfig) : section.fluidConfig) : null,
  blocks: (section.blocks || []).map(parseBlock),
});

// Default section settings
// Autosaves create a version-history snapshot at most this often.
const AUTOSAVE_VERSION_INTERVAL_MS = 10 * 60 * 1000;

const DEFAULT_SECTION = {
  columns: 1,
  gap: 24,
  paddingTop: 48,
  paddingBottom: 48,
  paddingLeft: 0,
  paddingRight: 0,
  marginTop: 0,
  marginBottom: 0,
  backgroundColor: null,
};

// Build a serializable snapshot of the page's current live state (for publishing)
const buildSnapshot = (page) => ({
  template: page.template,
  header: parseJsonField(page.header),
  footer: parseJsonField(page.footer),
  sections: (page.sections || []).map(parseSection),
});

// Content-only view of a snapshot for comparing draft and published: every
// save recreates the section / block rows, so ids, foreign keys, order and
// timestamps always differ and say nothing about the content.
const ROW_KEYS = new Set(['id', 'pageId', 'sectionId', 'createdAt', 'updatedAt', 'order']);
const stripRowKeys = (value) => {
  if (Array.isArray(value)) return value.map(stripRowKeys);
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    return Object.fromEntries(Object.entries(value).filter(([k]) => !ROW_KEYS.has(k)).map(([k, v]) => [k, stripRowKeys(v)]));
  }
  return value;
};
const comparableSnapshot = (snap) => JSON.stringify(stripRowKeys({
  template: snap?.template ?? null,
  header: snap?.header ?? null,
  footer: snap?.footer ?? null,
  sections: (snap?.sections || []).map((s) => ({ ...s, blocks: s.blocks || [] })),
}));

/**
 * Does the draft differ from what visitors see? (UX plan 5.3.) A page that
 * was never published has nothing live to differ from: false. `page` needs
 * its sections + blocks loaded.
 */
export const hasUnpublishedChanges = (page) => {
  if (!page?.publishedSnapshot) return false;
  return comparableSnapshot(buildSnapshot(page)) !== comparableSnapshot(parseSnapshot(page.publishedSnapshot));
};

// ── Site search (Search block, Squarespace comparison P2-13) ──────────────
// GET /api/web/search?q= — public and read-only. Searches what visitors can
// see: published pages' published snapshots (never drafts), skipping pages
// hidden from navigation. Text comes from block content; URLs, images and
// styling keys are ignored.
const SKIP_KEY = /^(_|url$|href|link|image|src|icon|variant|style|theme|width|height|align|code$)/i;
const stripTags = (h) => String(h || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim();
const textOf = (v) => {
  // Setting values (mode: 'parallax', align: 'center', variant: 'gold') are
  // single lowercase tokens — not text a visitor reads.
  if (typeof v === 'string') return /^[a-z0-9-]+$/.test(v) ? '' : stripTags(v);
  if (Array.isArray(v)) return v.map(textOf).join(' ');
  if (v && typeof v === 'object') return Object.entries(v).filter(([k]) => !SKIP_KEY.test(k)).map(([, x]) => textOf(x)).join(' ');
  return '';
};
export const searchSite = async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().slice(0, 80);
    if (q.length < 2) return res.json({ results: [] });
    const needle = q.toLowerCase();
    const pages = await prisma.webPage.findMany({
      where: { isPublished: true, hideFromNav: false },
      select: { slug: true, title: true, publishedSnapshot: true },
    });
    const results = [];
    for (const p of pages) {
      if (!p.publishedSnapshot) continue;
      const snap = parseSnapshot(p.publishedSnapshot);
      const body = (snap.sections || []).flatMap((sec) => (sec.blocks || []).map((b) => textOf(b.content))).join(' ').replace(/\s+/g, ' ');
      const inTitle = String(p.title || '').toLowerCase().includes(needle);
      const at = body.toLowerCase().indexOf(needle);
      if (!inTitle && at < 0) continue;
      const snippet = at >= 0 ? `${at > 50 ? '…' : ''}${body.slice(Math.max(0, at - 50), at + needle.length + 90).trim()}${at + needle.length + 90 < body.length ? '…' : ''}` : body.slice(0, 140);
      results.push({ title: p.title || p.slug, href: p.slug === 'home' ? '/' : `/${p.slug}`, snippet, rank: inTitle ? 0 : 1 });
    }
    results.sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title));
    res.json({ results: results.slice(0, 8).map(({ rank, ...r }) => r) });
  } catch (error) {
    console.error('Error searching site:', error);
    res.status(500).json({ error: 'Search failed' });
  }
};

// Parse a stored publishedSnapshot back into usable shape
const parseSnapshot = (raw) => {
  if (!raw) return null;
  const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
  return {
    template: parsed.template,
    header: parsed.header,
    footer: parsed.footer,
    sections: (parsed.sections || []).map(parseSection),
  };
};

export const getPageBySlug = async (req, res) => {
  try {
    const { slug } = req.params;
    const isAdmin = !!req.user;

    let page = await prisma.webPage.findUnique({
      where: { slug },
      include: {
        sections: {
          orderBy: { order: 'asc' },
          include: { blocks: { orderBy: { order: 'asc' } } },
        },
        // Keep legacy blocks at page level for backward compatibility
        blocks: { orderBy: { order: 'asc' } },
      },
    });

    // Block public access to unpublished (draft) pages
    if (page && !page.isPublished && !isAdmin) {
      return res.status(404).json({ error: 'Page not found' });
    }

    // Unknown slug: 404. This route is public, so creating a page here let any
    // visitor add rows (and admin page-list entries) just by visiting a URL.
    // Editors create pages from the Pages screen or the admin endpoint.
    if (!page) {
      return res.status(404).json({ error: 'Page not found' });
    }

    // ── Migrate legacy page-level blocks into a section if none exist yet ───
    if (page.sections.length === 0 && page.blocks.length > 0) {
      const section = await prisma.webSection.create({
        data: { pageId: page.id, order: 0, ...DEFAULT_SECTION },
      });
      // Re-assign legacy blocks to the new section
      await Promise.all(
        page.blocks.map((b, i) =>
          prisma.webBlock.update({ where: { id: b.id }, data: { sectionId: section.id, order: i } })
        )
      );
      // Reload
      page = await prisma.webPage.findUnique({
        where: { slug },
        include: {
          sections: { orderBy: { order: 'asc' }, include: { blocks: { orderBy: { order: 'asc' } } } },
          blocks: { orderBy: { order: 'asc' } },
        },
      });
    }

    // ── For public (non-admin) requests, use publishedSnapshot if available ──
    // The live sections/blocks are the draft; publishedSnapshot is what the public sees.
    let renderedSections = page.sections.map(parseSection);
    let renderedHeader = parseJsonField(page.header);
    let renderedFooter = parseJsonField(page.footer);
    let renderedTemplate = page.template;

    if (!isAdmin && page.publishedSnapshot) {
      const snapshot = parseSnapshot(page.publishedSnapshot);
      if (snapshot) {
        renderedSections = snapshot.sections;
        renderedHeader = snapshot.header;
        renderedFooter = snapshot.footer;
        renderedTemplate = snapshot.template;
      }
    }

    // ── Shared header/footer: always read from the "home" page ──────────────
    // For public requests, prefer the home page's publishedSnapshot header/footer.
    if (slug !== 'home') {
      const homePage = await prisma.webPage.findUnique({
        where: { slug: 'home' },
        select: { header: true, footer: true, publishedSnapshot: true },
      });
      if (homePage) {
        if (!isAdmin && homePage.publishedSnapshot) {
          const homeSnapshot = parseSnapshot(homePage.publishedSnapshot);
          if (homeSnapshot) {
            renderedHeader = homeSnapshot.header || renderedHeader;
            renderedFooter = homeSnapshot.footer || renderedFooter;
          }
        } else {
          renderedHeader = parseJsonField(homePage.header) || renderedHeader;
          renderedFooter = parseJsonField(homePage.footer) || renderedFooter;
        }
      }
    }

    const { siteStyle, nav } = await loadSiteContext();

    res.json({
      ...page,
      template: renderedTemplate,
      header: renderedHeader,
      footer: renderedFooter,
      siteStyle,
      sections: renderedSections,
      // Keep legacy blocks field for any older clients
      blocks: page.blocks.map(parseBlock),
      nav,
    });
  } catch (error) {
    console.error('Error fetching web page:', error);
    res.status(500).json({ error: 'Failed to fetch web page' });
  }
};

export const updatePage = async (req, res) => {
  try {
    const { slug } = req.params;
    const { template, header, footer, sections, autosave = false } = req.body;

    const existingPage = await prisma.webPage.findUnique({
      where: { slug },
      include: {
        sections: { orderBy: { order: 'asc' }, include: { blocks: { orderBy: { order: 'asc' } } }, },
        blocks: { orderBy: { order: 'asc' } },
      },
    });
    if (!existingPage) {
      return res.status(404).json({ error: 'Page not found' });
    }

    const updatedPage = await prisma.$transaction(async (tx) => {
      // Snapshot the current page before saving so a prior state is always
      // recoverable. The editor autosaves every few seconds, so autosaves only
      // snapshot when the latest version is older than AUTOSAVE_VERSION_INTERVAL_MS
      // (explicit saves always snapshot).
      const lastVersion = autosave
        ? await tx.webPageVersion.findFirst({ where: { pageId: existingPage.id }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } })
        : null;
      const shouldSnapshot = !autosave || !lastVersion
        || Date.now() - new Date(lastVersion.createdAt).getTime() >= AUTOSAVE_VERSION_INTERVAL_MS;
      const versionCount = shouldSnapshot ? await tx.webPageVersion.count({ where: { pageId: existingPage.id } }) : 0;
      const savedBy = shouldSnapshot && req.user?.id
        ? await tx.user.findUnique({ where: { id: req.user.id }, select: { name: true } })
        : null;
      if (shouldSnapshot) await tx.webPageVersion.create({
        data: {
          pageId: existingPage.id,
          title: existingPage.title,
          snapshot: JSON.stringify({
            template: existingPage.template,
            header: parseJsonField(existingPage.header),
            footer: parseJsonField(existingPage.footer),
            sections: existingPage.sections.map(parseSection),
          }),
          savedById: req.user?.id || '',
          savedByName: savedBy?.name || 'Unknown',
          versionNumber: versionCount + 1,
        },
      });

      // 1. Update page-level fields
      const page = await tx.webPage.update({
        where: { slug },
        data: {
          template,
          header: stringifyJsonField(header),
          footer: stringifyJsonField(footer),
        },
      });

      if (Array.isArray(sections)) {
        // 2. Delete all existing sections and their blocks
        const existingSections = await tx.webSection.findMany({ where: { pageId: page.id }, select: { id: true } });
        if (existingSections.length > 0) {
          await tx.webBlock.deleteMany({ where: { sectionId: { in: existingSections.map(s => s.id) } } });
          await tx.webSection.deleteMany({ where: { pageId: page.id } });
        }
        // Also clean up any orphaned page-level blocks
        await tx.webBlock.deleteMany({ where: { pageId: page.id, sectionId: null } });

        // 3. Recreate sections + blocks
        for (let sIdx = 0; sIdx < sections.length; sIdx++) {
          const sec = sections[sIdx];
          const newSection = await tx.webSection.create({
            data: {
              pageId: page.id,
              order: sIdx,
              columns:         sec.columns        ?? 1,
              gap:             sec.gap            ?? 24,
              fluidConfig:     sec.fluidConfig ? JSON.stringify(sec.fluidConfig) : null,
              paddingTop:      sec.paddingTop     ?? 48,
              paddingBottom:   sec.paddingBottom  ?? 48,
              paddingLeft:     sec.paddingLeft    ?? 0,
              paddingRight:    sec.paddingRight   ?? 0,
              marginTop:       sec.marginTop      ?? 0,
              marginBottom:    sec.marginBottom   ?? 0,
              backgroundColor: sec.backgroundColor ?? null,
            },
          });

          const blocks = Array.isArray(sec.blocks) ? sec.blocks : [];
          if (blocks.length > 0) {
            await tx.webBlock.createMany({
              data: blocks.map((block, bIdx) => ({
                pageId:    page.id,
                sectionId: newSection.id,
                type:      block.type,
                order:     bIdx,
                // Layout and style ride along in the content JSON (no columns for them).
                content:   JSON.stringify({ ...block.content, _fluid: block.fluid, _fluidMobile: block.fluidMobile, _style: block.style }),
              })),
            });
          }
        }
      }

      return tx.webPage.findUnique({
        where: { slug },
        include: {
          sections: { orderBy: { order: 'asc' }, include: { blocks: { orderBy: { order: 'asc' } } } },
          blocks:   { orderBy: { order: 'asc' } },
        },
      });
    });

    res.json({
      ...updatedPage,
      header:   parseJsonField(updatedPage.header),
      footer:   parseJsonField(updatedPage.footer),
      sections: updatedPage.sections.map(parseSection),
      blocks:   updatedPage.blocks.map(parseBlock),
      hasUnpublishedChanges: hasUnpublishedChanges(updatedPage),
    });
  } catch (error) {
    console.error('Error updating web page:', error);
    // A value longer than its column (Prisma P2000). Retrying can't help, so
    // say so, and point at the largest block (almost certainly the culprit)
    // so the editor can take the person to it.
    if (error?.code === 'P2000') {
      const blocks = (req.body?.sections || []).flatMap((s) => s.blocks || []);
      const size = (b) => JSON.stringify(b.content ?? '').length;
      const largest = blocks.reduce((max, b) => (!max || size(b) > size(max) ? b : max), null);
      return res.status(422).json({
        error: 'Part of this page is too long to save.',
        code: 'TOO_LONG',
        column: error.meta?.column_name || null,
        blockId: largest?.id || null,
        blockType: largest?.type || null,
      });
    }
    res.status(500).json({ error: 'Failed to update web page' });
  }
};

// POST /api/web/:slug/publish — copy current draft into publishedSnapshot
export const publishPage = async (req, res) => {
  try {
    const { slug } = req.params;

    const page = await prisma.webPage.findUnique({
      where: { slug },
      include: {
        sections: { orderBy: { order: 'asc' }, include: { blocks: { orderBy: { order: 'asc' } } } },
        blocks: { orderBy: { order: 'asc' } },
      },
    });
    if (!page) {
      return res.status(404).json({ error: 'Page not found' });
    }

    const snapshot = buildSnapshot(page);

    const updated = await prisma.webPage.update({
      where: { slug },
      data: {
        isPublished: true,
        publishedSnapshot: JSON.stringify(snapshot),
      },
    });

    res.json({
      ...updated,
      header: parseJsonField(updated.header),
      footer: parseJsonField(updated.footer),
      publishedSnapshot: snapshot,
      isPublished: true,
      hasUnpublishedChanges: false,
    });
  } catch (error) {
    console.error('Error publishing web page:', error);
    res.status(500).json({ error: 'Failed to publish page' });
  }
};

// POST /api/web/:slug/unpublish — set isPublished=false (page hidden from public)
export const unpublishPage = async (req, res) => {
  try {
    const { slug } = req.params;

    const page = await prisma.webPage.findUnique({ where: { slug } });
    if (!page) {
      return res.status(404).json({ error: 'Page not found' });
    }

    const updated = await prisma.webPage.update({
      where: { slug },
      data: { isPublished: false },
    });

    res.json({ ...updated, isPublished: false });
  } catch (error) {
    console.error('Error unpublishing web page:', error);
    res.status(500).json({ error: 'Failed to unpublish page' });
  }
};

// Are the page's draft header/footer the ones visitors see? Without a published
// snapshot the public site renders the draft, so it is live by definition.
const headerFooterIsLive = (page) => {
  if (!page.publishedSnapshot) return true;
  const snap = typeof page.publishedSnapshot === 'string' ? JSON.parse(page.publishedSnapshot) : page.publishedSnapshot;
  return JSON.stringify(parseJsonField(page.header) ?? null) === JSON.stringify(snap.header ?? null)
    && JSON.stringify(parseJsonField(page.footer) ?? null) === JSON.stringify(snap.footer ?? null);
};

// POST /api/web/:slug/publish-header-footer — make the draft header/footer live
// without publishing the page's content. The site header/footer live on the
// home page, so this lets them go live on their own (Header & Footer screen).
export const publishHeaderFooter = async (req, res) => {
  try {
    const { slug } = req.params;
    const page = await prisma.webPage.findUnique({ where: { slug } });
    if (!page) return res.status(404).json({ error: 'Page not found' });
    // No snapshot yet: visitors already see the draft. Creating a snapshot here
    // would have no sections and blank the page, so there is nothing to do.
    if (page.publishedSnapshot) {
      const snap = typeof page.publishedSnapshot === 'string' ? JSON.parse(page.publishedSnapshot) : page.publishedSnapshot;
      snap.header = parseJsonField(page.header);
      snap.footer = parseJsonField(page.footer);
      await prisma.webPage.update({ where: { slug }, data: { publishedSnapshot: JSON.stringify(snap) } });
    }
    res.json({ headerFooterLive: true });
  } catch (error) {
    console.error('Error publishing header/footer:', error);
    res.status(500).json({ error: 'Failed to publish header and footer' });
  }
};

// GET /api/web/admin/:slug — always returns the live draft (for the editor)
/**
 * Site-wide data every rendered page needs: the theme (siteStyle) and the
 * nav built from the published, visible pages. Used by the public page
 * endpoint and the editor's admin endpoint so both render identically.
 */
async function loadSiteContext() {
  const siteStyle = await prisma.webSiteStyle.findFirst();

  const allNavPages = await prisma.webPage.findMany({
    where: { isPublished: true, hideFromNav: false },
    select: { id: true, slug: true, title: true, navLabel: true, href: true, parentId: true, order: true },
    orderBy: { order: 'asc' },
  });

  const topLevel = allNavPages.filter(p => !p.parentId);
  const nav = topLevel.map(p => ({
    label:    p.navLabel || p.title,
    href:     p.href || (p.slug === 'home' ? '/' : `/${p.slug}`),
    children: allNavPages
      .filter(c => c.parentId === p.id)
      .map(c => ({
        label: c.navLabel || c.title,
        href:  c.href || (c.slug === 'home' ? '/' : `/${c.slug}`),
      })),
  }));

  return {
    siteStyle: siteStyle ? { ...siteStyle, tokens: parseJsonField(siteStyle.tokens) } : null,
    nav,
  };
}

export const getAdminPage = async (req, res) => {
  try {
    const { slug } = req.params;

    let page = await prisma.webPage.findUnique({
      where: { slug },
      include: {
        sections: {
          orderBy: { order: 'asc' },
          include: { blocks: { orderBy: { order: 'asc' } } },
        },
        blocks: { orderBy: { order: 'asc' } },
      },
    });

    // Only the home page is created on demand (first visit to the editor on a
    // fresh install). Any other unknown slug is a 404: pages come from the
    // Pages screen. Creating them here made a typo'd URL — or a late request
    // for a page that was just deleted — bring it back published and in the
    // site navigation (the schema defaults). Home starts unpublished too.
    if (!page && slug !== 'home') {
      return res.status(404).json({ error: 'Page not found' });
    }
    if (!page) {
      page = await prisma.webPage.create({
        data: {
          slug,
          title: slug.charAt(0).toUpperCase() + slug.slice(1) + ' Page',
          template: 'modern',
          isPublished: false,
        },
        include: {
          sections: { orderBy: { order: 'asc' }, include: { blocks: { orderBy: { order: 'asc' } } } },
          blocks: { orderBy: { order: 'asc' } },
        },
      });

      const section = await prisma.webSection.create({
        data: {
          pageId: page.id,
          order: 0,
          ...DEFAULT_SECTION,
          blocks: {
            create: [{
              pageId: page.id,
              type: 'hero',
              order: 0,
              content: JSON.stringify({
                title: 'Welcome to our platform',
                subtitle: 'Discover amazing features and build your online presence.',
              }),
            }],
          },
        },
        include: { blocks: { orderBy: { order: 'asc' } } },
      });

      page.sections = [section];
    }

    // Migrate legacy page-level blocks into a section if none exist yet
    if (page.sections.length === 0 && page.blocks.length > 0) {
      const section = await prisma.webSection.create({
        data: { pageId: page.id, order: 0, ...DEFAULT_SECTION },
      });
      await Promise.all(
        page.blocks.map((b, i) =>
          prisma.webBlock.update({ where: { id: b.id }, data: { sectionId: section.id, order: i } })
        )
      );
      page = await prisma.webPage.findUnique({
        where: { slug },
        include: {
          sections: { orderBy: { order: 'asc' }, include: { blocks: { orderBy: { order: 'asc' } } } },
          blocks: { orderBy: { order: 'asc' } },
        },
      });
    }

    // Check if there are unpublished draft changes (publishedSnapshot exists but differs from live)
    const hasPublishedSnapshot = !!page.publishedSnapshot;

    // Theme + nav so the editor canvas renders exactly like the public site.
    const { siteStyle, nav } = await loadSiteContext();

    // The site header/footer are shared: the public page always shows the home
    // page's (see getPageBySlug). The editor shows them read-only on the canvas,
    // so hand it the same ones. `header`/`footer` stay the page's own so saving
    // never copies the home page's into this page.
    const ownHeader = parseJsonField(page.header);
    const ownFooter = parseJsonField(page.footer);
    let siteHeader = ownHeader;
    let siteFooter = ownFooter;
    if (slug !== 'home') {
      const homePage = await prisma.webPage.findUnique({ where: { slug: 'home' }, select: { header: true, footer: true } });
      if (homePage) {
        siteHeader = parseJsonField(homePage.header) || ownHeader;
        siteFooter = parseJsonField(homePage.footer) || ownFooter;
      }
    }

    res.json({
      ...page,
      header: ownHeader,
      footer: ownFooter,
      siteHeader,
      siteFooter,
      headerFooterLive: headerFooterIsLive(page),
      sections: page.sections.map(parseSection),
      blocks: page.blocks.map(parseBlock),
      hasPublishedSnapshot,
      hasUnpublishedChanges: hasUnpublishedChanges(page),
      siteStyle,
      nav,
    });
  } catch (error) {
    console.error('Error fetching admin page:', error);
    res.status(500).json({ error: 'Failed to fetch page' });
  }
};
