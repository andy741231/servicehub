/**
 * The page in the editor looks like the page visitors get: the same words,
 * photos and buttons, in the same places, sizes and colors. What helps with
 * editing lies on top of the page and takes no room in it.
 * The page and its API are made up (made-up-editor.mjs). Each test draws the
 * page twice, in the editor and as a visitor, and compares the two.
 */
import {
  test, expect, SLUG, PICNIC, at, sec, text, canvas, secEl, blocksIn, open, openHeaderFooter, mockApi, press,
} from './made-up-editor.mjs';
import { SECTION_TEMPLATES, sectionFromTemplate } from '../client/src/pages/web/editor/sectionTemplates.js';
import { BLOCK_TYPES, createBlock } from '../client/src/pages/web/editor/editorUtils.js';
import { chromeOf, partsOf } from '../client/src/pages/web/chromeSections.js';

// Scrollbars take room, as in an ordinary browser on Windows: Playwright hides them.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });
test.describe.configure({ timeout: 90_000 });

const SCREENS = [
  ['a wide window', { width: 1440 }],
  ['a narrow window', { width: 1100 }],
  ['a tablet', { view: /^Tablet/ }],
  ['a phone', { view: /^Mobile/ }],
];

// ── The two pages ──────────────────────────────────────────────────────────
const frameOf = (page) => page.locator('iframe').first();
/** A visitor's window that leaves the page as much room as `frame` does. */
async function visit(page, { frame, path = `/${SLUG}`, ...data }) {
  const room = await frame.evaluate((n) => {
    const root = n.contentDocument.documentElement;
    return { width: root.clientWidth, height: Math.round(parseFloat(root.style.getPropertyValue('--canvas-vh')) * 100) || n.contentWindow.innerHeight };
  });
  const site = await page.context().newPage();
  const wrong = [];
  site.on('pageerror', (e) => wrong.push(e.message));
  await site.emulateMedia({ reducedMotion: 'reduce' });
  await site.setViewportSize(room);
  await files(site);
  await mockApi(site, data);
  await site.goto(path);
  await site.locator('.public-site footer').first().waitFor({ state: 'attached' });
  const scrollbar = await site.evaluate(() => window.innerWidth - document.documentElement.clientWidth);
  await site.setViewportSize({ width: room.width + scrollbar, height: room.height });
  expect(await site.evaluate(() => document.documentElement.clientWidth)).toBe(room.width);
  expect(wrong).toEqual([]);
  return site;
}
const files = (page) => page.route('**/uploads/made-up-*.mp3', (route) => route.abort());
async function both(page, { view, ...data }) {
  await files(page);
  await open(page, data);
  const close = page.getByRole('button', { name: /^Close (outline|settings)/i });
  while (await close.count()) await close.first().click();
  if (view) await page.getByRole('radio', { name: view }).click();
  return visit(page, { frame: frameOf(page), ...data });
}
const inEditor = (page) => canvas(page).locator('.public-site').first();
const forVisitors = (site) => site.locator('.public-site').first();

/**
 * What is drawn in the header, in each section and in the footer: every
 * paragraph, photo and field, measured from the corner of its part of the page.
 */
