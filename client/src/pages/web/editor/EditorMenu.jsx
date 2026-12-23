/**
 * EditorMenu — a button and its menu: the one menu of the web editor (the top
 * bar, a section's and a block's controls, the rows of the outline).
 *
 * items: { label, Icon, onSelect, disabled?, shortcut?, danger?, title? } or
 * { separator: true }. The arrow keys move, Esc closes, and so does a press
 * anywhere else (the page is an iframe, with a document of its own). Choosing an
 * item gives the keyboard back to the button first, so it isn't lost together
 * with the menu.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const allDocuments = () => [document, ...[...document.querySelectorAll('iframe')].map((f) => { try { return f.contentDocument; } catch { return null; } })].filter(Boolean);

/** While `open`: a press outside `ref` closes it, around the page or on it. */
export function usePressOutside(open, ref, close) {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open) return undefined;
    const docs = allDocuments();
    const onDown = (e) => { if (!ref.current?.contains(e.target)) closeRef.current(); };
    docs.forEach((d) => d.addEventListener('mousedown', onDown, true));
    return () => docs.forEach((d) => d.removeEventListener('mousedown', onDown, true));
  }, [open, ref]);
}

/**
 * The edge of its button a menu lines up with: `align`, or the other one where
 * it would run off the page. At the bottom of the page it is scrolled into view.
 */
export function useSide(open, ref, align) {
  const [side, setSide] = useState(align);
  useLayoutEffect(() => {
    if (!open) { setSide(align); return; }
    const el = ref.current;
    const box = el.getBoundingClientRect();
    if (align === 'left' && box.right > el.ownerDocument.documentElement.clientWidth - 8) setSide('right');
    if (align === 'right' && box.left < 8) setSide('left');
    el.scrollIntoView({ block: 'nearest' });
  }, [open, align, ref]);
  return side;
}

export default function EditorMenu({ label, title, items, children, className = '', style, align = 'right', disabled }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const menuRef = useRef(null);
  const button = useRef(null);
  const rows = () => [...(menuRef.current?.querySelectorAll('[role="menuitem"]:not(:disabled)') || [])];
  const backToButton = () => { setOpen(false); button.current?.focus({ preventScroll: true }); };

  useEffect(() => { if (open) rows()[0]?.focus({ preventScroll: true }); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  usePressOutside(open, boxRef, () => setOpen(false));
  const side = useSide(open, menuRef, align);

  const onKeyDown = (e) => {
    if (!open) return; // Esc then goes on to the editor, as usual
    const list = rows();
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); backToButton(); }
    else if (e.key === 'Tab') setOpen(false);
    else if (step) { e.preventDefault(); e.stopPropagation(); list[(list.indexOf(e.target) + step + list.length) % list.length]?.focus(); }
  };

  return (
    <div className="relative" ref={boxRef} onKeyDown={onKeyDown} onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={disabled}
        title={title}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        className={className}
        style={style}
      >
        {children}
      </button>
      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={label}
          data-editor-menu=""
          className={`absolute top-full z-50 mt-1.5 w-max min-w-[208px] max-w-[280px] rounded-[10px] border border-border bg-surface p-1 text-text-base shadow-[0_8px_24px_rgba(16,20,30,0.22)] ${side === 'left' ? 'left-0' : 'right-0'}`}
        >
          {items.map((item, i) => (item.separator ? (
            <div key={`separator-${i}`} role="separator" className="my-1 h-px bg-border" />
          ) : (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              title={item.title}
              onClick={() => { backToButton(); item.onSelect?.(); }}
              className={`flex min-h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[13px] font-medium hover:bg-surface-raised focus:bg-surface-raised focus:outline-none disabled:opacity-40 disabled:hover:bg-transparent ${item.danger ? 'text-danger' : ''}`}
            >
              <item.Icon className={`h-4 w-4 shrink-0 ${item.danger ? '' : 'text-muted'}`} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {item.shortcut && <kbd className="font-sans text-[11px] text-subtle">{item.shortcut}</kbd>}
            </button>
          )))}
        </div>
      )}
    </div>
  );
}
