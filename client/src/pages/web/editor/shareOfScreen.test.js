import { describe, it, expect } from 'vitest';
import { SHARES, drawShare, drawnShare, heightOf, isShareOfScreen, shareFor, shareName, shareOf } from './shareOfScreen';

/** jsdom draws nothing, so the sizes are given. */
const sized = (el, sizes) => { Object.entries(sizes).forEach(([key, value]) => Object.defineProperty(el, key, { value, configurable: true })); return el; };
const box = (html, height) => { const el = document.createElement('section'); el.innerHTML = html; el.style.setProperty('--canvas-vh', '9px'); document.body.append(el); return sized(el, { offsetHeight: height }); };

describe('a block that is a share of the screen high', () => {
  it('is a parallax, and a slideshow with the shape "Screen"', () => {
    expect([{ type: 'parallax-hero' }, { type: 'carousel', content: { heightMode: 'vh' } }].map(isShareOfScreen)).toEqual([true, true]);
    expect([{ type: 'carousel', content: { aspect: 'wide' } }, { type: 'image', content: {} }, undefined].map(isShareOfScreen)).toEqual([false, false, false]);
  });

  it('is as high as the site draws it: between a third and all of the screen', () => {
    expect([{}, { height: 40 }, { height: '55' }, { height: 10 }, { height: 400 }].map((content) => shareOf({ content }))).toEqual([75, 40, 55, 30, 100]);
    expect([SHARES[0], SHARES.at(-1), SHARES.length]).toEqual([30, 100, 71]);
    expect(shareName(40)).toBe('40% of the screen');
  });

  it('is drawn with another share while one is tried out, and the pixels say which one that is', () => {
    const hero = box('', 675);
    drawShare(hero, 53);
    expect(drawnShare(hero)).toBe(53);
    expect([675, 480, 100, 2000].map((px) => shareFor(hero, px))).toEqual([75, 53, 30, 100]);
  });

  it('counts the arrows and dots under the slides, not the rows a slideshow is stretched to', () => {
    const show = box('<div class="rcmi-carousel-frame--vh"></div><div data-over style="position:absolute"></div><div data-dots></div>', 1000);
    sized(show.children[0], { offsetTop: 0, offsetHeight: 675 });
    sized(show.children[1], { offsetTop: 650, offsetHeight: 30 });
    sized(show.children[2], { offsetTop: 675, offsetHeight: 56 });
    expect(heightOf(show)).toBe(731);
    expect(shareFor(show, 731)).toBe(75);
    drawShare(show, 40);
    expect([show.style.height, drawnShare(show)]).toEqual(['', 40]); // the slides, not the block
  });
});