const drawn = (root) => root.evaluate((el) => {
  const doc = el.ownerDocument;
  const css = (n) => doc.defaultView.getComputedStyle(n);
  const helps = '.site-editor-chrome, .site-editor-ui, script, style';
  /** Around the words of a paragraph, without a button the editor has in it. */
  const wordsBox = (of) => {
    const range = doc.createRange();
    const texts = [];
    const walk = doc.createTreeWalker(of, NodeFilter.SHOW_TEXT);
    for (let n = of.nodeType === Node.TEXT_NODE ? of : walk.nextNode(); n; n = walk.nextNode()) if (n.data.trim() && !n.parentElement.closest(helps)) texts.push(n);
    const boxes = texts.map((n) => { range.selectNodeContents(n); return range.getBoundingClientRect(); }).filter((r) => r.width);
    if (!boxes.length) return { left: 0, top: 0, width: 0, height: 0 };
    const [left, top, right, bottom] = [['left', Math.min], ['top', Math.min], ['right', Math.max], ['bottom', Math.max]].map(([side, most]) => most(...boxes.map((r) => r[side])));
    return { left, top, width: right - left, height: bottom - top };
  };
  const parts = [...el.querySelectorAll('header, [data-section-index], main .fluid-grid-desktop, main .fluid-grid-mobile, footer')]
    .filter((n) => n.getClientRects().length).map((n) => (n.matches('[class*="fluid-grid-"]') ? n.parentElement : n));
  return parts.map((part) => {
    const from = part.getBoundingClientRect();
    const list = [];
    const add = (what, r, n) => {
      if (r.width < 1) return;
      const [left, top, width, height] = [r.left - from.left, r.top - from.top, r.width, r.height].map(Math.round);
      list.push({ what, left, top, width, height, look: n ? `${css(n).fontSize} ${css(n).fontWeight} ${css(n).fontFamily.split(',')[0]} ${css(n).color}` : '' });
    };
    let last = null;
    const walk = doc.createTreeWalker(part, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const e = n.nodeType === Node.TEXT_NODE ? n.parentElement : n;
      if (e.closest(helps) || !e.checkVisibility({ visibilityProperty: true })) continue;
      if (e !== n) {
        if (!n.textContent.trim()) continue;
        // The words of one paragraph count as one, in however many pieces they are.
        let p = e;
        while (p !== part && css(p).display === 'inline') p = p.parentElement;
        const alone = p === e && /flex|grid/.test(css(p).display);
        if (p === last && !alone) continue;
        last = p;
        add(`“${(alone ? n : p).textContent.replace(/\s+/g, ' ').trim().slice(0, 40)}”`, wordsBox(alone ? n : p), e);
      } else if (/^(img|svg|video|audio|iframe|input|textarea|select|hr)$/i.test(e.tagName)) add(`${e.tagName.toLowerCase()} ${(e.getAttribute('src') || e.getAttribute('type') || '').slice(-24)}`, e.getBoundingClientRect());
    }
    return { height: Math.round(from.height), list };
  });
});
/** The same once nothing on the page moves any more (photos and fonts have come, blocks have their size). */
async function atRest(root) {
  const seen = [];
  await expect.poll(async () => {
    seen.push(JSON.stringify(await drawn(root)));
    return seen.length > 2 && new Set(seen.slice(-3)).size === 1;
  }, { intervals: [400], timeout: 20_000 }).toBe(true);
  return JSON.parse(seen.at(-1));
}
/** How the second differs from the first, in words. A pixel is rounding. */
function differences(first, second, names) {
  const near = (a, b) => Math.abs(a - b) <= 1;
  const words = ({ left, top, width, height, look }) => `${width}×${height} at ${left},${top} ${look}`.trim();
  const out = first.length === second.length ? [] : [`${first.length} parts and ${second.length}`];
  first.forEach((a, i) => {
    const b = second[i] || { height: 0, list: [] };
    const say = (s) => out.push(`${names?.[i] || `part ${i}`}: ${s}`);
    if (!near(a.height, b.height)) say(`${a.height} px tall, then ${b.height}`);
    const rest = [...b.list];
    for (const x of a.list) {
      const k = rest.findIndex((y) => y.what === x.what);
      const y = k < 0 ? null : rest.splice(k, 1)[0];
      if (!y) say(`${x.what} is gone`);
      else if (x.look !== y.look || !['left', 'top', 'width', 'height'].every((q) => near(x[q], y[q]))) say(`${x.what} ${words(x)}, then ${words(y)}`);
    }
    rest.forEach((y) => say(`${y.what} is new`));
  });
  return out;
}
/** The published page, then the canvas. */
async function compare(page, site, names) {
  const [a, b] = await Promise.all([atRest(forVisitors(site)), atRest(inEditor(page))]);
  expect(a.length).toBe(names.length + 2);
  expect(a.slice(1, -1).filter((p) => p.list.length).length).toBeGreaterThan(names.length / 3); // there is something to compare
  expect(differences(a, b, ['header', ...names, 'footer'])).toEqual([]);
}

