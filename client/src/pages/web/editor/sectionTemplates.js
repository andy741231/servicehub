/**
 * Ready-made sections for the "Add section" picker.
 *
 * A section is a band of the page; a block is one piece of content in it. A
 * ready-made section is an ordinary section that arrives with blocks in it —
 * once added, nothing sets it apart from one built by hand, and changing a
 * template never touches pages that already used it.
 *
 * Each template is a section on the 24-column layout grid: spacing plus
 * blocks with placement (col/row), style and starting content. Heights are only a
 * starting point — inserted blocks are fitted to their content (see
 * FluidBlock `autoFit`). Content uses the same field names the site renders
 * (src/site/SiteBlock.jsx).
 */
import { createSection, createBlock, makeDefaultBlockContent, DEFAULT_SECTION } from './editorUtils';

const full = (rowStart, rows) => ({ colStart: 1, colEnd: 25, rowStart, rowEnd: rowStart + rows, zIndex: 0 });
const cols = (colStart, colEnd, rowStart, rows) => ({ colStart, colEnd, rowStart, rowEnd: rowStart + rows, zIndex: 0 });

export const SECTION_CATEGORIES = ['Start', 'Content', 'Media', 'Community'];

// ── Pieces the sections below are made of ──────────────────────────────────
// Ready-made sections are built from the same simple blocks people add by
// hand — a heading, a paragraph, a button — so each part can be moved, changed
// or deleted by itself. One block does the whole job only where it does
// something the simple ones can't: slideshow, parallax, hover cards, table,
// accordion, map, video, and the events list (rows added over time).
const words = (fluid, content, style = {}) => ({ type: 'text', fluid, style: { paddingTop: 12, paddingBottom: 12, ...style }, content: { content } });
const centered = { textAlign: 'center' };
const button = (fluid, buttonText, buttonLink, over = {}) => ({ type: 'button', fluid, content: { buttonText, buttonLink, buttonVariant: 'gold', align: 'center', ...over } });
/** Heading (and a line under it), centred across the top. */
const heading = (title, line, rows = 1) => words(full(1, rows), `<h2>${title}</h2>${line ? `<p>${line}</p>` : ''}`, centered);
const third = (n, rowStart, rows) => cols(1 + 8 * n, 9 + 8 * n, rowStart, rows);

