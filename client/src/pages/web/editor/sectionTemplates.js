/**
 * Ready-made sections, for the section list ("Add a section") and the foot of
 * the block list.
 *
 * A section is a band of the page; a block is one piece of content in it. A
 * ready-made section is an ordinary section that arrives with blocks in it —
 * once added, nothing sets it apart from one built by hand, and changing a
 * template never touches pages that already used it.
 *
 * Each template is a section on the 24-column layout grid: its look (`config`,
 * `theme`, `width`), spacing, and blocks with placement (col/row), style and
 * starting content. It ends with its content (`ENDS_WITH_CONTENT`), so the
 * space above and below is what `section` says. Heights are only a starting
 * point: rows are what the content needs in the picture, and inserted blocks
 * are fitted to it on the page (see FluidBlock `autoFit`). Content uses the
 * same field names the site renders (src/site/SiteBlock.jsx).
 *
 * In the lists every template is a live picture (SectionPicture), so it needs
 * a name of a word or two, not an explanation. `description` is its tooltip;
 * `keywords` help search, and cover what people knew it as before; `picture`
 * has blocks for the picture where the real ones can't be drawn.
 */
import { createSection, createBlock, makeDefaultBlockContent, searchRank, DEFAULT_SECTION } from './editorUtils';
import { SAMPLE_PHOTO, SAMPLE_MAP, SAMPLE_VIDEO, samplePhoto } from './samplePhotos';

const full = (rowStart, rows) => ({ colStart: 1, colEnd: 25, rowStart, rowEnd: rowStart + rows, zIndex: 0 });
const cols = (colStart, colEnd, rowStart, rows) => ({ colStart, colEnd, rowStart, rowEnd: rowStart + rows, zIndex: 0 });

/** The groups of the section list, in order. */
export const SECTION_GROUPS = [
  { id: 'hero', name: 'Hero' },
  { id: 'story', name: 'Story' },
  { id: 'cards', name: 'Cards' },
  { id: 'photos', name: 'Photos and video' },
  { id: 'visit', name: 'Visit us' },
];

// ── Pieces the sections below are made of ──────────────────────────────────
// Ready-made sections are built from the same simple blocks people add by
// hand — a heading, a paragraph, a button — so each part can be moved, changed
// or deleted by itself. One block does the whole job only where it does
// something the simple ones can't: slideshow, moving layers, cards, gallery,
// table, accordion, map, video, and the events list (rows added over time).
const words = (fluid, content, style = {}) => ({ type: 'text', fluid, style: { paddingTop: 12, paddingBottom: 12, ...style }, content: { content } });
const centered = { textAlign: 'center' };
const button = (fluid, buttonText, buttonLink, over = {}) => ({ type: 'button', fluid, content: { buttonText, buttonLink, buttonVariant: 'gold', align: 'center', ...over } });
/** Heading (and a line under it), centred across the top. */
const heading = (title, line, rows = 1) => words(full(1, rows), `<h2>${title}</h2>${line ? `<p>${line}</p>` : ''}`, centered);
const third = (n, rowStart, rows) => cols(1 + 8 * n, 9 + 8 * n, rowStart, rows);
const ROOM = { paddingTop: 64, paddingBottom: 64 };
const EDGE_TO_EDGE = { paddingTop: 0, paddingBottom: 0, paddingLeft: 0, paddingRight: 0 };
/** A block that brings room of its own, where the section already has some. */
const FLUSH = { paddingTop: 0, paddingBottom: 0 };
/** Grid settings: no empty row under the content, no least number of rows. */
const ENDS_WITH_CONTENT = { trimTrailing: true, minRows: 1 };

// Every hero says the same thing, so what differs in the list is the look.
const HERO = { title: 'A place to belong', line: 'Come as you are. There is room for you.', button: ['Plan a visit', '/visit'] };
const heroWords = (fluid, style) => words(fluid, `<h1>${HERO.title}</h1><p>${HERO.line}</p>`, { ...centered, headingFontSize: 60, ...style });
const overPicture = (wantsMedia) => ({
  theme: 'dark', columns: 1,
  // Most of the window, the words in the middle. `wantsMedia`: until a photo or
  // video is chosen, the editor shows a stand-in and asks for one (PhotoPrompt);
  // the site shows the dark band.
  config: { height: 'l', verticalAlignment: 'center', backgroundOverlay: 45, wantsMedia },
  section: { paddingTop: 48, paddingBottom: 48 },
  blocks: [heroWords(full(1, 2)), button(full(3, 1), ...HERO.button)],
});

