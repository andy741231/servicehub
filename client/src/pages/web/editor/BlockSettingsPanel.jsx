/**
 * Block content settings (shown in the editor inspector's Content tab) —
 * settings that can't be edited in place on the canvas:
 * URLs, styles, toggles, and removing/reordering list items. Text, images and
 * link labels are edited directly on the block (see siteEditBridge.jsx).
 *
 */
import { useEffect, useRef, useState } from 'react';
import { LinkInput } from './LinkPicker';
import { ArrowUp, ArrowDown, Trash2, Upload, Loader2, Images, Plus, ChevronDown, ChevronRight } from 'lucide-react';
import api from '../../../utils/api';
import { blockCatalogEntry } from './editorUtils';
import AssetLibrary from './AssetLibrary';
import ColorPicker from '../../../components/ColorPicker';
import IconPicker from './IconPicker';
import FocalPointPicker from './FocalPointPicker';

export const BUTTON_VARIANTS = [['gold', 'Gold'], ['outline', 'Outline'], ['default', 'Navy']];
const ALIGN_OPTIONS = [['left', 'Left'], ['center', 'Center'], ['right', 'Right']];
const CARD_EFFECTS = [['lily', 'Lily'], ['sadie', 'Sadie'], ['layla', 'Layla'], ['oscar', 'Oscar'], ['ruby', 'Ruby'], ['honey', 'Honey'], ['zoe', 'Zoe'], ['apollo', 'Apollo']];
const IMAGE_RATIOS = [['16-9', 'Wide 16:9'], ['4-3', 'Landscape 4:3'], ['1-1', 'Square'], ['3-4', 'Portrait 3:4']];
const featureItemFields = [
  { key: 'imageUrl', label: 'Image', type: 'image', showWhenItem: (c) => c.cardType !== 'icon' },
  { key: 'imageAlt', label: 'Image alt text', type: 'text', showWhenItem: (c) => c.cardType !== 'icon' },
  { key: 'positionX', label: 'Focal point', type: 'focalPoint', xKey: 'positionX', yKey: 'positionY', imageKey: 'imageUrl', showWhenItem: (c) => c.cardType !== 'icon' },
  { key: 'icon', label: 'Icon', type: 'icon', showWhenItem: (c) => c.cardType === 'icon' },
  { key: 'url', label: 'Card URL', type: 'text', placeholder: '/visit or https://…' },
  { key: 'ctaStyle', label: 'CTA style', type: 'select', options: [['text', 'Text link'], ['button', 'Button']] },
  { key: 'cardBg', label: 'Card background', type: 'color' },
  { key: 'cardText', label: 'Card text', type: 'color' },
  { key: 'accentColor', label: 'Accent', type: 'color' },
  { key: 'iconColor', label: 'Icon color', type: 'color', showWhenItem: (c) => c.cardType === 'icon' },
  { key: 'iconBg', label: 'Icon background', type: 'color', showWhenItem: (c) => c.cardType === 'icon' },
];
const slideItemFields = [
  { key: 'alt', label: 'Image alt text (blank = the title)' },
  { key: 'scale', label: 'Scale', type: 'range', min: 100, max: 250, step: 5, suffix: '%' },
  { key: 'positionX', label: 'Focal point', type: 'focalPoint', xKey: 'positionX', yKey: 'positionY', imageKey: 'image' },
  { key: 'mobileImage', label: 'Mobile image (optional)', type: 'image' },
  { key: 'mobileScale', label: 'Mobile scale', type: 'range', min: 100, max: 250, step: 5, suffix: '%' },
  { key: 'mobilePositionX', label: 'Mobile focal point', type: 'focalPoint', xKey: 'mobilePositionX', yKey: 'mobilePositionY', imageKey: 'mobileImage' },
  { key: 'contentAlign', label: 'Text alignment', type: 'select', options: ALIGN_OPTIONS },
  { key: 'buttonLink', label: 'Button link', type: 'text', placeholder: '/visit' },
  { key: 'buttonVariant', label: 'Button style', type: 'select', options: BUTTON_VARIANTS },
];

