import { describe, it, expect } from 'vitest';
import { placeNear } from './PagePopover.jsx';
import { slidDown } from './fluid/pageControls.js';

const room = { left: 12, top: 64, right: 1100, bottom: 888 };
const button = (left, top, width = 140, height = 40) => ({ left, top, right: left + width, bottom: top + height });
const size = { width: 320, height: 300 };

describe('where a window beside a button on the page goes', () => {
  it('goes under its button, else over it', () => {
    expect(placeNear(button(300, 100), size, room)).toEqual({ side: 'under', left: 300, top: 148 });
    expect(placeNear(button(300, 700), size, room)).toEqual({ side: 'over', left: 300, top: 392 });
  });

  it('goes beside it when there is room neither under nor over it', () => {
    const tall = { width: 320, height: 600 };
    expect(placeNear(button(300, 420), tall, room)).toEqual({ side: 'beside', left: 448, top: 288 }); // on its right
    expect(placeNear(button(900, 420), tall, room)).toMatchObject({ side: 'beside', left: 572 }); // on its left
  });

  it('goes beside something big it is about, when there is room', () => {
    const menu = { ...button(300, 120, 400, 300), beside: true };
    expect(placeNear(menu, size, room)).toEqual({ side: 'beside', left: 708, top: 120 });
    expect(placeNear({ ...button(20, 120, 1000, 300), beside: true }, size, room)).toEqual({ side: 'under', left: 20, top: 428 }); // no room on either side
  });

  it('leaves its button in view on a phone, where all of it fits nowhere: it scrolls', () => {
    const phone = { left: 12, top: 124, right: 378, bottom: 768 };
    const tall = { width: 320, height: 600 };
    expect(placeNear(button(40, 140), tall, phone)).toEqual({ side: 'in part', left: 40, top: 188, maxHeight: 580 });
    expect(placeNear(button(40, 700), tall, phone)).toEqual({ side: 'in part', left: 40, top: 124, maxHeight: 568 });
    expect(placeNear(button(40, 140), tall, phone, 'in part').side).toBe('in part');
  });

  it('is always all in the window, wherever the button is', () => {
    for (const x of [-50, 0, 300, 700, 1090, 1400]) {
      for (const y of [-200, 0, 100, 450, 860, 1200]) {
        for (const height of [120, 300, 600, 824]) {
          const { left, top, maxHeight = height } = placeNear(button(x, y), { width: 320, height }, room);
          expect(left >= room.left && left + 320 <= room.right && top >= room.top && top + maxHeight <= room.bottom, `${x} ${y} ${height}`).toBe(true);
        }
      }
    }
  });

  it('stays on its side when it grows, so it doesn’t jump away from the pointer', () => {
    const at = button(300, 420);
    expect(placeNear(at, size, room).side).toBe('under');
    expect(placeNear(at, { width: 320, height: 500 }, room, 'under')).toEqual({ side: 'under', left: 300, top: 388 });
  });
});

describe('a section’s own controls while it scrolls', () => {
  const section = (top, height) => ({ top, height });
  it('stay at its top until the editor’s bar covers that, then slide down with the window', () => {
    expect(slidDown(section(200, 600), 52, 60)).toBe(0);
    expect(slidDown(section(-100, 600), 52, 60)).toBe(160);
  });

  it('stop at its bottom edge, and never leave a low section', () => {
    expect(slidDown(section(-560, 600), 52, 60)).toBe(536);
    expect(slidDown(section(-20, 60), 52, 60)).toBe(0);
  });
});
