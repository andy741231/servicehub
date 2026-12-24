/**
 * What can still be added to a block, on the page: one more card, slide or
 * question, and the texts and buttons it doesn't have. Visitors see none of
 * this, so the page being edited makes no room for it either. The fields report
 * it here (siteEditBridge.jsx) and the block's bar offers it
 * (fluid/AddToBlock.jsx).
 *
 * The same text of several cards counts as one ("items.*.text"): it is opened on
 * every card without one, and those left blank are gone when the block is left.
 */
const kindOf = (path) => path.replace(/\.\d+(?=\.)/g, '.*');
const numbersIn = (path) => (path.match(/\d+/g) || []).map(Number);
const inPageOrder = (a, b) => {
  const [x, y] = [numbersIn(a), numbersIn(b)];
  const i = x.findIndex((n, k) => n !== y[k]);
  return i < 0 ? 0 : x[i] - y[i];
};

/** As the things stand on the page, from top to bottom; another card comes first. */
const PLACES = ['image', 'eyebrow', 'title', 'subtitle', 'artist', 'text', 'description', 'caption', 'buttonText', 'button2Text'];
const placeOf = ({ kind, add }) => {
  if (add) return -1;
  const at = PLACES.indexOf(kind.split('.').pop());
  return at < 0 ? PLACES.length : at;
};

export function createAdds() {
  const offers = new Set();
  const listeners = new Set();
  let opened = null; // { kind, first }: the blank texts now on the page, to be filled in
  let writing = null; // the path of the text somebody is writing in: it stays while it is emptied
  let list = [];
  const changed = () => {
    const kinds = new Map();
    offers.forEach((o) => {
      const kind = o.add ? o.path : kindOf(o.path);
      if (kind !== opened?.kind && !kinds.has(kind)) kinds.set(kind, { ...o, kind });
    });
    list = [...kinds.values()].sort((a, b) => placeOf(a) - placeOf(b));
    listeners.forEach((f) => f());
  };
  const close = () => { if (opened) { opened = null; changed(); } };
  return {
    subscribe(f) { listeners.add(f); return () => { listeners.delete(f); }; },
    /** What the bar offers: { kind, path, label, add? }. `add` puts one more in a list; the others are opened. */
    list: () => list,
    /** { path, label, add? }. Returns how to take it back. */
    offer(what) {
      offers.add(what);
      changed();
      return () => { offers.delete(what); changed(); };
    },
    open(kind) {
      const paths = [...offers].filter((o) => !o.add && kindOf(o.path) === kind).map((o) => o.path);
      opened = paths.length ? { kind, first: paths.sort(inPageOrder)[0] } : null;
      changed();
    },
    isOpen: (path) => writing === path || opened?.kind === kindOf(path),
    /** Of the texts opened together, the one to start with. */
    isFirst: (path) => opened?.first === path,
    enter(path) { writing = path; changed(); },
    /** Somebody stopped writing in it. (On one card, the others still wait for their text.) */
    leave(path) {
      if (writing === path) writing = null;
      if (opened?.kind === path) opened = null;
      changed();
    },
    close,
  };
}
