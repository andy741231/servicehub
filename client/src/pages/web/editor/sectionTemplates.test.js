// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { BLOCK_TYPES, blockCatalogEntry, createBlock, createSection, missingMedia, offeredBlocks } from './editorUtils';
import {
  BLANK_SECTION, QUICK_SECTIONS, SECTION_GROUPS, SECTION_TEMPLATES,
  findSections, pictureSection, savedToTemplate, sectionFromTemplate, sectionToSaved,
} from './sectionTemplates';
import { fluidGridMetrics } from '../../../site/SiteSections.jsx';

const byId = (id) => SECTION_TEMPLATES.find((t) => t.id === id);
const inGroup = (id) => SECTION_TEMPLATES.filter((t) => t.group === id).map((t) => t.name);
const overlap = (a, b) => a.colStart < b.colEnd && b.colStart < a.colEnd && a.rowStart < b.rowEnd && b.rowStart < a.rowEnd;

describe('ready-made sections', () => {
  it('starts with the heroes, and puts every section in a group', () => {
    expect(SECTION_GROUPS.map((g) => g.name)).toEqual(['Hero', 'Story', 'Cards', 'Photos and video', 'Visit us']);
    expect(inGroup('hero')).toEqual(['Photo behind', 'Photo beside', 'Words only', 'Video behind', 'Parallax', 'Slideshow']);
    for (const g of SECTION_GROUPS) expect(inGroup(g.id).length, g.name).toBeGreaterThan(2);
    for (const t of SECTION_TEMPLATES) expect(SECTION_GROUPS.some((g) => g.id === t.group), t.name).toBe(true);
    expect(new Set(SECTION_TEMPLATES.map((t) => t.id)).size).toBe(SECTION_TEMPLATES.length);
    expect(new Set(SECTION_TEMPLATES.map((t) => t.name)).size).toBe(SECTION_TEMPLATES.length);
  });

  it('is made of blocks people can add themselves (and a parallax)', () => {
    const allowed = [...offeredBlocks().map((b) => b.id), 'parallax-hero'];
    for (const t of SECTION_TEMPLATES) for (const b of t.blocks) expect(allowed, `${t.name}: ${b.type}`).toContain(b.type);
  });

  it('replaces the blocks that are no longer offered', () => {
    // Every retired block can be found by its old name: as a section, or as the
    // block that took it in (a navigation bar was for the footer). A newsletter
    // can't sign people up yet, so nothing.
    const found = ({ id, name }) => findSections(name).length > 0 || offeredBlocks({ footer: id === 'nav' }).some((b) => `${b.name} ${b.keywords}`.toLowerCase().includes(name.toLowerCase()));
    for (const b of BLOCK_TYPES.filter((t) => t.retired && t.id !== 'newsletter')) expect(found(b), b.name).toBe(true);
    for (const name of ['hero', 'introduction', 'split banner', 'trust bar', 'parallax', 'testimonials']) expect(findSections(name).length, name).toBeGreaterThan(0);
  });

  it('lays its blocks out without any of them overlapping', () => {
    for (const t of SECTION_TEMPLATES) {
      for (const list of [t.blocks, t.picture || []]) {
        list.forEach((a, i) => list.slice(i + 1).forEach((b) => expect(overlap(a.fluid, b.fluid), `${t.name}: ${a.type} and ${b.type}`).toBe(false)));
      }
    }
  });

  it('becomes a section of its own on the page, named, and as tall as its content', () => {
    for (const t of SECTION_TEMPLATES) {
      const s = sectionFromTemplate(t);
      const again = sectionFromTemplate(t);
      expect(s.fluidConfig.name, t.name).toBe(t.sectionName || t.name);
      expect(s.id).not.toBe(again.id);
      expect(new Set([...s.blocks, ...again.blocks].map((b) => b.id)).size, t.name).toBe(s.blocks.length * 2);
      expect(s.backgroundColor).toBeNull();
      const { rows } = fluidGridMetrics(s);
      expect(rows, t.name).toBe(Math.max(...s.blocks.map((b) => b.fluid.rowEnd)) - 1); // no empty row below
    }
    // Two of the same don't share anything that can be changed.
    const [a, b] = [sectionFromTemplate(byId('icon-cards')), sectionFromTemplate(byId('icon-cards'))];
    a.blocks[1].content.items[0].title = 'Changed';
    a.fluidConfig.name = 'Changed';
    expect(b.blocks[1].content.items[0].title).toBe('Groups');
    expect(byId('icon-cards').blocks[1].content.items[0].title).toBe('Groups');
  });

  it('has one page title in each hero', () => {
    for (const t of SECTION_TEMPLATES.filter((x) => x.group === 'hero')) {
      const titles = t.blocks.filter((b) => /<h1>/.test(b.content?.content || '') || b.content?.title || b.content?.slides?.[0]?.title);
      expect(titles.length, t.name).toBe(1);
    }
  });

  it('asks for the photo or video it is about', () => {
    expect(missingMedia(sectionFromTemplate(byId('photo-behind')))).toBe('image');
    expect(missingMedia(sectionFromTemplate(byId('video-behind')))).toBe('video');
    expect(missingMedia(sectionFromTemplate(byId('words-only')))).toBeNull();
    expect(sectionFromTemplate(byId('parallax')).blocks[0].content.wantsMedia).toBe('image');
  });

  it('gives cards every field a card has, so none is undefined in the settings', () => {
    const card = createBlock('feature-cards').content.items[0];
    for (const id of ['photo-cards', 'icon-cards', 'steps']) {
      const { content } = sectionFromTemplate(byId(id)).blocks.find((b) => b.type === 'feature-cards');
      for (const item of content.items) for (const key of Object.keys(card)) expect(item[key], `${id}: ${key}`).toBeDefined();
    }
  });

  it('starts empty as Blank', () => {
    const s = sectionFromTemplate(BLANK_SECTION);
    expect(s.blocks).toEqual([]);
    expect(s.fluidConfig.name).toBeUndefined();
    expect(fluidGridMetrics(s).rows).toBe(4); // room to drop a block in
  });
});

