import { describe, it, expect } from 'vitest';
import { LINE, landing, menuRows, moveMessage, moveRows, nextOrderUnder, parentRows, placeChanges, putBack, rowsBelow, rowsOnScreen, step, whereIs, withPlaces } from './menuPlaces.js';

const page = (id, parentId = null, order = 0, extra = {}) => ({ id, slug: id, title: id, parentId, order, isPublished: true, hideFromNav: false, navConfig: null, ...extra });
const PAGES = [
  page('home', null, 0),
  page('about', null, 1), page('who', 'about', 0), page('story', 'who', 0), page('team', 'who', 1), page('believe', 'about', 1),
  page('ministries', null, 2), page('kids', 'ministries', 0), page('youth', 'ministries', 1),
  page('give', null, 3),
  page('thanks', null, 4, { hideFromNav: true }), page('extra', 'thanks', 0),
  page('camp', null, 5, { hideFromNav: true }),
];
/** "about  -who  --story … | thanks" */
const draw = (rows) => rows.map((row) => (row.line ? '|' : '-'.repeat(row.depth) + row.id)).join(' ');
const drawn = 'home about -who --story --team -believe ministries -kids -youth give | thanks -extra camp';

/** The menu after an item is dropped with `at` rows above it, `by` levels further in. */
const drop = (pages, id, at, by = 0, folded = new Set()) => {
  const rows = menuRows(pages);
  const spot = landing(rows, rowsOnScreen(rows, { folded }), id, at, by);
  return { spot, pages: withPlaces(pages, moveRows(rows, id, spot)) };
};
/** The same, with the place given as "in front of this row". */
const dropBefore = (pages, id, next, by, folded = new Set()) => {
  const rows = menuRows(pages);
  const view = rowsOnScreen(rows, { folded });
  const i = view.findIndex((row) => row.id === id);
  const rest = [...view.slice(0, i), ...view.slice(i + 1 + rowsBelow(view, i))];
  return drop(pages, id, next === null ? rest.length : rest.findIndex((row) => row.id === next), by, folded);
};
const after = (result) => draw(menuRows(result.pages));

describe('menuRows', () => {
  it('lists the menu, a line, and what is not in the menu', () => {
    expect(draw(menuRows(PAGES))).toBe(drawn);
    expect(draw(menuRows([...PAGES].reverse()))).toBe(drawn); // by order, not by how they arrive
    expect(menuRows([])).toEqual([LINE]);
  });
  it('puts a hidden sub-item below the line, with what is under it, and leaves drafts where they are', () => {
    const pages = PAGES.map((item) => (item.id === 'who' ? { ...item, hideFromNav: true } : item.id === 'kids' ? { ...item, isPublished: false } : item));
    expect(draw(menuRows(pages))).toBe('home about -believe ministries -kids -youth give | thanks -extra camp who -story -team');
  });
});

describe('rowsOnScreen', () => {
  const rows = menuRows(PAGES);
  it('leaves out what is under a folded item', () => {
    expect(draw(rowsOnScreen(rows, { folded: new Set(['who', 'ministries', 'thanks']) }))).toBe('home about -who -believe ministries give | thanks camp');
    expect(draw(rowsOnScreen(rows, { folded: new Set(['about', 'who']) }))).toBe('home about ministries -kids -youth give | thanks -extra camp');
  });
  it('keeps matches and what they are under while looking for something', () => {
    expect(draw(rowsOnScreen(rows, { found: new Set(['team', 'youth', 'extra']) }))).toBe('about -who --team ministries -youth | thanks -extra');
    expect(draw(rowsOnScreen(rows, { found: new Set(['about']), folded: new Set(['about']) }))).toBe('about |');
    expect(draw(rowsOnScreen(rows, { found: new Set() }))).toBe('|');
  });
});

