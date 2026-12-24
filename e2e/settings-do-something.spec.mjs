/**
 * No setting without an effect: each choice in the Design tab of each block
 * changes something on the page. The blocks are drawn by the site's own
 * component, once as they are and once per other value, and compared dot by dot.
 */
import { test, expect } from './made-up-editor.mjs';

const PHOTO = '/uploads/made-up-picnic.svg';
const PICTURE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 340"><path fill="#c77d57" d="M0 0h600v340H0z"/><circle cx="440" cy="110" r="60" fill="#fff3d6"/></svg>';
const CELL = { width: 800, height: 700 };
/** Where the block lies in its cell: with room around it, for a shadow. */
const ROOM = { position: 'relative', margin: '0 40px', height: 440 };
/** Shown only while something moves, or once something from elsewhere has loaded. */
const NOT_IN_A_PICTURE = {
  marquee: ['Moves', 'Speed'], carousel: ['Next slide'], 'parallax-hero': ['The photos move with', 'Background', 'Middle', 'Front', 'Text'], map: ['View', 'Black and white'],
};
/** Empty until there is an address, a code or a form to show. */
const EMPTY = ['embed', 'embed-url', 'form'];

/** On the page: every block with everything it can have, and per Design setting its other values. */
const variants = async (photo) => {
  const [{ BLOCK_SETTINGS, change, chosen }, { designLayout }, { createBlock, BLOCK_TYPES }] = await Promise.all([
    import('/src/pages/web/editor/blockSettingsData.js'), import('/src/pages/web/editor/blockPanelRules.js'), import('/src/pages/web/editor/editorUtils.js'),
  ]);
  const words = { eyebrow: 'Weekly', title: 'Sunday worship', subtitle: 'All are welcome here', text: 'A few words about it', description: 'A few words about it', buttonText: 'Join us', buttonLink: '/visit' };
  const WITH = {
    text: { content: '<h2>A place to belong</h2><p>Come as you are.</p>' }, image: { url: photo, caption: 'Lunch' }, quote: { citation: 'Anna' }, carousel: { slides: [{ ...words, image: photo }, { ...words, image: photo }] },
    'feature-cards': { items: ['One', 'Two'].map((title) => ({ ...words, title, imageUrl: photo, url: '/x', ctaStyle: 'button' })) },
    'parallax-hero': { button2Text: 'More', bgImageUrl: photo, midImageUrl: photo, height: 40 }, highlights: { items: [{ ...words, image: photo }] },
    gallery: { images: ['One', 'Two', ''].map((caption) => ({ url: photo, caption })) }, audio: { url: '/uploads/made-up.mp3', artist: 'Anna' },
    video: { videoFile: '/uploads/made-up.mp4' }, contact: { email: 'a@example.test', phone: '1', address: 'Main St' },
    social: { links: [{ network: 'facebook', url: 'https://example.test' }] }, map: { address: 'Main St 1' }, accordion: { openFirst: true },
  };
  const LOOK = {
    background: [['Background', { backgroundColor: '#00c853' }]], textColor: [['Text color', { color: '#00c853' }]],
    align: ['left', 'center', 'right'].map((textAlign) => ['Text alignment', { textAlign }]),
    title: [['Title size', { titleFontSize: 90 }], ['Title weight', { titleFontWeight: '400' }], ['Title alignment', { titleTextAlign: 'right' }], ['Text size', { subtitleFontSize: 34 }]],
    sizes: [['Heading size', { headingFontSize: 70 }], ['Text size', { textFontSize: 31 }]],
    heading: [['Font', { headingFont: 'serif' }], ['Weight', { headingFontWeight: '400' }], ['Weight', { headingFontWeight: '900' }]],
    effects: [['Corners', { borderRadius: 40, backgroundColor: '#00c853' }, { backgroundColor: '#00c853' }], ['Border', { borderWidth: 8 }], ['Shadow', { shadow: 'strong' }]],
    opacity: [['Opacity', { opacity: 40 }]], spacing: [['Space above', { paddingTop: 130 }], ['Space below', { paddingBottom: 130 }]],
    button: [['Button color', { buttonBg: '#00c853' }], ['Label color', { buttonColor: '#00c853' }], ['Outline', { buttonBorderWidth: 6 }], ['Button corners', { buttonRadius: 20 }], ['Button shadow', { buttonShadow: 'strong' }]],
  };
  const others = (f, c) => {
    const now = ['select', 'checkbox', 'range'].includes(f.type) ? chosen(f, c) : null;
    if (f.type === 'select') return f.options.map(([v]) => String(v)).filter((v) => v !== String(now));
    if (f.type === 'checkbox') return [!now];
    if (f.type === 'range') return [f.min, Math.round(f.min + (f.max - f.min) / 4), f.max].filter((v) => v !== now);
    if (f.type === 'color') return ['#00c853'];
    return f.type === 'darken' ? [{ stops: [0, 100].map((position) => ({ color: '#000000', opacity: 90, position })), type: 'linear', angle: 180 }] : [];
  };
  return BLOCK_TYPES.map(({ id: type }) => {
    const base = { ...createBlock(type).content, ...(['hero', 'intro', 'split-banner', 'video', 'audio', 'newsletter', 'parallax-hero'].includes(type) ? words : {}), ...WITH[type] };
    const fields = (BLOCK_SETTINGS[type] || []).filter((f) => f.tab === 'design');
    const shown = (c) => fields.filter((f) => !f.showWhen || f.showWhen(c, c));
    // Some settings belong to a choice (hover cards have looks): each is tried where it first shows.
    const seen = new Set();
    const list = [];
    const tryAll = (c) => shown(c).filter((f) => !seen.has(f.label)).forEach((f) => { seen.add(f.label); others(f, c).forEach((v) => list.push([f.label, { content: { ...c, ...change(f, v, c) } }, { content: c }])); });
    tryAll(base);
    fields.filter((f) => ['select', 'checkbox'].includes(f.type)).forEach((f) => others(f, base).forEach((v) => tryAll({ ...base, ...change(f, v, base) })));
    const { top, more } = designLayout({ type, content: base });
    [...top, ...more].flatMap((x) => (x === 'area' ? ['background', 'effects', 'spacing'] : [x]))
      .forEach((k) => (LOOK[k] || []).forEach(([label, style, from = {}]) => list.push([label, { content: base, style }, { content: base, style: from }])));
    return { type, list };
  });
};

