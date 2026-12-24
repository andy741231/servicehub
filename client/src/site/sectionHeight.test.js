import { describe, it, expect } from 'vitest';
import { sectionHeight, sectionHeightPatch, sectionAlignStyle, fluidGridMetrics, mobileAutoFlow, growingRows, setsOwnHeight } from './SiteSections.jsx';

const block = (rowStart, rowEnd) => ({ fluid: { colStart: 1, colEnd: 25, rowStart, rowEnd } });
const section = (cfg, blocks = [block(1, 3)]) => ({ fluidConfig: { gridColumns: 24, rowHeight: 80, ...cfg }, blocks });
const rows = (s, opts) => fluidGridMetrics(s, opts).rows;

describe('section height', () => {
  it('reads automatic, presets, custom and the older px value', () => {
    expect(sectionHeight({})).toMatchObject({ mode: 'auto', minHeight: undefined });
    expect(sectionHeight(undefined)).toMatchObject({ mode: 'auto' });
    expect(sectionHeight({ height: 'm' })).toMatchObject({ mode: 'm', minHeight: 'calc(60 * var(--canvas-vh, 1vh))' });
    expect(sectionHeight({ height: 'custom', heightPx: 640 })).toMatchObject({ mode: 'custom', minHeight: 640, older: false });
    expect(sectionHeight({ fillScreen: true, minHeight: 500 })).toMatchObject({ mode: 'custom', minHeight: 500, older: true });
    expect(sectionHeight({ fillScreen: true })).toMatchObject({ minHeight: 320 });
    expect(sectionHeight({ height: 'custom', heightPx: 'x' })).toMatchObject({ mode: 'auto' });
  });

  it('keeps phones apart: presets and older values apply there, a custom height does not', () => {
    const phone = (cfg) => sectionHeight(cfg, { mobile: true });
    expect(phone({ height: 'custom', heightPx: 1200 }).mode).toBe('auto');
    expect(phone({ height: 'l' }).mode).toBe('l');
    expect(phone({ fillScreen: true, minHeight: 500 }).minHeight).toBe(500);
    expect(phone({ height: 'l', heightMobile: 420 })).toMatchObject({ mode: 'custom', minHeight: 420 });
    expect(sectionHeight({ height: 'l', heightMobile: 420 }).mode).toBe('l');
  });

  it('changes one screen at a time, within limits', () => {
    expect(sectionHeightPatch(612.4)).toEqual({ height: 'custom', heightPx: 612, fillScreen: false });
    expect(sectionHeightPatch(612, { mobile: true })).toEqual({ heightMobile: 612 });
    expect(sectionHeightPatch(9)).toMatchObject({ heightPx: 40 });
    expect(sectionHeightPatch(99999)).toMatchObject({ heightPx: 3000 });
  });

  it('leaves the grid of every other section as it was', () => {
    expect(rows(section({}))).toBe(4);
    expect(rows(section({}, [block(1, 7)]))).toBe(7); // six rows and an empty one
    expect(rows(section({ height: 'm' }))).toBe(4);
    expect(rows(section({ fillScreen: true, minHeight: 500 }))).toBe(4);
    expect(rows(section({ minRows: 1, trimTrailing: true }, [block(1, 2)]))).toBe(1); // header / footer
  });

  it('ends the grid with the content under a custom height', () => {
    const tall = section({ height: 'custom', heightPx: 640 });
    expect(rows(tall)).toBe(2);
    expect(rows(tall, { mobile: true })).toBe(4); // phones are automatic
    expect(rows(section({ heightMobile: 500 }), { mobile: true })).toBe(2);
    expect(rows(section({ height: 'custom', heightPx: 640 }, []))).toBe(1);
    expect(mobileAutoFlow(section({ heightMobile: 500 })).containerStyle.minHeight).toBe(168);
  });

  it('aligns content only where there is height to align in', () => {
    expect(sectionAlignStyle({ verticalAlignment: 'center' })).toEqual({ box: {}, grid: {} });
    expect(sectionAlignStyle({ height: 'l' })).toEqual({ box: {}, grid: {} });
    expect(sectionAlignStyle({ height: 'l', verticalAlignment: 'center' }).box.justifyContent).toBe('center');
    expect(sectionAlignStyle({ height: 'custom', heightPx: 640, verticalAlignment: 'bottom' }).box.justifyContent).toBe('flex-end');
    expect(rows(section({ height: 'l', verticalAlignment: 'center' }))).toBe(2); // centred on the content itself
  });

  it('gives slideshows and heroes their own height on phones, not their desktop rows', () => {
    const show = (content, ...rows) => ({ ...block(...rows), type: 'carousel', content });
    const flow = (...blocks) => { const f = mobileAutoFlow(section({}, blocks)); return [f.containerStyle.minHeight, ...blocks.map((_, i) => f.itemStyle(i).minHeight)]; };
    expect(setsOwnHeight(show({ aspect: 'wide' }))).toBe(true);
    expect(setsOwnHeight(show({}))).toBe(true); // no shape saved = wide
    expect(setsOwnHeight(show({ aspect: 'fill' }))).toBe(false); // fills its rows
    expect(setsOwnHeight(show({ aspect: 'fill', heightMode: 'vh' }))).toBe(true); // a share of the window
    expect(setsOwnHeight({ type: 'image', content: {} })).toBe(false);
    const hero = { ...block(1, 8), type: 'parallax-hero', content: { height: 75 } };
    expect(setsOwnHeight(hero)).toBe(true);
    expect(flow(hero)).toEqual([80, undefined]);
    expect(flow(show({ aspect: 'wide' }, 1, 8))).toEqual([80, undefined]); // only the empty row is left, and the slideshow covers it
    expect(flow(show({ aspect: 'fill' }, 1, 8))).toEqual([696, 608]);
    expect(flow(block(1, 3), show({ aspect: 'wide' }, 3, 10), block(10, 12))).toEqual([432, 168, undefined, 168]); // the others keep theirs
  });

  it('is exactly as tall as a hero or slideshow that is alone in a trimmed section', () => {
    const hero = { ...block(1, 9), type: 'parallax-hero', content: { height: 75 } };
    const show = { ...block(1, 10), type: 'carousel', content: { heightMode: 'vh', height: 70 } };
    const trimmed = { trimTrailing: true, minRows: 1 };
    const tracks = (s, opts) => fluidGridMetrics(s, opts).gridStyle.gridTemplateRows;
    for (const b of [hero, show]) {
      const n = b.fluid.rowEnd - 1;
      expect(tracks(section(trimmed, [b]))).toBe(`repeat(${n}, auto)`);
      expect(tracks(section(trimmed, [b]), { extraRows: 2 })).toBe(`repeat(${n}, auto) repeat(2, 80px)`); // room to drop a block while dragging
      expect(growingRows(fluidGridMetrics(section(trimmed, [b])))).toEqual({ '--grow-rows': `repeat(${n}, auto)`, '--grow-min': '0px' });
      // Pages from before, phones, a height of its own and other blocks: rows as
      // they were, but on a taller screen its last one grows with it, so that it
      // doesn't run over what follows.
      const grows = Array(n - 1).fill('80px').concat('minmax(80px, auto)').join(' ');
      expect(tracks(section({}, [b]))).toBe(`${grows} 80px`);
      expect(tracks(section({ ...trimmed, height: 'custom', heightPx: 500 }, [b]))).toBe(grows);
      expect(tracks(section(trimmed, [b, block(n + 1, n + 2)]))).toBe(`${grows} 80px`);
      expect(tracks(section(trimmed, [b]), { mobile: true })).toBe(grows);
    }
    expect(tracks(section(trimmed, [{ ...show, content: { aspect: 'fill' } }]))).toBe('repeat(9, 80px)'); // fills its rows
  });

  it('lets the last row of an FAQ grow on every screen, so an opened answer pushes what follows down', () => {
    const faq = (rowStart, rowEnd) => ({ ...block(rowStart, rowEnd), type: 'accordion' });
    const tracks = (blocks, opts) => fluidGridMetrics(section({ minRows: 1, trimTrailing: true }, blocks), opts).gridStyle.gridTemplateRows;
    expect(tracks([faq(1, 4), block(4, 5)])).toBe('80px 80px minmax(80px, auto) 80px');
    expect(tracks([block(1, 2), faq(2, 3)], { mobile: true })).toBe('80px minmax(80px, auto)');
    expect(tracks([block(1, 4), block(4, 5)])).toBe('repeat(4, 80px)');
  });

  it('lets only the last row of each block grow, and keeps the automatic height as a minimum', () => {
    const grow = (s) => growingRows(fluidGridMetrics(s));
    const G = 'minmax(80px, auto)';
    expect(grow(section({}, [block(1, 3), block(3, 5)]))).toEqual({ '--grow-rows': `80px ${G} 80px ${G}`, '--grow-min': '432px' }); // 5 rows with the empty one
    expect(grow(section({}, [block(1, 3)]))['--grow-min']).toBe('344px'); // the 4-row floor
    expect(grow(section({}, []))['--grow-min']).toBe('344px');
    expect(grow(section({ minRows: 1, trimTrailing: true }, [block(1, 2)]))).toEqual({ '--grow-rows': G, '--grow-min': '80px' }); // header / footer
  });
});
