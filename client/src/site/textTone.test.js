import { describe, it, expect } from 'vitest';
import { textToneFor, sectionTextTone } from './textTone.js';

describe('text tone on a chosen background', () => {
  it('uses light text on dark colours and keeps dark text on light ones', () => {
    expect(textToneFor('#152b45')).toBe('light'); // navy
    expect(textToneFor('#54738e')).toBe('light');
    expect(textToneFor('rgb(0, 0, 0)')).toBe('light');
    expect(textToneFor('#fff')).toBe('dark');
    expect(textToneFor('#eadfc9')).toBe('dark');
    expect(textToneFor('#b08a4a')).toBe('dark'); // gold: dark text still reads better
  });
  it('changes nothing when the colour is missing, translucent or unknown', () => {
    expect(textToneFor(null)).toBeUndefined();
    expect(textToneFor('rgba(0,0,0,.4)')).toBeUndefined();
    expect(textToneFor('var(--x)')).toBeUndefined();
  });
  it('ignores a section colour hidden behind a photo or video', () => {
    expect(sectionTextTone({ backgroundColor: '#000' })).toBe('light');
    expect(sectionTextTone({ backgroundColor: '#000', fluidConfig: { backgroundImage: '/a.jpg' } })).toBeUndefined();
    expect(sectionTextTone({ backgroundColor: '#000', fluidConfig: { backgroundVideo: '/a.mp4' } })).toBeUndefined();
  });
});