// ── What is on it ──────────────────────────────────────────────────────────
/** A block that still needs its photos, its file or an address shows where they go. Here it has them. */
const MEDIA = {
  image: { url: PICNIC },
  social: { links: [{ network: 'facebook', url: 'https://example.test' }, { network: 'instagram', url: '' }, { network: 'email', url: 'a@example.test' }] },
  gallery: { images: [1, 2, 3].map((n) => ({ url: PICNIC, alt: `Photo ${n}`, caption: '' })) },
  audio: { url: '/uploads/made-up-sermon.mp3' },
};
const finished = (block) => ({ ...block, content: { ...block.content, ...MEDIA[block.type] } });
/** Without these texts, in its lists as well. */
const bare = (content, texts) => Object.fromEntries(Object.entries(content).map(([k, v]) => {
  if (Array.isArray(v)) return [k, v.map((item) => (item && typeof item === 'object' && !Array.isArray(item) ? bare(item, texts) : item))];
  return [k, texts.includes(k) && typeof v === 'string' ? '' : v];
}));
const TEXTS = ['eyebrow', 'title', 'subtitle', 'text', 'description', 'caption', 'citation', 'artist', 'buttonText', 'button2Text'];
/** What these blocks can do without: "+ Add" in the bar of the block offers it. A blank text that belongs there says so instead, once the block is selected. */
const OFFERED = {
  hero: ['buttonText'], 'parallax-hero': ['eyebrow', 'subtitle', 'buttonText', 'button2Text'], carousel: ['eyebrow', 'title', 'text', 'buttonText'],
  'feature-cards': ['eyebrow', 'text', 'buttonText'], gallery: ['title', 'caption'], video: ['title', 'description'], audio: ['title', 'artist', 'description'],
  accordion: ['title'], quote: ['buttonText'], intro: ['buttonText'], 'split-banner': ['buttonText'], features: ['eyebrow'], highlights: ['buttonText'],
  testimonials: ['title'], contact: ['address'], newsletter: ['description'],
};
/** Every kind of block there is, older ones too, each in a section of its own. */
const TYPES = BLOCK_TYPES.filter((b) => !['spacer', 'nav'].includes(b.id)).map((b) => b.id);
const oneOfEach = (types, change = (block) => block) => types.map((type) => {
  const block = change(finished([createBlock(type)].flat()[0]));
  return sec(`s-${type}`, [{ ...block, id: `b-${type}`, fluid: at(3, 23, 1, 9), fluidMobile: null }]);
});

for (const [name, screen] of SCREENS) {
  test(`ready-made sections look the same on the canvas and on the site: ${name}`, async ({ page }) => {
    const sections = SECTION_TEMPLATES.map((t) => sectionFromTemplate(t)).map((s, order) => ({ ...s, order, blocks: s.blocks.map(finished) }));
    const site = await both(page, { sections, ...screen });
    await compare(page, site, SECTION_TEMPLATES.map((t) => t.name));
  });

  test(`blocks look the same on the canvas and on the site: ${name}`, async ({ page }) => {
    const site = await both(page, { sections: oneOfEach(TYPES), ...screen });
    await compare(page, site, TYPES);
  });

  test(`blocks with blank texts look the same on the canvas and on the site: ${name}`, async ({ page }) => {
    const types = TYPES.filter((t) => t !== 'marquee'); // nothing but its text, and that has a default
    const site = await both(page, { sections: oneOfEach(types, (b) => ({ ...b, content: bare(b.content, TEXTS) })), ...screen });
    await compare(page, site, types);
  });
}

// What the Design tab changes about words and buttons.
const CHOSEN = { style: { headingFontSize: 52, textFontSize: 23, textAlign: 'right', color: '#8a2f1b' }, content: { buttonSize: 'large', buttonTextSize: 22 } };
for (const [name, screen] of [SCREENS[0], SCREENS[3]]) {
  test(`chosen sizes, alignment and text color look the same on the canvas and on the site: ${name}`, async ({ page }) => {
    const site = await both(page, { sections: oneOfEach(TYPES, (b) => ({ ...b, style: { ...b.style, ...CHOSEN.style }, content: { ...b.content, ...CHOSEN.content } })), ...screen });
    await compare(page, site, TYPES);
  });
}

// ── While editing ──────────────────────────────────────────────────────────
for (const half of [0, 1]) {
  test(`selecting a block moves nothing on the page (${half + 1} of 2)`, async ({ page }) => {
    const types = TYPES.filter((_, i) => i % 2 === half);
    await open(page, { sections: oneOfEach(types, (b) => ({ ...b, content: { ...bare(b.content, OFFERED[b.type] || []), ...(b.type === 'social' && { links: b.content.links.filter((l) => l.url) }) } })) });
    const before = await atRest(inEditor(page));
    for (const [i, type] of types.entries()) {
      const bar = secEl(page, i).getByRole('toolbar', { name: 'Block actions' });
      await blocksIn(page, i).click({ position: { x: 6, y: 6 }, force: true });
      await expect(bar).toBeVisible();
      if (OFFERED[type]) await expect(bar.getByRole('button', { name: /^Add/ }), `"+ Add" of ${type}`).toBeVisible();
      await page.mouse.move(700, 20); // a pointer over a photo makes it larger, on the site too
      expect.soft(differences(before, await atRest(inEditor(page)), ['header', ...types, 'footer']), `with ${type} selected`).toEqual([]);
    }
  });
}

