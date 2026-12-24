// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { clampImagePanPercent, clampParallaxOffset, parallaxScrollOffset, layerPanStyle, buildScrimGradient, parallaxLayer } from './parallaxMath';

const close = (a, b) => expect(Math.abs(a - b)).toBeLessThan(1e-9);

describe('clampImagePanPercent', () => {
  it('clamps to the exact scale slack', () => {
    close(clampImagePanPercent(999, 100), 0);
    close(clampImagePanPercent(999, 110), 50 * 10 / 110);
    close(clampImagePanPercent(-999, 110), -50 * 10 / 110);
    close(clampImagePanPercent(999, 120), 50 * 20 / 120);
    close(clampImagePanPercent(999, 200), 25);
    close(clampImagePanPercent(999, 300), 50 * 200 / 300);
  });
  it('passes interior pans through', () => {
    expect(clampImagePanPercent(5, 120)).toBe(5);
    expect(clampImagePanPercent(0, 110)).toBe(0);
    expect(clampImagePanPercent(-4, 110)).toBe(-4);
    expect(clampImagePanPercent(4.545454545454545, 110)).toBe(4.545454545454545);
  });
  it('is unclamped below 100 and safe for invalid input', () => {
    expect(clampImagePanPercent(20, 80)).toBe(20);
    expect(clampImagePanPercent(999, 50)).toBe(999);
    expect(clampImagePanPercent(NaN, 110)).toBe(0);
    expect(clampImagePanPercent(10, NaN)).toBe(0);
    expect(clampImagePanPercent(10, 0)).toBe(0);
    expect(clampImagePanPercent(10, -20)).toBe(0);
    expect(clampImagePanPercent('20', '80')).toBe(20);
    expect(clampImagePanPercent('abc', 110)).toBe(0);
  });
  it('preserves the coverage invariant at scale >= 100', () => {
    [100, 105, 110, 120, 150, 200, 235, 300].forEach((scale) => {
      for (let p = -60; p <= 60; p += 5) {
        const shift = clampImagePanPercent(p, scale) / 100 * scale;
        const slack = (scale - 100) / 2;
        expect(Math.abs(shift)).toBeLessThanOrEqual(slack + 1e-9);
      }
    });
  });
});

describe('clampParallaxOffset', () => {
  it('clamps to exact scale headroom', () => {
    expect(clampParallaxOffset(85.2, 440, 110, 0)).toBe(22);
    expect(clampParallaxOffset(-85.2, 440, 110, 0)).toBe(-22);
    expect(clampParallaxOffset(10, 440, 110, 0)).toBe(10);
    expect(clampParallaxOffset(50, 440, 100, 0)).toBe(0);
    expect(clampParallaxOffset(300, 400, 200, 0)).toBe(200);
  });
  it('uses asymmetric bounds for off-center pans', () => {
    expect(clampParallaxOffset(0, 400, 110, 5)).toBe(-2);
    expect(clampParallaxOffset(10, 400, 110, 5)).toBe(-2);
    expect(clampParallaxOffset(-100, 400, 110, 5)).toBe(-42);
    expect(clampParallaxOffset(-30, 400, 110, 5)).toBe(-30);
    expect(clampParallaxOffset(0, 400, 110, -5)).toBe(2);
    expect(clampParallaxOffset(100, 400, 110, -5)).toBe(42);
    expect(clampParallaxOffset(0, 400, 110, 40)).toBe(-156);
    expect(clampParallaxOffset(0, 400, 110, -40)).toBe(156);
  });
  it('is unclamped below 100 and safe for invalid input', () => {
    expect(clampParallaxOffset(70, 440, 80, 30)).toBe(70);
    expect(clampParallaxOffset(-999, 440, 25, 0)).toBe(-999);
    expect(clampParallaxOffset(70, 0, 110, 0)).toBe(0);
    expect(clampParallaxOffset(NaN, 440, 110, 0)).toBe(0);
    expect(clampParallaxOffset(70, 440, NaN, 0)).toBe(0);
    expect(clampParallaxOffset(Infinity, 440, 110, 0)).toBe(0);
    expect(clampParallaxOffset('85.2', '440', '110', '0')).toBe(22);
  });
  it('never opens an edge gap for scale >= 100', () => {
    [100, 105, 110, 150, 200, 235, 300].forEach((S) => {
      [-50, -10, 0, 10, 50].forEach((P) => {
        [300, 440, 800].forEach((H) => {
          const L = H * S / 100;
          const basePan = L * P / 100;
          const slack = (L - H) / 2;
          [-2000, -100, 0, 100, 2000].forEach((req) => {
            const out = clampParallaxOffset(req, H, S, P);
            const top = -slack + basePan + out;
            expect(top).toBeLessThanOrEqual(0.0001);
            expect(top + L).toBeGreaterThanOrEqual(H - 0.0001);
          });
        });
      });
    });
  });
});