/** On the page: `window.draw(type, list)` puts the block there once per entry, one under the other. */
const setUp = async ([{ width, height }, room]) => {
  const [react, client, { default: SiteBlock }, { siteThemeStyle, resolveSiteTokens }] = await Promise.all([
    import('/@id/react'), import('/@id/react-dom/client'), import('/src/site/SiteBlock.jsx'), import('/src/site/siteTheme.js'),
  ]);
  const React = react.default || react;
  const box = document.createElement('div');
  document.body.replaceChildren(box);
  document.head.append(Object.assign(document.createElement('style'), { textContent: '*,*::before,*::after{animation:none!important;transition:none!important}' }));
  const root = (client.createRoot || client.default.createRoot)(box);
  let times = 0;
  const h = React.createElement;
  window.draw = async (type, list) => {
    times += 1;
    root.render(h('div', { className: 'public-site', style: { ...siteThemeStyle(resolveSiteTokens({})), background: 'hsl(var(--background))' } }, list.map((v, i) => (
      h('div', { key: `${times}-${i}`, 'data-cell': '', style: { height, width, overflow: 'hidden' } }, h('div', { style: room }, h(SiteBlock, { block: { id: `b${i}`, type, content: v.content, style: v.style || {} } })))
    ))));
    await new Promise((done) => { requestAnimationFrame(() => setTimeout(done, 60)); });
    await Promise.all([...document.images].map((img) => img.decode().catch(() => {})));
  };
};

/** On the page: how many dots of each cell differ from the cell it is compared with. */
const compared = async ([shot, pairs, { width, height }]) => {
  const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob());
  const ink = new OffscreenCanvas(img.width, img.height).getContext('2d', { willReadFrequently: true });
  ink.drawImage(img, 0, 0);
  const cells = new Map();
  const cell = (i) => { if (!cells.has(i)) cells.set(i, ink.getImageData(0, i * height, width, height).data); return cells.get(i); };
  return pairs.map(([a, b]) => {
    const [p, q] = [cell(a), cell(b)];
    let dots = 0;
    for (let i = 0; i < p.length; i += 4) if (Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])) > 6) dots += 1;
    return dots;
  });
};

const PARTS = 3;
for (let part = 0; part < PARTS; part += 1) {
  test(`every design setting of a block changes something on the page (${part + 1} of ${PARTS})`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: CELL.width, height: CELL.height });
    await page.route('**/uploads/**', (route) => (/svg/.test(route.request().url()) ? route.fulfill({ contentType: 'image/svg+xml', body: PICTURE }) : route.fulfill({ status: 404 })));
    await page.goto('/editor-preview.html');
    const all = await page.evaluate(variants, PHOTO);
    await page.evaluate(setUp, [CELL, ROOM]);
    const idle = [];
    for (const { type, list } of all.filter((_, i) => i % PARTS === part)) {
      if (EMPTY.includes(type) || !list.length) continue;
      // The block as it is comes once for all the entries that start from the same.
      const cells = [];
      const at = (v) => { const key = JSON.stringify(v); let i = cells.findIndex((c) => c.key === key); if (i < 0) i = cells.push({ key, ...v }) - 1; return i; };
      const pairs = list.map(([, now, from]) => [at(now), at(from)]);
      await page.evaluate(([t, l]) => window.draw(t, l), [type, cells]);
      const has = await page.evaluate(() => ({ heading: !!document.querySelector('h2, .site-heading, .rcmi-ph-title, .rcmi-fc-title, .prose h1'), text: !!document.querySelector('.site-text, .prose p') }));
      const heights = await page.evaluate(() => [...document.querySelectorAll('[data-cell]')].map((n) => n.firstElementChild.firstElementChild?.offsetHeight || 0));
      const dots = await page.evaluate(compared, [(await page.screenshot({ fullPage: true })).toString('base64'), pairs, CELL]);
      const effect = new Map();
      list.forEach(([label], i) => effect.set(label, Math.max(effect.get(label) || 0, dots[i], Math.abs(heights[pairs[i][0]] - heights[pairs[i][1]]))));
      for (const [label, most] of effect) {
        // The panel offers these for what the block has (inspectorControls.jsx measures it).
        if (!has.heading && ['Heading size', 'Font', 'Weight'].includes(label)) continue;
        if (!has.text && label === 'Text size') continue;
        if (most < 6 && !NOT_IN_A_PICTURE[type]?.includes(label)) idle.push(`${type}: ${label}`);
      }
    }
    expect(idle).toEqual([]);
  });
}
