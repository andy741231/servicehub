// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
  generateClientId,
  createBlock,
  createSection,
  duplicateBlock,
  duplicateSection,
  makeDefaultBlockContent,
  wantsFullSection,
  newSectionConfig,
  fullBleedPatch,
  paintsOwnPhoto,
  BLOCK_TYPES,
  BLOCK_CATEGORIES,
  CHROME_CATEGORY,
  offeredBlocks,
  searchRank,
  isUntouchedSection,
  missingMedia,
  sectionLabel,
} from './editorUtils.js';
import { BLOCK_GLYPHS } from './blockGlyphs.jsx';

// ─── Width defaults (UX plan Phase 3) ─────────────────────────────────
describe('section width defaults', () => {
  it('only Moving layers and Slideshow can be made edge to edge', () => {
    expect(BLOCK_TYPES.filter((b) => wantsFullSection(b.id)).map((b) => b.id).sort()).toEqual(['carousel', 'parallax-hero']);
  });
  it('new sections are Standard; full-bleed makes a section edge to edge', () => {
    expect(newSectionConfig().width).toBe('standard');
    expect(newSectionConfig({ width: 'full', columns: 1 })).toMatchObject({ width: 'full', columns: 1, gridColumns: 24 });
    const patch = fullBleedPatch({ fluidConfig: { columns: 3, contentWidth: 'medium' }, paddingTop: 48 });
    expect(patch).toMatchObject({ paddingTop: 0, paddingBottom: 0, paddingLeft: 0, paddingRight: 0 });
    expect(patch.fluidConfig).toMatchObject({ columns: 3, width: 'full' });
    expect(patch.fluidConfig.contentWidth).toBeUndefined();
  });
});

// ─── Contrast check stands down over photos (UX plan P0.3) ────────────
describe('paintsOwnPhoto', () => {
  it('is true for blocks that put text over their own photo', () => {
    expect(paintsOwnPhoto({ type: 'parallax-hero', content: {} })).toBe(true);
    expect(paintsOwnPhoto({ type: 'hero', content: { backgroundImage: '/x.jpg' } })).toBe(true);
    expect(paintsOwnPhoto({ type: 'hero', content: {} })).toBe(false);
    expect(paintsOwnPhoto({ type: 'feature-cards', content: { cardType: 'hover' } })).toBe(true);
    expect(paintsOwnPhoto({ type: 'text', content: {} })).toBe(false);
  });
});

// ─── The block list: its blocks, groups and pictures ─────────────────
describe('the block list', () => {
  it('gives every block its own schematic glyph', () => {
    for (const b of BLOCK_TYPES) expect(BLOCK_GLYPHS[b.id], b.id).toBeTruthy();
    const drawn = BLOCK_TYPES.map((b) => JSON.stringify(BLOCK_GLYPHS[b.id]));
    expect(new Set(drawn).size).toBe(drawn.length);
  });
  it('keeps glyphs inside the 20×20 grid', () => {
    for (const [id, parts] of Object.entries(BLOCK_GLYPHS)) {
      for (const p of parts) {
        const nums = p.d ? (p.d.match(/-?\d*\.?\d+/g) || []).map(Number) : (p.rect || p.circle);
        for (const n of nums) expect(Math.abs(n), id).toBeLessThanOrEqual(20);
      }
    }
  });
  it('offers twenty blocks in five groups of four', () => {
    expect(BLOCK_CATEGORIES).toEqual(['Words', 'Pictures', 'Video, sound and more', 'Lists', 'For your visitors']);
    for (const c of BLOCK_CATEGORIES) expect(offeredBlocks().filter((b) => b.category === c).length, c).toBe(4);
    expect(offeredBlocks()).toHaveLength(20);
    expect(BLOCK_TYPES.some((b) => b.Icon)).toBe(false);
  });
  it('offers the header and footer blocks only there', () => {
    const extra = offeredBlocks({ chrome: true }).filter((b) => !offeredBlocks().includes(b));
    expect(extra.map((b) => b.id)).toEqual(['nav', 'logo', 'link-list', 'footer-text']);
    for (const b of extra) expect(b.category).toBe(CHROME_CATEGORY);
  });
  it('keeps what it no longer offers working on the pages that have it', () => {
    const retired = BLOCK_TYPES.filter((b) => b.retired);
    expect(retired.map((b) => b.id).sort()).toEqual(['contact', 'features', 'hero', 'highlights', 'intro', 'newsletter', 'parallax-hero', 'quote', 'spacer', 'split-banner', 'testimonials', 'trust-bar']);
    for (const b of retired) {
      expect(b.name, b.id).toBeTruthy(); // the outline and the settings call it that
      expect(createBlock(b.id).content, b.id).toEqual(makeDefaultBlockContent(b.id));
      expect(offeredBlocks({ chrome: true }), b.id).not.toContain(b);
    }
  });
  it('says in a few words what each block is', () => {
    for (const b of offeredBlocks({ chrome: true })) {
      expect(b.description, b.id).toBeTruthy();
      expect(b.description.length, b.id).toBeLessThanOrEqual(60);
      expect(b.name.length, b.id).toBeLessThanOrEqual(14); // fits its tile
    }
  });
});

