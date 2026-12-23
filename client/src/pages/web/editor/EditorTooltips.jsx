/**
 * Editor tooltips (Squarespace comparison §10 P3-15): a quick dark pill for
 * every `title` on the editor's own controls — top bar, panels, and
 * the toolbars drawn on the canvas — instead of the browser's slow native
 * tooltip. Site content on the canvas keeps its own titles untouched.
 *
 * How: on hover (or keyboard focus) of a titled control, its `title` moves to
 * `data-tip` (so the native tooltip doesn't also show) and comes back on
 * leave; the pill renders in the editor window, mapped out of the canvas
 * iframe (and its scale) when the control lives there.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const DELAY = 300;

export default function EditorTooltips({ rootRef, canvasDoc }) {
  const [tip, setTip] = useState(null); // { text, left, top, below }
  const timer = useRef(null);
  const current = useRef(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    // Never frames: an iframe's title is its accessible name (and the
    // canvas is found by it), not a hint.
    const allowed = (el) => el.tagName !== 'IFRAME' && (el.ownerDocument === document
      ? root.contains(el)
      : !!el.closest('.site-editor-ui, .site-editor-chrome, [role="toolbar"], [role="menu"]'));
    const restore = (el) => {
      if (el?.dataset?.tip != null) { el.setAttribute('title', el.dataset.tip); delete el.dataset.tip; }
    };
    const hide = () => {
      clearTimeout(timer.current);
      restore(current.current);
      current.current = null;
      setTip(null);
    };
    const show = (el) => {
      if (current.current === el) return;
      hide();
      const text = el.getAttribute('title');
      if (!text) return;
      el.dataset.tip = text;
      el.removeAttribute('title');
      current.current = el;
      timer.current = setTimeout(() => {
        if (current.current !== el || !el.isConnected) return;
        let r = el.getBoundingClientRect();
        if (el.ownerDocument !== document) {
          const frame = el.ownerDocument.defaultView.frameElement;
          const f = frame.getBoundingClientRect();
          const k = Number(frame.dataset.canvasScale) || 1;
          r = { left: f.left + r.left * k, right: f.left + r.right * k, top: f.top + r.top * k, bottom: f.top + r.bottom * k, width: r.width * k };
        }
        const below = r.bottom + 40 < window.innerHeight;
        setTip({ text, left: r.left + r.width / 2, top: below ? r.bottom + 8 : r.top - 8, below });
      }, DELAY);
    };
    const onOver = (e) => {
      const el = e.target.closest?.('[title], [data-tip]');
      if (!el || !allowed(el)) return;
      show(el);
    };
    const onOut = (e) => {
      const el = current.current;
      if (el && !el.contains(e.relatedTarget)) hide();
    };
    const onFocus = (e) => {
      const el = e.target.closest?.('[title], [data-tip]');
      if (el && allowed(el) && el.matches(':focus-visible')) show(el);
    };
    const onKey = (e) => { if (e.key === 'Escape') hide(); };
    const docs = [document, canvasDoc].filter(Boolean);
    docs.forEach((d) => {
      d.addEventListener('pointerover', onOver, true);
      d.addEventListener('pointerout', onOut, true);
      d.addEventListener('focusin', onFocus, true);
      d.addEventListener('focusout', hide, true);
      d.addEventListener('pointerdown', hide, true);
      d.addEventListener('keydown', onKey, true);
    });
    window.addEventListener('scroll', hide, true);
    return () => {
      hide();
      docs.forEach((d) => {
        d.removeEventListener('pointerover', onOver, true);
        d.removeEventListener('pointerout', onOut, true);
        d.removeEventListener('focusin', onFocus, true);
        d.removeEventListener('focusout', hide, true);
        d.removeEventListener('pointerdown', hide, true);
        d.removeEventListener('keydown', onKey, true);
      });
      window.removeEventListener('scroll', hide, true);
    };
  }, [rootRef, canvasDoc]);

  // Centred on its control, as far as the window's edges allow.
  const pillRef = useRef(null);
  useLayoutEffect(() => {
    const pill = pillRef.current;
    if (!pill) return;
    const half = pill.offsetWidth / 2 + 8;
    pill.style.left = `${Math.max(half, Math.min(tip.left, window.innerWidth - half))}px`;
  }, [tip]);

  if (!tip) return null;
  return (
    <div
      ref={pillRef}
      role="tooltip"
      data-editor-tooltip=""
      className="fixed z-[9999] pointer-events-none max-w-[260px] rounded-md px-2 py-1 text-[12px] font-medium leading-snug text-white shadow-lg"
      style={{
        width: 'max-content',
        top: tip.top,
        transform: `translate(-50%, ${tip.below ? '0' : '-100%'})`,
        background: 'hsl(var(--editor-chrome))',
      }}
    >
      {tip.text}
    </div>
  );
}
