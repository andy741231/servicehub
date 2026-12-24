/**
 * Changes to a page (a list of sections with their blocks). Each one takes the
 * page as it is now and gives back the new page, or the same one when there is
 * nothing to do.
 *
 * What is slow (an upload, a question in a window) says at the end what to
 * change, in the page of that moment: `change` is a patch, or a function that
 * makes one from the block, section or list as it is then. So nothing done in
 * the meantime is lost. A section or block is meant by its id where it can
 * have moved, else by its place.
 */
import { withoutButtonColors } from '../../../site/buttonStyle';
import { columnOf, columnSpan, placeInColumns, restack, restackSection, sectionColumns } from './fluid/columnLayout';

/** What `change` makes of what is there now. */
export const changed = (change, now) => (typeof change === 'function' ? change(now) : change);

const placeOf = (list, ref) => (typeof ref === 'number' ? ref : list.findIndex((x) => x.id === ref));

/** Where a block is: { sIdx, bIdx }, or null. */
export function locateBlock(sections, id) {
  for (let sIdx = 0; sIdx < sections.length; sIdx++) {
    const bIdx = (sections[sIdx].blocks || []).findIndex((b) => b.id === id);
    if (bIdx >= 0) return { sIdx, bIdx };
  }
  return null;
}

export function changeSection(sections, ref, change) {
  const at = placeOf(sections, ref);
  const patch = sections[at] && changed(change, sections[at]);
  return patch ? sections.map((s, i) => (i === at ? { ...s, ...patch } : s)) : sections;
}

/** By its id a block is found in any section. */
export function changeBlock(sections, sectionRef, blockRef, change) {
  const at = typeof blockRef === 'number' ? { sIdx: placeOf(sections, sectionRef), bIdx: blockRef } : locateBlock(sections, blockRef);
  const block = at && sections[at.sIdx]?.blocks?.[at.bIdx];
  const patch = block && changed(change, block);
  if (!patch) return sections;
  return changeSection(sections, at.sIdx, (s) => ({ blocks: s.blocks.map((b, i) => (i === at.bIdx ? { ...b, ...patch } : b)) }));
}

export const changeContent = (sections, sectionRef, blockRef, change) => changeBlock(sections, sectionRef, blockRef, (block) => {
  const patch = changed(change, block.content || {});
  if (!patch) return null;
  // A button style brings its own colors; ones picked before would hide it.
  const style = block.type === 'button' && patch.buttonVariant ? withoutButtonColors(block.style) : block.style;
  return { style, content: { ...block.content, ...patch } };
});

/** Empty values are left out, so the site's own apply again. */
export const changeStyle = (sections, sectionRef, blockRef, patch) => changeBlock(sections, sectionRef, blockRef, (block) => ({
  style: Object.fromEntries(Object.entries({ ...block.style, ...patch }).filter(([, v]) => v !== undefined && v !== '')),
}));

// ── Items of a list (slides, cards, links) have no id ──────────────────────
/**
 * Where item `i` of the list `before` is in the list as it is now, or -1. A
 * moved item is still the same object; a changed one is a new object, mostly in
 * the same place, else the new one that is most like it.
 */
export function whereIs(before, now, i) {
  const item = before?.[i];
  if (!Array.isArray(now) || !Array.isArray(before) || item === undefined) return i;
  const same = now.indexOf(item);
  // Plain values (words, numbers) can't be told apart: they stay by their place.
  if (typeof item !== 'object' || item === null) return now.length === before.length || same < 0 ? i : same;
  if (same >= 0) return same;
  const others = now.map((x, at) => ({ x, at })).filter(({ x }) => x && typeof x === 'object' && !before.includes(x));
  const alike = ({ x }) => Object.keys(item).filter((key) => x[key] === item[key]).length;
  others.sort((a, b) => alike(b) - alike(a) || Math.abs(a.at - i) - Math.abs(b.at - i));
  if (now.length === before.length && others.some(({ at }) => at === i)
    && now.every((x, at) => at === i || x === before[at] || !before.includes(x))) return i;
  return others.length ? others[0].at : -1;
}

/** One item changed; `items` is the list it was chosen from. */
export const changeItem = (items, i, change) => (now = []) => {
  const at = whereIs(items, now, i);
  const patch = now[at] && changed(change, now[at]);
  return patch ? now.map((it, j) => (j === at ? { ...it, ...patch } : it)) : now;
};

// ── Arrow keys ─────────────────────────────────────────────────────────────
const DIRECTIONS = { ArrowLeft: ['col', -1], ArrowRight: ['col', 1], ArrowUp: ['row', -1], ArrowDown: ['row', 1] };
const FULL = (grid) => ({ colStart: 1, colEnd: grid + 1, rowStart: 1, rowEnd: 3, zIndex: 0 });

