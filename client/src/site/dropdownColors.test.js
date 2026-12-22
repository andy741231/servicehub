import { describe, it, expect } from 'vitest';
import { dropdownColors } from './dropdownColors.js';

describe('dropdownColors', () => {
  it('keeps the theme look until a colour is chosen', () => {
    expect(dropdownColors(undefined)).toEqual({ text: null, state: null });
    expect(dropdownColors({ background: '', text: '' })).toEqual({ text: null, state: null });
    expect(dropdownColors({ background: '#eaf0f4' })).toEqual({ text: null, state: null });
    expect(dropdownColors({ text: 'hsl(var(--text-muted))' })).toEqual({ text: null, state: null });
  });
  it('uses the chosen text for headings and states on a dark dropdown', () => {
    expect(dropdownColors({ background: '#0f1c2e', text: '#eadfc9' })).toEqual({ text: '#eadfc9', state: '#eadfc9' });
  });
  it('falls back to light text when only a dark background is chosen', () => {
    expect(dropdownColors({ background: '#0f1c2e' })).toEqual({ text: '#fffefa', state: '#fffefa' });
  });
  it('leaves hover and active to the theme on a light dropdown', () => {
    expect(dropdownColors({ background: '#ffffff', text: '#2f5d62' })).toEqual({ text: '#2f5d62', state: null });
  });
  it('ignores text that is not a colour', () => {
    expect(dropdownColors({ background: 'nope', text: 'nope' }, () => false)).toEqual({ text: null, state: null });
  });
});