const BASE_TEMPLATES = [
  {
    id: 'blank', name: 'Blank', category: 'Start', description: 'An empty section to build yourself',
    section: { paddingTop: 48, paddingBottom: 48 }, blocks: [],
  },
  {
    id: 'welcome', name: 'Welcome', category: 'Start', description: 'Big headline, a short welcome and a button',
    section: { paddingTop: 80, paddingBottom: 48 },
    blocks: [
      words(full(1, 1), '<h1>A place to <i>belong.</i></h1>', centered),
      words(full(2, 1), '<p>We are a welcoming community learning to follow Jesus, care for our neighbors, and make room for every generation.</p>', { ...centered, paddingTop: 0, paddingBottom: 0 }),
      button(full(3, 1), 'Plan a visit', '/visit'),
    ],
  },
  {
    id: 'call-to-action', name: 'Call to action', category: 'Start', description: 'Dark band with a line and a button', theme: 'dark',
    section: { paddingTop: 64, paddingBottom: 32 },
    blocks: [
      words(full(1, 1), '<h2>Plan your first visit</h2>', { ...centered, headingFontSize: 36 }),
      words(full(2, 1), '<p>We would love to meet you. Here is everything you need to know before Sunday.</p>', centered),
      button(full(3, 1), 'Plan a visit', '/visit'),
    ],
  },
  // Full-bleed heroes are sections of their own (UX plan 3.5 / D3).
  {
    id: 'parallax-hero', name: 'Parallax hero', category: 'Start', description: 'Layered photo hero with depth', width: 'full',
    section: { paddingTop: 0, paddingBottom: 0, paddingLeft: 0, paddingRight: 0 },
    blocks: [{ type: 'parallax-hero', fluid: full(1, 7) }],
  },
  {
    id: 'slideshow', name: 'Slideshow', category: 'Media', description: 'Full-width photos, one at a time', width: 'full',
    section: { paddingTop: 0, paddingBottom: 0, paddingLeft: 0, paddingRight: 0 },
    blocks: [{ type: 'carousel', fluid: full(1, 7) }],
  },
  {
    id: 'image-text', name: 'Image and text', category: 'Media', description: 'A photo beside a short story and a button', columns: 2,
    section: { paddingTop: 48, paddingBottom: 48 },
    blocks: [
      { type: 'image', fluid: cols(1, 13, 1, 5) },
      words(cols(13, 25, 1, 2), '<h2>Meet our team</h2><p>Introduce the people behind your community and what drives them.</p>', { paddingBottom: 0 }),
      button(cols(13, 25, 3, 1), 'Our story', '/about', { align: 'left' }),
    ],
  },
  {
    id: 'gallery', name: 'Gallery', category: 'Media', description: 'A heading over one large and two smaller photos', columns: 2,
    section: { paddingTop: 48, paddingBottom: 48 },
    blocks: [
      heading('Moments from our community'),
      { type: 'image', fluid: cols(1, 13, 2, 6) },
      { type: 'image', fluid: cols(13, 25, 2, 3) },
      { type: 'image', fluid: cols(13, 25, 5, 3) },
    ],
  },
  {
    id: 'feature-cards', name: 'Feature cards', category: 'Content', description: 'A heading over cards with an image, icon or hover text',
    section: { paddingTop: 48, paddingBottom: 48 },
    blocks: [
      heading('What we do', 'A few ways to take part.', 2),
      { type: 'feature-cards', fluid: full(3, 7) },
    ],
  },
  {
    id: 'faq', name: 'FAQ', category: 'Content', description: 'Questions that open, beside a heading', columns: 3,
    section: { paddingTop: 48, paddingBottom: 48 },
    blocks: [
      words(cols(1, 9, 1, 3), '<h2>Good questions</h2><p>Can’t find what you are looking for? <a href="/contact">Ask us</a> — we are happy to help.</p>'),
      { type: 'accordion', fluid: cols(9, 25, 1, 5), style: { paddingTop: 12, paddingBottom: 12 }, content: { title: '' } },
    ],
  },
  {
    id: 'table', name: 'Table', category: 'Content', description: 'A heading over a schedule or comparison',
    section: { paddingTop: 48, paddingBottom: 48 },
    blocks: [
      heading('This week', 'When and where we meet.', 2),
      { type: 'table', fluid: full(3, 5) },
    ],
  },
  {
    id: 'two-columns', name: 'Two columns of text', category: 'Content', description: 'Side-by-side paragraphs',
    section: { paddingTop: 48, paddingBottom: 48 },
    blocks: [
      { type: 'text', fluid: cols(1, 13, 1, 4), content: { content: '<h2>Our story</h2><p>Share how your community began and what you care about most.</p>' } },
      { type: 'text', fluid: cols(13, 25, 1, 4), content: { content: '<h2>What to expect</h2><p>Tell first-time guests what a typical gathering looks like.</p>' } },
    ],
  },
  {
    id: 'proof-points', name: 'Proof points', category: 'Content', description: 'Three short numbered highlights', columns: 3,
    section: { paddingTop: 48, paddingBottom: 32 },
    blocks: [
      ['01', 'One welcoming community'],
      ['03', 'Ways to connect each week'],
      ['∞', 'Room for your next step'],
    ].map(([number, label], i) => words(third(i, 1, 2), `<h2>${number}</h2><p>${label}</p>`, { ...centered, headingFontSize: 44 })),
  },
  {
    id: 'features', name: 'Three features', category: 'Content', description: 'A heading over three ministries or programs', columns: 3,
    section: { paddingTop: 64, paddingBottom: 48 },
    blocks: [
      heading('Find your place.', 'There is a next step for everyone.', 2),
      ...[
        ['Sunday worship', 'Gather with us for music, teaching and prayer.'],
        ['Groups', 'Meaningful friendships around shared meals.'],
        ['Serve the city', 'Partner with neighbors to make a difference.'],
      ].map(([title, line], i) => words(third(i, 3, 2), `<h3>${title}</h3><p>${line}</p>`, centered)),
    ],
  },
  {
    id: 'quote', name: 'Quote', category: 'Content', description: 'A large pull quote and who said it', theme: 'tint',
    section: { paddingTop: 64, paddingBottom: 48 },
    blocks: [
      // A Heading, so its size and font are on the Design tab.
      words(full(1, 2), '<h2>“A church should be a place where people can come as they are.”</h2>', { ...centered, headingFontSize: 38, headingFontWeight: 500, headingFont: 'serif' }),
      words(full(3, 1), '<p><strong>The community</strong></p>', centered),
    ],
  },
  {
    id: 'testimonials', name: 'Stories', category: 'Content', description: 'A heading over what three people say', columns: 3,
    section: { paddingTop: 64, paddingBottom: 48 },
    blocks: [
      heading('Stories from our community'),
      ...[
        ['I came looking for answers and found a family.', 'Maria', 'Member since 2019'],
        ['Serving here has changed how I see my neighbors.', 'James', 'Volunteer'],
        ['There is always room at the table.', 'Aisha', 'Small group leader'],
      ].map(([quote, name, role], i) => words(third(i, 2, 3), `<p>“${quote}”</p><p><strong>${name}</strong><br>${role}</p>`)),
    ],
  },
  {
    id: 'service-times', name: 'Service times', category: 'Community', description: 'An invitation beside your gathering times', columns: 2, theme: 'dark',
    section: { paddingTop: 64, paddingBottom: 48 },
    blocks: [
      words(cols(1, 13, 1, 3), '<h2>Come curious. Leave encouraged.</h2><p>There is no dress code, no perfect background required, and no pressure to have all the answers.</p>'),
      words(cols(13, 25, 1, 3), '<h3>Sunday morning</h3><p>9:00 AM and 11:00 AM</p><h3>Midweek table</h3><p>Wednesdays, 6:30 PM</p>'),
      button(cols(1, 13, 4, 1), 'What to expect', '/visit', { align: 'left' }),
    ],
  },
  {
    id: 'events', name: 'Upcoming events', category: 'Community', description: 'A list of dates and a button',
    section: { paddingTop: 0, paddingBottom: 48 },
    blocks: [
      { type: 'events', fluid: full(1, 7), style: { paddingBottom: 24 }, content: {
        eyebrow: 'Coming up', title: 'Make room on your calendar.',
        items: [
          { date: 'AUG 18', title: 'Community Picnic', description: 'Bring a blanket and something to share.', time: '12:30 PM' },
          { date: 'AUG 28', title: 'Midweek Table', description: 'A meal and honest conversation.', time: '6:30 PM' },
          { date: 'SEP 07', title: 'Serve the City', description: 'Practical partnership across the city.', time: '9:00 AM' },
        ],
      } },
      button(full(8, 1), 'See all events', '/events', { buttonVariant: 'outline' }),
    ],
  },
  {
    id: 'contact', name: 'Contact', category: 'Community', description: 'Email, phone and address', columns: 3, theme: 'dark',
    section: { paddingTop: 64, paddingBottom: 48 },
    blocks: [
      heading('Contact us', 'We read every message and reply within a few days.', 2),
      ...[
        ['Email', '<a href="mailto:contact@example.com">contact@example.com</a>'],
        ['Phone', '<a href="tel:+15551234567">+1 (555) 123-4567</a>'],
        ['Address', '123 Main St<br>City, State 12345'],
      ].map(([title, line], i) => words(third(i, 3, 2), `<h3>${title}</h3><p>${line}</p>`, centered)),
    ],
  },
  {
    id: 'location', name: 'Location', category: 'Community', description: 'Your address beside a map', columns: 3,
    section: { paddingTop: 48, paddingBottom: 48 },
    blocks: [
      words(cols(1, 9, 1, 4), '<h2>Find us</h2><p>128 Harbor Street<br>Your City</p><p>Free parking behind the building.</p>'),
      { type: 'map', fluid: cols(9, 25, 1, 5), style: { paddingTop: 12, paddingBottom: 12 }, content: { address: '128 Harbor Street, Your City', directions: true } },
    ],
  },
  {
    id: 'video', name: 'Video', category: 'Media', description: 'A heading over a featured sermon or video',
    section: { paddingTop: 48, paddingBottom: 48 },
    blocks: [
      heading('Watch our latest message', 'Missed a Sunday? Catch up here.', 2),
      { type: 'video', fluid: full(3, 7), style: { paddingTop: 12, paddingBottom: 12 }, content: { title: '', description: '' } },
    ],
  },
];

