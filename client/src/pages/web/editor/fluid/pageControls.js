/**
 * What the controls drawn on the page share — a section's (SectionControls) and
 * a block's (FluidBlock): one look, and following the page as it scrolls.
 */
import { useLayoutEffect } from 'react';

export const CARD = 'pointer-events-auto flex items-center gap-0.5 rounded-[10px] bg-white p-1 shadow-[0_4px_18px_rgba(16,20,30,0.16),0_1px_2px_rgba(16,20,30,0.08)]';
/** The color of what a bar belongs to, 'section' or 'block': its buttons' focus ring, and their ground while what they open is open. */
export const barColor = (kind) => ({ '--bar': `hsl(var(--editor-${kind}))` });
const BUTTON = 'inline-flex h-8 shrink-0 items-center justify-center rounded-md text-text-base hover:bg-surface-raised aria-pressed:bg-[color-mix(in_srgb,var(--bar)_15%,white)] aria-expanded:bg-[color-mix(in_srgb,var(--bar)_15%,white)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--bar)]';
export const TEXT_BUTTON = `${BUTTON} gap-1.5 whitespace-nowrap px-2.5 text-[12.5px] font-semibold`;
export const ICON_BUTTON = `${BUTTON} w-8`;

/** How far down the page the editor's top bar covers it, in the page's pixels.
 *  (The page is an iframe as tall as itself: the window around it scrolls.) */
export function coveredTop(el) {
  const frame = el.ownerDocument.defaultView?.frameElement;
  if (!frame) return 0;
  const bar = document.querySelector('[data-editor-mode]')?.getBoundingClientRect().bottom || 0;
  return Math.max(0, (bar - frame.getBoundingClientRect().top) / (Number(frame.dataset.canvasScale) || 1));
}

/** Where the window ends on the page, in the page's pixels. (On a small window an open panel lies over its lower part.) */
export function visibleBottom(el) {
  const frame = el.ownerDocument.defaultView?.frameElement;
  if (!frame) return Infinity;
  const end = document.querySelector('[data-size="small"] .web-editor-panel')?.getBoundingClientRect().top ?? window.innerHeight;
  return (end - frame.getBoundingClientRect().top) / (Number(frame.dataset.canvasScale) || 1);
}

export const EDGE = 12; // from a section's controls to its edges

/** How far a section's own controls have slid down it (`box`), to stay in view
 *  while a tall one scrolls: just below the editor's top bar, as far as its
 *  bottom edge. `height`: theirs, with the space above them. */
export const slidDown = (box, height, covered) => Math.round(Math.max(0, Math.min(box.height - height - EDGE, covered - box.top)));

/** Runs `place(el)` now, whenever the page scrolls, and when the controls or
 *  their section change size. */
export function useFollowPage(ref, place, deps) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const update = () => place(el);
    update();
    const ro = new el.ownerDocument.defaultView.ResizeObserver(update);
    ro.observe(el);
    const section = el.closest('[data-section-index]');
    if (section) ro.observe(section);
    window.addEventListener('scroll', update, true); // the editor's scroll container
    window.addEventListener('resize', update);
    return () => {
      ro.disconnect();
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
}