export const BLANK_SECTION = { id: 'blank', name: 'Blank', section: { paddingTop: 48, paddingBottom: 48 }, blocks: [] };

export const SECTION_TEMPLATES = [
  // ── Hero: the first thing people see ─────────────────────────────────────
  {
    id: 'photo-behind', name: 'Photo behind', group: 'hero', sectionName: 'Hero', description: 'Your title over a photo',
    keywords: 'hero banner header title welcome cover image background', pictureWidth: 760, ...overPicture('image'),
  },
  {
    id: 'photo-beside', name: 'Photo beside', group: 'hero', sectionName: 'Hero', description: 'Your title next to a photo that runs to the edge', width: 'full',
    keywords: 'hero banner header title welcome split half image', pictureWidth: 983,
    // As tall as the photo, which touches the edges above and below too.
    section: EDGE_TO_EDGE,
    blocks: [
      words(cols(3, 13, 2, 3), `<h1>${HERO.title}</h1><p>${HERO.line}</p>`),
      button(cols(3, 13, 5, 1), ...HERO.button, { align: 'left' }),
      // First on phones: it starts on the top row.
      { type: 'image', fluid: cols(13, 25, 1, 6) },
    ],
  },
  {
    id: 'words-only', name: 'Words only', group: 'hero', sectionName: 'Hero', description: 'A big title, a line and a button', columns: 1,
    keywords: 'hero banner header title welcome headline text', pictureWidth: 760,
    section: { paddingTop: 96, paddingBottom: 96 },
    blocks: [heroWords(full(1, 2)), button(full(3, 1), ...HERO.button)],
  },
  {
    id: 'video-behind', name: 'Video behind', group: 'hero', sectionName: 'Hero', description: 'Your title over a silent video', mark: 'video',
    keywords: 'hero banner header title welcome background film', pictureWidth: 760, ...overPicture('video'),
  },
  {
    id: 'moving-layers', name: 'Moving layers', group: 'hero', sectionName: 'Hero', description: 'Photos that move at different speeds as you scroll', width: 'full', columns: 1, mark: 'layers',
    keywords: 'hero banner header title parallax depth scroll layers', pictureWidth: 900,
    section: EDGE_TO_EDGE,
    blocks: [{ type: 'parallax-hero', fluid: full(1, 7), content: { eyebrow: '', title: HERO.title, subtitle: HERO.line, wantsMedia: 'image' } }],
  },
  {
    id: 'slideshow', name: 'Slideshow', group: 'hero', sectionName: 'Slideshow', description: 'Photos across the page, one at a time', width: 'full', columns: 1,
    keywords: 'hero banner carousel slider slides rotating photos', pictureWidth: 760,
    section: EDGE_TO_EDGE,
    // A share of the window, like the other heroes; the block itself follows its photos.
    blocks: [{ type: 'carousel', fluid: full(1, 7), content: { heightMode: 'vh', height: 70, slides: [
      { image: '', title: HERO.title, text: HERO.line },
      { image: '', title: 'Join us on Sunday', text: '' },
      { image: '', title: 'Serve the city', text: '' },
    ] } }],
  },

  // ── Story: something to say ──────────────────────────────────────────────
  {
    id: 'call-to-action', name: 'Call to action', group: 'story', description: 'A dark band with a line and a button', theme: 'dark',
    keywords: 'cta introduction intro band banner button invite', pictureWidth: 860,
    section: ROOM,
    blocks: [
      words(full(1, 1), '<h2>Plan your first visit</h2>', { ...centered, headingFontSize: 36 }),
      words(full(2, 1), '<p>We would love to meet you. Here is everything you need to know before Sunday.</p>', centered),
      button(full(3, 1), 'Plan a visit', '/visit'),
    ],
  },
  {
    id: 'image-text', name: 'Image and text', group: 'story', description: 'A photo beside a short story and a button', columns: 2,
    keywords: 'photo picture about team story split', pictureWidth: 900,
    section: ROOM,
    blocks: [
      { type: 'image', fluid: cols(1, 13, 1, 5) },
      words(cols(13, 25, 1, 2), '<h2>Meet our team</h2><p>Introduce the people behind your community and what drives them.</p>', { paddingBottom: 0 }),
      button(cols(13, 25, 3, 1), 'Our story', '/about', { align: 'left' }),
    ],
  },
  {
    id: 'quote', name: 'Quote', group: 'story', description: 'A large quote and who said it', theme: 'tint',
    keywords: 'pull quote citation saying verse scripture', pictureWidth: 860,
    section: ROOM,
    blocks: [
      // A Heading, so its size and font are on the Design tab.
      words(full(1, 2), '<h2>“A church should be a place where people can come as they are.”</h2>', { ...centered, headingFontSize: 38, headingFontWeight: 500, headingFont: 'serif' }),
      words(full(3, 1), '<p><strong>The community</strong></p>', centered),
    ],
  },
  {
    id: 'two-columns', name: 'Two columns of text', group: 'story', description: 'Two stories side by side',
    keywords: 'paragraphs words side by side', pictureWidth: 900,
    section: ROOM,
    blocks: [
      words(cols(1, 13, 1, 2), '<h2>Our story</h2><p>Share how your community began and what you care about most.</p>', { paddingBottom: 4 }),
      words(cols(13, 25, 1, 2), '<h2>What to expect</h2><p>Tell first-time guests what a typical gathering looks like.</p>', { paddingBottom: 4 }),
    ],
  },

  // ── Cards: several of the same thing ─────────────────────────────────────
  {
    id: 'photo-cards', name: 'Photo cards', group: 'cards', description: 'A heading over cards with a photo',
    keywords: 'feature cards features highlights ministries programs', pictureWidth: 1120,
    section: ROOM,
    blocks: [
      heading('What we do', 'A few ways to take part.', 2),
      { type: 'feature-cards', fluid: full(3, 4) },
    ],
  },
  {
    id: 'icon-cards', name: 'Icon cards', group: 'cards', description: 'A heading over cards with an icon',
    keywords: 'feature cards features icons ministries programs services', pictureWidth: 980,
    section: ROOM,
    blocks: [
      heading('Find your place', 'There is a next step for everyone.', 2),
      { type: 'feature-cards', fluid: full(3, 2), content: { cardType: 'icon', iconSize: 'sm', items: [
        { icon: 'users', title: 'Groups', text: 'Friendships around a shared table.' },
        { icon: 'heart', title: 'Care', text: 'Someone to talk to and pray with.' },
        { icon: 'sun', title: 'Kids', text: 'A safe, joyful place on Sundays.' },
      ] } },
    ],
  },
  {
    id: 'steps', name: 'Numbered steps', group: 'cards', description: 'A heading over cards that count up',
    keywords: 'number cards features steps how to first visit', pictureWidth: 980,
    section: ROOM,
    blocks: [
      heading('Your first Sunday', 'Three small steps.', 2),
      { type: 'feature-cards', fluid: full(3, 2), content: { cardType: 'number', iconSize: 'sm', items: [
        { title: 'Park and say hello', text: 'Someone will show you around.' },
        { title: 'Find a seat', text: 'We sing, listen and pray for an hour.' },
        { title: 'Stay for coffee', text: 'It is the best way to meet people.' },
      ] } },
    ],
  },
  {
    id: 'stories', name: 'Stories', group: 'cards', description: 'What three people say', columns: 3, theme: 'dark',
    keywords: 'testimonials quotes reviews people say', pictureWidth: 980,
    section: ROOM,
    blocks: [
      heading('Stories from our community'),
      ...[
        ['I came looking for answers and found a family.', 'Maria', 'Member since 2019'],
        ['Serving here has changed how I see my neighbors.', 'James', 'Volunteer'],
        ['There is always room at the table.', 'Aisha', 'Small group leader'],
      ].map(([quote, name, role], i) => words(third(i, 2, 2), `<p>“${quote}”</p><p><strong>${name}</strong> · ${role}</p>`,
        { backgroundColor: 'rgba(255, 255, 255, 0.08)', borderRadius: 10, paddingTop: 14, paddingBottom: 4 })),
    ],
  },
  {
    id: 'proof-points', name: 'Proof points', group: 'cards', description: 'Three numbers that say who you are', columns: 3,
    keywords: 'trust bar stats statistics numbers facts figures', pictureWidth: 860,
    section: { paddingTop: 48, paddingBottom: 48 },
    blocks: [
      ['1', 'Welcoming community'],
      ['3', 'Ways to connect each week'],
      ['∞', 'Room for your next step'],
    ].map(([number, label], i) => words(third(i, 1, 2), `<h2>${number}</h2><p>${label}</p>`, { ...centered, headingFontSize: 44 })),
  },
  {
    id: 'three-columns', name: 'Three columns of text', group: 'cards', description: 'A heading over three short texts', columns: 3,
    keywords: 'features three programs ministries words', pictureWidth: 980,
    section: ROOM,
    blocks: [
      heading('Get involved', 'There is a next step for everyone.', 2),
      ...[
        ['Sunday worship', 'Gather with us for music, teaching and prayer.'],
        ['Groups', 'Meaningful friendships around shared meals.'],
        ['Serve the city', 'Partner with neighbors to make a difference.'],
      ].map(([title, line], i) => words(third(i, 3, 2), `<h3>${title}</h3><p>${line}</p>`, centered)),
    ],
  },

  // ── Photos and video ─────────────────────────────────────────────────────
  {
    id: 'gallery', name: 'Big and small photos', group: 'photos', sectionName: 'Gallery', description: 'One large photo beside two smaller ones', columns: 2,
    keywords: 'gallery images pictures collage', pictureWidth: 1120,
    section: ROOM,
    blocks: [
      heading('Moments from our community'),
      { type: 'image', fluid: cols(1, 13, 2, 6) },
      { type: 'image', fluid: cols(13, 25, 2, 3) },
      { type: 'image', fluid: cols(13, 25, 5, 3) },
    ],
  },
  {
    id: 'photo-grid', name: 'Photo grid', group: 'photos', sectionName: 'Gallery', description: 'Six photos of the same size',
    keywords: 'gallery images pictures grid album', pictureWidth: 1120,
    section: ROOM,
    blocks: [{ type: 'gallery', fluid: full(1, 7), style: { backgroundColor: 'transparent', ...FLUSH }, content: {
      title: 'Life together', columns: 3, images: Array.from({ length: 6 }, () => ({ url: '', caption: '' })),
    } }],
  },
  {
    id: 'video', name: 'Video', group: 'photos', description: 'A heading over a sermon or another video',
    keywords: 'youtube vimeo sermon watch message film', pictureWidth: 1120,
    section: ROOM,
    blocks: [{ type: 'video', fluid: cols(4, 22, 1, 7), style: { backgroundColor: 'transparent', ...FLUSH }, content: { title: 'Watch our latest message', description: 'Missed a Sunday? Catch up here.' } }],
    picture: [
      heading('Watch our latest message', 'Missed a Sunday? Catch up here.', 2),
      { type: 'image', fluid: cols(5, 21, 3, 5), content: { url: SAMPLE_VIDEO } },
    ],
  },

  // ── Visit us ─────────────────────────────────────────────────────────────
  {
    id: 'service-times', name: 'Service times', group: 'visit', description: 'An invitation beside your gathering times', columns: 2, theme: 'dark',
    keywords: 'split banner sunday schedule worship hours when', pictureWidth: 980,
    section: ROOM,
    blocks: [
      words(cols(1, 13, 1, 3), '<h2>Come curious. Leave encouraged.</h2><p>There is no dress code, no perfect background required, and no pressure to have all the answers.</p>'),
      words(cols(13, 25, 1, 3), '<h3>Sunday morning</h3><p>9:00 AM and 11:00 AM</p><h3>Midweek table</h3><p>Wednesdays, 6:30 PM</p>'),
      button(cols(1, 13, 4, 1), 'What to expect', '/visit', { align: 'left' }),
    ],
  },
  {
    id: 'events', name: 'Upcoming events', group: 'visit', description: 'A list of dates and a button',
    keywords: 'calendar dates coming up schedule', pictureWidth: 1120,
    section: ROOM,
    blocks: [
      { type: 'events', fluid: full(1, 5), style: FLUSH, content: {
        eyebrow: 'Coming up', title: 'Make room on your calendar.',
        items: [
          { date: 'AUG 18', title: 'Community Picnic', description: 'Bring a blanket and something to share.', time: '12:30 PM' },
          { date: 'AUG 28', title: 'Midweek Table', description: 'A meal and honest conversation.', time: '6:30 PM' },
          { date: 'SEP 07', title: 'Serve the City', description: 'Practical partnership across the city.', time: '9:00 AM' },
        ],
      } },
      button(full(6, 1), 'See all events', '/events', { buttonVariant: 'outline' }),
    ],
  },
  {
    id: 'location', name: 'Location', group: 'visit', description: 'Your address beside a map', columns: 3,
    keywords: 'map directions address find us where parking', pictureWidth: 980,
    section: ROOM,
    blocks: [
      words(cols(1, 9, 1, 4), '<h2>Find us</h2><p>128 Harbor Street<br>Your City</p><p>Free parking behind the building.</p>'),
      { type: 'map', fluid: cols(9, 25, 1, 5), style: { paddingTop: 12, paddingBottom: 12 }, content: { address: '128 Harbor Street, Your City', directions: true } },
    ],
  },
  {
    id: 'contact', name: 'Contact', group: 'visit', description: 'Email, phone and address', columns: 3, theme: 'dark',
    keywords: 'contact us email phone address reach', pictureWidth: 980,
    section: ROOM,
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
    id: 'faq', name: 'FAQ', group: 'visit', description: 'Questions that open, beside a heading', columns: 3,
    keywords: 'questions answers accordion help', pictureWidth: 860,
    section: ROOM,
    blocks: [
      words(cols(1, 9, 1, 3), '<h2>Good questions</h2><p>Can’t find what you are looking for? <a href="/contact">Ask us</a> — we are happy to help.</p>'),
      { type: 'accordion', fluid: cols(9, 25, 1, 2), style: { paddingTop: 12, paddingBottom: 12 }, content: { title: '' } },
    ],
  },
  {
    id: 'table', name: 'Table', group: 'visit', description: 'A heading over a schedule or comparison',
    keywords: 'schedule comparison rows columns times this week', pictureWidth: 860,
    section: ROOM,
    blocks: [
      heading('This week', 'When and where we meet.', 2),
      { type: 'table', fluid: full(3, 2) },
    ],
  },
];

