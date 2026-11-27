import { useEffect, useRef, useState } from 'react';

const clamp = (v) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
const numOr50 = (v) => (v !== '' && v != null && Number.isFinite(Number(v)) ? Number(v) : 50);

/**
 * Drag/click focal-point picker. Dragging previews locally and commits once
 * on pointer-up, so undo history stays clean; X/Y inputs commit on blur/Enter.
 */
export default function FocalPointPicker({ x = 50, y = 50, imageUrl, onChange, onPreview, label = 'Focal point' }) {
  const boxRef = useRef(null);
  const [drag, setDrag] = useState(null);
  const [tx, setTx] = useState(String(x ?? 50));
  const [ty, setTy] = useState(String(y ?? 50));
  useEffect(() => { setTx(String(x ?? 50)); }, [x]);
  useEffect(() => { setTy(String(y ?? 50)); }, [y]);
  const px = drag?.x ?? numOr50(x);
  const py = drag?.y ?? numOr50(y);

  const pointFromEvent = (e) => {
    const r = boxRef.current?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return { x: 50, y: 50 };
    return { x: clamp((e.clientX - r.left) / r.width * 100), y: clamp((e.clientY - r.top) / r.height * 100) };
  };
  const move = (e) => {
    if (!drag) return;
    const p = pointFromEvent(e);
    setDrag(p);
    onPreview?.(p);
  };
  const finish = (e) => {
    if (!drag) return;
    const p = pointFromEvent(e);
    setDrag(null);
    onPreview?.(null);
    onChange?.(p);
  };
  const commitInput = (axis) => {
    const nx = axis === 'x' ? clamp(tx) : clamp(x);
    const ny = axis === 'y' ? clamp(ty) : clamp(y);
    setTx(String(nx));
    setTy(String(ny));
    if (nx !== clamp(x) || ny !== clamp(y)) onChange?.({ x: nx, y: ny });
  };

  return (
    <div className="mt-1">
      <div
        ref={boxRef}
        role="slider"
        aria-label={label}
        aria-valuetext={`${px}% horizontal, ${py}% vertical`}
        tabIndex={0}
        className="relative h-32 overflow-hidden rounded-md border border-border bg-surface-raised cursor-crosshair touch-none select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        style={imageUrl ? { backgroundImage: `url(${imageUrl})`, backgroundSize: 'cover', backgroundPosition: `${px}% ${py}%` } : {
          backgroundImage: 'linear-gradient(hsl(var(--border)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--border)) 1px, transparent 1px)',
          backgroundSize: '20% 20%',
        }}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture?.(e.pointerId);
          const p = pointFromEvent(e);
          setDrag(p);
          onPreview?.(p);
        }}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={() => { setDrag(null); onPreview?.(null); }}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 10 : 1;
          const next = { x: clamp(px), y: clamp(py) };
          if (e.key === 'ArrowLeft') next.x = clamp(next.x - step);
          else if (e.key === 'ArrowRight') next.x = clamp(next.x + step);
          else if (e.key === 'ArrowUp') next.y = clamp(next.y - step);
          else if (e.key === 'ArrowDown') next.y = clamp(next.y + step);
          else return;
          e.preventDefault();
          onChange?.(next);
        }}
      >
        <div className="absolute inset-0 bg-black/0" aria-hidden="true" />
        <div
          className="absolute w-5 h-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,.55)] pointer-events-none"
          style={{ left: `${px}%`, top: `${py}%` }}
          aria-hidden="true"
        >
          <span className="absolute left-1/2 top-1/2 w-1 h-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 mt-2">
        {[['x', 'X', tx, setTx], ['y', 'Y', ty, setTy]].map(([axis, lab, val, setter]) => (
          <label key={axis} className="flex items-center gap-1 text-xs text-muted">
            <span className="w-4">{lab}</span>
            <input
              type="number"
              min="0"
              max="100"
              value={val}
              className="w-full h-8 px-2 text-xs border border-border rounded-md bg-surface text-text-base focus:outline-none focus:ring-2 focus:ring-primary"
              onChange={(e) => setter(e.target.value)}
              onBlur={() => commitInput(axis)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitInput(axis); } }}
            />
            <span>%</span>
          </label>
        ))}
      </div>
    </div>
  );
}
