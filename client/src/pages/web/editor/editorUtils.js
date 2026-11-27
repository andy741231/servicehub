import {
  AlignLeft, Star, Hand, Quote, Award, LayoutList, Clock, CalendarDays,
  MapPin, Images, Sparkles, MessageSquare, Mail, Video, Image as ImageIcon, MousePointerClick, SeparatorHorizontal, GalleryHorizontal,
  ListCollapse, Code, Music, Share2, MoveVertical, ClipboardList,
  Shapes, LayoutGrid, Users, FileInput, Globe, PanelTop, Stamp, Link2, Type, Table2
} from 'lucide-react';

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
 * Block catalog for the block picker. `rows` is the starting height on the
 * 80px layout grid (new blocks are then fitted to their content), `category`
 * groups the picker, `keywords` help search. Legacy 'grid' is not offered.
 */
// Categories in picker-rail order, each with a rail icon. Only categories
// that have blocks are listed (an empty rail entry is worse than none).
export const BLOCK_CATEGORIES = ['Basics', 'Media', 'Lists & features', 'Community', 'Forms', 'Embed', 'Social'];
export const CATEGORY_ICONS = {
  Basics: Shapes, Media: Images, 'Lists & features': LayoutGrid, Community: Users, Forms: FileInput, Embed: Code, Social: Globe, Chrome: PanelTop,
};
export const BLOCK_TYPES = [
  { id: 'text',         name: 'Text',         Icon: AlignLeft,     category: 'Basics',           rows: 3, description: 'Paragraphs, headings and lists', keywords: 'paragraph copy body rich' },
  { id: 'image',        name: 'Image',        Icon: ImageIcon,     category: 'Basics',           rows: 5, description: 'A photo that fills its space', keywords: 'photo picture banner full width logo poster' },
  { id: 'button',       name: 'Button',       Icon: MousePointerClick, category: 'Basics',       rows: 1, description: 'A call-to-action button', keywords: 'cta link action donate give' },
  { id: 'divider',      name: 'Divider',      Icon: SeparatorHorizontal, category: 'Basics',     rows: 1, description: 'A line between blocks', keywords: 'separator rule line hr dots' },
  { id: 'spacer',       name: 'Spacer',       Icon: MoveVertical,  category: 'Basics',           rows: 1, description: 'Empty vertical space', keywords: 'space gap blank whitespace padding' },
  { id: 'hero',         name: 'Hero',         Icon: Sparkles,      category: 'Basics',           rows: 6, description: 'Large headline with a subtitle', keywords: 'banner header title welcome' },
  { id: 'parallax-hero', name: 'Parallax hero', Icon: Sparkles,    category: 'Basics',           rows: 7, description: 'Layered full-width hero with depth', keywords: 'hero parallax banner layers scroll mouse full bleed' },
  { id: 'table',        name: 'Table',        Icon: Table2,        category: 'Basics',           rows: 5, description: 'Rows, columns, merges and rich cells', keywords: 'table data grid schedule comparison matrix rows columns nested' },
  { id: 'intro',        name: 'Introduction', Icon: Hand,          category: 'Basics',           rows: 5, description: 'Colored band with a title and button', keywords: 'call to action cta button' },
  { id: 'quote',        name: 'Quote',        Icon: Quote,         category: 'Basics',           rows: 3, description: 'Large pull quote', keywords: 'testimonial citation' },
  { id: 'gallery',      name: 'Gallery',      Icon: Images,        category: 'Media',            rows: 6, description: 'Grid of images with captions', keywords: 'photos images pictures logos' },
  { id: 'carousel',     name: 'Slideshow',    Icon: GalleryHorizontal, category: 'Media',        rows: 7, description: 'Photos one at a time, with arrows', keywords: 'carousel slider slides rotating banner' },
  { id: 'video',        name: 'Video',        Icon: Video,         category: 'Media',            rows: 7, description: 'YouTube or Vimeo video', keywords: 'youtube vimeo sermon' },
  { id: 'audio',        name: 'Audio',        Icon: Music,         category: 'Media',            rows: 2, description: 'Sermon recording or podcast player', keywords: 'sermon podcast mp3 sound recording listen' },
  { id: 'trust-bar',    name: 'Trust bar',    Icon: Award,         category: 'Lists & features', rows: 2, description: 'Short numbered proof points', keywords: 'stats numbers points' },
  { id: 'features',     name: 'Features',     Icon: Star,          category: 'Lists & features', rows: 7, description: 'Cards with an icon or number', keywords: 'cards grid services ministries' },
  { id: 'feature-cards', name: 'Feature cards', Icon: LayoutGrid,  category: 'Lists & features', rows: 7, description: 'Content, hover-reveal or icon cards', keywords: 'cards grid hover icon overlay features codrops' },
  { id: 'highlights',   name: 'Highlights',   Icon: LayoutList,    category: 'Lists & features', rows: 7, description: 'Image cards with a button', keywords: 'cards images programs' },
  { id: 'testimonials', name: 'Testimonials', Icon: MessageSquare, category: 'Lists & features', rows: 5, description: 'What people say', keywords: 'quotes reviews stories' },
  { id: 'accordion',    name: 'Accordion',    Icon: ListCollapse,  category: 'Lists & features', rows: 5, description: 'Questions that open to show answers', keywords: 'faq questions answers collapse expand toggle' },
  { id: 'split-banner', name: 'Service times',Icon: Clock,         category: 'Community',        rows: 5, description: 'Callout with a list of times', keywords: 'split banner sunday schedule worship' },
  { id: 'events',       name: 'Events',       Icon: CalendarDays,  category: 'Community',        rows: 6, description: 'Upcoming events list', keywords: 'calendar dates' },
  { id: 'form',         name: 'Form',         Icon: ClipboardList, category: 'Forms',            rows: 7, description: 'A form from the Forms app', keywords: 'signup sign up rsvp register prayer request survey' },
  { id: 'contact',      name: 'Contact',      Icon: Mail,          category: 'Forms',            rows: 6, description: 'Email, phone, address and a form', keywords: 'email phone address form' },
  { id: 'embed',        name: 'Code',         Icon: Code,          category: 'Embed',            rows: 5, description: 'Embed HTML or a widget', keywords: 'embed html iframe widget code script playlist' },
  { id: 'map',          name: 'Map',          Icon: MapPin,        category: 'Embed',            rows: 5, description: 'Location with an embedded map', keywords: 'address directions location' },
  { id: 'social',       name: 'Social links', Icon: Share2,        category: 'Social',           rows: 1, description: 'Icons linking to your social pages', keywords: 'facebook instagram youtube twitter x linkedin tiktok follow' },
  // Chrome blocks — only offered on the Header & Footer editor (chromeOnly
  // keeps them out of the page block picker).
  { id: 'nav',         name: 'Navigation',  Icon: PanelTop, category: 'Chrome', rows: 1, chromeOnly: true, description: 'Site logo, menu and button', keywords: 'header menu nav bar' },
  { id: 'logo',        name: 'Logo',        Icon: Stamp,    category: 'Chrome', rows: 1, chromeOnly: true, description: 'Brand mark and site name', keywords: 'brand logo site name' },
  { id: 'link-list',   name: 'Link list',   Icon: Link2,    category: 'Chrome', rows: 3, chromeOnly: true, description: 'A list of footer links', keywords: 'footer links menu column' },
  { id: 'footer-text', name: 'Footer text', Icon: Type,     category: 'Chrome', rows: 1, chromeOnly: true, description: 'Small footer text', keywords: 'copyright tagline contact small print' },
];
export const blockCatalogEntry = (type) => BLOCK_TYPES.find((b) => b.id === type);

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
    case 'audio':        return { title: 'Latest sermon', url: '', description: '' };
    case 'social':       return { align: 'center', links: [
      { network: 'facebook', url: '' }, { network: 'instagram', url: '' }, { network: 'youtube', url: '' },
    ] };
    case 'form':         return { formId: '', formTitle: '' };
    case 'carousel':     return { aspect: 'wide', autoplay: false, interval: '6', slides: [
      { image: '', title: 'Welcome', text: 'Add a photo and a short line for each slide.' },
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
    case 'text':         return { content: 'Start writing your content here...' };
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
    case 'video':        return { title: 'Featured Video', videoUrl: '', description: 'Add a video description...' };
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
    fluidConfig: section.fluidConfig ? JSON.parse(JSON.stringify(section.fluidConfig)) : null,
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