/** The ones offered at the foot of the block list: { template, name }. */
export const QUICK_SECTIONS = [['photo-behind', 'Hero'], ['call-to-action'], ['service-times']]
  .map(([id, name]) => { const template = SECTION_TEMPLATES.find((t) => t.id === id); return { template, name: name || template.name }; });

const groupName = (t) => SECTION_GROUPS.find((g) => g.id === t.group)?.name || '';
/** Ready-made sections that fit a search, best first: [{ template, rank }]. */
export const findSections = (query) => SECTION_TEMPLATES
  .map((template) => ({ template, rank: searchRank(query, { ...template, keywords: `${groupName(template)} ${template.keywords || ''}` }) }))
  .filter((m) => m.rank != null)
  .sort((a, b) => a.rank - b.rank);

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

/** A stored saved-section row → a template for the list (group "saved"). */
export function savedToTemplate(row) {
  const sec = row.snapshot?.sections?.[0] || { blocks: [] };
  const { blocks = [], ...section } = sec;
  return { id: `saved-${row.id}`, savedId: row.id, saved: true, name: row.name, group: 'saved', section, blocks };
}

// ── From a template to a section ───────────────────────────────────────────
const configOf = (t) => (t.saved
  ? { ...(t.section?.fluidConfig || DEFAULT_SECTION.fluidConfig) }
  : {
    ...DEFAULT_SECTION.fluidConfig,
    ...(t.blocks.length ? ENDS_WITH_CONTENT : {}),
    width: t.width || 'standard',
    ...(t.columns ? { columns: t.columns } : {}),
    ...(t.theme ? { theme: t.theme } : {}),
    ...(t.config || {}),
  });

