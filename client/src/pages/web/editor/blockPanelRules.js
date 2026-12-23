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
  title: ['titleFontSize', 'titleFontWeight', 'titleTextAlign'],
  heading: ['headingFontSize', 'headingFontWeight', 'headingFont'],
  button: ['buttonBg', 'buttonColor', 'buttonBorderColor', 'buttonBorderWidth', 'buttonRadius', 'buttonShadow'],
  opacity: ['opacity'],
  effects: ['borderRadius', 'borderWidth', 'borderStyle', 'borderColor', 'shadow', 'opacity'],
  spacing: ['paddingTop', 'paddingBottom'],
  animation: ['appear', 'hover'],
};

const HEADING = new Set(['intro', 'features', 'highlights', 'gallery', 'testimonials', 'contact', 'video', 'events', 'split-banner', 'text', 'feature-cards', 'parallax-hero']);
// Blocks whose text follows the block's alignment (the others have their own).
const ALIGNED = new Set(['text', 'quote', 'intro', 'features', 'highlights', 'gallery', 'testimonials', 'events', 'contact', 'video', 'split-banner', 'trust-bar', 'accordion', 'newsletter']);
// The thing you see is smaller than the block: these settings style the area
// around it, so the panel says so.
export const AREA_BLOCKS = new Set(['button', 'map', 'social', 'divider', 'shape', 'audio', 'search', 'embed', 'embed-url']);

const LAYOUTS = {
  text: { top: ['align', 'textColor', 'background'], more: ['heading', 'effects', 'spacing', 'animation'] },
  hero: { top: ['title', 'textColor', 'background'], more: ['effects', 'spacing', 'animation'] },
  button: { top: ['button', 'opacity'], more: ['animation', 'area'] },
  image: { top: ['effects'], more: ['background', 'animation'] },
  spacer: { top: ['background'], more: [] },
  shape: { top: ['opacity'], more: ['animation', 'area'] },
  divider: { top: [], more: ['spacing', 'animation', 'area'] },
  carousel: { top: [], more: ['effects', 'spacing', 'animation'] },
  'parallax-hero': { top: ['textColor'], more: ['heading', 'effects', 'animation'] },
  // The words have colours of their own there (Card colors, Table colors).
  'feature-cards': { top: ['background'], more: ['heading', 'effects', 'spacing', 'animation'] },
  table: { top: ['background'], more: ['effects', 'spacing', 'animation'] },
};

function layoutFor(type) {
  if (LAYOUTS[type]) return LAYOUTS[type];
  if (AREA_BLOCKS.has(type)) return { top: ['opacity'], more: ['animation', 'area'] };
  return {
    top: ['background', 'textColor', ...(ALIGNED.has(type) ? ['align'] : [])],
    more: [...(HEADING.has(type) ? ['heading'] : []), 'effects', 'spacing', 'animation'],
  };
}

// "area" = background, frame and spacing of the box around the visible thing.
const AREA_PARTS = ['background', 'effects', 'spacing'];
const hasValue = (style, control) => (CONTROL_KEYS[control] || []).some((k) => style?.[k] != null && style[k] !== '');

/** { top: [control], more: [control] } for a block, including anything already set. */
export function designLayout(block) {
  const { top, more } = layoutFor(block?.type);
  const shown = new Set([...top, ...more]);
  if (shown.has('area')) AREA_PARTS.forEach((p) => shown.add(p));
  const stranded = ['background', 'textColor', 'align', 'title', 'heading', 'effects', 'spacing', 'animation']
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

/** Across the section: placement patch for left / center / right / full width. */
export function alignPlacement(p, columns, where) {
  const w = Math.min(columns, p.colEnd - p.colStart);
  if (where === 'full') return { colStart: 1, colEnd: columns + 1 };
  const start = where === 'left' ? 1 : where === 'right' ? columns + 1 - w : Math.floor((columns - w) / 2) + 1;
  return { colStart: start, colEnd: start + w };
}
/** Which of those the block sits at now, if any. */
export function placementAlign(p, columns) {
  if (p.colStart <= 1 && p.colEnd >= columns + 1) return 'full';
  return ['left', 'center', 'right'].find((where) => alignPlacement(p, columns, where).colStart === p.colStart);
}
/** Set a width in columns, moving left only when it would run off the edge. */
export function widthPlacement(p, columns, width) {
  const w = Math.min(columns, Math.max(1, width));
  const colStart = Math.max(1, Math.min(p.colStart, columns + 1 - w));
  return { colStart, colEnd: colStart + w };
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