test('social links without an address show only while their block is selected, or while there are no others', async ({ page }) => {
  const social = (id, urls) => sec(id, [{ id, type: 'social', content: { align: 'center', links: ['facebook', 'instagram', 'youtube'].map((network, i) => ({ network, url: urls[i] || '' })) }, fluid: at(3, 23, 1, 3) }]);
  await open(page, { sections: [social('one', ['https://example.test']), social('none', [])] });
  const [one, none] = [0, 1].map((i) => blocksIn(page, i).locator('li'));
  await expect(one).toHaveCount(1);
  await expect(none).toHaveCount(3);
  await press(blocksIn(page, 0));
  await expect(one).toHaveCount(3);
  await press(blocksIn(page, 1));
  await expect(one).toHaveCount(1);
});

test('an opened answer pushes what follows down, on the canvas as on the site', async ({ page }) => {
  const [{ content }] = [createBlock('accordion')].flat();
  const site = await both(page, { sections: [sec('s1', [
    { id: 'faq', type: 'accordion', content: { ...content, openFirst: false }, fluid: at(3, 23, 1, 4) },
    text('next', '<p>What follows</p>', at(3, 23, 4, 6)),
  ])] });
  /** Where what follows begins, from the top of the section's grid. */
  const next = (root) => root.locator('p').filter({ hasText: 'What follows', visible: true })
    .evaluate((p) => Math.round(p.getBoundingClientRect().top - p.closest('.fluid-grid-desktop, .fluid-grid-canvas').getBoundingClientRect().top));
  const [closed] = [await next(forVisitors(site))];
  expect(await next(inEditor(page))).toBe(closed);

  for (const question of await forVisitors(site).locator('.fluid-grid-desktop summary').all()) await question.click();
  await expect.poll(() => next(forVisitors(site))).toBeGreaterThan(closed);
  const all = await next(forVisitors(site));

  // In the editor a question opens when somebody writes in it.
  const faq = blocksIn(page, 0).first();
  await press(faq);
  const questions = faq.locator('[data-field$="question"]');
  for (let i = 0; i < await questions.count(); i += 1) await questions.nth(i).click();
  await expect(faq.locator('[data-field$="answer"]')).toHaveCount(await questions.count());
  await expect.poll(() => next(inEditor(page))).toBe(all);
  // As visitors find it again, once the block is left.
  await page.keyboard.press('Escape');
  await secEl(page, 0).click({ position: { x: 20, y: 20 } });
  await expect(faq.locator('[data-field$="answer"]')).toHaveCount(0);
  await expect.poll(() => next(inEditor(page))).toBe(closed);
});

// ── Shaped edges ───────────────────────────────────────────────────────────
test('a Parallax or slideshow taller than its rows pushes what follows down, on the canvas as on the site', async ({ page }) => {
  const kinds = { 'parallax-hero': { title: 'A place to belong', height: 100 }, carousel: { heightMode: 'vh', height: 100, slides: [{ title: 'One' }, { title: 'Two' }] } };
  const site = await both(page, { sections: Object.entries(kinds).map(([type, content]) => sec(type, [
    { id: `b-${type}`, type, content, fluid: at(1, 25, 1, 5) },
    text(`next-${type}`, '<p>What follows</p>', at(3, 23, 5, 7)),
  ])) });
  /** From where the tall one ends to where what follows begins. */
  const rooms = (root) => root.locator('p').filter({ hasText: 'What follows', visible: true }).evaluateAll((all) => all.map((p) => {
    const tall = p.closest('.fluid-grid-desktop, .fluid-grid-canvas').querySelector('.rcmi-parallax-hero, .rcmi-carousel');
    const ends = tall.matches('.rcmi-carousel') ? [...tall.children].filter((n) => getComputedStyle(n).position !== 'absolute') : [tall];
    return Math.round(p.closest('.site-block').getBoundingClientRect().top - Math.max(...ends.map((n) => n.getBoundingClientRect().bottom)));
  }));
  expect(await rooms(forVisitors(site))).toEqual([8, 8]); // the space between two rows
  expect(await rooms(inEditor(page))).toEqual([8, 8]);
});

