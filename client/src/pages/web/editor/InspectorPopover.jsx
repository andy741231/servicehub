/**
 * InspectorPopover — settings beside the selection (Squarespace comparison
 * §10 P1-1, decided 2026-11-28; it reverses D7's docked-only panel).
 *
 * "Settings" on a block, "Background & layout" on a section, or the page
 * title opens the inspector here, as a 320px panel next to what you're
 * editing, so the canvas keeps its full width (100 %, no squeeze). The panel's
 * "Dock" button pins it on the right like before (remembered per browser).
 *
 * Placement: right of the selection when there's room, else left of it, else
 * against the window's right edge; always below the top bar and on screen,
 * and never over the selection's own toolbar (`anchor.avoid`).
 * Drag the handle to move it; it stays where you put it until it closes.
 * It closes when the selection changes, so it never shows settings for
 * something you're no longer editing.
 */
import { useLayoutEffect, useRef, useState } from 'react';

const WIDTH = 320;
const TOP = 60; // below the 52px top bar
const MARGIN = 12;

export default function InspectorPopover({ anchor, children }) {
  const [pos, setPos] = useState(null);
  const drag = useRef(null);

  useLayoutEffect(() => {
    const vw = window.innerWidth; const vh = window.innerHeight;
    let height = Math.min(640, vh - TOP - MARGIN);
    let left;
    if (!anchor) left = vw - WIDTH - MARGIN;
    else if (anchor.right + MARGIN + WIDTH <= vw - MARGIN) left = anchor.right + MARGIN;
    else if (anchor.left - MARGIN - WIDTH >= 56) left = anchor.left - MARGIN - WIDTH; // clear of the rail
    else left = vw - WIDTH - MARGIN;
    let top = Math.max(TOP, Math.min(anchor ? anchor.top : TOP, vh - MARGIN - height));
    // Never over the selection's own toolbar: start below it instead.
    const bar = anchor?.avoid;
    if (bar && left < bar.right + MARGIN && left + WIDTH > bar.left && top < bar.bottom + 8 && top + height > bar.top) {
      const below = Math.max(TOP, bar.bottom + 8);
      if (vh - below - MARGIN >= 260) {
        top = below;
        height = Math.min(640, vh - top - MARGIN);
      } else { // no room below: sit above it
        height = Math.max(200, Math.min(640, bar.top - 8 - TOP));
        top = Math.max(TOP, bar.top - 8 - height);
      }
    }
    setPos({ left, top, height });
  }, [anchor?.left, anchor?.top, anchor?.right]); // eslint-disable-line react-hooks/exhaustive-deps

  const onPointerDown = (e) => {
    if (!pos) return;
    e.preventDefault();
    drag.current = { x: e.clientX, y: e.clientY, left: pos.left, top: pos.top };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const vw = window.innerWidth; const vh = window.innerHeight;
    setPos((p) => ({
      ...p,
      left: Math.max(0, Math.min(vw - WIDTH, d.left + e.clientX - d.x)),
      top: Math.max(TOP - 8, Math.min(vh - 80, d.top + e.clientY - d.y)),
    }));
  };
  const onPointerUp = () => { drag.current = null; };

  return (
    <div
      className="fixed z-[65] flex flex-col rounded-xl border border-border bg-surface overflow-hidden shadow-[0_12px_40px_rgba(16,20,30,0.22)]"
      style={pos ? { left: pos.left, top: pos.top, width: WIDTH, height: pos.height } : { visibility: 'hidden' }}
      data-inspector-popover=""
    >
      {/* Drag handle */}
      <div
        className="h-3.5 shrink-0 flex items-center justify-center cursor-grab active:cursor-grabbing bg-surface-raised border-b border-border"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        title="Drag to move"
        aria-hidden="true"
      >
        <span className="w-8 h-1 rounded-full bg-border-strong" />
      </div>
      <div className="flex-1 min-h-0">{children}</div>
    </div>
  );
}
