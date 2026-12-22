/**
 * Per-block settings shown in the settings panel (rendered by
 * BlockSettingsPanel). Data only, so it can be read without the panel.
 *
 *  tab: 'design'  → how the block looks; shown on the Design tab
 *                   (no tab → Content: what the block says, shows or links to)
 *  group: 'Name'  → a collapsible group; ungrouped fields come first
 */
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
const stripTags = (s) => String(s || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

/** Per block type: non-inline settings. `list` entries manage array items. */
export const BLOCK_SETTINGS = {
  hero: [
    { key: 'backgroundImage', label: 'Background image', type: 'image' },
    { key: 'buttonLink', label: 'Button link', type: 'text', placeholder: '/visit' },
    { key: 'buttonVariant', label: 'Button style', tab: 'design', type: 'select', options: BUTTON_VARIANTS },
  ],
  image: [
    { key: 'url', label: 'Image', type: 'image' },
    { key: 'alt', label: 'Alt text (for people using screen readers)', type: 'text', placeholder: 'e.g. Families sharing a meal in the courtyard' },
    { key: 'fit', label: 'Sizing', tab: 'design', type: 'select', options: [['cover', 'Fill the block (crops the edges)'], ['contain', 'Show the whole image']] },
    { key: 'focus', label: 'Keep in view when cropping', tab: 'design', type: 'select', options: [['center', 'Center'], ['top', 'Top'], ['bottom', 'Bottom'], ['left', 'Left'], ['right', 'Right']] },
    { key: 'caption', label: 'Caption (optional)', type: 'text' },
    { key: 'link', label: 'Link (optional)', type: 'text', placeholder: '/about or https://…' },
  ],
  button: [
    { key: 'buttonLink', label: 'Button link', type: 'text', placeholder: '/give' },
    { key: 'buttonVariant', label: 'Button style', tab: 'design', type: 'select', options: BUTTON_VARIANTS },
    { key: 'align', label: 'Alignment', tab: 'design', type: 'select', options: [['center', 'Center'], ['left', 'Left'], ['right', 'Right']] },
  ],
  carousel: [
    { key: 'heightMode', label: 'Height mode', tab: 'design', type: 'select', options: [['aspect', 'Fixed shape'], ['vh', 'Viewport height']] },
    { key: 'aspect', label: 'Shape', tab: 'design', type: 'select', options: [['wide', 'Wide 16:9'], ['landscape', 'Landscape 4:3'], ['tall', 'Portrait 3:4'], ['fill', 'Fill the block']], showWhen: (c) => c.heightMode !== 'vh' },
    { key: 'height', label: 'Height', tab: 'design', type: 'range', min: 30, max: 100, step: 5, suffix: 'vh', showWhen: (c) => c.heightMode === 'vh' },
    { key: 'transition', label: 'Transition', tab: 'design', type: 'select', options: [['fade', 'Fade'], ['slide', 'Slide']] },
    { key: 'loop', label: 'Loop back to the first slide', group: 'Playback', type: 'checkbox', default: true },
    { key: 'pauseOnHover', label: 'Pause autoplay on hover/focus', group: 'Playback', type: 'checkbox', default: true },
    { key: 'randomStart', label: 'Start on a random slide (public site only)', group: 'Playback', type: 'checkbox' },
    { key: 'showArrows', label: 'Show arrows', tab: 'design', type: 'checkbox', default: true },
    { key: 'showDots', label: 'Show dots', tab: 'design', type: 'checkbox', default: true },
    { key: 'autoplay', label: 'Advance automatically (off for people who prefer reduced motion)', group: 'Playback', type: 'checkbox' },
    { key: 'interval', label: 'Seconds per slide', group: 'Playback', type: 'select', options: [['6', '6'], ['4', '4'], ['8', '8'], ['10', '10']] },
    { key: 'globalScrim', label: 'Use a darkening scrim on every slide', tab: 'design', group: 'Darkening', type: 'checkbox' },
    { key: 'globalScrimStops', label: 'Scrim', tab: 'design', group: 'Darkening', type: 'gradient', typeKey: 'globalScrimType', angleKey: 'globalScrimAngle', showWhen: (c) => c.globalScrim === true },
    {
      key: 'slides', label: 'Slides', type: 'list', summary: (sl, i) => stripTags(sl.title) || `Slide ${i + 1}`,
      itemFields: slideItemFields,
      make: () => ({ image: '', title: 'New slide', text: '', positionX: 50, positionY: 50, scale: 100, mobileScale: 100, mobilePositionX: 50, mobilePositionY: 50, contentAlign: 'center' }),
    },
  ],
  'feature-cards': [
    { key: 'cardType', label: 'Card type', type: 'select', options: [['content', 'Content'], ['hover', 'Hover reveal'], ['icon', 'Icon']] },
    { key: 'layout', label: 'Layout', tab: 'design', type: 'select', options: [['image-top', 'Image top'], ['overlay', 'Overlay'], ['horizontal', 'Horizontal'], ['text', 'Text only']], showWhen: (c) => c.cardType === 'content' },
    { key: 'effect', label: 'Hover effect', tab: 'design', type: 'select', options: CARD_EFFECTS, showWhen: (c) => c.cardType === 'hover' },
    { key: 'imageRatio', label: 'Image ratio', tab: 'design', type: 'select', options: IMAGE_RATIOS, showWhen: (c) => c.cardType !== 'icon' },
    { key: 'columns', label: 'Columns', tab: 'design', type: 'select', options: [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']] },
    { key: 'headingLevel', label: 'Heading level', group: 'More options', type: 'select', options: [['h2', 'H2'], ['h3', 'H3'], ['h4', 'H4']] },
    { key: 'cardRadius', label: 'Corner radius', tab: 'design', group: 'Card size and corners', type: 'range', min: 0, max: 40, step: 2, suffix: 'px' },
    { key: 'cardMaxWidth', label: 'Maximum card width (0 = automatic)', tab: 'design', group: 'Card size and corners', type: 'range', min: 0, max: 800, step: 10, suffix: 'px' },
    { key: 'cardAlignment', label: 'Card alignment', tab: 'design', group: 'Card size and corners', type: 'select', options: ALIGN_OPTIONS, showWhen: (c) => Number(c.cardMaxWidth) > 0 },
    { key: 'linkNewTab', label: 'Open card links in a new tab', group: 'More options', type: 'checkbox' },
    { key: 'cardBg', label: 'Card background', tab: 'design', group: 'Card colors', type: 'color', showWhen: (c) => c.cardType !== 'hover' },
    { key: 'cardText', label: 'Card text', tab: 'design', group: 'Card colors', type: 'color', showWhen: (c) => c.cardType !== 'hover' },
    { key: 'accentColor', label: 'Accent color', tab: 'design', group: 'Card colors', type: 'color' },
    { key: 'overlayColor', label: 'Overlay color', tab: 'design', group: 'Card colors', type: 'color', showWhen: (c) => c.cardType !== 'icon' },
    { key: 'overlayOpacity', label: 'Overlay opacity', tab: 'design', group: 'Card colors', type: 'range', min: 0, max: 100, step: 5, suffix: '%', showWhen: (c) => c.cardType !== 'icon' },
    { key: 'iconStyle', label: 'Icon style', tab: 'design', group: 'Icons', type: 'select', options: [['circle', 'Circle'], ['rounded', 'Rounded square'], ['plain', 'Plain']], showWhen: (c) => c.cardType === 'icon' },
    { key: 'iconSize', label: 'Icon size', tab: 'design', group: 'Icons', type: 'select', options: [['sm', 'Small'], ['md', 'Medium'], ['lg', 'Large']], showWhen: (c) => c.cardType === 'icon' },
    { key: 'iconAlign', label: 'Icon alignment', tab: 'design', group: 'Icons', type: 'select', options: ALIGN_OPTIONS, showWhen: (c) => c.cardType === 'icon' },
    { key: 'textAlign', label: 'Text alignment', tab: 'design', group: 'Icons', type: 'select', options: ALIGN_OPTIONS, showWhen: (c) => c.cardType === 'icon' },
    { key: 'iconHover', label: 'Icon hover effect', tab: 'design', group: 'Icons', type: 'select', options: [['none', 'None'], ['zoom', 'Zoom'], ['tilt', 'Tilt'], ['spin', 'Spin'], ['fill', 'Fill'], ['lift', 'Lift card']], showWhen: (c) => c.cardType === 'icon' },
    { key: 'iconColor', label: 'Icon color', tab: 'design', group: 'Icons', type: 'color', showWhen: (c) => c.cardType === 'icon' },
    { key: 'iconBg', label: 'Icon background', tab: 'design', group: 'Icons', type: 'color', showWhen: (c) => c.cardType === 'icon' },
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
    { key: 'scrimStops', label: 'Scrim', tab: 'design', type: 'gradient', typeKey: 'scrimType', angleKey: 'scrimAngle', group: 'Scrim (darkening)' },
    { key: 'buttonVariant', label: 'Button style', tab: 'design', type: 'select', options: BUTTON_VARIANTS, group: 'Buttons' },
    { key: 'button2Variant', label: 'Second button style', tab: 'design', type: 'select', options: BUTTON_VARIANTS, group: 'Buttons' },
  ],
  table: [
    { key: 'theme', label: 'Theme', tab: 'design', type: 'select', options: [['minimal', 'Minimal'], ['primary', 'Primary'], ['accent', 'Accent'], ['secondary', 'Secondary'], ['dark', 'Dark'], ['sand', 'Sand']] },
    { key: 'headerBg', label: 'Header background', tab: 'design', group: 'Table colors', type: 'color' },
    { key: 'headerText', label: 'Header text', tab: 'design', group: 'Table colors', type: 'color' },
    { key: 'bodyBg', label: 'Body background', tab: 'design', group: 'Table colors', type: 'color' },
    { key: 'bodyText', label: 'Body text', tab: 'design', group: 'Table colors', type: 'color' },
    { key: 'striped', label: 'Stripe alternate rows', tab: 'design', type: 'checkbox', default: true },
    { key: 'bordered', label: 'Show full cell borders', tab: 'design', type: 'checkbox' },
    { key: 'colHeader', label: 'First column is a row header', type: 'checkbox' },
    { key: 'mobileMode', label: 'Small screens', type: 'select', options: [['scroll', 'Scroll sideways'], ['stack', 'Stack rows as cards']] },
    { key: 'minWidth', label: 'Minimum table width (0 = automatic)', tab: 'design', group: 'Table layout', type: 'range', min: 0, max: 1200, step: 20, suffix: 'px' },
    { key: 'textAlign', label: 'Body text alignment', tab: 'design', group: 'Table layout', type: 'select', options: ALIGN_OPTIONS },
    { key: 'headerAlign', label: 'Header alignment', tab: 'design', group: 'Table layout', type: 'select', options: [['', 'Inherit'], ...ALIGN_OPTIONS] },
    { key: 'caption', label: 'Caption', type: 'text' },
  ],
  divider: [
    { key: 'style', label: 'Style', tab: 'design', type: 'select', options: [['line', 'Line'], ['dots', 'Dots'], ['space', 'Empty space (spacer)']] },
    { key: 'width', label: 'Line width', tab: 'design', type: 'select', options: [['full', 'Full width'], ['short', 'Short, centred']] },
  ],
  accordion: [
    { key: 'openFirst', label: 'Show the first answer open', type: 'checkbox' },
    { key: 'oneAtATime', label: 'Open one answer at a time', type: 'checkbox' },
    { key: 'icon', label: 'Icon', tab: 'design', type: 'select', options: [['chevron', 'Chevron'], ['plus', 'Plus'], ['arrow', 'Arrow'], ['none', 'None']] },
    { key: 'iconSide', label: 'Icon side', tab: 'design', type: 'select', options: [['right', 'Right'], ['left', 'Left']] },
    { key: 'spacing', label: 'Row spacing', tab: 'design', type: 'select', options: [['normal', 'Normal'], ['compact', 'Compact'], ['roomy', 'Roomy']] },
    { key: 'dividers', label: 'Lines between questions', tab: 'design', type: 'checkbox', default: true },
    { key: 'items', label: 'Questions', type: 'list', summary: (q, i) => stripTags(q.question) || `Question ${i + 1}` },
  ],
  embed: [
    { key: 'code', label: 'Embed code (HTML or an <iframe>)', type: 'code', placeholder: '<iframe src="https://…"></iframe>' },
    { key: 'height', label: 'Height (px)', type: 'number', min: 80, max: 2000, default: 360 },
    { key: 'label', label: 'Name for screen readers (e.g. "Sermon playlist")', type: 'text', placeholder: 'Embedded content' },
  ],
  shape: [
    { key: 'shape', label: 'Shape', tab: 'design', type: 'select', options: [['rounded', 'Rounded rectangle'], ['rectangle', 'Rectangle'], ['circle', 'Circle'], ['pill', 'Pill'], ['triangle', 'Triangle'], ['diamond', 'Diamond'], ['blob', 'Blob']] },
    { key: 'fill', label: 'Color', tab: 'design', type: 'color' },
  ],
  marquee: [
    { key: 'speed', label: 'Speed', tab: 'design', type: 'select', options: [['slow', 'Slow'], ['medium', 'Medium'], ['fast', 'Fast']] },
    { key: 'direction', label: 'Direction', tab: 'design', type: 'select', options: [['left', 'Right to left'], ['right', 'Left to right']] },
    { key: 'size', label: 'Text size', tab: 'design', type: 'select', options: [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']] },
    { key: 'separator', label: 'Separator', type: 'text', placeholder: '✦' },
  ],
  newsletter: [
    { key: 'buttonText', label: 'Button text', type: 'text', placeholder: 'Sign up' },
    { key: 'buttonVariant', label: 'Button style', tab: 'design', type: 'select', options: BUTTON_VARIANTS },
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
    { key: 'align', label: 'Alignment', tab: 'design', type: 'select', options: [['center', 'Center'], ['left', 'Left'], ['right', 'Right']] },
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
    { key: 'buttonVariant', label: 'Button style', tab: 'design', type: 'select', options: BUTTON_VARIANTS },
    { key: 'times', label: 'Service times', type: 'list', summary: (t) => `${t.label || ''} — ${t.value || ''}` },
  ],
  events: [{ key: 'items', label: 'Events', type: 'list', summary: (e) => `${e.date || ''} · ${stripTags(e.title)}` }],
  // Quote background is set in the Design tab (one place for every block).
  quote: [
    { key: 'buttonLink', label: 'Button link', type: 'text', placeholder: '/visit' },
    { key: 'buttonVariant', label: 'Button style', tab: 'design', type: 'select', options: BUTTON_VARIANTS, default: 'outline' },
  ],
  map: [
    { key: 'address', label: 'Address', type: 'text' },
    { key: 'embedUrl', label: 'Map embed URL (optional — overrides the address)', type: 'text', placeholder: 'https://www.google.com/maps/embed?…' },
    { key: 'zoom', label: 'Zoom (3 = region, 15 = streets, 18 = buildings)', type: 'number', min: 3, max: 20, default: 15 },
    { key: 'mapType', label: 'Map type', tab: 'design', type: 'select', options: [['map', 'Map'], ['satellite', 'Satellite']] },
    { key: 'height', label: 'Height', tab: 'design', type: 'range', min: 200, max: 900, step: 10, suffix: 'px', default: 310 },
    { key: 'grayscale', label: 'Black and white', tab: 'design', type: 'checkbox' },
    { key: 'directions', label: 'Show a "Get directions" link', type: 'checkbox' },
  ],
  intro: [
    { key: 'buttonLink', label: 'Button link', type: 'text', placeholder: '/about' },
    { key: 'buttonVariant', label: 'Button style', tab: 'design', type: 'select', options: BUTTON_VARIANTS },
  ],
  features: [
    { key: 'numbered', label: 'Show numbers instead of icons', tab: 'design', type: 'checkbox' },
    { key: 'items', label: 'Features', type: 'list', summary: (f) => stripTags(f.title) },
  ],
  highlights: [{
    key: 'items', label: 'Highlights', type: 'list', summary: (h) => stripTags(h.title),
    itemFields: [{ key: 'imageAlt', label: 'Image alt text (blank = the title)' }],
  }],
  gallery: [
    { key: 'layout', label: 'Layout', tab: 'design', type: 'select', options: [['photos', 'Photo grid'], ['logos', 'Logo strip (whole images, small, greyscale)']] },
    { key: 'columns', label: 'Columns on wide screens', tab: 'design', type: 'select', options: [['', 'Automatic'], ['2', '2'], ['3', '3'], ['4', '4'], ['6', '6']] },
    { key: 'aspect', label: 'Photo shape', tab: 'design', type: 'select', options: [['', 'Same height (default)'], ['landscape', 'Landscape 4:3'], ['square', 'Square'], ['portrait', 'Portrait 3:4'], ['wide', 'Wide 16:9']] },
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
