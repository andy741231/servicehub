/**
 * SectionHeightHandle — drag a section's bottom edge to change its height
 * (Squarespace's arrow in the section's bottom-right corner). The arrow is the
 * visible handle; the edge itself works too. Arrow keys work on the arrow.
 *
 * The section can't get smaller than its content, so the size shown and saved
 * is the one measured on the page, not the pointer's. Near the top or bottom of
 * the window the editor scrolls along. Esc puts the height back.
 *
 * Rendered inside the canvas iframe, which is as tall as the page and may be
 * scaled: the pointer is tracked in window coordinates and mapped back, so
 * scrolling under a still pointer counts as movement too.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { MoveVertical } from 'lucide-react';
import { SECTION_HEIGHT_RANGE } from '../../../../site/SiteSections.jsx';

const STEP = 10;       // px per step (and per arrow key)
const BIG_STEP = 50;   // with Shift
const EDGE = 48;       // distance from the window's edge where it scrolls
const SCROLL = 9;      // px per frame

const snap = (px) => Math.min(SECTION_HEIGHT_RANGE.max, Math.max(SECTION_HEIGHT_RANGE.min, Math.round(px / STEP) * STEP));

const scrollParent = (el) => {
  for (let p = el?.parentElement; p; p = p.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight) return p;
  }
  return document.scrollingElement;
};

export default function SectionHeightHandle({
  sectionRef,
  value,     // the height being tried out (px), or null
  onPreview, // (px | null)
  onCommit,  // (px)
  says,      // () => how high it is, where px don't say it
  onGrab,    // the handle was pressed or focused by pointer
}) {
  const buttonRef = useRef(null);
  const drag = useRef(null);
  const [now, setNow] = useState(0);
  // The height on the page after each change.
  useLayoutEffect(() => {
    const h = sectionRef.current?.offsetHeight || 0;
    if (h !== now) setNow(h);
  });

  const preview = (px) => {
    if (drag.current) drag.current.px = px;
    // At once: the height is read back from the page when the drag ends.
    flushSync(() => onPreview(px));
  };
  const finish = (save) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    cancelAnimationFrame(d.raf);
    d.stop?.();
    if (d.px == null) return; // a click, or no movement
    const height = sectionRef.current?.offsetHeight;
    if (save && height && height !== d.startHeight) onCommit(height);
    onPreview(null);
  };

  // ── Pointer ─────────────────────────────────────────────────────────────
  const frameBox = () => {
    const frame = sectionRef.current?.ownerDocument.defaultView?.frameElement;
    return frame ? { frame, top: frame.getBoundingClientRect().top, k: Number(frame.dataset.canvasScale) || 1 } : { frame: null, top: 0, k: 1 };
  };
  const follow = () => {
    const d = drag.current;
    if (!d) return;
    const { top, k } = frameBox();
    const dy = (d.pointer - top) / k - d.startY;
    if (d.px == null && Math.abs(dy) < 4) return;
    const px = snap(d.startHeight + dy);
    if (px !== d.px) preview(px);
  };
  const autoScroll = () => {
    const d = drag.current;
    if (!d) return;
    // Only when heading for that edge: the handle may already sit near it.
    const down = d.pointer > window.innerHeight - EDGE && d.pointer > d.pressed + 8;
    const up = d.pointer < EDGE + 60 && d.pointer < d.pressed - 8;
    if (d.scroller && (down || up)) {
      const before = d.scroller.scrollTop;
      d.scroller.scrollTop = before + (down ? SCROLL : -SCROLL);
      if (d.scroller.scrollTop !== before) follow();
    }
    d.raf = requestAnimationFrame(autoScroll);
  };
  const onPointerDown = (e) => {
    if (e.button !== 0 || !sectionRef.current) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    onGrab?.();
    const { frame, top, k } = frameBox();
    const pointer = top + e.clientY * k;
    const docs = [document, sectionRef.current.ownerDocument];
    const onKey = (ev) => {
      if (ev.key !== 'Escape') return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      finish(false);
    };
    docs.forEach((doc) => doc.addEventListener('keydown', onKey, true));
    drag.current = {
      px: null, startY: e.clientY, startHeight: sectionRef.current.offsetHeight, pointer, pressed: pointer, scroller: scrollParent(frame),
      stop: () => docs.forEach((doc) => doc.removeEventListener('keydown', onKey, true)),
    };
    drag.current.raf = requestAnimationFrame(autoScroll);
  };
  const onPointerMove = (e) => {
    if (!drag.current) return;
    const { top, k } = frameBox();
    drag.current.pointer = top + e.clientY * k;
    follow();
  };
  useLayoutEffect(() => () => { cancelAnimationFrame(drag.current?.raf); drag.current?.stop?.(); }, []);

  // ── Keyboard ────────────────────────────────────────────────────────────
  // Holding the key down is one change: it is saved when the key comes up.
  const onKeyDown = (e) => {
    const dir = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (e.key === 'Escape' && value != null) { e.stopPropagation(); finish(false); return; }
    if (!dir) return;
    e.preventDefault();
    e.stopPropagation();
    const height = sectionRef.current?.offsetHeight;
    if (!height) return;
    if (!drag.current) drag.current = { px: null, startHeight: height };
    preview(snap(height + dir * (e.shiftKey ? BIG_STEP : STEP)));
  };

  const moving = value != null;
  const atContent = moving && now > value;
  return (
    <div
      className="site-editor-chrome absolute inset-x-0 bottom-0 z-[2001] pointer-events-none"
      data-height-handle=""
      style={{ cursor: 'ns-resize', touchAction: 'none' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => finish(true)}
      onPointerCancel={() => finish(false)}
      // No text selection, and a press isn't a click on the section or a block.
      onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); buttonRef.current?.focus({ preventScroll: true }); }}
    >
      <div className="absolute inset-x-0 bottom-0 h-1.5 pointer-events-auto" data-section-edge="" aria-hidden="true" />
      <div className="site-editor-ui absolute right-3 bottom-2.5 flex items-center gap-2" style={{ transformOrigin: 'bottom right' }}>
        {moving && (
          <span className="h-7 px-2.5 inline-flex items-center rounded-[4px] bg-white text-text-base text-[12px] font-semibold tabular-nums whitespace-nowrap shadow-[0_2px_8px_rgba(16,20,30,0.18)]" data-section-height-readout="">
            {says ? says() : `${now} px${atContent ? ' · fits its content' : ''}`}
          </span>
        )}
        <button
          ref={buttonRef}
          type="button"
          role="slider"
          aria-label="Section height"
          aria-orientation="vertical"
          aria-valuemin={SECTION_HEIGHT_RANGE.min}
          aria-valuemax={SECTION_HEIGHT_RANGE.max}
          aria-valuenow={now}
          aria-valuetext={`${now} pixels`}
          title="Drag to change the section's height"
          onKeyDown={onKeyDown}
          onKeyUp={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') finish(true); }}
          onBlur={() => { if (drag.current && !drag.current.stop) finish(true); }}
          className="w-7 h-7 inline-flex items-center justify-center rounded-[4px] text-white pointer-events-auto shadow-[0_2px_8px_rgba(16,20,30,0.18)] focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1"
          style={{ background: 'hsl(var(--editor-section))', cursor: 'ns-resize', touchAction: 'none', '--tw-ring-color': 'hsl(var(--editor-section))' }}
        >
          <MoveVertical className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
