/**
 * The settings of each block (shown by BlockSettingsPanel). Data only, so it can
 * be read and tested without the panel.
 *
 *  tab: 'design'  → how the block looks; on the Design tab
 *                   (no tab → Content: what the block says, shows or links to)
 *  group: 'Name'  → a collapsible group; the others come first
 *  read / write   → for a choice kept in more than one value: what is chosen
 *                   now, and what choosing another changes
 *  showWhen       → (values, the block's content): only when it does something
 *  default        → what it is while nothing is chosen; a function where that
 *                   follows from another setting
 *  draw           → (the block on the page, value, the content): shows a slider's
 *                   value while it is pulled
 *  play           → (the block on the page, the content): shows a choice there,
 *                   once, where the block stands still while it is edited
 *  fine: {…}      → few people need it: under "Fine-tune", after the setting
 *                   before it. `of` = that one's name, `hint` = what is said there
 *  places: […]    → a fixed set of things (type 'places'), each with a picture
 *                   and settings of its own
 *
 * How a choice is shown — a mix, on purpose:
 *  options: [value, 'Name', 'art']  a drawing or an icon with its name, if a
 *                   word doesn't show it (settingArt.jsx)
 *  options: [value, 'Name']         words: a speed, a size, how many
 *  preview: 'name'                  the real thing, small (previewFields.jsx)
 */
import { buttonTextSize } from '../../../site/buttonStyle';
import { parallaxLayer } from '../../../site/parallaxMath';
import {
  drawPhoto, moveOf, movementOf, phoneZoomOf, playMovement, showMove, showTextMove, textMoveOf, withMove, withMovement, withPhoneZoom, withTextMove,
  withZoom, zoomOf,
} from './parallaxMoves';
import { SHARE, drawShare } from './shareOfScreen';