describe('searchRank', () => {
  const cards = { name: 'Cards', description: 'Cards with a photo, an icon or a number', keywords: 'features highlights' };
  it('puts the name first, then the other words', () => {
    expect(searchRank('cards', cards)).toBe(0);
    expect(searchRank('car', cards)).toBe(1);
    expect(searchRank(' ARD ', cards)).toBe(2);
    expect(searchRank('highlight', cards)).toBe(3);
    expect(searchRank('photo cards', cards)).toBe(3); // both words, in any order
  });
  it('finds nothing for other words, or none', () => {
    expect(searchRank('cards map', cards)).toBeNull();
    expect(searchRank('', cards)).toBeNull();
    expect(searchRank(undefined, cards)).toBeNull();
  });
});

describe('isUntouchedSection', () => {
  it('is an empty section nobody has set anything on', () => {
    expect(isUntouchedSection(createSection())).toBe(true);
    expect(isUntouchedSection(createSection({ fluidConfig: newSectionConfig({ columns: 3 }) }))).toBe(true);
    expect(isUntouchedSection(createSection({ blocks: [createBlock('text')] }))).toBe(false);
    expect(isUntouchedSection(createSection({ backgroundColor: '#fff' }))).toBe(false);
    for (const set of [{ name: 'News' }, { theme: 'dark' }, { backgroundImage: '/a.jpg' }, { height: 'm' }, { hidden: true }]) {
      expect(isUntouchedSection(createSection({ fluidConfig: newSectionConfig(set) })), JSON.stringify(set)).toBe(false);
    }
    expect(isUntouchedSection(undefined)).toBe(false);
  });
});

describe('missingMedia', () => {
  const waiting = (cfg, over) => missingMedia(createSection({ fluidConfig: newSectionConfig({ wantsMedia: 'image', ...cfg }), ...over }));
  it('asks until there is a photo, a video or a colour', () => {
    expect(waiting()).toBe('image');
    expect(waiting({ wantsMedia: 'video' })).toBe('video');
    expect(waiting({ backgroundImage: '/a.jpg' })).toBeNull();
    expect(waiting({ backgroundVideo: '/a.mp4' })).toBeNull();
    expect(waiting({}, { backgroundColor: '#123456' })).toBeNull();
    expect(missingMedia(createSection())).toBeNull();
    expect(missingMedia(undefined)).toBeNull();
  });
});

// ─── generateClientId ─────────────────────────────────────────────────

describe('generateClientId', () => {
  it('produces a string with the given prefix', () => {
    const id = generateClientId('block');
    expect(typeof id).toBe('string');
    expect(id.startsWith('block-')).toBe(true);
  });

  it('produces unique IDs on repeated calls', () => {
    const ids = new Set(Array.from({ length: 100 }, () => generateClientId('x')));
    expect(ids.size).toBe(100);
  });

  it('uses different prefixes correctly', () => {
    const blockId = generateClientId('block');
    const sectionId = generateClientId('section');
    expect(blockId.startsWith('block-')).toBe(true);
    expect(sectionId.startsWith('section-')).toBe(true);
  });
});

// ─── createBlock ──────────────────────────────────────────────────────

describe('createBlock', () => {
  it('creates a block with a unique client ID', () => {
    const block = createBlock('text');
    expect(block.id).toBeTruthy();
    expect(block.id.startsWith('block-')).toBe(true);
  });

  it('creates blocks with different IDs on each call', () => {
    const b1 = createBlock('text');
    const b2 = createBlock('text');
    expect(b1.id).not.toBe(b2.id);
  });

  it('populates default content for known types', () => {
    const block = createBlock('hero');
    expect(block.content).toEqual(makeDefaultBlockContent('hero'));
  });

  it('starts with words that can go live, not with instructions for the editor', () => {
    const says = (value) => (typeof value === 'string' ? [value] : Object.values(value || {}).flatMap(says));
    offeredBlocks({ chrome: true }).forEach((b) => {
      expect(says(makeDefaultBlockContent(b.id)).filter((s) => /^(add|choose|click|enter|paste|start|type|write)\b/i.test(s)), b.id).toEqual([]);
    });
  });

  it('accepts custom fluid coordinates', () => {
    const fluid = { colStart: 5, colEnd: 15, rowStart: 2, rowEnd: 5, zIndex: 3 };
    const block = createBlock('text', { fluid });
    expect(block.fluid).toEqual(fluid);
  });

  it('provides default fluid coordinates when none given', () => {
    const block = createBlock('text');
    expect(block.fluid.colStart).toBe(1);
    expect(block.fluid.colEnd).toBe(25);
    expect(block.fluid.rowStart).toBe(1);
    // Starting height comes from the block catalog (text = 3 rows)
    expect(block.fluid.rowEnd).toBe(4);
  });

  it('sizes new blocks by type from the catalog', () => {
    expect(createBlock('hero').fluid.rowEnd - createBlock('hero').fluid.rowStart).toBe(6);
    expect(createBlock('trust-bar').fluid.rowEnd - createBlock('trust-bar').fluid.rowStart).toBe(2);
  });
});