const SOCIAL_NAMES = { facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', x: 'X (Twitter)', linkedin: 'LinkedIn', tiktok: 'TikTok', email: 'Email', website: 'Website' };
// Blocks with nothing to set here, and what to do instead.
const NO_SETTINGS_NOTE = {
  spacer: 'A spacer is empty space. Drag its bottom edge on the page to make it taller or shorter.',
};

const stripTags = (s) => String(s || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

/** Per block type: non-inline settings. `list` entries manage array items. */
export const BLOCK_SETTINGS = {
  hero: [
    { key: 'backgroundImage', label: 'Background image', type: 'image' },
    { key: 'buttonLink', label: 'Button link (type the button label on the block)', type: 'text', placeholder: '/visit' },
    { key: 'buttonVariant', label: 'Button style', type: 'select', options: BUTTON_VARIANTS },
  ],
  image: [
    { key: 'url', label: 'Image', type: 'image' },
    { key: 'alt', label: 'Alt text (describes the image for people using screen readers)', type: 'text', placeholder: 'e.g. Families sharing a meal in the courtyard' },
    { key: 'fit', label: 'Sizing', type: 'select', options: [['cover', 'Fill the block (crops the edges)'], ['contain', 'Show the whole image']] },
    { key: 'focus', label: 'Keep in view when cropping', type: 'select', options: [['center', 'Center'], ['top', 'Top'], ['bottom', 'Bottom'], ['left', 'Left'], ['right', 'Right']] },
    { key: 'caption', label: 'Caption (optional)', type: 'text' },
    { key: 'link', label: 'Link (optional)', type: 'text', placeholder: '/about or https://…' },
  ],
  button: [
    { key: 'buttonLink', label: 'Button link (type the label on the block)', type: 'text', placeholder: '/give' },
    { key: 'buttonVariant', label: 'Button style', type: 'select', options: BUTTON_VARIANTS },
    { key: 'align', label: 'Alignment', type: 'select', options: [['center', 'Center'], ['left', 'Left'], ['right', 'Right']] },
  ],
  carousel: [
    { key: 'heightMode', label: 'Height mode', type: 'select', options: [['aspect', 'Fixed shape'], ['vh', 'Viewport height']] },
    { key: 'aspect', label: 'Shape', type: 'select', options: [['wide', 'Wide 16:9'], ['landscape', 'Landscape 4:3'], ['tall', 'Portrait 3:4'], ['fill', 'Fill the block']], showWhen: (c) => c.heightMode !== 'vh' },
    { key: 'height', label: 'Height', type: 'range', min: 30, max: 100, step: 5, suffix: 'vh', showWhen: (c) => c.heightMode === 'vh' },
    { key: 'transition', label: 'Transition', type: 'select', options: [['fade', 'Fade'], ['slide', 'Slide']] },
    { key: 'loop', label: 'Loop back to the first slide', type: 'checkbox', default: true },
    { key: 'pauseOnHover', label: 'Pause autoplay on hover/focus', type: 'checkbox', default: true },
    { key: 'randomStart', label: 'Start on a random slide (public site only)', type: 'checkbox' },
    { key: 'showArrows', label: 'Show arrows', type: 'checkbox', default: true },
    { key: 'showDots', label: 'Show dots', type: 'checkbox', default: true },
    { key: 'autoplay', label: 'Advance automatically (off for people who prefer reduced motion)', type: 'checkbox' },
    { key: 'interval', label: 'Seconds per slide', type: 'select', options: [['6', '6'], ['4', '4'], ['8', '8'], ['10', '10']] },
    { key: 'globalScrim', label: 'Use a darkening scrim on every slide', type: 'checkbox' },
    { key: 'globalScrimStops', label: 'Scrim', type: 'gradient', typeKey: 'globalScrimType', angleKey: 'globalScrimAngle', showWhen: (c) => c.globalScrim === true },
    {
      key: 'slides', label: 'Slides', type: 'list', summary: (sl, i) => stripTags(sl.title) || `Slide ${i + 1}`,
      itemFields: slideItemFields,
      make: () => ({ image: '', title: 'New slide', text: '', positionX: 50, positionY: 50, scale: 100, mobileScale: 100, mobilePositionX: 50, mobilePositionY: 50, contentAlign: 'center' }),
    },
  ],
  'feature-cards': [
    { key: 'cardType', label: 'Card type', type: 'select', options: [['content', 'Content'], ['hover', 'Hover reveal'], ['icon', 'Icon']] },
    { key: 'layout', label: 'Layout', type: 'select', options: [['image-top', 'Image top'], ['overlay', 'Overlay'], ['horizontal', 'Horizontal'], ['text', 'Text only']], showWhen: (c) => c.cardType === 'content' },
    { key: 'effect', label: 'Hover effect', type: 'select', options: CARD_EFFECTS, showWhen: (c) => c.cardType === 'hover' },
    { key: 'imageRatio', label: 'Image ratio', type: 'select', options: IMAGE_RATIOS, showWhen: (c) => c.cardType !== 'icon' },
    { key: 'columns', label: 'Columns', type: 'select', options: [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']] },
    { key: 'headingLevel', label: 'Heading level', type: 'select', options: [['h2', 'H2'], ['h3', 'H3'], ['h4', 'H4']] },
    { key: 'cardRadius', label: 'Corner radius', type: 'range', min: 0, max: 40, step: 2, suffix: 'px' },
    { key: 'cardMaxWidth', label: 'Maximum card width (0 = automatic)', type: 'range', min: 0, max: 800, step: 10, suffix: 'px' },
    { key: 'cardAlignment', label: 'Card alignment', type: 'select', options: ALIGN_OPTIONS, showWhen: (c) => Number(c.cardMaxWidth) > 0 },
    { key: 'linkNewTab', label: 'Open card links in a new tab', type: 'checkbox' },
    { key: 'cardBg', label: 'Card background', type: 'color', showWhen: (c) => c.cardType !== 'hover' },
    { key: 'cardText', label: 'Card text', type: 'color', showWhen: (c) => c.cardType !== 'hover' },
    { key: 'accentColor', label: 'Accent color', type: 'color' },
    { key: 'overlayColor', label: 'Overlay color', type: 'color', showWhen: (c) => c.cardType !== 'icon' },
    { key: 'overlayOpacity', label: 'Overlay opacity', type: 'range', min: 0, max: 100, step: 5, suffix: '%', showWhen: (c) => c.cardType !== 'icon' },
    { key: 'iconStyle', label: 'Icon style', type: 'select', options: [['circle', 'Circle'], ['rounded', 'Rounded square'], ['plain', 'Plain']], showWhen: (c) => c.cardType === 'icon' },
    { key: 'iconSize', label: 'Icon size', type: 'select', options: [['sm', 'Small'], ['md', 'Medium'], ['lg', 'Large']], showWhen: (c) => c.cardType === 'icon' },
    { key: 'iconAlign', label: 'Icon alignment', type: 'select', options: ALIGN_OPTIONS, showWhen: (c) => c.cardType === 'icon' },
    { key: 'textAlign', label: 'Text alignment', type: 'select', options: ALIGN_OPTIONS, showWhen: (c) => c.cardType === 'icon' },
    { key: 'iconHover', label: 'Icon hover effect', type: 'select', options: [['none', 'None'], ['zoom', 'Zoom'], ['tilt', 'Tilt'], ['spin', 'Spin'], ['fill', 'Fill'], ['lift', 'Lift card']], showWhen: (c) => c.cardType === 'icon' },
    { key: 'iconColor', label: 'Icon color', type: 'color', showWhen: (c) => c.cardType === 'icon' },
    { key: 'iconBg', label: 'Icon background', type: 'color', showWhen: (c) => c.cardType === 'icon' },
    { key: 'items', label: 'Cards', type: 'list', summary: (item, i) => stripTags(item.title) || `Card ${i + 1}`, itemFields: featureItemFields, make: () => ({ eyebrow: 'NEW', title: 'New card', text: 'Describe this card.', imageUrl: '', imageAlt: '', positionX: 50, positionY: 50, icon: 'star', url: '', buttonText: '', ctaStyle: 'text', cardBg: '', cardText: '', accentColor: '', iconColor: '', iconBg: '' }) },
  ],
  'parallax-hero': [
    { key: 'mode', label: 'Mode', type: 'select', options: [['parallax', 'Parallax'], ['static', 'Static']], group: 'Layout & motion' },
    { key: 'parallaxMode', label: 'Motion source', type: 'select', options: [['scroll', 'Scroll'], ['mouse', 'Mouse']], showWhen: (c) => c.mode !== 'static', group: 'Layout & motion' },
    { key: 'height', label: 'Height', type: 'range', min: 30, max: 100, step: 5, suffix: 'vh', group: 'Layout & motion' },
    { key: 'contentAlign', label: 'Content alignment', type: 'select', options: ALIGN_OPTIONS, group: 'Layout & motion' },
    { key: 'contentSpeed', label: 'Content speed', type: 'range', min: -2, max: 2, step: 0.1, suffix: '×', showWhen: (c) => c.mode !== 'static', group: 'Layout & motion' },
    { key: 'bgImageUrl', label: 'Background image', type: 'image', group: 'Background layer' },
    { key: 'bgScale', label: 'Background scale', type: 'range', min: 100, max: 250, step: 5, suffix: '%', group: 'Background layer' },
    { key: 'bgPositionX', label: 'Background focal point', type: 'focalPoint', xKey: 'bgPositionX', yKey: 'bgPositionY', imageKey: 'bgImageUrl', group: 'Background layer' },
    { key: 'bgSpeed', label: 'Background speed', type: 'range', min: -2, max: 2, step: 0.1, suffix: '×', showWhen: (c) => c.mode !== 'static', group: 'Background layer' },
    { key: 'midImageUrl', label: 'Middle layer image', type: 'image', group: 'Middle layer (optional)' },
    { key: 'midScale', label: 'Middle scale', type: 'range', min: 100, max: 250, step: 5, suffix: '%', group: 'Middle layer (optional)' },
    { key: 'midPositionX', label: 'Middle focal point', type: 'focalPoint', xKey: 'midPositionX', yKey: 'midPositionY', imageKey: 'midImageUrl', group: 'Middle layer (optional)' },
    { key: 'midSpeed', label: 'Middle speed', type: 'range', min: -2, max: 2, step: 0.1, suffix: '×', showWhen: (c) => c.mode !== 'static', group: 'Middle layer (optional)' },
    { key: 'fgImageUrl', label: 'Foreground image', type: 'image', group: 'Foreground layer (optional)' },
    { key: 'fgScale', label: 'Foreground scale', type: 'range', min: 100, max: 250, step: 5, suffix: '%', group: 'Foreground layer (optional)' },
    { key: 'fgPositionX', label: 'Foreground focal point', type: 'focalPoint', xKey: 'fgPositionX', yKey: 'fgPositionY', imageKey: 'fgImageUrl', group: 'Foreground layer (optional)' },
    { key: 'fgSpeed', label: 'Foreground speed', type: 'range', min: -2, max: 2, step: 0.1, suffix: '×', showWhen: (c) => c.mode !== 'static', group: 'Foreground layer (optional)' },
    { key: 'mobileIntensity', label: 'Mobile motion intensity', type: 'range', min: 0, max: 100, step: 5, suffix: '%', group: 'Phones' },
    { key: 'bgMobileImageUrl', label: 'Mobile background image', type: 'image', group: 'Phones' },
    { key: 'bgMobileScale', label: 'Mobile scale', type: 'range', min: 100, max: 250, step: 5, suffix: '%', group: 'Phones' },
    { key: 'bgMobilePositionX', label: 'Mobile focal point', type: 'focalPoint', xKey: 'bgMobilePositionX', yKey: 'bgMobilePositionY', imageKey: 'bgMobileImageUrl', group: 'Phones' },
    { key: 'scrimStops', label: 'Scrim', type: 'gradient', typeKey: 'scrimType', angleKey: 'scrimAngle', group: 'Scrim (darkening)' },
    { key: 'buttonVariant', label: 'Button style', type: 'select', options: BUTTON_VARIANTS, group: 'Buttons' },
    { key: 'button2Variant', label: 'Second button style', type: 'select', options: BUTTON_VARIANTS, group: 'Buttons' },
  ],
  table: [
    { key: 'theme', label: 'Theme', type: 'select', options: [['minimal', 'Minimal'], ['primary', 'Primary'], ['accent', 'Accent'], ['secondary', 'Secondary'], ['dark', 'Dark'], ['sand', 'Sand']] },
    { key: 'headerBg', label: 'Header background', type: 'color' },
    { key: 'headerText', label: 'Header text', type: 'color' },
    { key: 'bodyBg', label: 'Body background', type: 'color' },
    { key: 'bodyText', label: 'Body text', type: 'color' },
    { key: 'striped', label: 'Stripe alternate rows', type: 'checkbox', default: true },
    { key: 'bordered', label: 'Show full cell borders', type: 'checkbox' },
    { key: 'colHeader', label: 'First column is a row header', type: 'checkbox' },
    { key: 'mobileMode', label: 'Small screens', type: 'select', options: [['scroll', 'Scroll sideways'], ['stack', 'Stack rows as cards']] },
    { key: 'minWidth', label: 'Minimum table width (0 = automatic)', type: 'range', min: 0, max: 1200, step: 20, suffix: 'px' },
    { key: 'textAlign', label: 'Body text alignment', type: 'select', options: ALIGN_OPTIONS },
    { key: 'headerAlign', label: 'Header alignment', type: 'select', options: [['', 'Inherit'], ...ALIGN_OPTIONS] },
    { key: 'caption', label: 'Caption', type: 'text' },
  ],
  divider: [
    { key: 'style', label: 'Style', type: 'select', options: [['line', 'Line'], ['dots', 'Dots'], ['space', 'Empty space (spacer)']] },
    { key: 'width', label: 'Line width', type: 'select', options: [['full', 'Full width'], ['short', 'Short, centred']] },
  ],
  accordion: [
    { key: 'openFirst', label: 'Show the first answer open', type: 'checkbox' },
    { key: 'oneAtATime', label: 'Open one answer at a time', type: 'checkbox' },
    { key: 'icon', label: 'Icon', type: 'select', options: [['chevron', 'Chevron'], ['plus', 'Plus'], ['arrow', 'Arrow'], ['none', 'None']] },
    { key: 'iconSide', label: 'Icon side', type: 'select', options: [['right', 'Right'], ['left', 'Left']] },
    { key: 'spacing', label: 'Row spacing', type: 'select', options: [['normal', 'Normal'], ['compact', 'Compact'], ['roomy', 'Roomy']] },
    { key: 'dividers', label: 'Lines between questions', type: 'checkbox', default: true },
    { key: 'items', label: 'Questions', type: 'list', summary: (q, i) => stripTags(q.question) || `Question ${i + 1}` },
  ],
  embed: [
    { key: 'code', label: 'Embed code (HTML or an <iframe>)', type: 'code', placeholder: '<iframe src="https://…"></iframe>' },
    { key: 'height', label: 'Height (px)', type: 'number', min: 80, max: 2000, default: 360 },
    { key: 'label', label: 'Name for screen readers (e.g. "Sermon playlist")', type: 'text', placeholder: 'Embedded content' },
  ],
  shape: [
    { key: 'shape', label: 'Shape', type: 'select', options: [['rounded', 'Rounded rectangle'], ['rectangle', 'Rectangle'], ['circle', 'Circle'], ['pill', 'Pill'], ['triangle', 'Triangle'], ['diamond', 'Diamond'], ['blob', 'Blob']] },
    { key: 'fill', label: 'Color', type: 'color' },
  ],
  marquee: [
    { key: 'speed', label: 'Speed', type: 'select', options: [['slow', 'Slow'], ['medium', 'Medium'], ['fast', 'Fast']] },
    { key: 'direction', label: 'Direction', type: 'select', options: [['left', 'Right to left'], ['right', 'Left to right']] },
    { key: 'size', label: 'Text size', type: 'select', options: [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']] },
    { key: 'separator', label: 'Separator', type: 'text', placeholder: '✦' },
  ],
  newsletter: [
    { key: 'buttonText', label: 'Button text', type: 'text', placeholder: 'Sign up' },
    { key: 'buttonVariant', label: 'Button style', type: 'select', options: BUTTON_VARIANTS },
    { key: 'inputPlaceholder', label: 'Email field hint', type: 'text', placeholder: 'Email address' },
  ],
  'embed-url': [
    { key: 'url', label: 'Link (YouTube, Vimeo, Spotify, SoundCloud, Loom, Google Calendar)', type: 'text', placeholder: 'https://open.spotify.com/…' },
    { key: 'height', label: 'Height (px, optional)', type: 'number', min: 80, max: 2000 },
    { key: 'label', label: 'Name for screen readers', type: 'text', placeholder: 'e.g. "Sunday playlist"' },
  ],
  search: [
    { key: 'placeholder', label: 'Hint in the box', type: 'text', placeholder: 'Search this site' },
  ],
  audio: [
    { key: 'url', label: 'Audio file (MP3, M4A, WAV or OGG)', type: 'media', kind: 'audio' },
    { key: 'allowDownload', label: 'Offer a download link', type: 'checkbox' },
  ],
  social: [
    { key: 'align', label: 'Alignment', type: 'select', options: [['center', 'Center'], ['left', 'Left'], ['right', 'Right']] },
    {
      key: 'links', label: 'Links (empty ones are hidden on the site)', type: 'list', summary: (l) => SOCIAL_NAMES[l.network] || 'Link',
      itemFields: [
        { key: 'network', label: 'Network', type: 'select', options: Object.entries(SOCIAL_NAMES) },
        { key: 'url', label: 'Address', placeholder: 'https://…' },
      ],
    },
  ],
  form: [{ key: 'formId', label: 'Form (from the Forms app)', type: 'hubForm' }],
  'trust-bar': [{ key: 'items', label: 'Items', type: 'list', summary: (i) => `${i.number || ''} ${stripTags(i.label)}` }],
  'split-banner': [
    { key: 'buttonLink', label: 'Button link', type: 'text', placeholder: '/contact' },
    { key: 'buttonVariant', label: 'Button style', type: 'select', options: BUTTON_VARIANTS },
    { key: 'times', label: 'Service times', type: 'list', summary: (t) => `${t.label || ''} — ${t.value || ''}` },
  ],
  events: [{ key: 'items', label: 'Events', type: 'list', summary: (e) => `${e.date || ''} · ${stripTags(e.title)}` }],
  // Quote background is set in the Design tab (one place for every block).
  quote: [
    { key: 'buttonLink', label: 'Button link (type the button label on the block)', type: 'text', placeholder: '/visit' },
    { key: 'buttonVariant', label: 'Button style', type: 'select', options: BUTTON_VARIANTS, default: 'outline' },
  ],
  map: [
    { key: 'address', label: 'Address', type: 'text' },
    { key: 'embedUrl', label: 'Map embed URL (optional — overrides the address)', type: 'text', placeholder: 'https://www.google.com/maps/embed?…' },
    { key: 'zoom', label: 'Zoom (3 = region, 15 = streets, 18 = buildings)', type: 'number', min: 3, max: 20, default: 15 },
    { key: 'mapType', label: 'Map type', type: 'select', options: [['map', 'Map'], ['satellite', 'Satellite']] },
    { key: 'height', label: 'Height (px)', type: 'number', min: 200, max: 900, default: 310 },
    { key: 'grayscale', label: 'Black and white', type: 'checkbox' },
    { key: 'directions', label: 'Show a "Get directions" link', type: 'checkbox' },
  ],
  intro: [
    { key: 'buttonLink', label: 'Button link', type: 'text', placeholder: '/about' },
    { key: 'buttonVariant', label: 'Button style', type: 'select', options: BUTTON_VARIANTS },
  ],
  features: [
    { key: 'numbered', label: 'Show numbers instead of icons', type: 'checkbox' },
    { key: 'items', label: 'Features', type: 'list', summary: (f) => stripTags(f.title) },
  ],
  highlights: [{
    key: 'items', label: 'Highlights', type: 'list', summary: (h) => stripTags(h.title),
    itemFields: [{ key: 'imageAlt', label: 'Image alt text (blank = the title)' }],
  }],
  gallery: [
    { key: 'layout', label: 'Layout', type: 'select', options: [['photos', 'Photo grid'], ['logos', 'Logo strip (whole images, small, greyscale)']] },
    { key: 'columns', label: 'Columns on wide screens', type: 'select', options: [['', 'Automatic'], ['2', '2'], ['3', '3'], ['4', '4'], ['6', '6']] },
    { key: 'aspect', label: 'Photo shape', type: 'select', options: [['', 'Same height (default)'], ['landscape', 'Landscape 4:3'], ['square', 'Square'], ['portrait', 'Portrait 3:4'], ['wide', 'Wide 16:9']] },
  {
    key: 'images', label: 'Images', type: 'list', summary: (g, i) => stripTags(g.caption) || g.alt || `Image ${i + 1}`,
    itemFields: [{ key: 'alt', label: 'Alt text (describes the image for screen readers)' }],
  }],
  testimonials: [{
    key: 'testimonials', label: 'Testimonials', type: 'list', summary: (t) => stripTags(t.name),
    itemFields: [{ key: 'avatar', label: 'Avatar URL' }],
  }],
  contact: [
    { key: 'formId', label: 'Form (from the Forms app)', type: 'hubForm' },
    { key: 'emailLabel', label: 'Email label', type: 'text', placeholder: 'Email' },
    { key: 'phoneLabel', label: 'Phone label', type: 'text', placeholder: 'Phone' },
    { key: 'addressLabel', label: 'Address label', type: 'text', placeholder: 'Address' },
  ],
  video: [
    { key: 'videoUrl', label: 'YouTube or Vimeo URL', type: 'text', placeholder: 'https://www.youtube.com/watch?v=…' },
    { key: 'videoFile', label: 'Or upload a video (MP4 or WebM, up to 50 MB)', type: 'media', kind: 'video' },
    { key: 'poster', label: 'Thumbnail (shown before it plays)', type: 'image' },
  ],
};

export const hasBlockSettings = (type) => (BLOCK_SETTINGS[type] || []).length > 0;

/** Raw code (embed block): kept exactly as typed — committed on blur. */
function CodeInput({ value, onCommit, placeholder, label }) {
  const [text, setText] = useState(value || '');
  useEffect(() => { setText(value || ''); }, [value]);
  return (
    <textarea
      className="w-full mt-1 px-2.5 py-2 text-xs font-mono leading-relaxed border border-border rounded-md bg-surface text-text-base focus:outline-none focus:ring-2 focus:ring-primary resize-y"
      rows={8}
      spellCheck={false}
      value={text}
      placeholder={placeholder}
      aria-label={label}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => { if (text !== (value || '')) onCommit(text); }}
    />
  );
}

/** Number field, committed on blur / Enter and clamped. */
function NumberInput({ value, onCommit, min, max, placeholder }) {
  const [text, setText] = useState(value ?? '');
  useEffect(() => { setText(value ?? ''); }, [value]);
  const commit = () => {
    if (String(text) === String(value ?? '')) return;
    if (String(text).trim() === '') return onCommit(undefined);
    let n = Number(text);
    if (!Number.isFinite(n)) { setText(value ?? ''); return undefined; }
    if (min != null) n = Math.max(min, n);
    if (max != null) n = Math.min(max, n);
    return onCommit(n);
  };
  return (
    <input
      className={`${inputCls} mt-1`}
      type="number"
      inputMode="numeric"
      value={text}
      min={min}
      max={max}
      placeholder={placeholder}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
    />
  );
}

const inputCls = 'w-full px-2.5 py-1.5 text-sm border border-border rounded-md bg-surface text-text-base focus:outline-none focus:ring-2 focus:ring-primary';

// Comma-separated list. Keeps its own text while typing (re-joining on every
// keystroke would swallow a trailing ", ") and commits on blur / Enter.
function CsvInput({ value, onCommit }) {
  const joined = value.join(', ');
  const [text, setText] = useState(joined);
  useEffect(() => { setText(joined); }, [joined]);
  const commit = () => onCommit(text.split(',').map((s) => s.trim()).filter(Boolean));
  return (
    <input
      className={`${inputCls} mt-1`}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
    />
  );
}

/**
 * Image setting (e.g. a hero background): preview, upload to the asset
 * library, or paste an address. Uploading used to be impossible here — the
 * only option was typing a URL.
 */
export function ImageField({ label, value, onChange, kind = 'image' }) {
  const isVideo = kind === 'video';
  const isAudio = kind === 'audio';
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [text, setText] = useState(value || '');
  const [showLibrary, setShowLibrary] = useState(false);
  useEffect(() => { setText(value || ''); }, [value]);
  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true); setError('');
    try {
      const form = new FormData();
      form.append('file', file);
      const { data } = await api.post('/web/assets', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      onChange(data.url);
    } catch {
      setError('Upload failed — check the file type and size.');
    } finally { setBusy(false); }
  };
  const commit = () => { if (text.trim() !== (value || '')) onChange(text.trim() || undefined); };
  return (
    <div>
      <div className="text-xs font-medium text-muted mb-1">{label}</div>
      {value && (isAudio
        ? <audio src={value} controls preload="none" className="w-full mb-2" />
        : isVideo
        ? <video src={value} muted playsInline preload="metadata" className="w-full h-28 object-cover rounded-md border border-border mb-2 bg-surface-raised" aria-hidden="true" />
        : <img src={value} alt="" className="w-full h-28 object-cover rounded-md border border-border mb-2" />)}
      <div className="flex gap-2">
        <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[36px] text-sm font-medium rounded-md bg-primary text-primary-foreground hover:bg-primary-hover disabled:opacity-60">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />} {value ? `Change ${isAudio ? 'file' : kind}` : `Upload ${isAudio ? 'audio' : kind}`}
        </button>
        <button type="button" onClick={() => setShowLibrary((v) => !v)} aria-expanded={showLibrary} className={`px-3 py-2 min-h-[36px] text-sm rounded-md border inline-flex items-center gap-1.5 ${showLibrary ? 'border-primary text-primary bg-primary-light' : 'border-border text-muted hover:bg-surface-raised'}`} title={`Choose ${isVideo ? 'a video' : isAudio ? 'an audio file' : 'an image'} you've already uploaded`}><Images className="w-4 h-4" /> Library</button>
        {value && <button type="button" onClick={() => onChange(undefined)} className="px-3 py-2 min-h-[36px] text-sm rounded-md border border-border text-muted hover:bg-surface-raised">Remove</button>}
      </div>
      {showLibrary && <div className="mt-2"><AssetLibrary kind={kind} selected={value} onPick={(url) => { onChange(url); setShowLibrary(false); }} /></div>}
      <input
        className={`${inputCls} mt-2`}
        value={text}
        placeholder={`or paste ${isVideo ? 'a video' : isAudio ? 'an audio file' : 'an image'} address`}
        aria-label={`${label} URL`}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
      />
      {error && <p className="mt-1 text-xs text-danger" role="alert">{error}</p>}
      <input ref={inputRef} type="file" accept={isVideo ? 'video/mp4,video/webm' : isAudio ? 'audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/ogg' : 'image/*'} onChange={upload} className="hidden" aria-hidden="true" tabIndex={-1} />
    </div>
  );
}

/** Hex color setting using the shared picker; one undo step per committed change. */
function SettingsColorField({ label, value, onCommit, presets }) {
  const isHex = /^#[0-9a-f]{6}$/i.test(value || '');
  const [draft, setDraft] = useState(null);
  const draftRef = useRef(null);
  const commitDraft = () => {
    const d = draftRef.current;
    draftRef.current = null;
    setDraft(null);
    if (d && d.toLowerCase() !== (value || '').toLowerCase()) onCommit(d);
  };
  return (
    <div className="mt-1">
      <div className="flex items-center gap-2">
        <ColorPicker
          value={draft || (isHex ? value : '#ffffff')}
          empty={!draft && !isHex}
          label={label}
          allowAlpha={false}
          presets={presets}
          onChange={(v, meta) => {
            if (meta?.preset) {
              draftRef.current = null;
              setDraft(null);
              onCommit(v);
            } else {
              draftRef.current = v;
              setDraft(v);
            }
          }}
          onClose={commitDraft}
        />
        <input
          className={`${inputCls} flex-1`}
          value={value || ''}
          placeholder="Default"
          aria-label={label}
          onChange={(e) => onCommit(e.target.value)}
        />
        {value && <button type="button" className="text-xs text-muted hover:text-text-base" onClick={() => onCommit(undefined)}>Reset</button>}
      </div>
    </div>
  );
}

/** Slider that previews live but commits once on pointer-up / blur. */
function RangeField({ label, value, min = 0, max = 100, step = 1, suffix = '', onCommit }) {
  const actual = value ?? min;
  const [local, setLocal] = useState(actual);
  useEffect(() => { setLocal(actual); }, [actual]);
  const commit = () => { if (Number(local) !== Number(actual)) onCommit(Number(local)); };
  return (
    <div className="mt-1">
      <div className="flex items-center gap-2">
        <input
          type="range"
          className="flex-1 accent-primary"
          min={min}
          max={max}
          step={step}
          value={local}
          aria-label={label}
          onChange={(e) => setLocal(e.target.value)}
          onPointerUp={commit}
          onBlur={commit}
          onKeyUp={(e) => { if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) commit(); }}
        />
        <span className="w-16 text-right text-xs text-muted tabular-nums">{local}{suffix}</span>
      </div>
    </div>
  );
}

const SCRIM_PRESETS = {
  none: [],
  soft: [{ color: '#000000', opacity: 0, position: 0 }, { color: '#000000', opacity: 35, position: 100 }],
  dark: [{ color: '#000000', opacity: 15, position: 0 }, { color: '#000000', opacity: 70, position: 100 }],
  left: [{ color: '#000000', opacity: 70, position: 0 }, { color: '#000000', opacity: 0, position: 100 }],
  full: [{ color: '#000000', opacity: 55, position: 0 }, { color: '#000000', opacity: 55, position: 100 }],
};

function GradientField({ field, content, onUpdateContent, presets }) {
  const stops = Array.isArray(content[field.key]) ? content[field.key] : [];
  const typeKey = field.typeKey || 'scrimType';
  const angleKey = field.angleKey || 'scrimAngle';
  const updateStops = (next) => onUpdateContent({ [field.key]: next });
  const updateStop = (i, patch) => updateStops(stops.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const preset = (name) => {
    const angle = name === 'left' ? 90 : 180;
    onUpdateContent({ [field.key]: SCRIM_PRESETS[name].map((s) => ({ ...s })), [angleKey]: angle, [typeKey]: 'linear' });
  };
  return (
    <div className="mt-1 space-y-2 rounded-md border border-border p-2">
      <div className="flex flex-wrap gap-1">
        {[['none', 'None'], ['soft', 'Soft bottom'], ['dark', 'Dark bottom'], ['left', 'Left fade'], ['full', 'Full dark']].map(([id, label]) => (
          <button key={id} type="button" className="px-2 py-1 text-[11px] rounded border border-border hover:bg-surface-raised" onClick={() => preset(id)}>{label}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-muted">Type
          <select className={`${inputCls} mt-0.5`} value={content[typeKey] || 'linear'} onChange={(e) => onUpdateContent({ [typeKey]: e.target.value })}>
            <option value="linear">Linear</option><option value="radial">Radial</option>
          </select>
        </label>
        <label className="text-xs text-muted">Angle
          <input className={`${inputCls} mt-0.5`} type="number" min="0" max="360" value={content[angleKey] ?? 180} disabled={(content[typeKey] || 'linear') === 'radial'} onChange={(e) => onUpdateContent({ [angleKey]: Number(e.target.value) })} />
        </label>
      </div>
      {stops.map((stop, i) => (
        // Two rows per stop: the colour gets the full width (a 4-column row
        // truncated the hex to "#eadf"), then opacity / position with "%" as
        // an input suffix so the labels don't wrap.
        <div key={i} className="space-y-1.5 border-t border-border-soft pt-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted">Stop {i + 1}</span>
            <button type="button" className="w-8 h-8 flex items-center justify-center rounded hover:bg-danger-light text-danger disabled:opacity-30" disabled={stops.length <= 2} onClick={() => updateStops(stops.filter((_, j) => j !== i))} aria-label={`Remove stop ${i + 1}`} title="Remove stop"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
          <SettingsColorField label={`Stop ${i + 1} colour`} value={stop.color} presets={presets} onCommit={(v) => updateStop(i, { color: v || '#000000' })} />
          <div className="grid grid-cols-2 gap-2">
            {[['opacity', 'Opacity'], ['position', 'Position']].map(([k, l]) => (
              <label key={k} className="text-[11px] text-muted">{l}
                <span className="relative block mt-0.5">
                  <input className={`${inputCls} pr-7`} type="number" min="0" max="100" value={stop[k] ?? 0} onChange={(e) => updateStop(i, { [k]: Number(e.target.value) })} />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-subtle pointer-events-none" aria-hidden="true">%</span>
                </span>
              </label>
            ))}
          </div>
        </div>
      ))}
      {stops.length < 3 && <button type="button" className="text-xs text-primary hover:underline" onClick={() => updateStops([...stops, { color: '#000000', opacity: 50, position: 100 }])}>+ Add stop</button>}
    </div>
  );
}

function ItemFieldControl({ f, item, update, presets, rootContent }) {
  if (f.showWhenItem && !f.showWhenItem(rootContent, item)) return null;
  if (f.type === 'image') return <ImageField key={f.key} label={f.label} value={item[f.key]} onChange={(v) => update(f.key, v)} />;
  if (f.type === 'color') return <div key={f.key} className="mt-1.5"><div className="text-xs text-muted">{f.label}</div><SettingsColorField label={f.label} value={item[f.key]} presets={presets} onCommit={(v) => update(f.key, v)} /></div>;
  if (f.type === 'range') return <div key={f.key} className="mt-1.5"><div className="text-xs text-muted">{f.label}</div><RangeField label={f.label} value={item[f.key] ?? f.min} min={f.min} max={f.max} step={f.step} suffix={f.suffix} onCommit={(v) => update(f.key, v)} /></div>;
  if (f.type === 'focalPoint') {
    return <div key={f.key} className="mt-1.5"><div className="text-xs text-muted">{f.label}</div><FocalPointPicker x={item[f.xKey || 'positionX'] ?? 50} y={item[f.yKey || 'positionY'] ?? 50} imageUrl={item[f.imageKey || 'imageUrl'] || item.image || item.imageUrl} onChange={(p) => update(f.xKey || 'positionX', p.x, { [f.yKey || 'positionY']: p.y })} /></div>;
  }
  if (f.type === 'icon') return <div key={f.key} className="mt-1.5"><div className="text-xs text-muted">{f.label}</div><IconPicker value={item[f.key]} onChange={(v) => update(f.key, v)} label={f.label} /></div>;
  if (f.type === 'select') {
    return (
      <label key={f.key} className="block mt-1.5 text-xs text-muted">{f.label}
        <select className={`${inputCls} mt-0.5`} value={item[f.key] || f.options[0][0]} onChange={(e) => update(f.key, e.target.value)}>
          {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
    );
  }
  if (f.type === 'checkbox') {
    return <label key={f.key} className="flex items-center gap-2 mt-2 text-xs text-muted"><input type="checkbox" checked={item[f.key] === true} onChange={(e) => update(f.key, e.target.checked)} />{f.label}</label>;
  }
  return (
    <label key={f.key} className="block mt-1.5 text-xs text-muted">{f.label}
      {(/link$/i.test(f.key) || (f.key === 'url' && /URL/.test(f.label || '')))
        ? <LinkInput className={`${inputCls} mt-0.5`} value={item[f.key]} placeholder={f.placeholder} onChange={(v) => update(f.key, v)} />
        : <input className={`${inputCls} mt-0.5`} value={item[f.key] || ''} placeholder={f.placeholder} onChange={(e) => update(f.key, e.target.value)} />}
    </label>
  );
}

function ListField({ field, items, onChange, presets, rootContent }) {
  const collapsible = (field.itemFields?.length || 0) > 2;
  const [expanded, setExpanded] = useState(0);
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const updateItem = (i, key, value, extra) => {
    onChange(items.map((it, j) => (j === i ? { ...it, [key]: value, ...(extra || {}) } : it)));
  };
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <div className="text-xs font-medium text-muted">{field.label}</div>
        {field.make && (
          <button type="button" className="text-xs text-primary hover:underline" onClick={() => { onChange([...items, field.make()]); setExpanded(items.length); }}>+ Add</button>
        )}
      </div>
      {items.length === 0 && <p className="text-xs text-subtle italic">None yet — use “+ Add” on the block or above.</p>}
      <ul className="space-y-1.5">
        {items.map((item, i) => {
          const open = !collapsible || expanded === i;
          return (
            <li key={i} className="border border-border rounded-md p-2">
              <div className="flex items-center gap-1">
                {collapsible && (
                  <button type="button" onClick={() => setExpanded(open ? -1 : i)} className="w-7 h-8 flex items-center justify-center rounded hover:bg-surface-raised" aria-label={open ? 'Collapse item' : 'Expand item'}>
                    {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  </button>
                )}
                <span className="flex-1 text-sm text-text-base truncate" title={field.summary(item, i)}>{field.summary(item, i) || `Item ${i + 1}`}</span>
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="w-8 h-8 flex items-center justify-center rounded hover:bg-surface-raised disabled:opacity-30" aria-label="Move up" title="Move up"><ArrowUp className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === items.length - 1} className="w-8 h-8 flex items-center justify-center rounded hover:bg-surface-raised disabled:opacity-30" aria-label="Move down" title="Move down"><ArrowDown className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} className="w-8 h-8 flex items-center justify-center rounded hover:bg-danger-light text-danger" aria-label="Remove item" title="Remove item"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
              {open && field.itemFields?.map((f) => (
                <ItemFieldControl key={f.key} f={f} item={item} presets={presets} rootContent={rootContent} update={(key, value, extra) => updateItem(i, key, value, extra)} />
              ))}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Pick a form from the Hub's Forms app (GET /api/forms). Stores its id (the
 * stable key; slugs live inside each form) and title for display.
 */
function HubFormField({ label, value, onPick }) {
  const [forms, setForms] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    api.get('/forms')
      .then(({ data }) => { if (alive) setForms((data?.forms || data || []).map((f) => ({ id: f.id, title: f.title || 'Untitled form' }))); })
      .catch(() => { if (alive) { setForms([]); setError('Could not load forms.'); } });
    return () => { alive = false; };
  }, []);
  const missing = value && forms && !forms.some((f) => f.id === value);
  return (
    <div>
      <label className="block text-xs font-medium text-muted">{label}
        <select
          className={`${inputCls} mt-1`}
          value={value || ''}
          disabled={!forms}
          onChange={(e) => { const f = forms.find((x) => x.id === e.target.value); onPick(f ? { formId: f.id, formTitle: f.title } : { formId: undefined, formTitle: undefined }); }}
        >
          <option value="">{forms ? 'No form' : 'Loading forms…'}</option>
          {(forms || []).map((f) => <option key={f.id} value={f.id}>{f.title}</option>)}
        </select>
      </label>
      {missing && <p className="mt-1 text-xs text-danger" role="alert">The chosen form was deleted — pick another.</p>}
      {error && <p className="mt-1 text-xs text-danger" role="alert">{error}</p>}
      <p className="mt-1 text-xs text-subtle">
        Submissions go to Forms → Submissions. <a href="/hub-admin/forms" target="_blank" rel="noreferrer" className="text-primary hover:underline">Create or edit forms</a>
      </p>
    </div>
  );
}

/** Human-readable block type name, e.g. "split-banner" → "Split banner". */
export const blockTypeLabel = (type) => {
  // Same name as the block picker (e.g. split-banner → "Service times");
  // the hover label, inspector and layers used to say "Split banner".
  const named = blockCatalogEntry(type)?.name;
  if (named) return named;
  const t = String(type || 'block').replace(/-/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** The settings form for one block (labels wrap their inputs). */
export function BlockContentSettings({ block, onUpdateContent, presets }) {
  const fields = BLOCK_SETTINGS[block.type] || [];
  const c = block.content || {};
  const set = (key, value) => onUpdateContent({ [key]: value });

  if (fields.length === 0) {
    return <p className="text-sm text-muted">{NO_SETTINGS_NOTE[block.type] || 'Everything in this block is edited directly on the page — click its text to type.'}</p>;
  }
  const renderField = (f) => {
        if (f.showWhen && !f.showWhen(c)) return null;
        if (f.type === 'color') return <div key={f.key}><div className="text-xs font-medium text-muted">{f.label}</div><SettingsColorField label={f.label} value={c[f.key]} presets={presets} onCommit={(v) => set(f.key, v)} /></div>;
        if (f.type === 'range') return <div key={f.key}><div className="text-xs font-medium text-muted">{f.label}</div><RangeField label={f.label} value={c[f.key] ?? f.default ?? f.min} min={f.min} max={f.max} step={f.step} suffix={f.suffix} onCommit={(v) => set(f.key, v)} /></div>;
        if (f.type === 'focalPoint') {
          return <div key={f.key}><div className="text-xs font-medium text-muted">{f.label}</div><FocalPointPicker x={c[f.xKey || 'positionX'] ?? 50} y={c[f.yKey || 'positionY'] ?? 50} imageUrl={c[f.imageKey || 'imageUrl']} onChange={(p) => onUpdateContent({ [f.xKey || 'positionX']: p.x, [f.yKey || 'positionY']: p.y })} /></div>;
        }
        if (f.type === 'icon') return <div key={f.key}><div className="text-xs font-medium text-muted">{f.label}</div><IconPicker value={c[f.key]} onChange={(v) => set(f.key, v)} label={f.label} /></div>;
        if (f.type === 'gradient') return <div key={f.key}><div className="text-xs font-medium text-muted">{f.label}</div><GradientField field={f} content={c} onUpdateContent={onUpdateContent} presets={presets} /></div>;
        if (f.type === 'image') return <ImageField key={f.key} label={f.label} value={c[f.key]} onChange={(v) => set(f.key, v)} />;
        if (f.type === 'media') return <ImageField key={f.key} kind={f.kind} label={f.label} value={c[f.key]} onChange={(v) => set(f.key, v)} />;
        if (f.type === 'code') {
          return (
            <label key={f.key} className="block text-xs font-medium text-muted">{f.label}
              <CodeInput value={c[f.key]} placeholder={f.placeholder} label={f.label} onCommit={(v) => set(f.key, v)} />
            </label>
          );
        }
        if (f.type === 'number') {
          return (
            <label key={f.key} className="block text-xs font-medium text-muted">{f.label}
              <NumberInput value={c[f.key] ?? f.default} min={f.min} max={f.max} onCommit={(v) => set(f.key, v)} />
            </label>
          );
        }
        if (f.type === 'list') return <ListField key={f.key} field={f} items={c[f.key] || []} onChange={(v) => set(f.key, v)} presets={presets} rootContent={c} />;
        if (f.type === 'checkbox') {
          return (
            <label key={f.key} className="flex items-center gap-2 text-sm text-text-base">
              <input type="checkbox" checked={(c[f.key] ?? f.default) === true} onChange={(e) => set(f.key, e.target.checked)} />
              {f.label}
            </label>
          );
        }
        if (f.type === 'hubForm') return <HubFormField key={f.key} label={f.label} value={c.formId} onPick={(v) => onUpdateContent(v)} />;
        if (f.type === 'select') {
          return (
            <label key={f.key} className="block text-xs font-medium text-muted">{f.label}
              <select className={`${inputCls} mt-1`} value={c[f.key] || f.default || f.options[0][0]} onChange={(e) => set(f.key, e.target.value)}>
                {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          );
        }
        if (f.type === 'csv') {
          return (
            <label key={f.key} className="block text-xs font-medium text-muted">{f.label}
              <CsvInput value={c[f.key] || []} onCommit={(v) => set(f.key, v)} />
            </label>
          );
        }
        // Link fields list the site's pages (Squarespace comparison P1-4).
        if (/link$/i.test(f.key)) {
          return (
            <label key={f.key} className="block text-xs font-medium text-muted">{f.label}
              <LinkInput className={`${inputCls} mt-1`} value={c[f.key]} placeholder={f.placeholder} onChange={(v) => set(f.key, v)} />
            </label>
          );
        }
        return (
          <label key={f.key} className="block text-xs font-medium text-muted">{f.label}
            <input className={`${inputCls} mt-1`} value={c[f.key] || ''} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} />
          </label>
        );
  };

  // Long settings lists (e.g. Parallax hero) declare `group` on their fields:
  // ungrouped fields come first, then one collapsible group per name, in
  // declaration order — the first open, the rest closed.
  const ungrouped = fields.filter((f) => !f.group);
  const groupNames = [...new Set(fields.filter((f) => f.group).map((f) => f.group))];
  return (
    <div className="space-y-3">
      <p className="text-xs text-subtle">Text, images and button labels are edited directly on the block.</p>
      {ungrouped.map(renderField)}
      {groupNames.length > 0 && (
        <div className="-mx-4">
          {groupNames.map((name, i) => (
            <SettingsGroup key={`${block.id}-${name}`} title={name} defaultOpen={i === 0}>
              {fields.filter((f) => f.group === name).map(renderField)}
            </SettingsGroup>
          ))}
        </div>
      )}
    </div>
  );
}

/** Collapsible group of block settings (same look as the section inspector's groups). */
function SettingsGroup({ title, defaultOpen = false, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-t border-border px-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between py-3 min-h-[44px] text-[13px] font-semibold text-text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
      >
        {title}
        {open ? <ChevronDown className="w-4 h-4 text-muted" /> : <ChevronRight className="w-4 h-4 text-muted" />}
      </button>
      {open && <div className="pb-4 space-y-3">{children}</div>}
    </div>
  );
}