export const BUTTON_VARIANTS = [['gold', 'Gold'], ['outline', 'Outline'], ['default', 'Navy']];
const ALIGN = [['left', 'Left'], ['center', 'Center'], ['right', 'Right']];
const SIZES = [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']];
const stripTags = (s) => String(s || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const buttonStyle = (key = 'buttonVariant', label = 'Button style', more) => ({ key, label, tab: 'design', type: 'select', preview: 'button', options: BUTTON_VARIANTS, ...more });
/** How big a block's buttons are, and the words on them (site/buttonStyle.js). */
const buttonSize = (more) => [
  { key: 'buttonSize', label: 'Button size', tab: 'design', type: 'select', preview: 'buttonSize', options: SIZES, default: 'medium', write: (v) => ({ buttonSize: v === 'medium' ? undefined : v }), ...more },
  { key: 'buttonTextSize', label: 'Button text size', tab: 'design', type: 'range', min: 10, max: 40, unit: 'px', default: buttonTextSize, draw: (el, v) => el.style.setProperty('--btn-text', `${v}px`), ...more },
];
/** The one button of a block that also has other things in it. */
const itsButton = (style) => [buttonStyle('buttonVariant', 'Button style', style), ...buttonSize()].map((f) => ({ ...f, group: 'Button', showWhen: (c) => !!stripTags(c.buttonText) }));
/** The size of all the buttons in a list of things with a button each. */
const theirButtons = (list, has = (x) => stripTags(x.buttonText)) => buttonSize({ group: 'Buttons', showWhen: (c) => (c[list] || []).some(has) });

/** What must stay in view of a cropped photo, kept as two numbers (in %). */
const focusAt = (x, y) => ({ read: (v) => ({ x: v[x] ?? 50, y: v[y] ?? 50 }), write: (p) => ({ [x]: p.x, [y]: p.y }) });
/** …or in one CSS position: "center", "top", "30% 40%". */
export const pointOf = (position) => {
  const words = { center: [50, 50], top: [50, 0], bottom: [50, 100], left: [0, 50], right: [100, 50] }[position || 'center'];
  const [x, y] = words || String(position).split(/\s+/).map(parseFloat);
  return { x: Number.isFinite(x) ? x : 50, y: Number.isFinite(y) ? y : 50 };
};

// ── Cards ──────────────────────────────────────────────────────────────────
// A card has a photo, an icon, a number or only words. The first and the last
// are both "content" cards; one that shows its words on hover is a type of its own.
export const cardWith = (c) => (['icon', 'number'].includes(c.cardType) ? c.cardType : c.cardType !== 'hover' && c.layout === 'text' ? 'words' : 'photo');
const withPhoto = (c) => cardWith(c) === 'photo';
const photoOver = (c) => withPhoto(c) && (c.cardType === 'hover' || c.layout === 'overlay'); // the words are on the photo
const barOver = (c) => c.cardType === 'hover' && c.effect === 'zoe'; // …on a bar that slides over it
const EFFECTS = ['Lily', 'Sadie', 'Layla', 'Oscar', 'Ruby', 'Honey', 'Zoe', 'Apollo'].map((name) => [name.toLowerCase(), name]);
// An icon and a number have the same settings, under their own names.
const markFields = (make) => [['icon', 'Icon'], ['number', 'Number']].flatMap(([kind, Name]) => make(Name, (_, c) => c.cardType === kind));
// Colours a card or table has while nobody picked one (see useLookColor).
const CARD = '.rcmi-fc-grid';
const CARD_LOOK = {
  cardBg: ['var(--rcmi-fc-bg, hsl(var(--surface)))', CARD],
  cardText: ['var(--rcmi-fc-text, hsl(var(--text-base)))', CARD],
  overText: ['var(--rcmi-fc-over-text, hsl(var(--text-inverse)))', CARD],
  accentColor: ['var(--rcmi-fc-accent, hsl(var(--accent)))', CARD],
  overlayColor: ['var(--rcmi-fc-overlay, hsl(var(--text-base)))', CARD],
  iconColor: ['var(--rcmi-fc-icon-color, var(--rcmi-fc-accent, hsl(var(--accent))))', CARD],
  iconBg: ['var(--rcmi-fc-icon-bg, color-mix(in srgb, var(--rcmi-fc-icon-color, hsl(var(--accent))) 10%, hsl(var(--surface))))', CARD],
};
/**
 * What the accent color is on in these cards, as the name of its setting. Over a
 * photo it is one thing, so it is called that; null = nothing has it. `of`: all
 * the cards (the block's content) or one.
 */
const accentOn = (of, c) => {
  const cards = of === c ? c.items || [] : [of];
  const says = (key) => cards.some((card) => stripTags(card[key]));
  const link = (asButton) => cards.some((card) => card.url && stripTags(card.buttonText) && (asButton || card.ctaStyle !== 'button'));
  if (!photoOver(c)) return says('eyebrow') || link() ? 'Accent' : null;
  if (c.cardType !== 'hover') return says('eyebrow') || link(true) ? 'Lines' : null;
  switch (c.effect) {
    case 'layla': return 'Lines';
    case 'oscar': return 'Frame';
    case 'honey': return 'Bar';
    case 'ruby': return says('text') ? 'Frame' : null;
    case 'apollo': return says('text') ? 'Line' : null;
    case 'zoe': return link() ? 'Link' : null;
    default: return null; // Lily and Sadie
  }
};
/** The colours of the cards, and of one card (`of` = its own values). */
const cardColors = (more) => [
  { key: 'cardBg', label: 'Card', type: 'color', look: CARD_LOOK.cardBg, showWhen: (_, c) => !photoOver(c) },
  { key: 'cardBg', label: 'Bar', type: 'color', look: CARD_LOOK.cardBg, showWhen: (_, c) => barOver(c) },
  { key: 'cardText', label: 'Text', type: 'color', look: CARD_LOOK.cardText, showWhen: (_, c) => !photoOver(c) || barOver(c) },
  { key: 'overText', label: 'Text', type: 'color', look: CARD_LOOK.overText, showWhen: (_, c) => photoOver(c) && !barOver(c) },
  ...['Accent', 'Lines', 'Frame', 'Bar', 'Line', 'Link'].map((label) => (
    { key: 'accentColor', label, type: 'color', look: CARD_LOOK.accentColor, showWhen: (of, c) => accentOn(of, c) === label })),
  ...markFields((Name, showWhen) => [
    { key: 'iconColor', label: Name, type: 'color', look: CARD_LOOK.iconColor, showWhen },
    { key: 'iconBg', label: `Behind the ${Name.toLowerCase()}`, type: 'color', look: CARD_LOOK.iconBg, showWhen: (of, c) => showWhen(of, c) && c.iconStyle !== 'plain' },
  ]),
].map((f) => ({ ...f, ...more }));
const cardFields = [
  { key: 'imageUrl', label: 'Photo', type: 'image', focus: focusAt('positionX', 'positionY'), showWhen: (_, c) => withPhoto(c) },
  { key: 'imageAlt', label: 'Alt text', type: 'text', placeholder: 'What the photo shows', showWhen: (_, c) => withPhoto(c) },
  { key: 'icon', label: 'Icon', type: 'icon', default: 'star', showWhen: (_, c) => c.cardType === 'icon' },
  { key: 'number', label: 'Number', type: 'text', placeholder: 'Its place in the row', showWhen: (_, c) => c.cardType === 'number' },
  { key: 'url', label: 'Link', type: 'link', placeholder: '/visit or https://…' },
  { key: 'ctaStyle', label: 'Show the link as', type: 'select', options: [['text', 'Text'], ['button', 'Button']] },
  ...cardColors({ group: 'Colors' }),
];

const slideFields = [
  { key: 'image', label: 'Photo', type: 'image', focus: focusAt('positionX', 'positionY') },
  { key: 'scale', label: 'Zoom', type: 'range', min: 100, max: 250, step: 5, unit: '%' },
  { key: 'alt', label: 'Alt text', type: 'text', placeholder: 'What the photo shows' },
  { key: 'contentAlign', label: 'Text alignment', type: 'select', options: ALIGN, default: 'center' },
  { key: 'buttonLink', label: 'Button link', type: 'link', placeholder: '/visit' },
  { ...buttonStyle(), tab: undefined },
  { key: 'mobileImage', label: 'Photo', type: 'image', standIn: 'image', focus: focusAt('mobilePositionX', 'mobilePositionY'), group: 'On phones' },
  { key: 'mobileScale', label: 'Zoom', type: 'range', min: 100, max: 250, step: 5, unit: '%', group: 'On phones' },
];

/** Of a block that is a share of the screen high. */
const screenHeight = (more) => ({
  key: 'height', label: 'Height', tab: 'design', type: 'range', min: SHARE.min, max: SHARE.max, unit: '%', default: SHARE.usual,
  ends: ['A third of the screen', 'All of it'], draw: drawShare, ...more,
});

const PHOTO_SHAPES = { wide: ['Wide', 'ratio-wide'], normal: ['Normal', 'ratio-normal'], square: ['Square', 'ratio-square'], tall: ['Tall', 'ratio-tall'] };

// ── Parallax ───────────────────────────────────────────────────────────────
// What each photo keeps, and what that means: parallaxMoves.js.
const parallaxPhoto = (photo, label) => ({
  label,
  picture: (c) => c[`${photo}ImageUrl`],
  itemFields: [
    {
      key: `${photo}ImageUrl`, label: 'Photo', type: 'image', focus: focusAt(`${photo}PositionX`, `${photo}PositionY`),
      // Older ones that stood still only had the back one.
      write: (url, c) => ({ [`${photo}ImageUrl`]: url, ...(c.mode === 'static' && photo !== 'bg' ? withMovement(c, 'still') : {}) }),
    },
    {
      key: `${photo}Scale`, label: 'Zoom', type: 'range', min: 100, max: 250, step: 5, unit: '%', showWhen: (c) => !!c[`${photo}ImageUrl`],
      read: (c) => Math.round(zoomOf(c, photo)), write: (v, c) => withZoom(c, photo, v), draw: (el, v, c) => drawPhoto(el, photo, { ...c, ...withZoom(c, photo, v) }),
    },
  ],
});
const moves = (c) => movementOf(c) !== 'still';
const MOVING = { of: 'Movement', hint: 'How far each one goes. Above 0 it stays behind the page, as if far away; below 0 it runs ahead, as if close.' };
const parallaxMove = { tab: 'design', type: 'range', min: -30, max: 30, unit: '%', default: 0, fine: MOVING };
const photoMove = (photo, label) => ({
  ...parallaxMove, key: `${photo}Speed`, label, showWhen: (c) => moves(c) && !!c[`${photo}ImageUrl`],
  read: (c) => Math.round(moveOf(c, photo)), write: (v, c) => withMove(c, photo, v), draw: (el, v, c) => showMove(el, photo, { ...c, ...withMove(c, photo, v) }),
});

// ── Logo ───────────────────────────────────────────────────────────────────
// Its picture and its words are changed on the page.
const LOGO_WORDS = { title: '.leading-tight > :first-child', subtitle: '.public-brand-subtitle > :first-child' };
const numberIn = (key) => (c) => Number(c[key]) || undefined; // an earlier editor kept '' for none
const logoWords = (which, group, size, showWhen) => [
  { key: `${which}Font`, label: 'Font', type: 'font', look: LOGO_WORDS[which] },
  { key: `${which}Size`, label: 'Size', type: 'range', min: 8, max: 48, unit: 'px', default: () => size, read: numberIn(`${which}Size`), draw: (el, v) => { const text = el.querySelector(LOGO_WORDS[which]); if (text) text.style.fontSize = `${v}px`; } },
  { key: `${which}Color`, label: 'Color', type: 'color', look: ['currentColor', LOGO_WORDS[which]] },
].map((f) => ({ ...f, group, showWhen }));
/** That of the header (HeaderFooterPopover) and one in the footer. */
export const LOGO_SETTINGS = [
  {
    key: 'height', label: 'Picture size', type: 'range', min: 16, max: 160, step: 2, unit: 'px', default: () => 32, showWhen: (c) => !!c.imageUrl, read: numberIn('height'),
    write: (height) => ({ height, width: undefined }), // as wide as it then is
    draw: (el, v) => Object.assign(el.querySelector('img').style, { height: `${v}px`, width: 'auto' }),
  },
  ...logoWords('title', 'Title', 14),
  { key: 'subtitleOn', label: 'Show it', type: 'checkbox', default: true, group: 'Subtitle' },
  ...logoWords('subtitle', 'Subtitle', 9, (c) => c.subtitleOn !== false),
].map((f) => ({ ...f, tab: 'design' }));

/** Per block type. A `list` manages the items of an array in the content. */
export const BLOCK_SETTINGS = {
  logo: LOGO_SETTINGS,
  'link-list': [{
    key: 'links', label: 'Links', one: 'link', type: 'list', summary: (l) => stripTags(l.label), make: () => ({ label: 'New link', href: '/' }),
    itemFields: [{ key: 'href', label: 'Link', type: 'link', placeholder: '/about or https://…' }],
  }],
  'footer-text': [{ key: 'size', label: 'Text size', tab: 'design', type: 'select', options: [['sm', 'Normal'], ['xs', 'Small']] }],
  hero: [
    { key: 'backgroundImage', label: 'Background photo', type: 'image' },
    { key: 'buttonLink', label: 'Button link', type: 'link', placeholder: '/visit' },
    ...itsButton(),
  ],
  image: [
    { key: 'url', label: 'Image', type: 'image', focus: { read: (c) => pointOf(c.focus), write: (p) => ({ focus: p.x === 50 && p.y === 50 ? 'center' : `${p.x}% ${p.y}%` }), when: (c) => c.fit !== 'contain' } },
    { key: 'alt', label: 'Alt text', type: 'text', placeholder: 'What it shows, for screen readers' },
    { key: 'caption', label: 'Caption', type: 'text', placeholder: 'Optional' },
    { key: 'link', label: 'Link', type: 'link', placeholder: '/about or https://…' },
    { key: 'fit', label: 'Fit', tab: 'design', type: 'select', options: [['cover', 'Fill the space', 'fit-fill'], ['contain', 'Show all of it', 'fit-whole']] },
  ],
  button: [
    { key: 'buttonLink', label: 'Button link', type: 'link', placeholder: '/give' },
    buttonStyle(),
    ...buttonSize(),
    { key: 'align', label: 'Alignment', tab: 'design', type: 'select', options: [...ALIGN, ['full', 'Full width']], default: 'center' },
  ],
  carousel: [
    {
      key: 'aspect', label: 'Shape', tab: 'design', type: 'select',
      options: [['wide', ...PHOTO_SHAPES.wide], ['landscape', ...PHOTO_SHAPES.normal], ['tall', ...PHOTO_SHAPES.tall], ['fill', 'Block', 'ratio-block'], ['screen', 'Screen', 'ratio-screen']],
      read: (c) => (c.heightMode === 'vh' ? 'screen' : c.aspect),
      write: (v) => (v === 'screen' ? { heightMode: 'vh' } : { heightMode: 'aspect', aspect: v }),
    },
    screenHeight({ showWhen: (c) => c.heightMode === 'vh' }),
    { key: 'transition', label: 'Next slide', tab: 'design', type: 'select', options: [['fade', 'Fades in'], ['slide', 'Slides in']] },
    { key: 'showArrows', label: 'Arrows', tab: 'design', type: 'checkbox', default: true },
    { key: 'showDots', label: 'Dots', tab: 'design', type: 'checkbox', default: true },
    {
      key: 'globalScrimStops', label: 'Darken the photos', tab: 'design', type: 'darken', photo: (c) => c.slides?.find((s) => s.image)?.image,
      read: (c) => ({ stops: c.globalScrim ? c.globalScrimStops || [{ color: '#000000', opacity: 0, position: 0 }, { color: '#000000', opacity: 65, position: 100 }] : [], type: c.globalScrimType || 'linear', angle: c.globalScrimAngle ?? 180 }),
      write: (v) => ({ globalScrim: v.stops.length > 0, ...(v.stops.length ? { globalScrimStops: v.stops, globalScrimType: v.type, globalScrimAngle: v.angle } : {}) }),
    },
    {
      key: 'slides', label: 'Slides', one: 'slide', type: 'list', summary: (sl) => stripTags(sl.title), picture: (sl) => ({ image: sl.image }), itemFields: slideFields,
      make: () => ({ image: '', title: 'New slide', text: '', positionX: 50, positionY: 50, scale: 100, mobileScale: 100, mobilePositionX: 50, mobilePositionY: 50, contentAlign: 'center' }),
    },
    { key: 'autoplay', label: 'Play by itself', group: 'Playback', type: 'checkbox' },
    { key: 'interval', label: 'Seconds per slide', group: 'Playback', type: 'select', options: [['4', '4'], ['6', '6'], ['8', '8'], ['10', '10']], default: '6', showWhen: (c) => c.autoplay === true },
    { key: 'pauseOnHover', label: 'Pause while pointed at', group: 'Playback', type: 'checkbox', default: true, showWhen: (c) => c.autoplay === true },
    { key: 'loop', label: 'Start again after the last', group: 'Playback', type: 'checkbox', default: true },
    { key: 'randomStart', label: 'Start with a random slide', group: 'Playback', type: 'checkbox' },
    ...theirButtons('slides'),
  ],
  'feature-cards': [
    {
      key: 'cardType', label: 'Card with', tab: 'design', type: 'select',
      options: [['photo', 'Photo', 'card-photo'], ['icon', 'Icon', 'card-icon'], ['number', 'Number', 'card-number'], ['words', 'Text only', 'card-words']],
      read: cardWith,
      write: (v, c) => (v === 'words' ? { cardType: 'content', layout: 'text' } : v === 'photo' ? { cardType: 'content', layout: c.layout && c.layout !== 'text' ? c.layout : 'image-top' } : { cardType: v }),
    },
    {
      key: 'layout', label: 'Photo', tab: 'design', type: 'select', showWhen: withPhoto,
      options: [['image-top', 'On top', 'photo-top'], ['overlay', 'Behind', 'photo-behind'], ['horizontal', 'Beside', 'photo-beside'], ['hover', 'Reveal', 'photo-hover', 'The text appears when you point at the photo']],
      read: (c) => (c.cardType === 'hover' ? 'hover' : c.layout),
      write: (v) => (v === 'hover' ? { cardType: 'hover' } : { cardType: 'content', layout: v }),
    },
    { key: 'effect', label: 'How the text appears (point at one)', tab: 'design', type: 'select', preview: 'effect', options: EFFECTS, photo: (c) => c.items?.find((i) => i.imageUrl)?.imageUrl, showWhen: (c) => c.cardType === 'hover' },
    { key: 'imageRatio', label: 'Photo shape', tab: 'design', type: 'select', options: [['16-9', ...PHOTO_SHAPES.wide], ['4-3', ...PHOTO_SHAPES.normal], ['1-1', ...PHOTO_SHAPES.square], ['3-4', ...PHOTO_SHAPES.tall]], showWhen: (c) => withPhoto(c) && (c.cardType === 'hover' || c.layout !== 'horizontal') },
    { key: 'columns', label: 'Side by side', tab: 'design', type: 'select', options: [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']], default: '3' },
    ...cardColors({ tab: 'design', group: 'Card colors' }),
    { key: 'overlayColor', label: 'Over the photo', tab: 'design', group: 'Card colors', type: 'color', look: CARD_LOOK.overlayColor, showWhen: photoOver },
    { key: 'overlayOpacity', label: 'How dark', tab: 'design', group: 'Card colors', type: 'range', min: 0, max: 100, step: 5, unit: '%', default: 50, showWhen: (c) => c.cardType !== 'hover' && photoOver(c) },
    { key: 'cardRadius', label: 'Corners', tab: 'design', group: 'Card size and corners', type: 'range', min: 0, max: 40, step: 2, unit: 'px' },
    { key: 'cardMaxWidth', label: 'Maximum card width (0 = none)', tab: 'design', group: 'Card size and corners', type: 'range', min: 0, max: 800, step: 10, unit: 'px' },
    { key: 'cardAlignment', label: 'Card alignment', tab: 'design', group: 'Card size and corners', type: 'select', options: ALIGN, showWhen: (c) => Number(c.cardMaxWidth) > 0 },
    ...markFields((Name, showWhen) => [
      { key: 'iconStyle', label: `Behind the ${Name.toLowerCase()}`, type: 'select', options: [['circle', 'Circle', 'circle'], ['rounded', 'Square', 'square'], ['plain', 'Nothing', 'none']] },
      { key: 'iconSize', label: 'Size', type: 'select', options: [['sm', 'Small'], ['md', 'Medium'], ['lg', 'Large']], default: 'md' },
      { key: 'iconAlign', label: `${Name} alignment`, type: 'select', options: ALIGN, default: 'center' },
      { key: 'textAlign', label: 'Text alignment', type: 'select', options: ALIGN, default: 'center' },
      { key: 'iconHover', label: 'When pointed at', type: 'select', options: [['none', 'Nothing'], ['zoom', 'Grows'], ['tilt', 'Tilts'], ['spin', 'Spins'], ['fill', 'Fills with color'], ['lift', 'Lifts the card']] },
    ].map((f) => ({ ...f, tab: 'design', group: `${Name}s`, showWhen }))),
    ...theirButtons('items', (card) => card.url && stripTags(card.buttonText) && card.ctaStyle === 'button'),
    {
      key: 'items', label: 'Cards', one: 'card', type: 'list', summary: (item) => stripTags(item.title), itemFields: cardFields,
      picture: (item, i, c) => ({ photo: { image: item.imageUrl }, icon: { icon: item.icon || 'star' }, number: { text: item.number || String(i + 1) }, words: null })[cardWith(c)],
      make: () => ({ eyebrow: 'NEW', title: 'New card', text: 'Describe this card.', imageUrl: '', imageAlt: '', positionX: 50, positionY: 50, icon: 'star', url: '', buttonText: '', ctaStyle: 'text', cardBg: '', cardText: '', accentColor: '', iconColor: '', iconBg: '' }),
    },
    { key: 'headingLevel', label: 'Heading level', group: 'More', type: 'select', options: [['h2', 'H2'], ['h3', 'H3'], ['h4', 'H4']], default: 'h3' },
    { key: 'linkNewTab', label: 'Open links in a new tab', group: 'More', type: 'checkbox' },
  ],
  'parallax-hero': [
    {
      key: 'mode', label: 'Movement', tab: 'design', type: 'select', preview: 'movement', options: [['still', 'Still'], ['little', 'A little'], ['lot', 'A lot']],
      read: movementOf, write: (v, c) => withMovement(c, v), play: playMovement,
    },
    { key: 'parallaxMode', label: 'The photos move with', tab: 'design', type: 'select', options: [['scroll', 'Scrolling', 'wheel'], ['mouse', 'The mouse', 'pointer']], showWhen: moves },
    photoMove('bg', 'Background'),
    photoMove('mid', 'Middle'),
    photoMove('fg', 'Front'),
    {
      ...parallaxMove, key: 'contentSpeed', label: 'Text', showWhen: moves,
      read: (c) => Math.round(textMoveOf(c)), write: (v, c) => withTextMove(c, v), draw: (el, v, c) => showTextMove(el, { ...c, ...withTextMove(c, v) }),
    },
    screenHeight(),
    { key: 'contentAlign', label: 'Text alignment', tab: 'design', type: 'select', options: ALIGN, default: 'center' },
    {
      key: 'scrimStops', label: 'Darken the photos', tab: 'design', type: 'darken', photo: (c) => c.bgImageUrl,
      read: (c) => ({ stops: c.scrimStops || [], type: c.scrimType || 'linear', angle: c.scrimAngle ?? 180 }),
      write: (v) => ({ scrimStops: v.stops, scrimType: v.type, scrimAngle: v.angle }),
    },
    {
      key: 'photos', label: 'Photos', type: 'places', hint: 'In the middle and in front: pictures with a see-through background (PNG), like people or a skyline.',
      places: [parallaxPhoto('bg', 'Background'), parallaxPhoto('mid', 'Middle'), parallaxPhoto('fg', 'Front')],
    },
    {
      key: 'bgMobileImageUrl', label: 'Photo', type: 'image', standIn: 'bgImageUrl', group: 'On phones',
      focus: { read: (c) => { const { posX, posY } = parallaxLayer(c, 'bg', true); return { x: posX, y: posY }; }, write: (p) => ({ bgMobilePositionX: p.x, bgMobilePositionY: p.y }) },
    },
    {
      key: 'bgMobileScale', label: 'Zoom', type: 'range', min: 100, max: 250, step: 5, unit: '%', group: 'On phones', showWhen: (c) => !!c.bgImageUrl,
      read: (c) => Math.round(phoneZoomOf(c)), write: (v, c) => withPhoneZoom(c, v), draw: (el, v, c) => drawPhoto(el, 'bg', { ...c, ...withPhoneZoom(c, v) }),
    },
    { key: 'mobileIntensity', label: 'Movement', type: 'range', min: 0, max: 100, step: 5, unit: '%', group: 'On phones', ends: ['Still', 'As on computers'], showWhen: (c) => moves(c) && c.parallaxMode !== 'mouse' },
    buttonStyle('buttonVariant', 'First button', { group: 'Buttons', showWhen: (c) => !!stripTags(c.buttonText) }),
    buttonStyle('button2Variant', 'Second button', { group: 'Buttons', showWhen: (c) => !!stripTags(c.button2Text) }),
    ...buttonSize({ group: 'Buttons', showWhen: (c) => !!stripTags(c.buttonText || c.button2Text) }),
  ],
  table: [
    { key: 'theme', label: 'Colors', tab: 'design', type: 'select', preview: 'table', options: [['minimal', 'Light'], ['sand', 'Sand'], ['accent', 'Gold'], ['primary', 'Navy'], ['dark', 'Dark']], read: (c) => (c.theme === 'secondary' ? 'sand' : c.theme) }, // they look the same
    { key: 'striped', label: 'Striped rows', tab: 'design', type: 'checkbox', default: true },
    { key: 'bordered', label: 'Lines around every cell', tab: 'design', type: 'checkbox' },
    { key: 'headerBg', label: 'Heading row', tab: 'design', group: 'Table colors', type: 'color', look: ['var(--rcmi-tbl-head-bg)'] },
    { key: 'headerText', label: 'Heading text', tab: 'design', group: 'Table colors', type: 'color', look: ['var(--rcmi-tbl-head-text)'] },
    { key: 'bodyBg', label: 'Rows', tab: 'design', group: 'Table colors', type: 'color', look: ['var(--rcmi-tbl-body-bg)'] },
    { key: 'bodyText', label: 'Text', tab: 'design', group: 'Table colors', type: 'color', look: ['var(--rcmi-tbl-body-text)'] },
    { key: 'textAlign', label: 'Text alignment', tab: 'design', group: 'Table size and alignment', type: 'select', options: ALIGN },
    { key: 'headerAlign', label: 'Heading alignment', tab: 'design', group: 'Table size and alignment', type: 'select', options: [['', 'Same'], ...ALIGN] },
    { key: 'minWidth', label: 'Minimum width (0 = none)', tab: 'design', group: 'Table size and alignment', type: 'range', min: 0, max: 1200, step: 20, unit: 'px' },
    { key: 'mobileMode', label: 'On phones', type: 'select', options: [['scroll', 'Scroll sideways', 'sideways'], ['stack', 'Rows as cards', 'stacked']] },
    { key: 'colHeader', label: 'First column is a heading', type: 'checkbox' },
    { key: 'caption', label: 'Caption', type: 'text', placeholder: 'Optional' },
  ],
  divider: [
    { key: 'style', label: 'Style', tab: 'design', type: 'select', options: [['line', 'Line', 'divider-line'], ['dots', 'Dots', 'divider-dots'], ['space', 'Just space', 'divider-space']] },
    { key: 'width', label: 'Length', tab: 'design', type: 'select', options: [['full', 'Full width'], ['short', 'Short']], showWhen: (c) => (c.style || 'line') === 'line' },
  ],
  accordion: [
    { key: 'openFirst', label: 'First answer open', type: 'checkbox' },
    { key: 'oneAtATime', label: 'One answer open at a time', type: 'checkbox' },
    { key: 'icon', label: 'Sign', tab: 'design', type: 'select', options: [['chevron', 'Chevron', 'chevron'], ['plus', 'Plus', 'plus'], ['arrow', 'Arrow', 'arrow'], ['none', 'None', 'none']] },
    { key: 'iconSide', label: 'Side of the sign', tab: 'design', type: 'select', options: [['left', 'Left'], ['right', 'Right']], default: 'right', showWhen: (c) => c.icon !== 'none' },
    { key: 'spacing', label: 'Space between rows', tab: 'design', type: 'select', options: [['compact', 'Compact'], ['normal', 'Normal'], ['roomy', 'Roomy']], default: 'normal' },
    { key: 'dividers', label: 'Lines between questions', tab: 'design', type: 'checkbox', default: true },
    { key: 'items', label: 'Questions', one: 'question', type: 'list', summary: (q) => stripTags(q.question) },
  ],
  embed: [
    { key: 'code', label: 'Code to embed', type: 'code', placeholder: '<iframe src="https://…"></iframe>' },
    { key: 'height', label: 'Height (px)', type: 'number', min: 80, max: 2000, default: 360 },
    { key: 'label', label: 'Name', type: 'text', placeholder: 'e.g. Sermon playlist', hint: 'For people using a screen reader.' },
  ],
  shape: [
    { key: 'shape', label: 'Shape', tab: 'design', type: 'select', options: [['rounded', 'Rounded', 'shape-rounded'], ['rectangle', 'Rectangle', 'shape-rectangle'], ['circle', 'Circle', 'shape-circle'], ['pill', 'Pill', 'shape-pill'], ['triangle', 'Triangle', 'shape-triangle'], ['diamond', 'Diamond', 'shape-diamond'], ['blob', 'Blob', 'shape-blob']] },
    { key: 'fill', label: 'Color', tab: 'design', type: 'color', look: ['hsl(var(--accent))'] },
  ],
  marquee: [
    { key: 'direction', label: 'Moves', tab: 'design', type: 'select', options: [['left', 'Left', 'left'], ['right', 'Right', 'right']] },
    { key: 'speed', label: 'Speed', tab: 'design', type: 'select', options: [['slow', 'Slow'], ['medium', 'Medium'], ['fast', 'Fast']], default: 'medium' },
    { key: 'size', label: 'Text size', tab: 'design', type: 'select', options: SIZES, default: 'medium' },
    { key: 'separator', label: 'Between the phrases', type: 'text', placeholder: '✦' },
  ],
  newsletter: [
    { key: 'buttonText', label: 'Button text', type: 'text', placeholder: 'Sign up' },
    { key: 'inputPlaceholder', label: 'Hint in the box', type: 'text', placeholder: 'Email address' },
    buttonStyle(),
  ],
  'embed-url': [
    { key: 'url', label: 'Link', type: 'text', placeholder: 'https://open.spotify.com/…', hint: 'YouTube, Vimeo, Spotify, SoundCloud, Loom or Google Calendar.' },
    { key: 'height', label: 'Height (px)', type: 'number', min: 80, max: 2000, placeholder: 'Automatic' },
    { key: 'label', label: 'Name', type: 'text', placeholder: 'e.g. Sunday playlist', hint: 'For people using a screen reader.' },
  ],
  search: [
    { key: 'placeholder', label: 'Hint in the box', type: 'text', placeholder: 'Search this site' },
  ],
  audio: [
    { key: 'url', label: 'Audio file', type: 'media', kind: 'audio' },
    { key: 'allowDownload', label: 'Offer a download', type: 'checkbox' },
  ],
  social: [
    { key: 'links', label: 'Links', type: 'social' },
    { key: 'align', label: 'Alignment', tab: 'design', type: 'select', options: ALIGN, default: 'center' },
  ],
  form: [{ key: 'formId', label: 'Form', type: 'hubForm' }],
  'trust-bar': [{ key: 'items', label: 'Items', type: 'list', summary: (i) => stripTags(i.label), picture: (i) => ({ text: i.number || '–' }) }],
  'split-banner': [
    { key: 'buttonLink', label: 'Button link', type: 'link', placeholder: '/contact' },
    { key: 'times', label: 'Service times', one: 'time', type: 'list', summary: (t) => `${t.label || ''} — ${t.value || ''}` },
    ...itsButton(),
  ],
  events: [{ key: 'items', label: 'Events', one: 'event', type: 'list', summary: (e) => stripTags(e.title), picture: (e) => ({ text: e.date || '–' }) }],
  quote: [
    { key: 'buttonLink', label: 'Button link', type: 'link', placeholder: '/visit' },
    ...itsButton({ default: 'outline' }),
  ],
  map: [
    { key: 'address', label: 'Address', type: 'text' },
    { key: 'zoom', label: 'Zoom', type: 'range', min: 3, max: 20, step: 1, unit: '', default: 15, ends: ['Region', 'Building'] },
    { key: 'directions', label: 'Link to directions', type: 'checkbox' },
    { key: 'embedUrl', label: 'Google Maps embed link', type: 'text', placeholder: 'https://www.google.com/maps/embed?…', hint: 'Used instead of the address.', group: 'More' },
    { key: 'mapType', label: 'View', tab: 'design', type: 'select', options: [['map', 'Map'], ['satellite', 'Satellite']] },
    { key: 'grayscale', label: 'Black and white', tab: 'design', type: 'checkbox' },
    { key: 'height', label: 'Height', tab: 'design', type: 'range', min: 200, max: 900, step: 10, unit: 'px', default: 310 },
  ],
  intro: [
    { key: 'buttonLink', label: 'Button link', type: 'link', placeholder: '/about' },
    ...itsButton(),
  ],
  features: [
    { key: 'numbered', label: 'Show numbers instead of icons', tab: 'design', type: 'checkbox' },
    { key: 'items', label: 'Features', one: 'feature', type: 'list', summary: (f) => stripTags(f.title) },
  ],
  highlights: [...theirButtons('items'), {
    key: 'items', label: 'Highlights', one: 'highlight', type: 'list', summary: (h) => stripTags(h.title), picture: (h) => ({ image: h.image }),
    hint: 'What each photo shows, for screen readers.', line: 'imageAlt', itemFields: [{ key: 'imageAlt', label: 'Alt text', placeholder: 'What it shows' }],
  }],
  gallery: [
    { key: 'layout', label: 'Layout', tab: 'design', type: 'select', options: [['photos', 'Photos', 'gallery-photos'], ['logos', 'Logos', 'gallery-logos', 'Whole images, small and grey']] },
    { key: 'columns', label: 'Side by side', tab: 'design', type: 'select', options: [['', 'Auto'], ['2', '2'], ['3', '3'], ['4', '4'], ['6', '6']] },
    { key: 'aspect', label: 'Photo shape', tab: 'design', type: 'select', options: [['', 'Auto', 'ratio-any'], ['wide', ...PHOTO_SHAPES.wide], ['landscape', ...PHOTO_SHAPES.normal], ['square', ...PHOTO_SHAPES.square], ['portrait', ...PHOTO_SHAPES.tall]], showWhen: (c) => c.layout !== 'logos' },
    {
      key: 'images', label: 'Photos', one: 'photo', type: 'list', summary: (g) => stripTags(g.caption) || g.alt, picture: (g) => ({ image: g.url }),
      hint: 'What each photo shows, for screen readers.', line: 'alt', itemFields: [{ key: 'alt', label: 'Alt text', placeholder: 'What it shows' }],
    },
  ],
  testimonials: [{
    key: 'testimonials', label: 'Testimonials', one: 'testimonial', type: 'list', summary: (t) => stripTags(t.name),
    picture: (t) => (t.avatar ? { image: t.avatar } : { text: stripTags(t.name).slice(0, 1).toUpperCase() || '–' }),
    itemFields: [{ key: 'avatar', label: 'Photo of the person', type: 'image' }],
  }],
  contact: [
    { key: 'formId', label: 'Form', type: 'hubForm' },
    { key: 'emailLabel', label: 'Name of the email line', type: 'text', placeholder: 'Email', group: 'More' },
    { key: 'phoneLabel', label: 'Name of the phone line', type: 'text', placeholder: 'Phone', group: 'More' },
    { key: 'addressLabel', label: 'Name of the address line', type: 'text', placeholder: 'Address', group: 'More' },
  ],
  video: [
    { key: 'videoUrl', label: 'YouTube or Vimeo link', type: 'text', placeholder: 'https://www.youtube.com/watch?v=…' },
    { key: 'videoFile', label: 'Or a video file (up to 50 MB)', type: 'media', kind: 'video' },
    { key: 'poster', label: 'Cover picture', type: 'image' },
  ],
};

/** What a slider stands on while nothing is chosen. */
export const usual = (f, of) => (typeof f.default === 'function' ? f.default(of) : f.default ?? f.min);
/** What the panel marks as chosen: the value, or what the block does without one. */
export function chosen(f, of) {
  const value = f.read ? f.read(of) : of[f.key];
  if (f.type === 'checkbox') return (value ?? f.default) === true;
  if (f.type === 'range') return value ?? usual(f, of);
  return String(value || f.default || f.options[0][0]);
}
/** What choosing `value` changes in the content. */
export const change = (f, value, of) => (f.write ? f.write(value, of) : { [f.key]: value });
