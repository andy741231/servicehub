import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import SiteBlock from '../../../site/SiteBlock';
import { BLOCK_TYPES, createBlock } from './editorUtils';
import { BLOCK_SETTINGS, change, chosen, pointOf } from './blockSettingsData';
import { GROUP_ICONS, ICONS, PICTURES } from './settingArt';

// What the block does by itself is in the style sheet, not in its markup.
const FROM_CSS = { map: ['Height: 310'], 'feature-cards': ['How dark: 50'], logo: ['Size: 14', 'Size: 9'] };
const fieldsOf = (type) => BLOCK_SETTINGS[type].flatMap((f) => [f, ...(f.itemFields || []), ...(f.places || []).flatMap((p) => p.itemFields)]);
const all = Object.keys(BLOCK_SETTINGS).flatMap((type) => fieldsOf(type).map((f) => [`${type}: ${f.label}`, f]));

describe('the settings of the blocks', () => {
  it('are for blocks that exist', () => {
    expect(Object.keys(BLOCK_SETTINGS).filter((type) => !BLOCK_TYPES.some((b) => b.id === type))).toEqual([]);
  });

  it('show a choice in one way: all drawings, all icons or all words', () => {
    const kind = (art) => (art === undefined ? 'words' : PICTURES[art] ? 'drawing' : ICONS[art] ? 'icon' : `unknown: ${art}`);
    const mixed = all.filter(([, f]) => f.options).map(([name, f]) => [name, [...new Set(f.options.map(([, , art]) => kind(art)))]]).filter(([, kinds]) => kinds.length > 1 || kinds[0].startsWith('unknown'));
    expect(mixed).toEqual([]);
  });

  it('have an icon for each of their groups', () => {
    expect([...new Set(all.map(([, f]) => f.group).filter(Boolean))].filter((g) => !GROUP_ICONS[g])).toEqual([]);
  });

  it('read back what was chosen', () => {
    const lost = [];
    for (const [name, f] of all) for (const [value] of f.options || []) if (chosen(f, change(f, value, {})) !== String(value || f.default || f.options[0][0])) lost.push([name, value]);
    expect(lost).toEqual([]);
  });

  // What the panel marks as chosen has to be what the page shows, in every
  // state where the setting can be seen.
  const html = (type, content) => renderToStaticMarkup(<SiteBlock block={{ id: 'b', type, content }} />);
  const seen = (f, content) => !f.showWhen || f.showWhen(content, content);
  for (const type of Object.keys(BLOCK_SETTINGS)) {
    const fields = BLOCK_SETTINGS[type].filter((f) => ['select', 'checkbox', 'range'].includes(f.type));
    if (!fields.length) continue;
    it(`mark what a ${type} block does by itself`, () => {
      const depends = fields.some((f) => f.showWhen);
      const states = [{}, ...(depends ? fields.filter((f) => f.options).flatMap((f) => f.options.map(([v]) => change(f, v, {}))) : [])];
      const wrong = new Set();
      for (const f of fields) {
        for (const state of states) {
          const content = { ...createBlock(type).content, ...state };
          if (!seen(f, content)) continue;
          Object.keys(change(f, chosen(f, {}), {})).forEach((key) => { delete content[key]; });
          if (!seen(f, content)) continue;
          const picked = chosen(f, content);
          if (html(type, content) !== html(type, { ...content, ...change(f, picked, content) })) wrong.add(`${f.label}: ${picked}`);
        }
      }
      expect([...wrong]).toEqual(FROM_CSS[type] || []);
    });
  }
});

describe('the settings of an item in a list', () => {
  for (const [type, list] of Object.entries(BLOCK_SETTINGS).flatMap(([t, fields]) => fields.filter((f) => f.itemFields?.some((x) => x.options)).map((f) => [t, f]))) {
    it(`mark what a ${list.one} does by itself`, () => {
      const item = { title: 'One', text: 'Two', buttonText: 'More', buttonLink: '/more', url: '/more' };
      const html = (values) => renderToStaticMarkup(<SiteBlock block={{ id: 'b', type, content: { ...createBlock(type).content, [list.key]: [{ ...item, ...values }] } }} />);
      for (const f of list.itemFields.filter((x) => x.options)) {
        expect([f.label, html(change(f, chosen(f, {}), {}))]).toEqual([f.label, html({})]);
        expect(html(change(f, f.options.at(-1)[0], {})), `${f.label} does something`).not.toBe(html({}));
      }
    });
  }
});

describe('what must stay in view of an image', () => {
  it('reads the words older pages have, and positions', () => {
    expect(pointOf()).toEqual({ x: 50, y: 50 });
    expect(pointOf('top')).toEqual({ x: 50, y: 0 });
    expect(pointOf('right')).toEqual({ x: 100, y: 50 });
    expect(pointOf('30% 80%')).toEqual({ x: 30, y: 80 });
    expect(pointOf('nonsense')).toEqual({ x: 50, y: 50 });
  });
  it('is kept as one position', () => {
    const { focus } = BLOCK_SETTINGS.image.find((f) => f.focus);
    expect(focus.write({ x: 72, y: 30 })).toEqual({ focus: '72% 30%' });
    expect(focus.read({ focus: '72% 30%' })).toEqual({ x: 72, y: 30 });
    expect(focus.write({ x: 50, y: 50 })).toEqual({ focus: 'center' });
  });
});
