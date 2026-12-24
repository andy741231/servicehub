/**
 * What the settings panel shows for each block type (EditorInspector).
 *
 * The Design tab used to be one long form, the same for every block. Now each
 * block starts with the few controls that matter for it (`top`); the rest are
 * collapsed groups (`more`). A control that does nothing useful for a block is
 * left out — unless the block already has a value for it, so nothing set
 * earlier becomes unreachable.
 */
import { BLOCK_SETTINGS } from './blockSettingsData';

/** Control → the block.style keys it edits. */
export const CONTROL_KEYS = {
  background: ['backgroundColor'],
  textColor: ['color'],
  align: ['textAlign'],
  title: ['titleFontSize', 'titleFontWeight', 'titleTextAlign', 'subtitleFontSize'],
  sizes: ['headingFontSize', 'textFontSize'],
  heading: ['headingFontWeight', 'headingFont'],
  button: ['buttonBg', 'buttonColor', 'buttonBorderColor', 'buttonBorderWidth', 'buttonRadius', 'buttonShadow'],
  opacity: ['opacity'],
  effects: ['borderRadius', 'borderWidth', 'borderStyle', 'borderColor', 'shadow', 'opacity'],
  spacing: ['paddingTop', 'paddingBottom'],
  animation: ['appear', 'hover'],
};

const HEADING = new Set(['intro', 'features', 'highlights', 'gallery', 'testimonials', 'contact', 'video', 'events', 'split-banner', 'accordion', 'newsletter']);
// Blocks whose text follows the block's alignment (the others have their own).
const ALIGNED = new Set(['text', 'quote', 'intro', 'features', 'highlights', 'gallery', 'testimonials', 'events', 'contact', 'video', 'split-banner', 'trust-bar', 'accordion', 'newsletter', 'link-list', 'footer-text']);
// The thing you see is smaller than the block: these settings style the area
// around it, so the panel says so.
export const AREA_BLOCKS = new Set(['button', 'map', 'social', 'divider', 'shape', 'audio', 'search', 'embed', 'embed-url']);

// `sizes`: how big the heading and the text are, for those the block has.
const LAYOUTS = {
  text: { top: ['sizes', 'align', 'textColor', 'background'], more: ['heading', 'effects', 'spacing', 'animation'] },
  hero: { top: ['title', 'textColor', 'background'], more: ['effects', 'spacing', 'animation'] },
  button: { top: ['button', 'opacity'], more: ['animation', 'area'] },
  // Only beside a photo that shows whole is there any background.
  image: (c) => ({ top: ['effects'], more: [...(c?.fit === 'contain' ? ['background'] : []), 'animation'] }),
  spacer: { top: ['background'], more: [] },
  shape: { top: ['opacity'], more: ['animation', 'area'] },
  divider: { top: [], more: ['spacing', 'animation', 'area'] },
  carousel: { top: ['sizes', 'textColor'], more: ['heading', 'effects', 'spacing', 'animation'] },
  // Its title and subtitle have a color each, and so do the links and buttons of a menu.
  logo: { top: [], more: ['background', 'effects', 'spacing', 'animation'] },
  nav: { top: ['background'], more: ['effects', 'spacing', 'animation'] },
  'parallax-hero': { top: ['sizes', 'textColor'], more: ['heading', 'effects', 'animation'] },
  // They have colors of their own (Card colors, Table colors); a table covers its background.
  'feature-cards': { top: ['sizes', 'background'], more: ['heading', 'effects', 'spacing', 'animation'] },
  table: { top: ['sizes'], more: ['effects', 'spacing', 'animation'] },
};

function layoutFor({ type, content } = {}) {
  if (LAYOUTS[type]) return typeof LAYOUTS[type] === 'function' ? LAYOUTS[type](content) : LAYOUTS[type];
  if (AREA_BLOCKS.has(type)) return { top: [...(type === 'audio' ? ['sizes'] : []), 'opacity'], more: ['animation', 'area'] };
  return {
    top: ['sizes', 'background', 'textColor', ...(ALIGNED.has(type) ? ['align'] : [])],
    more: [...(HEADING.has(type) ? ['heading'] : []), 'effects', 'spacing', 'animation'],
  };
}

// "area" = background, frame and spacing of the box around the visible thing.
const AREA_PARTS = ['background', 'effects', 'spacing'];
const hasValue = (style, control) => (CONTROL_KEYS[control] || []).some((k) => style?.[k] != null && style[k] !== '');

/** { top: [control], more: [control] } for a block, including anything already set. */
export function designLayout(block) {
  const { top, more } = layoutFor(block);
  const shown = new Set([...top, ...more]);
  if (shown.has('area')) AREA_PARTS.forEach((p) => shown.add(p));
  const stranded = ['background', 'textColor', 'align', 'title', 'sizes', 'heading', 'effects', 'spacing', 'animation']
    .filter((c) => !shown.has(c) && hasValue(block?.style, c)
      // Opacity alone is already covered by its own slider.
      && !(c === 'effects' && shown.has('opacity') && !['borderRadius', 'borderWidth', 'shadow'].some((k) => block.style[k] != null)));
  return { top, more: [...more, ...stranded] };
}

