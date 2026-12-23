import { describe, expect, it } from 'vitest';
import { DARKEN_PLACES, darkenAt, darkeningOf, darkenTo } from './darkening';

const stop = (opacity, position, color = '#0f1c2e') => ({ color, opacity, position });

describe('darkening a photo', () => {
  it('reads where and how strong', () => {
    expect(darkeningOf({ stops: [] })).toEqual({ place: 'none', strength: 0 });
    expect(darkeningOf({ stops: [stop(0, 0), stop(65, 100)] })).toEqual({ place: 'bottom', strength: 65 });
    expect(darkeningOf({ stops: [stop(35, 0), stop(65, 100)], angle: 180 })).toEqual({ place: 'bottom', strength: 65 });
    expect(darkeningOf({ stops: [stop(70, 0), stop(0, 100)], angle: 90 })).toEqual({ place: 'left', strength: 70 });
    expect(darkeningOf({ stops: [stop(0, 0), stop(70, 100)], angle: 270 })).toEqual({ place: 'left', strength: 70 });
    expect(darkeningOf({ stops: [stop(40, 0), stop(40, 100)] })).toEqual({ place: 'all', strength: 40 });
    expect(darkeningOf({ stops: [stop(0, 0), stop(60, 100)], angle: 45 }).place).toBe('custom');
    expect(darkeningOf({ stops: [stop(0, 0), stop(60, 100)], type: 'radial' }).place).toBe('custom');
    expect(darkeningOf({ stops: [stop(60, 0), stop(10, 50), stop(60, 100)] }).place).toBe('custom');
  });

  it('puts it in another place in the same color and strength', () => {
    for (const [place] of DARKEN_PLACES) {
      const next = darkenAt(place, { stops: [stop(35, 0), stop(80, 100)] });
      expect(darkeningOf(next)).toEqual({ place, strength: place === 'none' ? 0 : 80 });
      expect(next.stops.every((s) => s.color === '#0f1c2e')).toBe(true);
    }
    expect(darkeningOf(darkenAt('bottom'))).toEqual({ place: 'bottom', strength: 65 });
  });

  it('gets stronger or weaker as a whole', () => {
    expect(darkenTo(40, { stops: [stop(40, 0), stop(80, 100)] }).map((s) => s.opacity)).toEqual([20, 40]);
  });
});
