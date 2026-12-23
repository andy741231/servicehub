/**
 * What the controls drawn on the page share — a section's (SectionControls) and
 * a block's (FluidBlock): one look, and following the page as it scrolls.
 */
import { useLayoutEffect } from 'react';

export const CARD = 'pointer-events-auto flex items-center gap-0.5 rounded-[10px] bg-white p-1 shadow-[0_4px_18px_rgba(16,20,30,0.16),0_1px_2px_rgba(16,20,30,0.08)]';
const BUTTON = 'inline-flex h-8 shrink-0 items-center justify-center rounded-md text-text-base hover:bg-surface-raised focus:outline-none focus-visible:ring-2';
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