describe('parallaxScrollOffset', () => {
  it('moves through the whole transit instead of saturating early', () => {
    const dists = [-98.953125, -148.953125, -198.953125, -298.953125, -398.953125, -498.953125];
    let prev = null;
    dists.forEach((d) => {
      const off = parallaxScrollOffset(d, 495, 900, 110, 0, 1.1, 1);
      expect(off).toBeGreaterThan(0);
      expect(off).toBeLessThan(24.75);
      if (prev !== null) expect(off).toBeGreaterThan(prev);
      prev = off;
    });
  });
  it('has exact endpoints and zero-motion controls', () => {
    expect(parallaxScrollOffset(0, 495, 900, 110, 0, 1.1, 1)).toBe(0);
    expect(parallaxScrollOffset(-(900 + 495) / 2, 495, 900, 110, 0, 1, 1)).toBe(24.75);
    expect(parallaxScrollOffset((900 + 495) / 2, 495, 900, 110, 0, 1, 1)).toBe(-24.75);
    expect(parallaxScrollOffset(-300, 495, 900, 110, 0, 0, 1)).toBe(0);
    expect(parallaxScrollOffset(-300, 495, 900, 110, 0, 1.1, 0)).toBe(0);
  });
  it('reverses direction with negative speed', () => {
    const neg = parallaxScrollOffset(-300, 495, 900, 110, 0, -1, 1);
    const pos = parallaxScrollOffset(-300, 495, 900, 110, 0, 1, 1);
    expect(neg).toBeLessThan(0);
    expect(pos).toBeGreaterThan(0);
    close(neg, -pos);
  });
  it('handles scale boundaries and asymmetric travel', () => {
    expect(parallaxScrollOffset(-300, 495, 900, 100, 0, 1.1, 1)).toBe(0);
    expect(parallaxScrollOffset(300, 495, 900, 100, 20, 1.1, 1)).toBe(-99);
    close(parallaxScrollOffset(-100, 495, 900, 80, 0, 1.1, 1), 110);
    close(parallaxScrollOffset(-100, 495, 900, 80, 30, -2, 0.5), -100);
    expect(parallaxScrollOffset(-(900 + 400) / 2, 400, 900, 110, 5, 1, 1)).toBe(-2);
    expect(parallaxScrollOffset((900 + 400) / 2, 400, 900, 110, 5, 1, 1)).toBe(-42);
    expect(parallaxScrollOffset(0, 400, 900, 110, 40, 1, 1)).toBe(-156);
  });
  it('returns finite zero for invalid input', () => {
    expect(parallaxScrollOffset(NaN, 495, 900, 110, 0, 1, 1)).toBe(0);
    expect(parallaxScrollOffset(-100, 0, 900, 110, 0, 1, 1)).toBe(0);
    expect(parallaxScrollOffset(-100, 495, 0, 110, 0, 1, 1)).toBe(0);
    expect(parallaxScrollOffset(-100, 495, 900, 0, 0, 1, 1)).toBe(0);
    expect(parallaxScrollOffset(-100, 495, 900, 110, NaN, 1, 1)).toBe(0);
  });
});

describe('layerPanStyle and buildScrimGradient', () => {
  it('keeps the focus point in view: both the crop and the pan go towards it', () => {
    const s = layerPanStyle({ scale: 120, posX: 25, posY: 75 });
    expect(s.objectPosition).toBe('25% 75%');
    close(s.posOffsetX, 50 * 20 / 120); // moved right: more of its left side
    close(s.posOffsetY, -(50 * 20 / 120)); // moved up: more of its lower side
    expect(s.width).toBe('120%');
    expect(s.height).toBe('120%');
  });
  it('gives phones the photo of wide screens until they have their own', () => {
    const c = { bgImageUrl: '/a.jpg', bgScale: 140, bgPositionX: 20, bgPositionY: 80, midImageUrl: '/b.png' };
    expect(parallaxLayer(c, 'bg', true)).toEqual({ url: '/a.jpg', scale: 140, posX: 20, posY: 80 });
    expect(parallaxLayer({ ...c, bgMobileImageUrl: '/p.jpg', bgMobileScale: 115, bgMobilePositionX: 0 }, 'bg', true)).toEqual({ url: '/p.jpg', scale: 115, posX: 0, posY: 80 });
    expect(parallaxLayer({ ...c, bgMobileScale: 115 }, 'bg')).toEqual({ url: '/a.jpg', scale: 140, posX: 20, posY: 80 });
    expect(parallaxLayer({ ...c, bgMobileScale: 115 }, 'mid', true)).toEqual({ url: '/b.png', scale: 100, posX: 50, posY: 50 });
  });
  it('uses contain object fit for deliberately windowed sub-100 scales', () => {
    expect(layerPanStyle({ scale: 80, posX: 50, posY: 50 }).objectFit).toBe('contain');
    expect(layerPanStyle({ scale: 100, posX: 50, posY: 50 }).objectFit).toBe('cover');
  });
  it('builds gradients and returns none when empty', () => {
    expect(buildScrimGradient([], 'linear', 180)).toBe('none');
    expect(buildScrimGradient([{ color: '#000000', opacity: 0, position: 0 }])).toBe('none');
    expect(buildScrimGradient([{ color: '#000000', opacity: 50, position: 100 }], 'linear', 180)).toBe('linear-gradient(180deg, rgba(0, 0, 0, 0.5) 100%)');
    expect(buildScrimGradient([{ color: '#102030', opacity: 40, position: 0 }], 'radial')).toBe('radial-gradient(circle, rgba(16, 32, 48, 0.4) 0%)');
  });
  it('fades out where a stop has no darkness, instead of one flat layer', () => {
    expect(buildScrimGradient([{ color: '#000000', opacity: 0, position: 0 }, { color: '#000000', opacity: 65, position: 100 }], 'linear', 180))
      .toBe('linear-gradient(180deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.65) 100%)');
  });
});
