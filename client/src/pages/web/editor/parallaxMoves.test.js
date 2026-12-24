// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { parallaxScrollOffset } from '../../../site/parallaxMath';
import { createBlock } from './editorUtils';
import { moveOf, movementOf, phoneZoomOf, textMoveOf, withMove, withMovement, withPhoneZoom, withTextMove, withZoom, zoomOf } from './parallaxMoves';

// How a block made before these settings came: "speeds" of 0.5, 0.8 and 1.1.
const OLDER = {
  mode: 'parallax', bgImageUrl: '/a.jpg', midImageUrl: '/b.png', fgImageUrl: '/c.png',
  bgScale: 130, bgSpeed: 0.5, bgMobileScale: 115, midScale: 120, midSpeed: 0.8, fgScale: 110, fgSpeed: 1.1, contentSpeed: 0,
};
const moves = (c) => ['bg', 'mid', 'fg'].map((photo) => Math.round(moveOf(c, photo) * 10) / 10);
const zooms = (c) => ['bg', 'mid', 'fg'].map((photo) => Math.round(zoomOf(c, photo)));
/** What the page draws while a block of 675 px passes a window of 900 px: how far one of its photos is at the ends. */
const drawn = (c, photo) => [787.5, 0, -787.5].map((dist) => Math.round(parallaxScrollOffset(dist, 675, 900, c[`${photo}Scale`], 0, c[`${photo}Speed`]) / 6.75));

describe('how far a photo of a parallax moves', () => {
  it('is read from its size and its share of the room that leaves', () => {
    expect(moves(OLDER)).toEqual([7.5, 8, 5]);
    expect(moves({ bgScale: 100, bgSpeed: 2 })[0]).toBe(0); // no room, no movement
    expect(moves({ bgScale: 140, bgSpeed: 2 })[0]).toBe(20); // all the room there is, no more
    expect(moves({ ...OLDER, mode: 'static' })).toEqual([0, 0, 0]);
    expect(moves({})).toEqual([0, 0, 0]);
  });

  it('is what the page draws', () => {
    for (const move of [-20, -3, 0, 5, 12, 40]) {
      const c = { ...OLDER, ...withMove(OLDER, 'mid', move) };
      expect(drawn(c, 'mid')).toEqual([-move, 0, move].map((v) => v || 0).map((v) => expect.closeTo(v, 0)));
    }
  });

  it('is not the zoom: each changes without the other', () => {
    let c = { ...OLDER, ...withZoom(OLDER, 'bg', 150) };
    expect(zooms(c)[0]).toBe(150);
    expect(moves(c)[0]).toBeCloseTo(7.5, 1);
    c = { ...c, ...withMove(c, 'bg', 20) };
    expect(zooms(c)[0]).toBe(150);
    expect(moves(c)[0]).toBeCloseTo(20, 1);
    c = { ...c, ...withZoom(c, 'bg', 100) }; // the smallest still has the room
    expect(moves(c)[0]).toBeCloseTo(20, 1);
    expect(c.bgScale).toBe(140);
  });

  it('comes along on phones, at the zoom they have', () => {
    expect(phoneZoomOf(OLDER)).toBe(100);
    let c = { ...OLDER, ...withPhoneZoom(OLDER, 120) };
    expect(phoneZoomOf(c)).toBeCloseTo(120, 0);
    c = { ...c, ...withMove(c, 'bg', 20) };
    expect(phoneZoomOf(c)).toBeCloseTo(120, 0);
    // None of their own: as on wide screens, whatever that is.
    const { bgMobileScale, ...same } = OLDER;
    expect(withMove(same, 'bg', 20)).not.toHaveProperty('bgMobileScale');
    expect(phoneZoomOf({ ...same, ...withZoom(same, 'bg', 160) })).toBeCloseTo(160, 0);
  });
});

describe('how far the words move', () => {
  it('is said like that of the photos: in % of the block, from the middle of the window to out of it', () => {
    expect(textMoveOf(OLDER)).toBe(0);
    // 75% of a window of 900 px: 787.5 px of scrolling from the middle to out of view.
    expect(textMoveOf({ height: 75, contentSpeed: 0.1 })).toBeCloseTo((787.5 * 0.1 * 100) / 675, 5);
    for (const height of [30, 75, 100]) expect(textMoveOf({ height, ...withTextMove({ height }, -12) })).toBeCloseTo(-12, 0);
    expect(withTextMove({}, 0)).toEqual({ contentSpeed: 0 });
    expect(textMoveOf({ contentSpeed: 0.5, mode: 'static' })).toBe(0);
  });
});

describe('the movement of the whole block', () => {
  it('is always one of the three', () => {
    expect(movementOf(OLDER)).toBe('little');
    expect(movementOf({ ...OLDER, bgSpeed: 1 })).toBe('lot');
    expect(movementOf({ ...OLDER, mode: 'static' })).toBe('still');
    expect(movementOf({})).toBe('still');
    expect(movementOf({ contentSpeed: 0.4 })).toBe('little'); // only its words move
    expect(movementOf({ ...OLDER, bgSpeed: 0, midSpeed: 0, fgSpeed: 0, bgImageUrl: '' })).toBe('still');
    expect(movementOf(createBlock('parallax-hero').content)).toBe('lot'); // a new one shows what it does
  });

  it('reads back what was chosen, and keeps the zoom', () => {
    const zoomed = { ...OLDER, ...withZoom(OLDER, 'mid', 180) };
    for (const from of [{}, OLDER, zoomed, { ...OLDER, mode: 'static' }]) {
      for (const how of ['still', 'little', 'lot']) expect(movementOf({ ...from, ...withMovement(from, how) })).toBe(how);
    }
    expect(zooms({ ...zoomed, ...withMovement(zoomed, 'lot') })[1]).toBe(180);
  });

  it('puts the back one behind the page and the front one ahead of it', () => {
    const [back, middle, front] = moves({ ...OLDER, ...withMovement(OLDER, 'lot') });
    expect(back).toBeGreaterThan(middle);
    expect(middle).toBeGreaterThan(0);
    expect(front).toBeLessThan(0);
  });

  it('still is still: the words too, and no photo goes away', () => {
    const c = { ...OLDER, contentSpeed: 0.3, ...withMovement({ ...OLDER, contentSpeed: 0.3 }, 'still') };
    expect(moves(c)).toEqual([0, 0, 0]);
    expect(c.contentSpeed).toBe(0);
    expect(c.mode).toBe('parallax'); // "static" would leave out the middle and front ones
  });
});
