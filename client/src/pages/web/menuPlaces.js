/**
 * Where every item sits in the menu, the way the Pages screen draws it: a list
 * of rows with a level each. First what is in the menu, then a line, then what
 * isn't. Moving an item changes that list; withPlaces() turns it into what is
 * saved for each item: what it is under, its order, and whether it is hidden.
 *
 * A hidden item is always below the line, on its own, whatever it is stored
 * under, and what is under it comes along. A draft keeps its place in the menu.
 */
import { nameOf } from './pageQuestions.js';

const DEEPEST = 2; // three levels: 0, 1 and 2
export const LINE = Object.freeze({ id: 'line', line: true, depth: 0 });

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);

/** Every item as a row { id, page, depth }, with LINE between the two parts. */
export function menuRows(pages) {
  const sorted = [...pages].sort(byOrder);
  const apart = []; // hidden, but stored under an item that is in the menu
  const branch = (page, depth, inMenu) => [
    { id: page.id, page, depth },
    ...sorted.filter((other) => other.parentId === page.id).flatMap((child) => {
      if (!inMenu || !child.hideFromNav) return branch(child, depth + 1, inMenu);
      apart.push(child);
      return [];
    }),
  ];
  const top = sorted.filter((page) => !page.parentId);
  const menu = top.filter((page) => !page.hideFromNav).flatMap((page) => branch(page, 0, true));
  return [...menu, LINE, ...[...top.filter((page) => page.hideFromNav), ...apart].flatMap((page) => branch(page, 0, false))];
}

/** How many of the rows after `rows[i]` are under it. */
export function rowsBelow(rows, i) {
  let n = 0;
  while (rows[i + 1 + n] && !rows[i + 1 + n].line && rows[i + 1 + n].depth > rows[i].depth) n += 1;
  return n;
}

/**
 * The rows on screen: without what is under a folded item, or, when looking for
 * something (`found`), only the matches and the items they are under.
 */
export function rowsOnScreen(rows, { folded = new Set(), found = null } = {}) {
  if (found) {
    let above = 0;
    return [...rows].reverse().filter((row) => {
      if (row.line) { above = 0; return true; }
      if (!found.has(row.id) && row.depth >= above) return false;
      above = row.depth;
      return true;
    }).reverse();
  }
  let under = Infinity;
  return rows.filter((row) => {
    if (!row.line && row.depth > under) return false;
    under = folded.has(row.id) ? row.depth : Infinity;
    return true;
  });
}

/**
 * Where an item lands. `view` is the list on screen. `at` counts its rows above
 * that place, leaving out the item and what is under it. `by` is how many
 * levels further in (or out, below 0) is asked for; the rows around the place
 * decide which levels are possible. An item that crosses the line starts at the
 * outer level again, so it doesn't end up under whatever happens to be there.
 *
 * Returns { from, count, at, depth, parentId, hidden, before, ok, tight, same, exact }:
 * `before` is the row it goes in front of, `ok` false when its own sub-items
 * don't fit there, `tight` when it would go further in but for the three
 * levels, `same` when nothing changes, `exact` when it got the level asked for.
 */
export function landing(rows, view, id, at, by = 0) {
  const from = view.findIndex((row) => row.id === id);
  const count = 1 + rowsBelow(view, from);
  const { depth } = view[from];
  const i = rows.findIndex((row) => row.id === id);
  const height = Math.max(...rows.slice(i, i + 1 + rowsBelow(rows, i)).map((row) => row.depth)) - depth;
  const rest = [...view.slice(0, from), ...view.slice(from + count)];
  const line = rest.findIndex((row) => row.line);

  let place = Math.max(0, Math.min(rest.length, at));
  const hidden = place > line;
  const crosses = hidden !== (from > line);
  const level = Math.max(0, (crosses ? 0 : depth) + by);
  // Straight out of the list it is in: after the item it was under, not
  // between its old neighbours, which would end up under it.
  if (place === from && level < depth) while (rest[place] && !rest[place].line && rest[place].depth > level) place += 1;

  const above = rest[place - 1];
  const next = rest[place];
  const deepest = above && !above.line ? Math.min(above.depth + 1, DEEPEST - height) : 0;
  const least = next && !next.line ? next.depth : 0;
  const to = Math.max(least, Math.min(deepest, level));
  return {
    from,
    count,
    at: place,
    depth: to,
    parentId: to ? rest.slice(0, place).reverse().find((row) => row.depth === to - 1).id : null,
    hidden,
    before: next?.id ?? null,
    ok: least <= deepest,
    tight: !!above && !above.line && level > deepest && deepest < above.depth + 1,
    same: place === from && to === depth,
    exact: to === level,
  };
}