describe('landing', () => {
  it('moves an item under another one, and out again', () => {
    const under = dropBefore(PAGES, 'kids', 'give', 0);
    expect(under.spot).toMatchObject({ ok: true, same: false, depth: 1, parentId: 'ministries' });
    expect(after(dropBefore(PAGES, 'kids', 'ministries', 0))).toBe('home about -who --story --team -believe -kids ministries -youth give | thanks -extra camp');
    expect(after(dropBefore(PAGES, 'kids', 'give', -1))).toBe('home about -who --story --team -believe ministries -youth kids give | thanks -extra camp');
    expect(after(dropBefore(PAGES, 'give', 'ministries', 2))).toBe('home about -who --story --team -believe --give ministries -kids -youth | thanks -extra camp');
  });
  it('takes a level from the rows around it when the one asked for is not possible', () => {
    // Between “who” and its first sub-item there is only one level, whatever is asked for.
    for (const by of [-2, 0, 5]) expect(dropBefore(PAGES, 'give', 'story', by).spot).toMatchObject({ ok: true, depth: 2, parentId: 'who' });
    expect(dropBefore(PAGES, 'give', 'home', 3).spot).toMatchObject({ depth: 0, parentId: null });
  });
  it('takes what is under an item along, and an item from the top level becomes a sub-item', () => {
    const moved = dropBefore(PAGES, 'ministries', 'about', 1);
    expect(moved.spot).toMatchObject({ count: 3, parentId: 'home', depth: 1 });
    expect(after(moved)).toBe('home -ministries --kids --youth about -who --story --team -believe give | thanks -extra camp');
  });
  it('keeps the menu three levels deep, and says so', () => {
    expect(dropBefore(PAGES, 'about', 'kids', 0).spot).toMatchObject({ ok: false }); // it has two levels of its own
    expect(dropBefore(PAGES, 'ministries', 'story', 0).spot).toMatchObject({ ok: false });
    expect(dropBefore(PAGES, 'ministries', 'believe', 1).spot).toMatchObject({ ok: true, depth: 1, parentId: 'about' }); // one level less than asked
    expect(dropBefore(PAGES, 'ministries', 'believe', 2).spot).toMatchObject({ depth: 1, tight: true });
    expect(dropBefore(PAGES, 'give', null, 1).spot.tight).toBe(false);
  });
  it('knows when nothing changes', () => {
    const rows = menuRows(PAGES);
    expect(landing(rows, rows, 'youth', rows.findIndex((row) => row.id === 'youth'), 0).same).toBe(true);
    expect(landing(rows, rows, 'about', 1, 0).same).toBe(true);
    expect(landing(rows, rows, 'home', 0, 1)).toMatchObject({ same: true, tight: false }); // nothing above it to go under
    expect(landing(rows, rows, 'team', 4, 1)).toMatchObject({ same: true, tight: true, depth: 2 }); // a fourth level
  });
  it('dragged straight out, lands after the item it was under', () => {
    expect(after(drop(PAGES, 'kids', 7, -1))).toBe('home about -who --story --team -believe ministries -youth kids give | thanks -extra camp');
    expect(after(drop(PAGES, 'story', 3, -1))).toBe('home about -who --team -story -believe ministries -kids -youth give | thanks -extra camp');
    expect(after(drop(PAGES, 'story', 3, -5))).toBe('home about -who --team -believe story ministries -kids -youth give | thanks -extra camp');
  });
  it('goes in and out of the menu, always at the outer level first', () => {
    const out = dropBefore(PAGES, 'kids', 'camp', 0);
    expect(out.spot).toMatchObject({ hidden: true, depth: 0, parentId: null });
    expect(after(out)).toBe('home about -who --story --team -believe ministries -youth give | thanks -extra kids camp');
    expect(after(dropBefore(PAGES, 'kids', 'camp', 1))).toBe('home about -who --story --team -believe ministries -youth give | thanks -extra -kids camp');
    const back = dropBefore(PAGES, 'thanks', 'line', 0);
    expect(back.spot).toMatchObject({ hidden: false, depth: 0 });
    expect(after(back)).toBe('home about -who --story --team -believe ministries -kids -youth give thanks -extra | camp');
    expect(after(dropBefore(PAGES, 'camp', 'youth', 0))).toBe('home about -who --story --team -believe ministries -kids -camp -youth give | thanks -extra');
    expect(after(dropBefore(out.pages, 'kids', 'youth', 0))).toBe(drawn);
  });
  it('goes to the end of a folded item, past what is not on screen', () => {
    const folded = new Set(['about']);
    expect(after(dropBefore(PAGES, 'give', 'ministries', 1, folded))).toBe('home about -who --story --team -believe -give ministries -kids -youth | thanks -extra camp');
    expect(after(dropBefore(PAGES, 'give', 'ministries', 0, folded))).toBe('home about -who --story --team -believe give ministries -kids -youth | thanks -extra camp');
    expect(dropBefore(PAGES, 'about', null, 1, folded).spot.ok).toBe(true);
    expect(dropBefore(PAGES, 'about', 'give', 1, folded).spot).toMatchObject({ depth: 0, tight: true }); // its folded sub-items count
  });
});

