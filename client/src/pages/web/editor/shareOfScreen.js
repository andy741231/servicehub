/**
 * Blocks that are a share of the screen high (`content.height`, in %): a
 * parallax, and a slideshow with the shape "Screen". Their rows don't matter,
 * so what sets their height — the slider in their settings, their lower edge on
 * the page — sets that share. `el` is the block on the page being edited.
 */
export const isShareOfScreen = (block) => block?.type === 'parallax-hero' || (block?.type === 'carousel' && block.content?.heightMode === 'vh');

export const SHARE = { min: 30, max: 100, usual: 75 };
export const SHARES = Array.from({ length: SHARE.max - SHARE.min + 1 }, (_, i) => SHARE.min + i);
export const shareOf = (block) => Math.max(SHARE.min, Math.min(SHARE.max, Number(block.content?.height) || SHARE.usual));
export const shareName = (share) => `${share}% of the screen`;

/** A slideshow has the height on its slides: their arrows and dots come under them. */
const boxOf = (el) => el.querySelector('.rcmi-carousel-frame--vh') || el;

/** How high the block is by itself: a slideshow's own box is stretched to its rows. */
export function heightOf(el) {
  if (boxOf(el) === el) return el.offsetHeight;
  const styleOf = (n) => n.ownerDocument.defaultView.getComputedStyle(n);
  const last = [...el.children].filter((n) => n.offsetHeight && styleOf(n).position !== 'absolute').pop();
  const { paddingBottom, borderTopWidth, borderBottomWidth } = styleOf(el);
  return Math.round(last.offsetTop + last.offsetHeight + [paddingBottom, borderTopWidth, borderBottomWidth].reduce((sum, v) => sum + (parseFloat(v) || 0), 0));
}

export function drawShare(el, share) {
  const { style } = boxOf(el);
  style.height = `calc(${share} * var(--canvas-vh, 1vh))`;
  style.minHeight = style.height;
}

/** The share it is drawn with: another than its own while one is tried out. */
export const drawnShare = (el) => parseFloat(boxOf(el).style.height.replace('calc(', ''));

/** 1% of the screen in pixels of the page (CanvasFrame.jsx). */
export function percentOfScreen(el) {
  const view = el.ownerDocument.defaultView;
  return parseFloat(view.getComputedStyle(el).getPropertyValue('--canvas-vh')) || view.innerHeight / 100;
}

/** The share that makes the block `px` high. */
export function shareFor(el, px) {
  const under = heightOf(el) - boxOf(el).offsetHeight;
  return Math.max(SHARE.min, Math.min(SHARE.max, Math.round((px - under) / percentOfScreen(el))));
}
