/**
 * Migrate the legacy header/footer data shape into fluid sections.
 *
 * Legacy header = { logo, cta, styles, navigation }; new shape keeps
 * `styles` (chrome-level colors) and adds `sections`: fluid sections with
 * real blocks. Legacy footer = { sections: [{type: links|text|contact-info,
 * ...}], copyright, tagline, styles }; new shape keeps `styles` and
 * replaces `sections` with ONE fluid section (free layout) seeded to
 * look the same:
 *
 *   rows 1–3 — logo+blurb | link list | contact info   (three thirds)
 *   row 4    — full-width divider
 *   row 5    — copyright | tagline
 *
 * The header is likewise a single section whose row height matches the
 * fixed header bar it replaces (82px), so migrated chrome keeps the
 * same height as before. `collapseChrome` runs on every load and folds
 * older multi-section drafts into the one-section shape.
 *
 * `ensureChromeSections` is a no-op once `header.sections`/`footer.sections`
 * exist, so it runs on every load of the editor. The public renderer keeps a
 * legacy fallback, so nothing changes until the draft is saved.
 *
 * The editor works with the two of them as it does with the sections of a page:
 * `partsOf` makes them that, `chromeOf` makes them a header and a footer again.
 */
import { createSection, createBlock, makeDefaultBlockContent } from './editor/editorUtils';
import { restackSection, sectionColumns } from './editor/fluid/columnLayout';

const GRID = 24;
const spanW = (n) => GRID / n;
const colFluid = (n, col, rows = 1) => ({
  colStart: col * spanW(n) + 1,
  colEnd: (col + 1) * spanW(n) + 1,
  rowStart: 1,
  rowEnd: 1 + rows,
  zIndex: 0,
});

const mkBlock = (type, content, fluid, more) => ({ ...createBlock(type), content, fluid, ...more });

const HEADER_ROW = 82; // the fixed header bar's height — keep parity
const FOOTER_ROW = 56; // finer pitch so footer text rows stay compact

const chromeSection = ({ columns = 1, rowHeight, contentWidth, blocks = [], ...over }) => {
  const section = createSection({ paddingTop: 0, paddingBottom: 0, ...over });
  // Chrome is exactly as tall as its rows + padding — never "fill screen",
  // and no trailing spacer row the page editor's 4-row floor would add.
  section.fluidConfig = {
    ...section.fluidConfig,
    columns, fillScreen: false, minHeight: 0, minRows: 1, trimTrailing: true,
    ...(rowHeight ? { rowHeight } : {}),
    ...(contentWidth ? { contentWidth } : {}),
  };
  section.blocks = blocks;
  return { ...section, blocks: sectionColumns(section) ? restackSection(section) : section.blocks };
};

export const seedHeader = (header) => {
  const navDefaults = makeDefaultBlockContent('nav');
  return [
    chromeSection({
      columns: 1,
      rowHeight: HEADER_ROW,
      blocks: [
        mkBlock('nav', {
          ...navDefaults,
          logo: { ...navDefaults.logo, ...(header?.logo || {}) },
          ctas: header?.ctas || (header?.cta?.text ? [header.cta] : []),
        }, colFluid(1, 0, 1)),
      ],
    }),
  ];
};

const seedFooter = (header, footer, { title, nav } = {}) => {
  const legacy = footer?.sections || [];
  const links = legacy.filter((s) => s.type === 'links').flatMap((s) => s.links || []);
  // A footer with no link sections showed the site nav — keep that.
  const items = links.length ? links : (nav || []).map((i) => ({ label: i.label, href: i.href }));
  // A footer without words of its own shows these two (SiteFooter): they stay, to be changed or removed.
  const info = legacy.find((s) => s.type === 'contact-info');
  const blurb = legacy.find((s) => s.type === 'text')?.content || 'A local church for a changing city.';

  const thirdCol = (c, rowStart, rowEnd) => ({ colStart: c * 8 + 1, colEnd: (c + 1) * 8 + 1, rowStart, rowEnd, zIndex: 0 });
  const blocks = [
    mkBlock('logo', { ...makeDefaultBlockContent('logo'), ...(header?.logo || {}) }, thirdCol(0, 1, 2)),
    mkBlock('footer-text', { content: blurb, size: 'sm' }, thirdCol(0, 2, 4)),
  ];
  if (items.length) blocks.push(mkBlock('link-list', { links: items }, thirdCol(1, 1, 4)));
  const infoText = info
    ? [`**${info.title || 'Visit'}**`, info.address, info.phone, info.email].filter(Boolean).join('\n\n')
    : 'Sunday gatherings\n\n9:00 AM · 11:00 AM';
  blocks.push(mkBlock('footer-text', { content: infoText, size: 'sm' }, thirdCol(2, 1, 4)));

  const copyright = footer?.copyright || `&copy; ${new Date().getFullYear()} ${title || ''}. All rights reserved.`;
  const tagline = footer?.tagline || 'Made for belonging.';
  blocks.push(
    mkBlock('divider', {}, { colStart: 1, colEnd: GRID + 1, rowStart: 4, rowEnd: 5, zIndex: 0 }),
    mkBlock('footer-text', { content: copyright, size: 'xs' }, thirdCol(0, 5, 6)),
    mkBlock('footer-text', { content: tagline, size: 'xs' }, thirdCol(2, 5, 6), { style: { textAlign: 'right' } }),
  );

  // Legacy footer was centred (max-w-6xl) with px-6 — keep that width.
  return [chromeSection({ columns: null, rowHeight: FOOTER_ROW, paddingTop: 48, paddingBottom: 8, paddingLeft: 24, paddingRight: 24, blocks, contentWidth: 'medium' })];
};