/**
 * Colour variants (Squarespace comparison P2-12): the same layout in another
 * section colour theme (P2-7), listed right after its base so each category
 * offers a few looks. Thumbnails render live in the site's own colours.
 */
const VARIANTS = [
  ['welcome', 'dark'], ['features', 'tint'], ['quote', 'accent'], ['testimonials', 'dark'],
  ['image-text', 'dark'], ['events', 'tint'], ['faq', 'tint'], ['two-columns', 'lightest'],
];
const THEME_NAMES = { lightest: 'Lightest', tint: 'Tint', accent: 'Accent', dark: 'Dark', darkest: 'Darkest' };
export const SECTION_TEMPLATES = BASE_TEMPLATES.flatMap((t) => [
  t,
  ...VARIANTS.filter(([id]) => id === t.id).map(([, theme]) => ({
    ...t,
    id: `${t.id}-${theme}`,
    name: `${t.name} · ${THEME_NAMES[theme]}`,
    sectionName: t.name,
    theme,
  })),
]);

/** Full-bleed template (or saved section)? The picker badges these. */
export const templateIsFull = (t) => (t.saved ? t.section?.fluidConfig?.width === 'full' : t.width === 'full');

/** Build a new section (fresh ids) from a template. */
// ── Saved sections (the user's own, stored as { kind: 'section' } templates) ──
const SECTION_KEYS = ['columns', 'gap', 'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight', 'marginTop', 'marginBottom', 'backgroundColor', 'fluidConfig'];

