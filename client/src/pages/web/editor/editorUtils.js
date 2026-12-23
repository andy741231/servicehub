/**
 * Generate a stable client-side ID.
 * Uses crypto.randomUUID() when available (all modern browsers), with a
 * timestamp+random fallback for older environments.
 */
export function generateClientId(prefix = 'entity') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * The block catalogue. A block is one thing that works anywhere on a page, at
 * any size. Whole bands of a page made of several blocks (heroes, a call to
 * action, service times…) are ready-made sections instead (sectionTemplates.js).
 *
 * `category` is the group in the block list and `rows` the starting height on
 * the 80px layout grid (new blocks are then fitted to their content);
 * `description` is the tooltip and, with `keywords`, what search looks through.
 * Each block's picture is in blockGlyphs.jsx. Legacy 'grid' is not listed.
 */
export const BLOCK_CATEGORIES = ['Words', 'Pictures', 'Video, sound and more', 'Lists', 'For your visitors'];
export const CHROME_CATEGORY = 'Header & footer';
export const BLOCK_TYPES = [
  { id: 'text',         name: 'Text',         category: 'Words', rows: 3, naturalCols: 14, description: 'Paragraphs, headings and lists', keywords: 'words paragraph copy body rich title headline story' },
  { id: 'button',       name: 'Button',       category: 'Words', rows: 1, naturalCols: 6, description: 'A button that goes to a page', keywords: 'cta call to action link donate give' },
  { id: 'marquee',      name: 'Scrolling text', category: 'Words', rows: 1, description: 'A line of text that scrolls across', keywords: 'marquee ticker scroll moving text announcement' },
  { id: 'divider',      name: 'Divider',      category: 'Words', rows: 1, naturalCols: 8, description: 'A line, dots or empty space between blocks', keywords: 'separator rule line hr dots spacer gap blank whitespace padding' },
  { id: 'image',        name: 'Image',        category: 'Pictures', rows: 5, naturalCols: 8, description: 'A photo that fills its space', keywords: 'photo picture banner logo poster' },
  { id: 'gallery',      name: 'Gallery',      category: 'Pictures', rows: 6, description: 'Photos side by side, with captions', keywords: 'photos images pictures grid logos' },
  { id: 'carousel',     name: 'Slideshow',    category: 'Pictures', rows: 7, sectionWidth: 'full', description: 'Photos one at a time, with arrows', keywords: 'photos pictures carousel slider slides rotating banner' },
  { id: 'shape',        name: 'Shape',        category: 'Pictures', rows: 3, naturalCols: 4, description: 'A coloured circle, pill, blob…', keywords: 'circle rectangle triangle blob decoration graphic' },
  { id: 'video',        name: 'Video',        category: 'Video, sound and more', rows: 7, naturalCols: 12, description: 'Your own video, or one from YouTube or Vimeo', keywords: 'youtube vimeo sermon film movie' },
  { id: 'audio',        name: 'Audio',        category: 'Video, sound and more', rows: 2, naturalCols: 10, description: 'A player for a sermon recording or podcast', keywords: 'sermon podcast mp3 sound recording listen music' },
  { id: 'embed-url',    name: 'Embed',        category: 'Video, sound and more', rows: 5, naturalCols: 12, description: 'Paste a YouTube, Spotify, SoundCloud or Loom link', keywords: 'embed url link spotify soundcloud loom youtube vimeo player podcast' },
  { id: 'embed',        name: 'Code',         category: 'Video, sound and more', rows: 5, naturalCols: 12, description: 'Paste HTML or a widget from another website', keywords: 'embed html iframe widget code script playlist' },
  { id: 'feature-cards', name: 'Cards',       category: 'Lists', rows: 7, naturalCols: 18, description: 'Cards with a photo, an icon or a number', keywords: 'feature cards features highlights grid hover icon number steps ministries programs' },
  { id: 'accordion',    name: 'Accordion',    category: 'Lists', rows: 5, naturalCols: 14, description: 'Questions that open to show their answers', keywords: 'faq questions answers collapse expand toggle' },
  { id: 'events',       name: 'Events',       category: 'Lists', rows: 6, naturalCols: 14, description: 'What is coming up, by date', keywords: 'calendar dates upcoming' },
  { id: 'table',        name: 'Table',        category: 'Lists', rows: 5, naturalCols: 16, description: 'Rows and columns', keywords: 'data grid schedule comparison matrix rows columns times' },
  { id: 'form',         name: 'Form',         category: 'For your visitors', rows: 7, naturalCols: 12, description: 'A form from the Forms app', keywords: 'signup sign up rsvp register prayer request survey' },
  { id: 'map',          name: 'Map',          category: 'For your visitors', rows: 5, naturalCols: 12, description: 'Where you are, on a map', keywords: 'address directions location find us' },
  { id: 'search',       name: 'Search',       category: 'For your visitors', rows: 1, naturalCols: 10, description: 'A box that searches the site’s pages', keywords: 'find site lookup' },
  { id: 'social',       name: 'Social links', category: 'For your visitors', rows: 1, naturalCols: 6, description: 'Icons that link to your social pages', keywords: 'facebook instagram youtube twitter x linkedin tiktok follow' },
  // Header & footer blocks — only offered on the Header & Footer editor
  // (chromeOnly keeps them out of the page's block list).
  { id: 'nav',         name: 'Navigation',  category: 'Header & footer', rows: 1, chromeOnly: true, description: 'Site logo, menu and button', keywords: 'header menu nav bar' },
  { id: 'logo',        name: 'Logo',        category: 'Header & footer', rows: 1, chromeOnly: true, description: 'Brand mark and site name', keywords: 'brand logo site name' },
  { id: 'link-list',   name: 'Link list', category: 'Header & footer', rows: 3, chromeOnly: true, description: 'A list of footer links', keywords: 'footer links menu column' },
  { id: 'footer-text', name: 'Footer text', category: 'Header & footer', rows: 1, chromeOnly: true, description: 'Small footer text', keywords: 'copyright tagline contact small print' },
  // Not offered any more. Pages that have one keep it: it still shows on the
  // site and is edited as before (name, starting size and content stay here).
  // Now ready-made sections:
  { id: 'hero',         name: 'Hero',         retired: true, rows: 6, naturalCols: 16 },
  { id: 'parallax-hero', name: 'Moving layers', retired: true, rows: 7, sectionWidth: 'full' },
  { id: 'intro',        name: 'Introduction', retired: true, rows: 5, naturalCols: 16 },
  { id: 'split-banner', name: 'Service times', retired: true, rows: 5, naturalCols: 16 },
  { id: 'quote',        name: 'Quote',        retired: true, rows: 3, naturalCols: 14 },
  { id: 'testimonials', name: 'Testimonials', retired: true, rows: 5, naturalCols: 14 },
  { id: 'trust-bar',    name: 'Trust bar',    retired: true, rows: 2, naturalCols: 16 },
  { id: 'contact',      name: 'Contact',      retired: true, rows: 6, naturalCols: 14 },
  // Now part of Cards, and of Divider ("Empty space"):
  { id: 'features',     name: 'Features',     retired: true, rows: 7, naturalCols: 18 },
  { id: 'highlights',   name: 'Highlights',   retired: true, rows: 7, naturalCols: 18 },
  { id: 'spacer',       name: 'Spacer',       retired: true, rows: 1, naturalCols: 8 },
  // Until it can really sign people up:
  { id: 'newsletter',   name: 'Newsletter',   retired: true, rows: 4, naturalCols: 10 },
];
/** The blocks to offer on a page, or (`chrome`) in the header and footer. */
export const offeredBlocks = ({ chrome = false } = {}) => BLOCK_TYPES.filter((b) => !b.retired && (chrome || !b.chromeOnly));
export const blockCatalogEntry = (type) => BLOCK_TYPES.find((b) => b.id === type);
/** What a kind of block is called, everywhere: its name in the block list. */
export const blockTypeLabel = (type) => {
  const named = blockCatalogEntry(type)?.name;
  if (named) return named;
  const words = String(type || 'block').replace(/-/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/**
 * How well something fits a search: 0 = that is its name, 1 = its name starts
 * with it, 2 = its name contains it, 3 = its other words do, null = not at all.
 * Every word typed has to be found somewhere.
 */
export function searchRank(query, { name = '', description = '', keywords = '' }) {
  const words = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const own = name.toLowerCase();
  const all = `${own} ${description} ${keywords}`.toLowerCase();
  if (!words.length || !words.every((w) => all.includes(w))) return null;
  const phrase = words.join(' ');
  return own === phrase ? 0 : own.startsWith(phrase) ? 1 : own.includes(phrase) ? 2 : 3;
}

/**
 * Natural insert width (Squarespace comparison §10 P1-2): a new block goes
 * in at about its content's width, not the whole section — every page block
 * has one. The catalog's `naturalCols` is on the 24-column grid and scaled
 * for other grids. null = the block fills the width (Gallery, Slideshow,
 * Scrolling text).
 */
export function naturalCols(type, gridColumns = 24) {
  const n = blockCatalogEntry(type)?.naturalCols;
  if (!n) return null;
  return Math.max(1, Math.min(gridColumns, Math.round((n * gridColumns) / 24)));
}

/**
 * True when the block paints its own photo behind its text (image layers,
 * slides, a hero background). The inspector's contrast check can't measure
 * text over a photo, so it stays quiet for these instead of reporting the
 * page colour behind the block ("1.0:1 — nearly invisible" on a hero).
 */
export function paintsOwnPhoto(block) {
  const c = block?.content || {};
  switch (block?.type) {
    case 'parallax-hero':
    case 'carousel':
    case 'image':
      return true;
    case 'hero':
      return !!c.backgroundImage;
    case 'feature-cards':
      return c.cardType === 'hover' || (!['icon', 'number'].includes(c.cardType) && c.layout === 'overlay');
    default:
      return false;
  }
}

export const DEFAULT_SECTION = {
  columns: 1,
  gap: 24,
  fluidConfig: {
    gridColumns: 24,
    rowHeight: 80,
    gap: { horizontal: 8, vertical: 8 },
    fillScreen: false,
    minHeight: 320,
    verticalAlignment: 'top',
  },
  paddingTop: 48,
  paddingBottom: 48,
  paddingLeft: 0,
  paddingRight: 0,
  marginTop: 0,
  marginBottom: 0,
  backgroundColor: null,
};

const featureCardItem = (eyebrow, title, text, icon) => ({
  eyebrow, title, text, imageUrl: '', imageAlt: '', positionX: 50, positionY: 50, icon, url: '', buttonText: '', ctaStyle: 'text', cardBg: '', cardText: '', accentColor: '', iconColor: '', iconBg: '',
});
const tableCell = (content = '') => ({ content, colSpan: 1, rowSpan: 1, hidden: false });

export const LEGACY_TEXT_STARTER = 'Start writing your content here...';

export const makeDefaultBlockContent = (type) => {
  switch (type) {
    case 'hero':         return { title: 'Your Hero Title', subtitle: 'Add a compelling subtitle here' };
    case 'image':        return { url: '', alt: '', caption: '', link: '', fit: 'cover', focus: 'center' };
    case 'button':       return { buttonText: 'Learn more', buttonLink: '#', buttonVariant: 'gold', align: 'center' };
    case 'divider':      return { style: 'line', width: 'full' };
    case 'spacer':       return {};
    case 'accordion':    return { title: 'Frequently asked questions', items: [
      { question: 'What time are services?', answer: 'Sundays at 9:00 and 11:00 AM.' },
      { question: 'Is there something for kids?', answer: 'Yes — kids have their own programme during both services.' },
      { question: 'Where do I park?', answer: 'Free parking behind the building.' },
    ] };
    case 'embed':        return { code: '', height: 360, label: '' };
    case 'shape':        return { shape: 'rounded', fill: '' };
    case 'marquee':      return { text: 'All are welcome', separator: '✦', speed: 'medium', direction: 'left', size: 'medium' };
    case 'newsletter':   return { title: 'Stay in the loop', description: 'News and events, once a month.', buttonText: 'Sign up', buttonVariant: 'gold', inputPlaceholder: 'Email address' };
    case 'embed-url':    return { url: '', height: null, label: '' };
    case 'search':       return { placeholder: 'Search this site' };
    case 'audio':        return { title: 'Latest sermon', url: '', description: '' };
    case 'social':       return { align: 'center', links: [
      { network: 'facebook', url: '' }, { network: 'instagram', url: '' }, { network: 'youtube', url: '' },
    ] };
    case 'form':         return { formId: '', formTitle: '' };
    case 'carousel':     return { aspect: 'wide', autoplay: false, interval: '6', slides: [
      { image: '', title: 'Welcome', text: 'Come as you are. There is room for you.' },
      { image: '', title: 'Join us on Sunday', text: '' },
      { image: '', title: 'Serve the city', text: '' },
    ] };
    case 'feature-cards': return {
      columns: 3, cardType: 'content', layout: 'image-top', effect: 'lily', imageRatio: '16-9', headingLevel: 'h3', cardRadius: 8, cardMaxWidth: 0, cardAlignment: 'left', linkNewTab: false,
      cardBg: '', cardText: '', accentColor: '', overlayColor: '', overlayOpacity: 55,
      iconStyle: 'circle', iconSize: 'md', iconAlign: 'center', textAlign: 'center', iconHover: 'none', iconColor: '', iconBg: '',
      items: [
        featureCardItem('MINISTRY', 'Sunday Worship', 'Gather each week for music, teaching, and community.', 'sun'),
        featureCardItem('COMMUNITY', 'Small Groups', 'Build real friendships around shared tables across the city.', 'users'),
        featureCardItem('OUTREACH', 'Serve the City', 'Partner with neighbors and local initiatives year-round.', 'heart'),
      ],
    };
    case 'parallax-hero': return {
      mode: 'parallax', parallaxMode: 'scroll', height: 75, mobileIntensity: 50, contentAlign: 'center',
      eyebrow: 'WELCOME', title: 'A Place to Belong', subtitle: 'Layered imagery with smooth, gap-free depth as you scroll.',
      buttonText: 'Plan a visit', buttonLink: '/visit', buttonVariant: 'gold', button2Text: '', button2Link: '', button2Variant: 'outline',
      scrimType: 'linear', scrimAngle: 180,
      scrimStops: [{ color: '#0f1c2e', opacity: 35, position: 0 }, { color: '#0f1c2e', opacity: 65, position: 100 }],
      bgImageUrl: '', bgScale: 130, bgPositionX: 50, bgPositionY: 50, bgSpeed: 0.5,
      bgMobileImageUrl: '', bgMobileScale: 115, bgMobilePositionX: 50, bgMobilePositionY: 50,
      midImageUrl: '', midScale: 120, midPositionX: 50, midPositionY: 50, midSpeed: 0.8,
      fgImageUrl: '', fgScale: 110, fgPositionX: 50, fgPositionY: 50, fgSpeed: 1.1,
      contentSpeed: 0,
    };
    case 'table': return {
      rows: [
        [tableCell('Program'), tableCell('Schedule'), tableCell('Location')],
        [tableCell('Sunday Worship'), tableCell('9:00 AM & 11:00 AM'), tableCell('Main Sanctuary')],
        [tableCell('Midweek Table'), tableCell('Wednesdays · 6:30 PM'), tableCell('Fellowship Hall')],
        [tableCell('Youth Group'), tableCell('Fridays · 7:00 PM'), tableCell('Room 204')],
      ],
      headerRowIdx: [0], colHeader: false, theme: 'minimal', headerBg: '', headerText: '', bodyBg: '', bodyText: '',
      striped: true, bordered: false, mobileMode: 'scroll', minWidth: 0, textAlign: 'left', headerAlign: '', caption: '',
    };
    case 'text':         return { content: '' };
    case 'trust-bar':    return { items: [{ number: '01', label: 'One welcoming community' }, { number: '03', label: 'Ways to connect each week' }, { number: '∞', label: 'Room for your next step' }] };
    case 'split-banner': return { eyebrow: 'Your first Sunday', title: 'Come curious. Leave encouraged.', body: 'There is no dress code, no perfect background required, and no pressure to have all the answers.', buttonText: 'What to expect', buttonLink: '#', buttonVariant: 'gold', times: [{ label: 'Sunday morning', value: '9:00 AM · 11:00 AM' }, { label: 'Midweek table', value: 'Wednesdays · 6:30 PM' }] };
    case 'events':       return { eyebrow: 'Coming up', title: 'Make room on your calendar.', items: [{ date: 'AUG 18', title: 'Community Picnic', description: 'Bring a blanket and something to share.', time: '12:30 PM' }] };
    case 'quote':        return { quote: 'A church should be a place where people can come as they are.', citation: 'The community' };
    case 'map':          return { address: '128 Harbor Street, Your City', embedUrl: '' };
    case 'nav':          return { logo: { text: 'Site name', subtitle: '', imageUrl: '', width: '', height: '', padding: { top: 0, right: 0, bottom: 0, left: 0 }, margin: { top: 0, right: 0, bottom: 0, left: 0 } }, ctas: [] };
    case 'logo':         return { text: 'Site name', subtitle: '', imageUrl: '', width: '', height: '', padding: { top: 0, right: 0, bottom: 0, left: 0 }, margin: { top: 0, right: 0, bottom: 0, left: 0 } };
    case 'link-list':    return { links: [{ label: 'About', href: '/about' }, { label: 'Contact', href: '/contact' }] };
    case 'footer-text':  return { content: 'Small print', size: 'sm', align: 'left' };
    case 'intro':        return { title: 'Introduction', content: 'Add your introduction text here...', buttonText: 'Learn More', buttonLink: '#', buttonVariant: 'gold' };
    case 'features':     return { eyebrow: 'Why Harbor', title: 'A place to belong.', subtitle: 'Highlight what makes your community unique', numbered: false, items: [
      { icon: 'lucide-star', number: '01', title: 'Sunday worship', text: 'Gather with us for music, teaching and prayer.' },
      { icon: 'lucide-star', number: '02', title: 'Groups', text: 'Meaningful friendships around shared meals.' },
      { icon: 'lucide-star', number: '03', title: 'Serve the city', text: 'Partner with neighbors to make a difference.' },
    ] };
    case 'highlights':   return { title: 'Highlights', items: [
      { image: '', title: 'Kids & families', text: 'A safe, joyful place for every age.', buttonText: 'Learn more', buttonLink: '#' },
      { image: '', title: 'Groups', text: 'Find people to walk with through the week.', buttonText: 'Find a group', buttonLink: '#' },
      { image: '', title: 'Serve', text: 'Use your gifts to care for our neighbors.', buttonText: 'Get involved', buttonLink: '#' },
    ] };
    case 'gallery':      return { title: 'Gallery', images: [{ url: '', caption: '' }, { url: '', caption: '' }, { url: '', caption: '' }] };
    case 'testimonials': return { title: 'Testimonials', testimonials: [
      { name: 'Maria', role: 'Member since 2019', quote: 'I came looking for answers and found a family.' },
      { name: 'James', role: 'Volunteer', quote: 'Serving here has changed how I see my neighbors.' },
      { name: 'Aisha', role: 'Small group leader', quote: 'There is always room at the table.' },
    ] };
    case 'contact':      return { title: 'Contact Us', subtitle: 'Get in touch with our team', email: 'contact@example.com', phone: '+1 (555) 123-4567', address: '123 Main St, City, State 12345', emailLabel: 'Email', phoneLabel: 'Phone', addressLabel: 'Address', reasonOptions: ['General question', 'Visit planning', 'Community care'] };
    case 'video':        return { title: 'Featured Video', videoUrl: '', description: '' };
    case 'grid':         return { columns: 3, gap: 24, items: [{ width: '33.33%', blocks: [] }, { width: '33.33%', blocks: [] }, { width: '33.33%', blocks: [] }] };
    default:             return {};
  }
};

export function createBlock(type, options = {}) {
  const rows = BLOCK_TYPES.find((b) => b.id === type)?.rows ?? 2;
  const fluid = options.fluid || {
    colStart: 1,
    colEnd: 25,   // full width (24-col grid, 1-indexed lines)
    rowStart: 1,
    rowEnd: 1 + rows,
    zIndex: 0,
  };
  return {
    id: generateClientId('block'),
    type,
    content: makeDefaultBlockContent(type),
    fluid,
    order: 0,
  };
}

/**
 * Auto-stack a new block below existing blocks in a section.
 * Returns fluid coords for a new block placed at the bottom of the grid.
 */
export function autoStackFluid(blocks, gridColumns = 24, rows = 2) {
  if (!blocks || blocks.length === 0) {
    return { colStart: 1, colEnd: gridColumns + 1, rowStart: 1, rowEnd: 1 + rows, zIndex: 0 };
  }
  const maxRowEnd = blocks.reduce((max, b) => {
    const fe = b.fluid?.rowEnd ?? 3;
    return Math.max(max, fe);
  }, 1);
  const maxZ = blocks.reduce((max, b) => {
    const z = b.fluid?.zIndex ?? 0;
    return Math.max(max, z);
  }, 0);
  return {
    colStart: 1,
    colEnd: gridColumns + 1,
    rowStart: maxRowEnd,
    rowEnd: maxRowEnd + rows,
    zIndex: maxZ + 1,
  };
}

/**
 * A section's name — one string everywhere (section, settings, outline, toasts,
 * screen-reader labels): "Section 2", or "Section 2 · Welcome" when it has a
 * name (fluidConfig.name: from its template, or renamed). Never a block type
 * (sections used to be called after their first block — "Image section").
 * Always starts "Section N", which selectors and announcements rely on.
 */
export const sectionName = (section) => String(section?.fluidConfig?.name || '').trim();
export const sectionLabel = (section, index) => {
  const name = sectionName(section);
  return name ? `Section ${index + 1} · ${name}` : `Section ${index + 1}`;
};

/**
 * Blocks that look best edge to edge (catalogue `sectionWidth: 'full'`: Moving
 * layers, Slideshow). Alone in a section with a width limit or padding, the
 * section's settings offer to make it run edge to edge.
 */
export const wantsFullSection = (type) => blockCatalogEntry(type)?.sectionWidth === 'full';

/**
 * An empty section nobody has done anything to: a ready-made section chosen for
 * it takes its place instead of landing next to it.
 */
export const isUntouchedSection = (section) => {
  const cfg = section?.fluidConfig || {};
  return !!section && !(section.blocks || []).length && !section.backgroundColor
    && !['name', 'theme', 'backgroundImage', 'backgroundVideo', 'height', 'divider', 'hidden'].some((k) => cfg[k]);
};

/**
 * 'image' or 'video' while a section waits for its background (`wantsMedia`,
 * set by ready-made sections); null once it has one, or a colour instead. The
 * editor shows a stand-in and asks for it (PhotoPrompt); the site ignores it.
 */
export const missingMedia = (section) => {
  const cfg = section?.fluidConfig || {};
  return cfg.wantsMedia && !cfg.backgroundImage && !cfg.backgroundVideo && !section.backgroundColor ? cfg.wantsMedia : null;
};

/** fluidConfig for a brand-new section: Standard width unless told otherwise. */
export const newSectionConfig = (extra = {}) => ({ ...DEFAULT_SECTION.fluidConfig, width: 'standard', ...extra });

/** Section patch that makes a section edge to edge (Full width, no padding). */
export const fullBleedPatch = (section) => ({
  fluidConfig: { ...(section?.fluidConfig || DEFAULT_SECTION.fluidConfig), width: 'full', contentWidth: undefined },
  paddingTop: 0, paddingBottom: 0, paddingLeft: 0, paddingRight: 0,
});

export function createSection(overrides = {}) {
  return {
    id: generateClientId('section'),
    ...DEFAULT_SECTION,
    blocks: [],
    order: 0,
    ...overrides,
  };
}

/**
 * Deep-clone a block with a new client ID.
 * Preserves content, fluid coords, and type — only the ID is regenerated.
 */
export function duplicateBlock(block) {
  return {
    ...block,
    id: generateClientId('block'),
    content: JSON.parse(JSON.stringify(block.content || {})),
    fluid: block.fluid ? { ...block.fluid } : undefined,
    fluidMobile: block.fluidMobile ? { ...block.fluidMobile } : undefined,
  };
}

/**
 * Deep-clone a section with a new client ID.
 * Also regenerates IDs for all nested blocks.
 */
export function duplicateSection(section) {
  return {
    ...section,
    id: generateClientId('section'),
    fluidConfig: section.fluidConfig
      ? { ...JSON.parse(JSON.stringify(section.fluidConfig)), ...(sectionName(section) ? { name: `${sectionName(section)} (copy)` } : {}) }
      : null,
    blocks: (section.blocks || []).map(duplicateBlock),
  };
}

/** True when the user is entering text (fields, contentEditable). All editor shortcuts skip these. */
export function isTextEntryTarget(target) {
  if (!target || typeof target !== 'object') return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

/**
 * True when a keyboard event target is something the user is typing into or
 * operating (text entry, buttons, menus, dialogs). Single-key editor shortcuts
 * (Delete, Space, arrows, "+", "?") must ignore these targets.
 */
export function isTypingTarget(target) {
  if (isTextEntryTarget(target)) return true;
  if (!target || typeof target !== 'object') return false;
  if (target.tagName === 'BUTTON') return true;
  return !!target.closest?.('[role="menu"], [role="dialog"], [role="listbox"]');
}