describe('step (the arrow keys)', () => {
  const press = (pages, id, ...keys) => keys.reduce((list, key) => {
    const rows = menuRows(list);
    const spot = step(rows, rowsOnScreen(rows), id, key);
    return spot && spot.ok && !spot.same ? withPlaces(list, moveRows(rows, id, spot)) : list;
  }, pages);
  const pressed = (...args) => draw(menuRows(press(PAGES, ...args)));

  it('up and down keep the level, one place at a time', () => {
    expect(pressed('youth', 'ArrowUp')).toBe('home about -who --story --team -believe ministries -youth -kids give | thanks -extra camp');
    expect(pressed('youth', 'ArrowUp', 'ArrowUp')).toBe('home about -who --story --team -believe -youth ministries -kids give | thanks -extra camp');
    expect(pressed('ministries', 'ArrowUp')).toBe('home ministries -kids -youth about -who --story --team -believe give | thanks -extra camp');
    expect(pressed('home', 'ArrowDown')).toBe('about -who --story --team -believe home ministries -kids -youth give | thanks -extra camp');
    expect(pressed('home', 'ArrowUp')).toBe(drawn);
    expect(pressed('camp', 'ArrowDown')).toBe(drawn);
  });
  it('right goes under the item before it, left comes out after the item it is under', () => {
    expect(pressed('give', 'ArrowRight')).toBe('home about -who --story --team -believe ministries -kids -youth -give | thanks -extra camp');
    expect(pressed('kids', 'ArrowLeft')).toBe('home about -who --story --team -believe ministries -youth kids give | thanks -extra camp');
    expect(pressed('kids', 'ArrowLeft', 'ArrowLeft')).toBe('home about -who --story --team -believe ministries -youth kids give | thanks -extra camp');
    expect(pressed('kids', 'ArrowRight')).toBe(drawn); // the first one has nothing to go under
    expect(pressed('about', 'ArrowRight')).toBe(drawn); // it has two levels under it
  });
  it('cross the line in one step, both ways', () => {
    expect(pressed('give', 'ArrowDown')).toBe('home about -who --story --team -believe ministries -kids -youth | give thanks -extra camp');
    expect(pressed('give', 'ArrowDown', 'ArrowUp')).toBe(drawn);
    expect(pressed('thanks', 'ArrowUp')).toBe('home about -who --story --team -believe ministries -kids -youth give thanks -extra | camp');
  });
  it('never gets stuck: every item reaches the top and the bottom', () => {
    for (const id of ['home', 'about', 'team', 'kids', 'thanks', 'extra', 'camp']) {
      const up = press(PAGES, id, ...Array(30).fill('ArrowUp'));
      const down = press(up, id, 'ArrowLeft', 'ArrowLeft', ...Array(30).fill('ArrowDown'));
      expect(menuRows(down).filter((row) => row.depth === 0).at(-1).id).toBe(id);
      expect(menuRows(press(down, id, ...Array(30).fill('ArrowUp')))[0].id).toBe(id);
    }
  });
});

describe('whereIs, moveMessage and parentRows', () => {
  const rows = menuRows(PAGES);
  const where = (id, list = rows) => { const { parent, hidden, after: before } = whereIs(list, id); return [parent?.id ?? null, hidden, before?.id ?? null]; };
  const say = (id, next, by) => moveMessage(rows, menuRows(dropBefore(PAGES, id, next, by).pages), id);

  it('know the item above, the part of the list and the item before', () => {
    expect(where('home')).toEqual([null, false, null]);
    expect(where('give')).toEqual([null, false, 'ministries']);
    expect(where('believe')).toEqual(['about', false, 'who']);
    expect(where('story')).toEqual(['who', false, null]);
    expect(where('thanks')).toEqual([null, true, null]); // the menu’s last item isn’t in this list
    expect(where('extra')).toEqual(['thanks', true, null]);
    expect(where('camp')).toEqual([null, true, 'thanks']);
  });
  it('say where an item went, or its new place in the same list', () => {
    expect(say('kids', 'believe', 0)).toBe('“kids” is now under “about”.');
    expect(say('kids', 'give', -1)).toBe('“kids” is now in the menu bar.');
    expect(say('kids', null, 0)).toBe('“kids” is now outside your menu.');
    expect(say('kids', 'camp', 1)).toBe('“kids” is now under “thanks”, outside your menu.');
    expect(say('give', 'about', 0)).toBe('“give” now comes after “home”.');
    expect(say('give', 'home', 0)).toBe('“give” now comes first.');
  });
  it('list what an item can go under: not itself, and three levels at most', () => {
    expect(draw(parentRows(rows))).toBe('home about -who -believe ministries -kids -youth give | thanks -extra camp');
    expect(draw(parentRows(rows, 'ministries'))).toBe('home about give | thanks camp'); // it has sub-items
    expect(parentRows(rows, 'about')).toEqual([]); // two levels of its own
    expect(draw(parentRows(menuRows([page('a'), page('b', null, 1)]), 'b'))).toBe('a');
  });
});

