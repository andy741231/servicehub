/**
 * Migrate the legacy header/footer data shape into fluid sections.
 *
 * Legacy header = { logo, cta, styles, navigation }; new shape keeps
 * `styles` (chrome-level colors) and adds `sections`: fluid sections with
 * real blocks. Legacy footer = { sections: [{type: links|text|contact-info,
 * ...}], copyright, tagline, styles }; new shape keeps `styles` and
 * replaces `sections` with fluid sections seeded to look the same:
 *
 *   section 1 (3 columns) — logo+blurb | link list | contact info
 *   section 2 (2 columns) — divider | copyright | tagline
 *
 * `ensureChromeSections` is a no-op once `header.sections`/`footer.sections`
 * exist, so it runs on every load of the Header & Footer editor. The public
 * renderer keeps a legacy fallback, so nothing changes until the draft is
 * saved.
 */
import { createSection, createBlock, makeDefaultBlockContent } from './editor/editorUtils';
import { restackSection } from './editor/fluid/columnLayout';

const GRID = 24;
const spanW = (n) => GRID / n;
const colFluid = (n, col, rows = 1) => ({
  colStart: col * spanW(n) + 1,
  colEnd: (col + 1) * spanW(n) + 1,
  rowStart: 1,
  rowEnd: 1 + rows,
  zIndex: 0,
});

const mkBlock = (type, content, fluid) => ({ ...createBlock(type), content, fluid });

const chromeSection = ({ columns = 1, blocks = [], ...over }) => {
  const section = createSection({ paddingTop: 0, paddingBottom: 0, ...over });
  section.fluidConfig = { ...section.fluidConfig, columns };
  section.blocks = blocks;
  return { ...section, blocks: restackSection(section) };
};

const seedHeader = (header) => {
  const navDefaults = makeDefaultBlockContent('nav');
  return [
    chromeSection({
      columns: 1,
      blocks: [
        mkBlock('nav', {
          ...navDefaults,
          logo: { ...navDefaults.logo, ...(header?.logo || {}) },
          cta: { ...navDefaults.cta, ...(header?.cta || {}) },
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
  const info = legacy.find((s) => s.type === 'contact-info');
  const blurb = legacy.find((s) => s.type === 'text');

  const col0 = [mkBlock('logo', { ...makeDefaultBlockContent('logo'), ...(header?.logo || {}) }, colFluid(3, 0, 1))];
  if (blurb) col0.push(mkBlock('footer-text', { content: blurb.content || '', size: 'sm', align: 'left' }, colFluid(3, 0, 2)));

  const col1 = items.length ? [mkBlock('link-list', { links: items }, colFluid(3, 1, 3))] : [];

  const infoText = info
    ? [`**${info.title || 'Visit'}**`, info.address, info.phone, info.email].filter(Boolean).join('\n\n')
    : '';
  const col2 = infoText ? [mkBlock('footer-text', { content: infoText, size: 'sm', align: 'left' }, colFluid(3, 2, 3))] : [];

  const s1 = chromeSection({ columns: 3, paddingTop: 56, paddingBottom: 40, blocks: [...col0, ...col1, ...col2] });

  const copyright = footer?.copyright || `&copy; ${new Date().getFullYear()} ${title || ''}. All rights reserved.`;
  const tagline = footer?.tagline || 'Made for belonging.';
  const s2 = chromeSection({
    columns: 2,
    paddingTop: 0,
    paddingBottom: 8,
    blocks: [
      mkBlock('divider', {}, { colStart: 1, colEnd: GRID + 1, rowStart: 1, rowEnd: 2, zIndex: 0 }),
      mkBlock('footer-text', { content: copyright, size: 'xs', align: 'left' }, colFluid(2, 0, 1)),
      mkBlock('footer-text', { content: tagline, size: 'xs', align: 'right' }, colFluid(2, 1, 1)),
    ],
  });
  return [s1, s2];
};

// `fluid: true` marks the migrated shape — a plain `sections` key can't
// (legacy footers already had one, and a user may delete every section).
export const ensureChromeSections = (header, footer, { title, nav } = {}) => ({
  header: header?.fluid
    ? header
    : { ...(header || {}), fluid: true, sections: seedHeader(header) },
  footer: footer?.fluid
    ? footer
    : { ...(footer || {}), fluid: true, sections: seedFooter(header, footer, { title, nav }) },
});