/** A page section → what gets stored (no ids; content, layout and styles kept). */
export function sectionToSaved(section) {
  const sec = Object.fromEntries(SECTION_KEYS.filter((k) => section[k] !== undefined).map((k) => [k, section[k]]));
  // A saved section is always inserted visible.
  if (sec.fluidConfig?.hidden) sec.fluidConfig = { ...sec.fluidConfig, hidden: undefined };
  return {
    ...sec,
    blocks: (section.blocks || []).map((b) => ({
      type: b.type, fluid: b.fluid, fluidMobile: b.fluidMobile ?? null,
      ...(b.style ? { style: b.style } : {}), content: b.content || {},
    })),
  };
}

/** A stored saved-section row → a picker template (category "Saved"). */
export function savedToTemplate(row) {
  const sec = row.snapshot?.sections?.[0] || { blocks: [] };
  const { blocks = [], ...section } = sec;
  return { id: `saved-${row.id}`, savedId: row.id, saved: true, name: row.name, category: 'Saved', description: 'Your saved section', section, blocks };
}

export function sectionFromTemplate(template) {
  if (template.saved) {
    // Keep the section's own grid, background and the blocks' styles/phone layout.
    return createSection({
      ...template.section,
      // Named after the saved section, so the rail says what it is.
      fluidConfig: { ...(template.section?.fluidConfig || DEFAULT_SECTION.fluidConfig), name: template.name },
      blocks: template.blocks.map((b) => ({
        ...createBlock(b.type, { fluid: { ...b.fluid } }),
        content: { ...(b.content || {}) },
        ...(b.style ? { style: { ...b.style } } : {}),
        fluidMobile: b.fluidMobile ? { ...b.fluidMobile } : null,
      })),
    });
  }
  return createSection({
    ...template.section,
    // Section name = the template's ("Welcome", "Service times"); Blank has none.
    fluidConfig: { ...DEFAULT_SECTION.fluidConfig, width: template.width || 'standard', ...(template.columns ? { columns: template.columns } : {}), ...(template.theme ? { theme: template.theme } : {}), ...(template.id !== 'blank' ? { name: template.sectionName || template.name } : {}) },
    backgroundColor: null,
    blocks: template.blocks.map((b) => {
      const block = createBlock(b.type, { fluid: { ...b.fluid } });
      return { ...block, ...(b.style ? { style: { ...b.style } } : {}), content: { ...makeDefaultBlockContent(b.type), ...(b.content || {}) } };
    }),
  });
}

// Thumbnails only: an empty photo renders nothing on the site, which made
// "Image and text" and "Gallery" look blank. Show a neutral placeholder in the
// preview (inserted sections still start empty, with "Add image").
const PHOTO_PLACEHOLDER = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260"><rect width="400" height="260" fill="#d9dde3"/><path d="M0 210 120 120l80 70 50-40 150 110H0z" fill="#b9c0ca"/><circle cx="300" cy="80" r="26" fill="#c6ccd5"/></svg>')}`;
const withPreviewPhotos = (type, content) => {
  if (type === 'image' && !content.url) return { ...content, url: PHOTO_PLACEHOLDER };
  if (type === 'gallery') return { ...content, images: (content.images || []).map((im) => (im.url ? im : { ...im, url: PHOTO_PLACEHOLDER })) };
  return content;
};

/** Section object for the live preview thumbnail (no ids needed). */
export function previewSection(template) {
  if (template.saved) {
    return {
      ...DEFAULT_SECTION,
      ...template.section,
      blocks: template.blocks.map((b, i) => ({ id: `preview-${template.id}-${i}`, type: b.type, fluid: b.fluid, style: b.style, content: b.content || {} })),
    };
  }
  return {
    ...DEFAULT_SECTION,
    ...template.section,
    fluidConfig: { ...DEFAULT_SECTION.fluidConfig, width: template.width || 'standard', ...(template.columns ? { columns: template.columns } : {}), ...(template.theme ? { theme: template.theme } : {}) },
    backgroundColor: null,
    blocks: template.blocks.map((b, i) => ({
      id: `preview-${template.id}-${i}`,
      type: b.type,
      fluid: b.fluid,
      style: b.style,
      content: withPreviewPhotos(b.type, { ...makeDefaultBlockContent(b.type), ...(b.content || {}) }),
    })),
  };
}