// ─── createSection ────────────────────────────────────────────────────

describe('createSection', () => {
  it('creates a section with a unique client ID', () => {
    const section = createSection();
    expect(section.id).toBeTruthy();
    expect(section.id.startsWith('section-')).toBe(true);
  });

  it('creates sections with different IDs on each call', () => {
    const s1 = createSection();
    const s2 = createSection();
    expect(s1.id).not.toBe(s2.id);
  });

  it('accepts overrides', () => {
    const section = createSection({ paddingTop: 100, backgroundColor: '#ff0000' });
    expect(section.paddingTop).toBe(100);
    expect(section.backgroundColor).toBe('#ff0000');
  });

  it('initializes with empty blocks array', () => {
    const section = createSection();
    expect(section.blocks).toEqual([]);
  });
});

// ─── duplicateBlock ───────────────────────────────────────────────────

describe('duplicateBlock', () => {
  it('produces a block with a different ID from the original', () => {
    const original = createBlock('hero');
    const copy = duplicateBlock(original);
    expect(copy.id).not.toBe(original.id);
    expect(copy.id.startsWith('block-')).toBe(true);
  });

  it('deep-clones content (no shared reference)', () => {
    const original = createBlock('features');
    const copy = duplicateBlock(original);
    expect(copy.content).toEqual(original.content);
    expect(copy.content).not.toBe(original.content);
    expect(copy.content.items).not.toBe(original.content.items);
  });

  it('preserves type and fluid coordinates', () => {
    const original = createBlock('text', { fluid: { colStart: 3, colEnd: 10, rowStart: 1, rowEnd: 4, zIndex: 2 } });
    const copy = duplicateBlock(original);
    expect(copy.type).toBe(original.type);
    expect(copy.fluid).toEqual(original.fluid);
    expect(copy.fluid).not.toBe(original.fluid);
  });

  it('produces unique IDs when duplicating the same block twice', () => {
    const original = createBlock('text');
    const copy1 = duplicateBlock(original);
    const copy2 = duplicateBlock(original);
    expect(copy1.id).not.toBe(copy2.id);
  });
});

// ─── duplicateSection ─────────────────────────────────────────────────

describe('duplicateSection', () => {
  it('produces a section with a different ID from the original', () => {
    const original = createSection();
    const copy = duplicateSection(original);
    expect(copy.id).not.toBe(original.id);
    expect(copy.id.startsWith('section-')).toBe(true);
  });

  it('deep-clones fluidConfig (no shared reference)', () => {
    const original = createSection({ fluidConfig: { gridColumns: 24, rowHeight: 80, gap: { horizontal: 8, vertical: 8 }, fillScreen: false, minHeight: 320, verticalAlignment: 'top' } });
    const copy = duplicateSection(original);
    expect(copy.fluidConfig).toEqual(original.fluidConfig);
    expect(copy.fluidConfig).not.toBe(original.fluidConfig);
  });

  it('regenerates IDs for all nested blocks', () => {
    const original = createSection();
    original.blocks = [createBlock('text'), createBlock('hero'), createBlock('features')];
    const copy = duplicateSection(original);
    expect(copy.blocks).toHaveLength(3);
    copy.blocks.forEach((block, i) => {
      expect(block.id).not.toBe(original.blocks[i].id);
      expect(block.id.startsWith('block-')).toBe(true);
    });
  });

  it('deep-clones nested block content', () => {
    const original = createSection();
    original.blocks = [createBlock('features')];
    const copy = duplicateSection(original);
    expect(copy.blocks[0].content).toEqual(original.blocks[0].content);
    expect(copy.blocks[0].content).not.toBe(original.blocks[0].content);
  });
});

// ─── Section names (UX plan 1.4) ──────────────────────────────────────
describe('section names', () => {
  it('is "Section N", or "Section N · Name" — never the first block type', () => {
    expect(sectionLabel({ fluidConfig: {}, blocks: [{ type: 'image' }] }, 1)).toBe('Section 2');
    expect(sectionLabel({ fluidConfig: { name: '  Welcome ' } }, 0)).toBe('Section 1 · Welcome');
  });
  it('names a duplicate "… (copy)" and leaves unnamed ones unnamed', () => {
    expect(duplicateSection({ fluidConfig: { name: 'Welcome' }, blocks: [] }).fluidConfig.name).toBe('Welcome (copy)');
    expect(duplicateSection({ fluidConfig: { columns: 3 }, blocks: [] }).fluidConfig.name).toBeUndefined();
  });
});
