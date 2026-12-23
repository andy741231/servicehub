/**
 * Drag the rows of a list into another order (the outline's sections, the items
 * of a list setting). `onMove(from, to)`: the row's place and its new one.
 *
 *   list   on the element around the rows
 *   row    on each row, by index: where the pointer is over it
 *   grip   on what you drag it by: the row itself, or a handle in it
 *   gap    the place between rows it would drop into (0…n), for a line there;
 *          null where dropping changes nothing
 */
import { useState } from 'react';

export default function useRowDrag(onMove) {
  const [from, setFrom] = useState(null);
  const [at, setAt] = useState(null);
  const end = () => { setFrom(null); setAt(null); };
  const over = (e, gap) => {
    if (from == null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (gap != null) setAt(gap);
  };
  return {
    from,
    gap: from == null || at == null || at === from || at === from + 1 ? null : at,
    end: (count) => ({ onDragOver: (e) => over(e, count) }), // below the last row
    list: {
      onDragOver: (e) => over(e),
      onDrop: (e) => {
        if (from == null || at == null) return;
        e.preventDefault();
        const to = at > from ? at - 1 : at; // the list is one shorter without it
        if (to !== from) onMove(from, to);
        end();
      },
    },
    row: (i) => ({ onDragOver: (e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); over(e, e.clientY < r.top + r.height / 2 ? i : i + 1); } }),
    grip: (i) => ({
      draggable: true,
      onDragStart: (e) => {
        const row = e.currentTarget.closest('[data-drag-row]');
        if (row && row !== e.currentTarget) { const r = row.getBoundingClientRect(); e.dataTransfer.setDragImage(row, e.clientX - r.left, e.clientY - r.top); }
        e.dataTransfer.setData('application/x-editor-row', String(i));
        e.dataTransfer.effectAllowed = 'move';
        setFrom(i);
      },
      onDragEnd: end,
    }),
  };
}
