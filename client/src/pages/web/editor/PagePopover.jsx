/**
 * PagePopover — a small window beside a button on the page: a section's Layouts,
 * its background; or beside a part of the header you clicked. What starts on the
 * page is done on the page, not in the settings at the side.
 *
 * It lies in the editor's own window (the page is an iframe), over the page and
 * beside the settings, never over them. One at a time: WebEditor holds which.
 *
 *   anchor       the button's box in the window; or a function that measures it,
 *                for what is only there once it was clicked (a menu). With `beside`
 *                in it: beside that where it can, so that all below stays in view
 *   topInset     where the editor's top bar ends; rightInset: what the settings take
 *   returnFocus  the button itself, which gets the keyboard back
 *   byKeyboard   opened with a key: the first choice (`data-first`) gets the
 *                keyboard. After a click that would only look like a choice made.
 *   typing       the keyboard stays on the page, in the text that was clicked
 *
 * Esc closes it, and so does a press anywhere else — except in a window it opened
 * itself (the color picker, the list of photos) and on Undo and Redo
 * (`data-keeps-popover`): trying things out goes on in it.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

const GAP = 8; // to the button
const MARGIN = 12; // to the edges of the window
const ENOUGH = 280; // of a window that is too tall, to work with it

const inside = (at, size, from, to) => Math.max(from, Math.min(at, to - size));

/**
 * Where a box goes: under its button, else over it, else beside it — always
 * within `room`. With room for all of it nowhere (on a phone), it goes where
 * most of it fits, `maxHeight`, and scrolls: what you change stays in view.
 * `side`: the one it is on already. A box that grows stays on that side, so it
 * doesn't jump away from the pointer. `beside`: that comes first, if there is
 * room for it.
 */
export function placeNear({ beside = false, ...button }, { width, height }, room, side = null) {
  const left = inside(button.left, width, room.left, room.right);
  const under = button.bottom + GAP;
  const over = button.top - GAP - height;
  const free = [button.right + GAP, button.left - GAP - width].find((x) => x >= room.left && x + width <= room.right);
  const [below, above] = [room.bottom - under, button.top - GAP - room.top];
  const at = side ?? (beside && free != null ? 'beside'
    : height <= below ? 'under'
      : height <= above ? 'over'
        : free == null && Math.max(below, above) >= ENOUGH ? 'in part' : 'beside');
  if (at === 'under') return { side: at, left, top: inside(under, height, room.top, room.bottom) };
  if (at === 'over') return { side: at, left, top: inside(over, height, room.top, room.bottom) };
  if (at === 'in part') return below >= above ? { side: at, left, top: under, maxHeight: below } : { side: at, left, top: room.top, maxHeight: above };
  return { side: at, left: free ?? left, top: inside(button.top, height, room.top, room.bottom) };
}

export default function PagePopover({ label, title, width = 320, anchor, topInset = 60, rightInset = 0, outsideDocs = [], returnFocus, byKeyboard = false, typing = false, onClose, children }) {
  const boxRef = useRef(null);
  const contentRef = useRef(null);
  const sideRef = useRef(null);
  const [pos, setPos] = useState(null);

  useLayoutEffect(() => {
    sideRef.current = null; // beside something else now
    const place = () => {
      const room = { left: MARGIN, top: topInset, right: window.innerWidth - rightInset - MARGIN, bottom: window.innerHeight - MARGIN };
      const size = { width: Math.min(width, room.right - room.left), height: Math.min(contentRef.current.offsetHeight + 2, room.bottom - room.top) };
      const box = typeof anchor === 'function' ? anchor() : anchor;
      if (!box) return; // it is gone from the page
      const { side, left, top, maxHeight = room.bottom - top } = placeNear(box, size, room, sideRef.current);
      sideRef.current = side;
      setPos((now) => (now && now.left === left && now.top === top && now.width === size.width && now.maxHeight === maxHeight
        ? now : { left, top, width: size.width, maxHeight }));
    };
    place();
    const ro = new ResizeObserver(place); // a photo makes it taller
    ro.observe(contentRef.current);
    window.addEventListener('resize', place);
    return () => { ro.disconnect(); window.removeEventListener('resize', place); };
  }, [anchor, width, topInset, rightInset]);

  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const docs = [document, ...outsideDocs.filter(Boolean)];
    const onDown = (e) => {
      if (boxRef.current?.contains(e.target) || e.target.closest?.('[role="dialog"], [data-keeps-popover]')) return;
      if (returnFocus?.contains(e.target) && returnFocus.getAttribute('aria-haspopup') !== 'menu') return; // its own button shuts it (a menu it was chosen from doesn't)
      if (document.querySelector('[aria-modal="true"]')) return; // beside a window that lies over everything
      closeRef.current();
    };
    // Not the press that opened it.
    const t = setTimeout(() => docs.forEach((d) => d.addEventListener('mousedown', onDown, true)), 0);
    return () => { clearTimeout(t); docs.forEach((d) => d.removeEventListener('mousedown', onDown, true)); };
  }, [returnFocus, ...outsideDocs]); // eslint-disable-line react-hooks/exhaustive-deps
  // Once it has its place: until then it is hidden, and can't take the keyboard.
  useEffect(() => {
    if (pos && !typing) ((byKeyboard && boxRef.current.querySelector('[data-first]')) || boxRef.current).focus({ preventScroll: true });
  }, [!pos]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => {
    onClose();
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
  };
  return (
    <div
      ref={boxRef}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      className="fixed z-[70] overflow-y-auto overscroll-contain rounded-xl border border-border bg-surface shadow-[0_12px_40px_rgba(16,20,30,0.22)] focus:outline-none"
      style={pos || { left: 0, top: 0, width, visibility: 'hidden' }}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }}
    >
      <div ref={contentRef} className="p-3.5">
        <div className="-mt-1 mb-1.5 flex items-center justify-between">
          <h2 className="text-[14px] font-semibold text-text-base">{title}</h2>
          <button type="button" onClick={close} className="-mr-1.5 flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-surface-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label={`Close ${title.toLowerCase()}`}>
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