/** Is anything in this control (or the area group) set on the block? */
export const designChanged = (block, control) => (control === 'area' ? AREA_PARTS : [control]).some((c) => hasValue(block?.style, c));

export const settingsFor = (type, tab) => (BLOCK_SETTINGS[type] || []).filter((f) => (f.tab || 'content') === tab);
export const blockTabs = (type) => (settingsFor(type, 'content').length ? ['content', 'design', 'layout'] : ['design', 'layout']);

// Blocks that show nothing until one of these is filled in.
const REQUIRED = { image: ['url'], video: ['videoUrl', 'videoFile'], audio: ['url'], embed: ['code'], 'embed-url': ['url'], form: ['formId'] };
/**
 * The tab to open on: the one used last (`last`), so styling several blocks
 * doesn't mean switching tabs each time. A block still missing its picture,
 * link or code opens on Content, where that's added.
 */
export function openingTab(block, last) {
  const tabs = blockTabs(block?.type);
  const need = REQUIRED[block?.type];
  if (need && !need.some((k) => block.content?.[k])) return tabs[0];
  return tabs.includes(last) ? last : tabs[0];
}

// ── Position ───────────────────────────────────────────────────────────────
// `columns`: the grid's (24, or 6 on phones). `step`: how many of them a block
// moves by: one, or a whole column in a section with columns.
const within = (v, min, max) => Math.max(min, Math.min(max, v));

/**
 * Across the section: placement patch for left / center / right / full width.
 * The block keeps its width, except that
 *  - one as wide as the section becomes half as wide: there would be no side;
 *  - one that can't stand exactly in the middle becomes a step wider (or
 *    narrower, where wider would be the whole section).
 */
export function alignPlacement(p, columns, where, step = 1) {
  if (where === 'full') return { colStart: 1, colEnd: columns + 1 };
  const most = columns / step;
  let w = within(Math.round((p.colEnd - p.colStart) / step), 1, most);
  if (w === most) w = Math.max(1, Math.floor(most / 2));
  if (where === 'center' && (most - w) % 2) w = w + 1 < most ? w + 1 : Math.max(1, w - 1);
  const before = where === 'left' ? 0 : where === 'right' ? most - w : Math.floor((most - w) / 2);
  return { colStart: before * step + 1, colEnd: (before + w) * step + 1 };
}
/** Which of those the block sits at now, if any. */
export function placementAlign(p, columns) {
  const before = p.colStart - 1;
  const after = columns + 1 - p.colEnd;
  if (before <= 0) return after <= 0 ? 'full' : 'left';
  if (after <= 0) return 'right';
  return before === after ? 'center' : undefined;
}
/** Set a width in columns, moving left only when it would run off the edge. */
export function widthPlacement(p, columns, width) {
  const w = within(width, 1, columns);
  const colStart = within(p.colStart, 1, columns + 1 - w);
  return { colStart, colEnd: colStart + w };
}
/** Pulled sideways by `by` steps: the whole block ('place'), or one of its sides ('left', 'right'). */
export function pulledPlacement(p, columns, part, by, step = 1) {
  if (part === 'left') return { colStart: within(p.colStart + by * step, 1, p.colEnd - step), colEnd: p.colEnd };
  if (part === 'right') return { colStart: p.colStart, colEnd: within(p.colEnd + by * step, p.colStart + step, columns + 1) };
  const w = p.colEnd - p.colStart;
  const colStart = within(p.colStart + by * step, 1, columns + 1 - w);
  return { colStart, colEnd: colStart + w };
}

const sharesRows = (a, b) => a.rowStart < b.rowEnd && b.rowStart < a.rowEnd;
const sharesColumns = (a, b) => a.colStart < b.colEnd && b.colStart < a.colEnd;
/** The blocks next to block `i`, as their places in the list. */
export const besideBlock = (placements, i) => placements.map((_, j) => j).filter((j) => j !== i && sharesRows(placements[j], placements[i]));
/** Against the blocks it overlaps, block `i` is in 'front', at the 'back' or 'between' them; null when it overlaps none. */
export function overlapOrder(placements, i) {
  const over = besideBlock(placements, i).filter((j) => sharesColumns(placements[j], placements[i]));
  if (!over.length) return null;
  const order = layerOrder(placements.map((p) => p.zIndex ?? 0), i);
  if (over.every((j) => order[i] > order[j])) return 'front';
  return over.every((j) => order[i] < order[j]) ? 'back' : 'between';
}

/**
 * Layer commands renumber the section's blocks 0…n-1 so "back" never needs a
 * negative z-index (which paints a block behind the page). Returns the new
 * zIndex of every block, in block order.
 */
export function layerOrder(zIndexes, index, action) {
  const order = zIndexes.map((_, i) => i).sort((a, b) => ((zIndexes[a] ?? 0) - (zIndexes[b] ?? 0)) || (a - b));
  const pos = order.indexOf(index);
  order.splice(pos, 1);
  const at = { front: order.length, back: 0, forward: Math.min(pos + 1, order.length), backward: Math.max(pos - 1, 0) }[action] ?? pos;
  order.splice(at, 0, index);
  const next = [];
  order.forEach((i, z) => { next[i] = z; });
  return next;
}
