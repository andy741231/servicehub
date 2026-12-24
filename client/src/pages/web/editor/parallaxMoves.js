/**
 * The settings of a parallax say what one sees: how far each photo moves, and how
 * far it is zoomed in. The block itself keeps a size and a speed for each photo
 * (`bgScale`, `bgSpeed`), and that speed is the share it uses of the room its size
 * leaves it (site/parallaxMath.js). So a photo at 100% couldn't move at any speed,
 * and speeds of 0.5, 0.8 and 1.1 came out as the same movement.
 *
 *   move  how far it goes, up and down, while the block passes the window, in % of
 *         the block's height. Above 0 it stays behind the page, as if far away;
 *         below 0 it runs ahead of it, as if close
 *   zoom  its size, in % of the smallest that has the room for that
 */
import { parallaxLayer, parallaxPhotoStyle } from '../../../site/parallaxMath';

export const PHOTOS = ['bg', 'mid', 'fg']; // from back to front

const numOr = (v, or) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : or);
const rounded = (v, places) => Math.round(v * 10 ** places) / 10 ** places;
const smallest = (move) => 100 + 2 * Math.abs(move);

export function moveOf(c, photo) {
  if (c.mode === 'static') return 0;
  const share = Math.max(-1, Math.min(1, numOr(c[`${photo}Speed`], 0)));
  return (share * Math.max(0, numOr(c[`${photo}Scale`], 100) - 100)) / 2;
}
const zoomAt = (scale, move) => Math.max(100, (scale / smallest(move)) * 100);
export const zoomOf = (c, photo) => zoomAt(numOr(c[`${photo}Scale`], 100), moveOf(c, photo));
/** Phones can have the background at a size of its own; without one it is as on wide screens. */
export const phoneZoomOf = (c) => zoomAt(numOr(c.bgMobileScale, numOr(c.bgScale, 100)), moveOf(c, 'bg'));

const sizeFor = (zoom, move) => rounded((zoom * smallest(move)) / 100, 1);
const kept = (photo, zoom, move) => {
  const scale = sizeFor(zoom, move);
  return { [`${photo}Scale`]: scale, [`${photo}Speed`]: move ? rounded((2 * move) / (scale - 100), 3) : 0 };
};
/** What changes in the block when a photo is zoomed: never how far it moves. */
export const withZoom = (c, photo, zoom = 100) => kept(photo, zoom, moveOf(c, photo));
export const withPhoneZoom = (c, zoom = 100) => ({ bgMobileScale: sizeFor(zoom, moveOf(c, 'bg')) });
/** …and when it is to move further or less: never how far it is zoomed in. */
export const withMove = (c, photo, move = 0) => ({
  ...kept(photo, zoomOf(c, photo), move),
  ...(photo === 'bg' && c.bgMobileScale != null ? { bgMobileScale: sizeFor(phoneZoomOf(c), move) } : {}),
});

/**
 * The words move by the pixel instead: `contentSpeed` of what the page scrolls.
 * From the middle of the window to out of it the page scrolls half the window
 * and half the block, which is itself a share of the window.
 */
const halfway = (c) => (100 / Math.max(30, Math.min(100, numOr(c.height, 75) || 75)) + 1) / 2; // in heights of the block
export const textMoveOf = (c) => (c.mode === 'static' ? 0 : numOr(c.contentSpeed, 0) * halfway(c) * 100);
export const withTextMove = (c, move = 0) => ({ contentSpeed: rounded(move / 100 / halfway(c), 3) });

/** All of them at once: the back one far behind, the front one a little ahead. */
const MOVEMENTS = { still: { bg: 0, mid: 0, fg: 0 }, little: { bg: 8, mid: 3, fg: -3 }, lot: { bg: 20, mid: 8, fg: -8 } };

export function movementOf(c) {
  const there = PHOTOS.filter((photo) => c[`${photo}ImageUrl`]);
  const most = Math.max(...(there.length ? there : ['bg']).map((photo) => Math.abs(moveOf(c, photo))));
  if (most < 0.5) return c.mode !== 'static' && numOr(c.contentSpeed, 0) ? 'little' : 'still';
  return most < 14 ? 'little' : 'lot';
}
export const withMovement = (c, how) => ({
  mode: 'parallax',
  ...Object.assign({}, ...PHOTOS.map((photo) => withMove(c, photo, MOVEMENTS[how][photo]))),
  ...(how === 'still' ? { contentSpeed: 0 } : {}),
});

// ── On the page being edited ───────────────────────────────────────────────
// There the photos stand still, so what a setting does is shown while it is
// changed. `el` is the block on the page. The rest is what the block draws by
// itself once the change is saved.
const photosIn = (el, photo) => [['desktop', false], ['mobile', true]]
  .flatMap(([screen, phone]) => [...el.querySelectorAll(`.rcmi-ph-layer--${photo} .rcmi-ph-img--${screen}`)].map((img) => [img, phone]));
const glide = (el, parts, places, duration) => {
  if (el.ownerDocument.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const translate = places.map((move) => ({ translate: `0 ${(move / 100) * el.offsetHeight}px` }));
  parts.forEach((part) => { part.getAnimations().forEach((a) => a.cancel()); part.animate(translate, { duration, easing: 'ease-in-out' }); });
};

/** One photo as it is with the content `c`. */
export const drawPhoto = (el, photo, c) => photosIn(el, photo).forEach(([img, phone]) => Object.assign(img.style, parallaxPhotoStyle(parallaxLayer(c, photo, phone))));
/** As far as it goes, and from there back to its place. */
export const showMove = (el, photo, c) => { drawPhoto(el, photo, c); glide(el, photosIn(el, photo).map(([img]) => img), [moveOf(c, photo), 0], 900); };
export const showTextMove = (el, c) => glide(el, el.querySelectorAll('.rcmi-ph-content'), [textMoveOf(c), 0], 900);
/** Everything from one end to the other, once. */
export const playMovement = (el, c) => {
  PHOTOS.forEach((photo) => { const move = moveOf(c, photo); if (move) glide(el, photosIn(el, photo).map(([img]) => img), [0, move, -move, 0], 1800); });
  const text = textMoveOf(c);
  if (text) glide(el, el.querySelectorAll('.rcmi-ph-content'), [0, text, -text, 0], 1800);
};
