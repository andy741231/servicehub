/**
 * Arrow keys in a list of pictures (block list, section list): ← and → go one
 * back or on, ↑ and ↓ to the nearest one in the row above or below, by where
 * they are on the screen — groups have rows of different lengths.
 * `onLeave` is called for ↑ or ← from the first ones (back to the search box).
 */
export function arrowKeys(e, items, { onLeave } = {}) {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  const down = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!step && !down) return;
  const from = items.indexOf(e.target.ownerDocument.activeElement);
  if (from < 0) return;
  e.preventDefault();
  const next = step ? items[from + step] : inNextRow(items, items[from], down);
  if (next) next.focus();
  else if (step === -1 || down === -1) onLeave?.();
}

function inNextRow(items, el, down) {
  const middle = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  const at = middle(el.getBoundingClientRect());
  const others = items
    .map((item) => { const m = middle(item.getBoundingClientRect()); return { item, x: Math.abs(m.x - at.x), y: (m.y - at.y) * down }; })
    .filter((o) => o.y > 4);
  if (!others.length) return null;
  const row = Math.min(...others.map((o) => o.y));
  return others.filter((o) => o.y < row + 4).sort((a, b) => a.x - b.x)[0].item;
}