/** A list block's items keep the fields a new item has, so nothing is undefined in the settings. */
const contentOf = (b) => {
  const base = makeDefaultBlockContent(b.type);
  const content = { ...base, ...(b.content || {}) };
  if (b.type === 'feature-cards' && b.content?.items) content.items = b.content.items.map((it) => ({ ...base.items[0], eyebrow: '', ...it }));
  return content;
};

/** Build a new section (fresh ids) from a template. */
export function sectionFromTemplate(template) {
  if (template.saved) {
    // Keep the section's own grid, background and the blocks' styles/phone layout.
    return createSection({
      ...template.section,
      // Named after the saved section, so the outline says what it is.
      fluidConfig: { ...configOf(template), name: template.name },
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
    // Section name = the template's ("Hero", "Service times"); Blank has none.
    fluidConfig: { ...configOf(template), ...(template.id !== 'blank' ? { name: template.sectionName || template.name } : {}) },
    backgroundColor: null,
    blocks: template.blocks.map((b) => ({
      ...createBlock(b.type, { fluid: { ...b.fluid } }),
      ...(b.style ? { style: { ...b.style } } : {}),
      content: contentOf(b),
    })),
  });
}

// ── From a template to its picture ─────────────────────────────────────────
// Stand-ins for photos nobody has chosen (the site shows nothing there), and
// for the map and the video: a picture never loads a real one.
const withPhotos = (list, key) => (list || []).map((it, i) => (it[key] ? it : { ...it, [key]: samplePhoto(i) }));
function pictureBlock(b, i, { nextPhoto, alone }) {
  const c = b.content || {};
  const block = (type, content, style = b.style) => ({ id: `picture-${i}`, type, fluid: b.fluid, style, content });
  // A slideshow and moving layers can be a share of the window — here, of the
  // picture: alone in the section they fill it, whatever rows they have.
  const filling = (content) => (alone ? { ...block(b.type, content), fluid: { ...b.fluid, rowEnd: (b.fluid?.rowStart || 1) + 1 } } : block(b.type, content));
  switch (b.type) {
    case 'image': return block('image', c.url ? c : { ...c, url: nextPhoto() });
    case 'gallery': return block('gallery', { ...c, images: withPhotos(c.images, 'url') });
    case 'feature-cards': return block('feature-cards', { ...c, items: withPhotos(c.items, 'imageUrl') });
    // (Room for the dots under the slides.)
    case 'carousel': return filling({ ...c, slides: withPhotos(c.slides, 'image'), autoplay: false, ...(alone ? { heightMode: 'vh', height: 88 } : {}) });
    case 'parallax-hero': return filling({ ...c, bgImageUrl: c.bgImageUrl || SAMPLE_PHOTO, ...(alone ? { height: 100 } : {}) });
    case 'map': return block('image', { url: SAMPLE_MAP, alt: '' }, undefined);
    case 'video': return block('image', { url: c.poster || SAMPLE_VIDEO, alt: '' }, undefined);
    case 'audio': case 'embed': case 'embed-url': case 'form': return block(b.type, { ...c, url: '', code: '', formId: '' });
    default: return block(b.type, c);
  }
}

/**
 * The section as its picture in the lists shows it: every picture has the same
 * shape, so the section fills it (SectionPicture sets the "window" to the
 * picture) with its content in the middle.
 */
export function pictureSection(template) {
  const cfg = configOf(template);
  const own = { ...DEFAULT_SECTION, ...template.section };
  const blocks = (template.picture || template.blocks).map((b) => (template.saved ? b : { ...b, content: contentOf(b) }));
  let photos = 0;
  const nextPhoto = () => { photos += 1; return samplePhoto(photos - 1); };
  return {
    ...own,
    paddingTop: Math.min(own.paddingTop ?? 0, 24),
    paddingBottom: Math.min(own.paddingBottom ?? 0, 24),
    marginTop: 0,
    marginBottom: 0,
    fluidConfig: { ...cfg, height: 'screen', heightPx: undefined, heightMobile: undefined, fillScreen: false, verticalAlignment: 'center', divider: undefined, hidden: undefined },
    blocks: blocks.map((b, i) => pictureBlock(b, i, { nextPhoto, alone: blocks.length === 1 })),
  };
}