function nudgeFree(section, ids, axis, by) {
  const grid = section.fluidConfig?.gridColumns || 24;
  let moved = false;
  const blocks = section.blocks.map((b) => {
    if (!ids.has(b.id)) return b;
    const f = b.fluid || { ...FULL(grid), colEnd: 5 };
    const from = axis === 'col' ? 'colStart' : 'rowStart';
    const to = axis === 'col' ? 'colEnd' : 'rowEnd';
    const most = axis === 'col' ? grid + 1 - (f[to] - f[from]) : Infinity;
    const start = Math.max(1, Math.min(most, f[from] + by));
    if (start === f[from]) return b;
    moved = true;
    return { ...b, fluid: { ...f, [from]: start, [to]: start + f[to] - f[from] } };
  });
  return moved ? { ...section, blocks } : section;
}

/** Columns: to the next column, or past the block above or below. */
function nudgeInColumns(section, ids, axis, dir) {
  const n = sectionColumns(section);
  const grid = section.fluidConfig?.gridColumns || 24;
  const at = section.blocks.map((b) => b.fluid || FULL(grid));
  let placed = at;
  const chosen = section.blocks.map((b, i) => i).filter((i) => ids.has(section.blocks[i].id));
  if (axis === 'col') {
    const w = columnSpan(n, grid);
    const free = new Set(chosen.filter((i) => { const { col, span } = columnOf(at[i], n, grid); return col + dir >= 0 && col + dir + span <= n; }));
    if (free.size) placed = restack(at.map((f, i) => (free.has(i) ? { ...f, colStart: f.colStart + dir * w, colEnd: f.colEnd + dir * w } : f)), n, grid, { movedIndex: free });
  } else {
    // The one in front goes first, so a selection keeps its order.
    const stuck = new Set();
    for (const i of chosen.sort((a, b) => dir * (at[b].rowStart - at[a].rowStart))) {
      const next = placeInColumns(placed, i, { move: dir }, n, grid, stuck);
      if (next) placed = next; else stuck.add(i);
    }
  }
  return placed === at ? section : { ...section, blocks: section.blocks.map((b, i) => ({ ...b, fluid: placed[i] })) };
}

/** An arrow key moves the selected blocks: by `step` cells, or in columns by a place. */
export function nudge(sections, ids, key, step = 1) {
  const [axis, dir] = DIRECTIONS[key];
  const next = sections.map((s) => {
    if (!(s.blocks || []).some((b) => ids.has(b.id))) return s;
    return sectionColumns(s) ? nudgeInColumns(s, ids, axis, dir) : nudgeFree(s, ids, axis, dir * step);
  });
  return next.some((s, i) => s !== sections[i]) ? next : sections;
}

// ── Taking one change back, later ones stay ────────────────────────────────
const sameSpot = (a, b) => ['colStart', 'colEnd', 'rowStart'].every((k) => a?.[k] === b?.[k]);

/**
 * Takes back what made `after` of `before`, on the page as it is now: removed
 * sections and blocks return to their place, and blocks that only made room go
 * back unless they have been moved since. `layout`: a section whose
 * arrangement is taken back too, whatever was moved in it.
 */
export function takeBack(sections, before, after, { layout = null } = {}) {
  let result = sections;
  before.forEach((old, i) => {
    const then = after.find((s) => s.id === old.id);
    const now = result.find((s) => s.id === old.id);
    if (!then) {
      if (now) return;
      // After the nearest section above it that is still there.
      const above = before.slice(0, i).reverse().map((s) => result.findIndex((x) => x.id === s.id)).find((at) => at >= 0) ?? -1;
      result = [...result.slice(0, above + 1), old, ...result.slice(above + 1)];
      return;
    }
    if (!now || then === old) return;
    const all = layout === old.id;
    const spotOf = (list, id) => (list.blocks || []).find((b) => b.id === id);
    const gone = (old.blocks || []).map((b, at) => ({ b, at })).filter(({ b }) => !spotOf(then, b.id) && !locateBlock(result, b.id));
    if (!gone.length && !all) return;
    let blocks = (now.blocks || []).map((b) => {
      const was = spotOf(old, b.id);
      if (!was || !(all || sameSpot(b.fluid, spotOf(then, b.id)?.fluid))) return b;
      if (!was.fluid || !b.fluid) return { ...b, fluid: was.fluid };
      // Where it was, but as high as its content is now.
      return { ...b, fluid: { ...was.fluid, rowEnd: was.fluid.rowStart + Math.max(was.fluid.rowEnd - was.fluid.rowStart, all ? 0 : b.fluid.rowEnd - b.fluid.rowStart) } };
    });
    gone.forEach(({ b, at }) => { blocks = [...blocks.slice(0, at), b, ...blocks.slice(at)]; });
    const section = { ...now, blocks, ...(all ? { fluidConfig: { ...now.fluidConfig, columns: old.fluidConfig?.columns } } : {}) };
    result = result.map((s) => (s === now ? { ...section, blocks: restackSection(section) } : s));
  });
  return result;
}