describe('what is saved', () => {
  it('is only what changed', () => {
    expect(placeChanges(PAGES, withPlaces(PAGES, menuRows(PAGES)))).toEqual([]);
    expect(placeChanges(PAGES, dropBefore(PAGES, 'kids', 'believe', 0).pages)).toEqual([
      { id: 'kids', parentId: 'about', order: 1 }, { id: 'believe', order: 2 },
    ]);
    expect(placeChanges(PAGES, dropBefore(PAGES, 'camp', 'line', 0).pages)).toEqual([{ id: 'camp', hideFromNav: false }]);
    expect(placeChanges(PAGES, dropBefore(PAGES, 'youth', null, 0).pages)).toEqual([{ id: 'youth', parentId: null, order: 6, hideFromNav: true }]);
  });
  it('gives what comes along no place of its own', () => {
    const changes = placeChanges(PAGES, dropBefore(PAGES, 'ministries', 'about', 1).pages);
    expect(changes).toEqual([{ id: 'ministries', parentId: 'home' }]);
  });
  it('shows everything under an item that goes back in the menu', () => {
    const pages = PAGES.map((item) => (item.id === 'extra' ? { ...item, hideFromNav: true } : item));
    expect(placeChanges(pages, dropBefore(pages, 'thanks', 'line', 0).pages)).toEqual([{ id: 'extra', hideFromNav: false }, { id: 'thanks', hideFromNav: false }]);
  });
  it('sorts out a list whose numbers are the same or mixed up', () => {
    const pages = [page('a', null, 0), page('b', null, 0), page('c', null, 9), page('x', null, 5, { hideFromNav: true }), page('y', 'a', 3, { hideFromNav: true })];
    expect(draw(menuRows(pages))).toBe('a b c | x y');
    const saved = withPlaces(pages, menuRows(pages));
    expect(draw(menuRows(saved))).toBe('a b c | x y');
    expect(placeChanges(pages, saved)).toEqual([{ id: 'b', order: 1 }, { id: 'y', parentId: null, order: 6 }]);
  });
  it('can be put back, whatever else changed meanwhile', () => {
    const moved = dropBefore(PAGES, 'about', 'line', 0).pages;
    const later = [...moved.filter((item) => item.id !== 'camp').map((item) => (item.id === 'home' ? { ...item, title: 'Start' } : item)), page('new', null, 50)];
    const back = putBack(later, PAGES);
    expect(draw(menuRows(back))).toBe('home about -who --story --team -believe ministries -kids -youth give new | thanks -extra');
    expect(back.find((item) => item.id === 'home').title).toBe('Start');
    expect(placeChanges(PAGES, back)).toEqual([]);
  });
});

it('any drop anywhere gives a menu that can be saved', () => {
  const ids = PAGES.map((item) => item.id).sort();
  const rows = menuRows(PAGES);
  let drops = 0;
  for (const folded of [new Set(), new Set(['about', 'ministries']), new Set(['who', 'thanks'])]) {
    const view = rowsOnScreen(rows, { folded });
    for (const row of view.filter((item) => !item.line)) {
      for (let at = -1; at <= view.length; at += 1) {
        for (const by of [-3, -1, 0, 1, 3]) {
          const spot = landing(rows, view, row.id, at, by);
          if (!spot.ok) continue;
          const saved = withPlaces(PAGES, moveRows(rows, row.id, spot));
          const result = menuRows(saved);
          drops += 1;
          expect(result.filter((item) => !item.line).map((item) => item.id).sort()).toEqual(ids); // nothing lost, nothing twice
          expect(Math.max(...result.map((item) => item.depth))).toBeLessThanOrEqual(2);
          const me = saved.find((item) => item.id === row.id);
          expect({ parentId: me.parentId, hidden: result.findIndex((item) => item.id === row.id) > result.findIndex((item) => item.line) }).toEqual({ parentId: spot.parentId, hidden: spot.hidden });
          expect(!spot.same || !placeChanges(PAGES, saved).length).toBe(true);
          if (spot.before && spot.before !== 'line') expect(result[result.findIndex((item) => item.id === row.id) + 1 + rowsBelow(result, result.findIndex((item) => item.id === row.id))].id).toBe(spot.before);
        }
      }
    }
  }
  expect(drops).toBeGreaterThan(1000);
});

it('gives a new item the last place in its list', () => {
  const list = [{ id: 'a', parentId: null, order: 3 }, { id: 'b', parentId: 'a', order: 1 }];
  expect(['a', 'b', null].map((id) => nextOrderUnder(list, id))).toEqual([2, 0, 4]);
});