/* Fold multi-section chrome into the one-section model ("the header IS
 * its own section"): later sections' blocks drop in below the first
 * section's content with one row of breathing room, and the section
 * switches to free layout so those coordinates are kept verbatim. */
const collapseChrome = (chrome, sections) => {
  const list = Array.isArray(sections) ? [...sections] : [];
  if (!list.length) return list;
  const first = { ...list[0], blocks: [...(list[0].blocks || [])], fluidConfig: { ...(list[0].fluidConfig || {}) } };
  first.fluidConfig.rowHeight = chrome === 'header' ? HEADER_ROW : FOOTER_ROW;
  first.fluidConfig.fillScreen = false;
  first.fluidConfig.minHeight = 0;
  first.fluidConfig.minRows = 1;
  first.fluidConfig.trimTrailing = true;
  if (chrome === 'footer' && !first.fluidConfig.contentWidth && !first.fluidConfig.width) {
    // Footer content is centred with side padding — it must not touch the
    // window edge (the legacy footer's max-w-6xl + px-6). Only one that has no
    // width yet: from then on both are the user's choice.
    first.fluidConfig.contentWidth = 'medium';
    first.paddingLeft = first.paddingLeft || 24;
    first.paddingRight = first.paddingRight || 24;
  }
  if (chrome === 'header') {
    // The header is one nav block — drop extras so a stray second nav can't
    // publish twice while the editor only previews the first.
    let navSeen = false;
    first.blocks = first.blocks.filter((b) => {
      if (b.type !== 'nav') return true;
      if (navSeen) return false;
      navSeen = true;
      return true;
    });
  }
  if (list.length === 1) return [first];

  let base = Math.max(0, Math.max(0, ...first.blocks.map((b) => b.fluid?.rowEnd ?? 2)) - 1); // next free row
  for (const extra of list.slice(1)) {
    for (const b of extra.blocks || []) {
      const f = b.fluid || { rowStart: 1, rowEnd: 3 };
      first.blocks.push({ ...b, fluid: { ...f, rowStart: f.rowStart + base, rowEnd: f.rowEnd + base } });
    }
    base += Math.max(0, ...(extra.blocks || []).map((b) => (b.fluid?.rowEnd ?? 3) - 1)) + 1; // one empty row between
  }
  first.fluidConfig.columns = null; // free layout keeps the explicit rows
  first.paddingBottom = list[list.length - 1].paddingBottom ?? first.paddingBottom;
  return [first];
};

// `fluid: true` marks the migrated shape — a plain `sections` key can't
// (legacy footers already had one, and a user may delete every section).
export const ensureChromeSections = (header, footer, { title, nav } = {}) => ({
  header: header?.fluid
    ? { ...header, sections: collapseChrome('header', header.sections) }
    : { ...(header || {}), fluid: true, sections: seedHeader(header) },
  footer: footer?.fluid
    ? { ...footer, sections: collapseChrome('footer', footer.sections) }
    : { ...(footer || {}), fluid: true, sections: seedFooter(header, footer, { title, nav }) },
});

/** The header's one block: it holds the logo, the menu's colors and the buttons. */
export const navOf = (header) => header.blocks.find((block) => block.type === 'nav');

/** … also for a draft that lost it; its buttons in `ctas`, where one used to be in `cta`. */
function withNavBlock(section, header) {
  if (!navOf(section)) return { ...section, blocks: [seedHeader(header)[0].blocks[0], ...section.blocks] };
  const { cta, ...content } = navOf(section).content || {};
  if (!cta) return section;
  return { ...section, blocks: section.blocks.map((block) => (block.type === 'nav' ? { ...block, content: { ...content, ctas: content.ctas || [cta] } } : block)) };
}

/**
 * The header and the footer of a page as two sections: `part` is the name of
 * each, `chrome` the rest of what is saved with it (its colors in `styles`).
 */
export function partsOf(page) {
  const { header, footer } = ensureChromeSections(page.header, page.footer, page);
  const part = (name, chrome, section) => ({ ...section, part: name, chrome: { ...chrome, sections: null } });
  return [
    part('Header', header, withNavBlock(header.sections[0] || seedHeader(header)[0], header)),
    part('Footer', footer, footer.sections[0] || chromeSection({ columns: 3, rowHeight: FOOTER_ROW, paddingTop: 48, paddingBottom: 48, paddingLeft: 24, paddingRight: 24, contentWidth: 'medium' })),
  ];
}

/** … and as they are saved: { header, footer }. */
export function chromeOf(parts) {
  const [header, footer] = parts.map(({ part, chrome, ...section }) => ({ ...chrome, sections: [section] }));
  return { header, footer };
}

/** A color somebody picked. The theme's own, written out by an earlier editor, is none. */
export const picked = (color) => (/var\(/.test(color || '') ? undefined : color || undefined);

/**
 * The color behind the header or the footer and that of its words; undefined:
 * the site's own. A header from the time it was edited like a section of a page
 * can have colors on its block, which lie over the bar's on the site.
 */
export function barColors(part) {
  const own = navOf(part)?.style || {};
  const { styles } = part.chrome;
  return { background: picked(own.backgroundColor) || picked(styles?.backgroundColor), text: picked(styles?.textColor) || picked(own.color) };
}

/** What changes with other colors: { backgroundColor?, textColor? }. They are the bar's from then on. */
export function withBarColors(part, patch) {
  const { backgroundColor, color, ...style } = navOf(part)?.style || {};
  const { chrome, blocks } = part;
  return {
    chrome: { ...chrome, styles: { ...chrome.styles, ...(backgroundColor && { backgroundColor }), ...(color && !chrome.styles?.textColor && { textColor: color }), ...patch } },
    blocks: backgroundColor || color ? blocks.map((block) => (block.type === 'nav' ? { ...block, style } : block)) : blocks,
  };
}