test('a shaped edge is cut out of its section: the next one shows through, and none of its words are covered', async ({ page }) => {
  const words = (id, title) => [text(id, `<h2>${title}</h2><p>Words of this section</p>`, at(2, 20, 1, 3))];
  const sections = [
    sec('a', words('ta', 'Photo'), { fluidConfig: { backgroundImage: PICNIC, backgroundOverlay: 40, divider: 'curve', dividerHeight: 120 } }),
    sec('b', words('tb', 'Theme'), { fluidConfig: { theme: 'dark', divider: 'wave', dividerHeight: 80 } }),
    sec('c', words('tc', 'Own color'), { backgroundColor: '#e8b04b', fluidConfig: { divider: 'slant', dividerHeight: 60 } }),
    sec('d', words('td', 'No color'), { fluidConfig: { divider: 'zigzag', dividerHeight: 40 } }),
    sec('e', words('te', 'Straight'), { backgroundColor: '#d9ead3' }),
    sec('f', words('tf', 'Last'), { backgroundColor: '#274e6e', fluidConfig: { divider: 'curve', dividerHeight: 100 } }),
  ];
  const site = await both(page, { sections });
  await compare(page, site, sections.map((s) => s.id));

  // Each section begins where the one above it ends.
  const edges = await site.locator('main .fluid-grid-desktop').evaluateAll((l) => l.map((g) => { const r = g.parentElement.getBoundingClientRect(); return [r.top + window.scrollY, r.bottom + window.scrollY].map(Math.round); }));
  expect(edges).toHaveLength(sections.length);
  edges.slice(1).forEach(([top], i) => expect(top, `section ${i + 2}`).toBe(edges[i][1]));

  // Both pages as pictures, whole and without the editor's own buttons.
  const width = await site.evaluate(() => document.documentElement.clientWidth);
  const height = await site.evaluate(() => document.documentElement.scrollHeight);
  await site.setViewportSize({ width, height });
  await page.setViewportSize({ width: 1440, height: height + 400 });
  await page.mouse.move(2, 300);
  await Promise.all([atRest(forVisitors(site)), atRest(inEditor(page))]);
  const style = '.site-editor-chrome, .site-editor-ui, [data-section-gap] { visibility: hidden !important } [data-section-index] { outline-color: transparent !important }';
  const pictures = await Promise.all([site.screenshot(), frameOf(page).screenshot({ style })]);
  const { different, where, colors } = await site.evaluate(async ([pngs, rows]) => {
    const [a, b] = await Promise.all(pngs.map(async (png) => {
      const img = new Image();
      img.src = `data:image/png;base64,${png}`;
      await img.decode();
      const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d', { willReadFrequently: true });
      c.drawImage(img, 0, 0);
      return c;
    }));
    const [w, h] = [Math.min(a.canvas.width, b.canvas.width), Math.min(a.canvas.height, b.canvas.height)];
    const [p, q] = [a, b].map((c) => c.getImageData(0, 0, w, h).data);
    const dots = [];
    for (let i = 0; i < p.length; i += 4) if (Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])) > 24) dots.push([(i / 4) % w, Math.floor(i / 4 / w)]);
    return { different: dots.length, where: dots.filter((_, i) => i % Math.ceil(dots.length / 8) === 0).join(' '), colors: rows.map((y) => [...a.getImageData(w - 4, y, 1, 1).data].slice(0, 3).join()) };
  }, [pictures.map((b) => b.toString('base64')), edges.flatMap(([top, bottom]) => [top + 60, bottom - 4, bottom + 8])]);
  expect(different, `different dots, such as ${where}`).toBeLessThan(300); // the edge of a curve is smoothed a little differently each time
  // At the right side of the page, where all of these shapes are cut: the color of what comes next.
  sections.forEach((s, i) => {
    const [own, corner, next] = colors.slice(i * 3);
    expect(own, `${s.id} and what follows`).not.toBe(next);
    expect(corner, `corner of ${s.id}`).toBe(s.fluidConfig.divider ? next : own);
  });
});

