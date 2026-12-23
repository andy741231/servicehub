/**
 * Darkening a photo so the words on it can be read: where, and how strong. It is
 * kept as the stops of a gradient ({ color, opacity, position }, in %), which can
 * hold more than this says ("custom").
 */
export const DARKEN_PLACES = [['none', 'None'], ['bottom', 'Bottom'], ['left', 'Left'], ['all', 'All']];

// What each place looks like at full strength: [share of it, position].
const PLACES = {
  bottom: { angle: 180, stops: [[0, 0], [1, 100]] },
  left: { angle: 90, stops: [[1, 0], [0, 100]] },
  all: { angle: 180, stops: [[1, 0], [1, 100]] },
};
const opacity = (s) => Math.max(0, Math.min(100, Number(s?.opacity) || 0));
const strongest = (stops) => Math.max(0, ...stops.map(opacity));

/** { place, strength } of a gradient. */
export function darkeningOf({ stops, type = 'linear', angle = 180 }) {
  const list = [...(stops || [])].sort((a, b) => (a.position || 0) - (b.position || 0));
  const strength = strongest(list);
  if (!strength) return { place: 'none', strength: 0 };
  const all = list.map(opacity);
  if (all.every((v) => v === strength)) return { place: 'all', strength };
  const rises = all.every((v, i) => i === 0 || v >= all[i - 1]);
  const falls = all.every((v, i) => i === 0 || v <= all[i - 1]);
  const turn = ((Number(angle) || 0) % 360 + 360) % 360;
  if (type !== 'radial') {
    if ((turn === 180 && rises) || (turn === 0 && falls)) return { place: 'bottom', strength };
    if ((turn === 90 && falls) || (turn === 270 && rises)) return { place: 'left', strength };
  }
  return { place: 'custom', strength };
}

/** The gradient for a place, in the colour and strength there was. */
export function darkenAt(place, { stops } = {}) {
  if (place === 'none') return { stops: [], type: 'linear', angle: 180 };
  const color = (stops || []).find((s) => s?.color)?.color || '#000000';
  const strength = strongest(stops || []) || 65;
  return { type: 'linear', angle: PLACES[place].angle, stops: PLACES[place].stops.map(([share, position]) => ({ color, opacity: Math.round(share * strength), position })) };
}

/** The same gradient, its darkest part at `strength`. */
export function darkenTo(strength, { stops }) {
  const now = strongest(stops) || 1;
  return stops.map((s) => ({ ...s, opacity: Math.round((opacity(s) / now) * strength) }));
}
