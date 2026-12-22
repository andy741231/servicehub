import { describe, it, expect } from 'vitest';
import { designLayout, designChanged, blockTabs, openingTab, alignPlacement, placementAlign, widthPlacement, layerOrder, CONTROL_KEYS } from './blockPanelRules.js';
import { BLOCK_TYPES } from './editorUtils.js';
import { buttonOwnStyle, withoutButtonColors } from '../../../site/buttonStyle.js';

describe('which settings a block shows', () => {
  it('never leaves a value that is already set without a control', () => {
    const style = Object.fromEntries(Object.entries(CONTROL_KEYS).filter(([k]) => k !== 'button').flatMap(([, keys]) => keys.map((k) => [k, 1])));
    for (const { id } of BLOCK_TYPES) {
      const { top, more } = designLayout({ type: id, style });
      const shown = new Set([...top, ...more].flatMap((c) => (c === 'area' ? ['background', 'effects', 'spacing'] : [c])));
      for (const c of ['background', 'textColor', 'align', 'title', 'heading', 'spacing', 'animation', 'effects']) expect(shown.has(c), `${id}: ${c}`).toBe(true);
    }
  });
  it('shows each control once', () => {
    for (const { id } of BLOCK_TYPES) {
      const { top, more } = designLayout({ type: id, style: { opacity: 50 } });
      expect(new Set([...top, ...more]).size, id).toBe(top.length + more.length);
    }
  });
  it('gives a Button its own controls, not the text ones', () => {
    const { top, more } = designLayout({ type: 'button' });
    expect(top[0]).toBe('button');
    expect([...top, ...more]).not.toContain('textColor');
    expect(designChanged({ type: 'button', style: { backgroundColor: '#f00' } }, 'area')).toBe(true);
  });
});

describe('which tab opens', () => {
  it('leaves out an empty Content tab', () => {
    expect(blockTabs('text')).toEqual(['design', 'layout']);
    expect(blockTabs('button')[0]).toBe('content');
  });
  it('keeps the last tab used, except for a block still missing its picture or link', () => {
    expect(openingTab({ type: 'text' }, null)).toBe('design');
    expect(openingTab({ type: 'text' }, 'content')).toBe('design');
    expect(openingTab({ type: 'button' }, 'design')).toBe('design');
    expect(openingTab({ type: 'image', content: { url: '' } }, 'design')).toBe('content');
    expect(openingTab({ type: 'image', content: { url: '/a.jpg' } }, 'design')).toBe('design');
  });
});

describe('position', () => {
  const p = { colStart: 3, colEnd: 9, rowStart: 1, rowEnd: 4 };
  it('aligns across the section and recognises it', () => {
    expect(alignPlacement(p, 24, 'left')).toEqual({ colStart: 1, colEnd: 7 });
    expect(alignPlacement(p, 24, 'center')).toEqual({ colStart: 10, colEnd: 16 });
    expect(alignPlacement(p, 24, 'right')).toEqual({ colStart: 19, colEnd: 25 });
    expect(alignPlacement(p, 24, 'full')).toEqual({ colStart: 1, colEnd: 25 });
    for (const w of ['left', 'center', 'right', 'full']) expect(placementAlign(alignPlacement(p, 24, w), 24)).toBe(w);
    expect(placementAlign(p, 24)).toBeUndefined();
  });
  it('widens to the left only when it would run off the edge', () => {
    expect(widthPlacement(p, 24, 12)).toEqual({ colStart: 3, colEnd: 15 });
    expect(widthPlacement({ ...p, colStart: 19, colEnd: 25 }, 24, 12)).toEqual({ colStart: 13, colEnd: 25 });
  });
  it('orders layers without going below zero', () => {
    expect(layerOrder([0, 0, 0], 0, 'forward')).toEqual([1, 0, 2]);
    expect(layerOrder([0, 0, 0], 2, 'back')).toEqual([1, 2, 0]);
    expect(layerOrder([0, 5, 3], 1, 'backward')).toEqual([0, 1, 2]);
    expect(layerOrder([-2, 0], 1, 'front')).toEqual([0, 1]);
  });
});

describe('a Button block\'s own look', () => {
  it('is empty until something is chosen, and ignores the area\'s settings', () => {
    expect(buttonOwnStyle(undefined)).toBeUndefined();
    expect(buttonOwnStyle({ backgroundColor: '#f00', borderRadius: 30 })).toBeUndefined();
  });
  it('styles the button and drops its colours for a new button style', () => {
    const s = { buttonBg: '#152b45', buttonRadius: 0, buttonBorderWidth: 2, buttonShadow: 'soft' };
    expect(buttonOwnStyle(s)).toMatchObject({ backgroundColor: '#152b45', borderRadius: '0px', borderWidth: '2px', borderColor: 'currentColor' });
    expect(withoutButtonColors(s)).toEqual({ buttonRadius: 0, buttonBorderWidth: 2, buttonShadow: 'soft' });
  });
});