// ── The header ─────────────────────────────────────────────────────────────
const NAV = (content = {}) => ({
  logo: { text: 'Synthetic', imageUrl: '' }, navigation: [], fluid: true,
  styles: { backgroundColor: '#0f1c2e', textColor: '#152b45' },
  sections: [sec('hs', [{
    id: 'nav', type: 'nav', fluid: at(1, 25, 1, 2), style: { paddingTop: 0, backgroundColor: '#b08a4a', color: '#eadfc9' },
    content: { logo: { text: 'Synthetic', subtitle: 'Your City', imageUrl: '', subtitleOn: true }, menu: { text: '', background: '' }, ctas: [{ text: 'Plan a visit', href: '/contact' }], ...content },
  }], { fluidConfig: { rowHeight: 82, minHeight: 0, minRows: 1, trimTrailing: true }, paddingTop: 0, paddingBottom: 0 })],
});
const barColors = (root) => root.locator('.hf-nav').first().evaluate((n) => {
  let on = n;
  while (/, 0\)$|transparent/.test(getComputedStyle(on).backgroundColor)) on = on.parentElement;
  return [getComputedStyle(on).backgroundColor, getComputedStyle(n.querySelector('nav a')).color];
});
const openHeader = async (page, data) => {
  const state = await openHeaderFooter(page, data);
  return { state, frame: frameOf(page), stage: inEditor(page) };
};

for (const [name, view] of [['a wide window'], ['a phone', /^Mobile/]]) {
  test(`the header and footer look the same while they are edited: ${name}`, async ({ page }) => {
    const nav = ['Our story', 'Community', 'Contact'].map((label, i) => ({ id: `n${i}`, label, href: `/n${i}` }));
    const words = [{ type: 'text', content: 'Come as you are.' }, { type: 'contact-info', title: 'Visit', address: '1 Example Street', phone: '555 0100' }];
    const data = { nav, ...chromeOf(partsOf({ title: 'Synthetic', nav, header: NAV(), footer: { sections: words, styles: {} } })) };
    const { frame, stage } = await openHeader(page, data);
    if (view) await page.getByRole('radio', { name: view }).click();
    const site = await visit(page, { frame, ...data });
    const [published, edited] = [await atRest(forVisitors(site)), await atRest(stage)];
    const both = (parts) => [parts[0], parts.at(-1)];
    expect(both(published).map((part) => part.list.length > 3)).toEqual([true, true]);
    expect(differences(both(published), both(edited), ['header', 'footer'])).toEqual([]);
  });
}

test('the header is shown in the colors visitors get, and the ones you choose count', async ({ page }) => {
  const header = NAV();
  const { state, frame, stage } = await openHeader(page, { header });
  let site = await visit(page, { frame, header });
  // The menu has colors of its own, from an older header: they are what visitors see.
  const gold = 'rgb(176, 138, 74)';
  const colors = await barColors(forVisitors(site));
  expect(colors[0]).toBe(gold);
  expect(await barColors(stage)).toEqual(colors);
  await site.close();

  // A new background, and the words keep their color as long as they can be read on it.
  await stage.locator('[data-part="header"]').getByRole('button', { name: 'Edit background' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: /^Background/ }).fill('#dfe9e2');
  await page.keyboard.press('Enter');
  const now = ['rgb(223, 233, 226)', colors[1]];
  await expect.poll(() => barColors(stage)).toEqual(now);
  await expect.poll(() => state.homeSaves.length).toBe(1);
  site = await visit(page, { frame, header: state.header });
  expect(await barColors(forVisitors(site))).toEqual(now);
});

test('the editor says when the links don’t fit beside the buttons', async ({ page }) => {
  const nav = ['Our story', 'Community groups', 'Sunday gatherings', 'Serving together', 'Kids and youth', 'Contact us'].map((label, i) => ({ id: `n${i}`, label, href: `/n${i}` }));
  const ctas = ['Plan a visit', 'Watch online', 'Give today'].map((label) => ({ text: label, href: '/x' }));
  const header = NAV({ ctas });
  const { frame, stage } = await openHeader(page, { header, nav });
  await expect(stage.getByText('visitors get a menu button instead')).toBeVisible();
  await expect(stage.locator('header').getByRole('link', { name: 'Our story' })).toBeVisible(); // to click and style it
  const site = await visit(page, { frame, header, nav });
  await expect(forVisitors(site).getByRole('button', { name: /menu/i }).first()).toBeVisible();
  await expect(forVisitors(site).locator('header').getByRole('link', { name: 'Our story' })).toBeHidden();
});