/** Where an arrow key takes an item: up and down at the same level, left and right to another. */
export function step(rows, view, id, key) {
  const { from, count } = landing(rows, view, id, 0);
  if (key === 'ArrowRight') return landing(rows, view, id, from, 1);
  if (key === 'ArrowLeft') return landing(rows, view, id, from, -1);
  const way = key === 'ArrowUp' ? -1 : 1;
  for (let at = from + way; at >= 0 && at <= view.length - count; at += way) {
    const spot = landing(rows, view, id, at);
    if (spot.ok && spot.exact) return spot;
  }
  return null;
}

/**
 * Where an item is drawn: the item it is under (or null), whether that is below
 * the line, and the item just before it in the same list (or null).
 */
export function whereIs(rows, id) {
  const i = rows.findIndex((row) => row.id === id);
  const { depth } = rows[i];
  const above = rows.slice(0, i).reverse();
  const end = above.findIndex((row) => row.line || row.depth < depth);
  return {
    parent: depth ? above[end].page : null,
    hidden: above.some((row) => row.line),
    after: (end < 0 ? above : above.slice(0, end)).find((row) => row.depth === depth)?.page || null,
  };
}

/** What a move did, in a sentence. */
export function moveMessage(before, after, id) {
  const [was, now] = [whereIs(before, id), whereIs(after, id)];
  const name = `“${nameOf(after.find((row) => row.id === id).page)}”`;
  if (was.parent?.id === now.parent?.id && was.hidden === now.hidden) {
    return now.after ? `${name} now comes after “${nameOf(now.after)}”.` : `${name} now comes first.`;
  }
  if (now.parent) return `${name} is now under “${nameOf(now.parent)}”${now.hidden ? ', outside your menu' : ''}.`;
  return `${name} is now ${now.hidden ? 'outside your menu' : 'in the menu bar'}.`;
}

/** The rows an item (or a new one: no id) can go under, with LINE when some are below it. */
export function parentRows(rows, id = null) {
  const i = rows.findIndex((row) => row.id === id);
  const n = i < 0 ? 0 : 1 + rowsBelow(rows, i);
  const height = i < 0 ? 0 : Math.max(...rows.slice(i, i + n).map((row) => row.depth)) - rows[i].depth;
  const out = rows.filter((row, at) => row.line || ((at < i || at >= i + n) && row.depth + 1 + height <= DEEPEST));
  return out.at(-1).line ? out.slice(0, -1) : out;
}

/** The rows with an item, and everything under it, at the place landing() found. */
export function moveRows(rows, id, { before, depth }) {
  const i = rows.findIndex((row) => row.id === id);
  const n = 1 + rowsBelow(rows, i);
  const branch = rows.slice(i, i + n).map((row) => ({ ...row, depth: row.depth - rows[i].depth + depth }));
  const rest = [...rows.slice(0, i), ...rows.slice(i + n)];
  const at = before === null ? rest.length : rest.findIndex((row) => row.id === before);
  return [...rest.slice(0, at), ...branch, ...rest.slice(at)];
}

/** The pages with every item where `rows` has it. What is right already stays as it is. */
export function withPlaces(pages, rows) {
  const places = new Map();
  const path = []; // the last item at each level
  const last = new Map(); // the order last given in each list
  let hidden = false;
  for (const { id, line, depth, page } of rows) {
    if (line) { hidden = true; continue; }
    path[depth] = id;
    const parentId = depth ? path[depth - 1] : null;
    const list = parentId ?? hidden; // the two parts are put in order separately
    const order = last.has(list) && (page.order ?? 0) <= last.get(list) ? last.get(list) + 1 : page.order ?? 0;
    last.set(list, order);
    // Only the outer item is hidden: when it goes back in the menu, so does what is under it.
    places.set(id, { parentId, order, hideFromNav: hidden && depth === 0 });
  }
  return pages.map((page) => ({ ...page, ...places.get(page.id) })).sort(byOrder);
}

/** The last place in the list under `parentId` (null: the top level). */
export const nextOrderUnder = (pages, parentId) => pages
  .filter((page) => (page.parentId || null) === (parentId || null))
  .reduce((last, page) => Math.max(last, page.order ?? 0), -1) + 1;

const PLACE = ['parentId', 'order', 'hideFromNav'];
const placeOf = (page) => ({ parentId: page.parentId || null, order: page.order ?? 0, hideFromNav: !!page.hideFromNav });

/** What to save to get from one list of pages to the other: [{ id, … }]. */
export function placeChanges(from, to) {
  const before = new Map(from.map((page) => [page.id, placeOf(page)]));
  return to.filter((page) => before.has(page.id)).flatMap((page) => {
    const place = placeOf(page);
    const changed = PLACE.filter((key) => place[key] !== before.get(page.id)[key]);
    return changed.length ? [{ id: page.id, ...Object.fromEntries(changed.map((key) => [key, place[key]])) }] : [];
  });
}

/** The pages as they are now, each back in the place it had in `before`. */
export function putBack(pages, before) {
  const places = new Map(before.map((page) => [page.id, placeOf(page)]));
  return pages.map((page) => ({ ...page, ...places.get(page.id) })).sort(byOrder);
}