describe('the pictures in the list', () => {
  it('show a stand-in for everything that is missing, and never load a map or a video', () => {
    for (const t of SECTION_TEMPLATES) {
      const { blocks } = pictureSection(t);
      for (const { type, content: c } of blocks) {
        expect(['map', 'video', 'audio', 'embed', 'embed-url', 'form'], t.name).not.toContain(type);
        if (type === 'image') expect(c.url, t.name).toMatch(/^data:image/);
        if (type === 'gallery') for (const p of c.images) expect(p.url, t.name).toMatch(/^data:image/);
        if (type === 'carousel') for (const s of c.slides) expect(s.image, t.name).toMatch(/^data:image/);
        if (type === 'parallax-hero') expect(c.bgImageUrl, t.name).toMatch(/^data:image/);
        if (type === 'feature-cards' && c.cardType === 'content') for (const card of c.items) expect(card.imageUrl, t.name).toMatch(/^data:image/);
      }
    }
  });

  it('leave the template itself, and what is added to the page, without them', () => {
    pictureSection(byId('photo-grid'));
    const { content } = sectionFromTemplate(byId('photo-grid')).blocks[0];
    expect(content.images.map((p) => p.url)).toEqual(['', '', '', '', '', '']);
    expect(JSON.stringify(SECTION_TEMPLATES.map((t) => t.blocks))).not.toContain('data:image');
  });

  it('fill the picture with the section, its content in the middle', () => {
    for (const t of [...SECTION_TEMPLATES, savedToTemplate({ id: 1, name: 'Mine', snapshot: { sections: [sectionToSaved(sectionFromTemplate(byId('contact')))] } })]) {
      const s = pictureSection(t);
      expect(s.fluidConfig, t.name).toMatchObject({ height: 'screen', verticalAlignment: 'center' });
      expect(Math.max(s.paddingTop, s.paddingBottom, s.marginTop, s.marginBottom), t.name).toBeLessThanOrEqual(24);
    }
  });
});

describe('finding a section', () => {
  const names = (q) => findSections(q).map((m) => m.template.name);
  it('finds all heroes, and puts a match in the name first', () => {
    expect(names('hero').sort()).toEqual(inGroup('hero').sort());
    expect(names('video')[0]).toBe('Video');
    expect(names('photo')[0]).toMatch(/^Photo/);
    expect(names('contact')[0]).toBe('Contact');
    expect(names('xyzzy')).toEqual([]);
    expect(names('')).toEqual([]);
  });
  it('offers three from the block list', () => {
    expect(QUICK_SECTIONS.map((q) => q.name)).toEqual(['Hero', 'Call to action', 'Service times']);
    for (const q of QUICK_SECTIONS) expect(SECTION_TEMPLATES).toContain(q.template);
  });
});

describe('saved sections', () => {
  it('come back as they were, as new blocks', () => {
    const section = createSection({
      paddingTop: 12,
      backgroundColor: '#123456',
      fluidConfig: { gridColumns: 24, columns: 2, name: 'Old name', hidden: true, trimTrailing: true },
      blocks: [{ ...createBlock('hero'), style: { color: '#fff' }, fluidMobile: { colStart: 1, colEnd: 7, rowStart: 1, rowEnd: 3 } }],
    });
    const template = savedToTemplate({ id: 7, name: 'Our hero', snapshot: { sections: [JSON.parse(JSON.stringify(sectionToSaved(section)))] } });
    const back = sectionFromTemplate(template);
    expect(back).toMatchObject({ paddingTop: 12, backgroundColor: '#123456' });
    expect(back.fluidConfig).toMatchObject({ columns: 2, name: 'Our hero', trimTrailing: true });
    expect(back.fluidConfig.hidden).toBeUndefined(); // always added visible
    expect(back.blocks[0]).toMatchObject({ type: 'hero', style: { color: '#fff' }, fluidMobile: { rowEnd: 3 }, content: section.blocks[0].content });
    expect(back.blocks[0].id).not.toBe(section.blocks[0].id);
    expect(blockCatalogEntry('hero').retired).toBe(true); // not offered, but still kept
  });
});
