import { useRef, useState } from 'react';

const clamp = (v) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
const TALLEST = 160; // px

/** A whole picture in a box of its own shape. (An SVG may have a shape, but no size.) */
export function PictureBox({ src, onBroken, boxRef, className = '', children, ...rest }) {
  const [ratio, setRatio] = useState(1.5);
  return (
    <div ref={boxRef} {...rest} className={`relative mx-auto overflow-hidden rounded-[8px] ${className}`} style={{ aspectRatio: String(ratio), width: `min(100%, ${Math.round(TALLEST * ratio)}px)` }}>
      <img src={src} alt="" draggable={false} onError={onBroken} onLoad={(e) => setRatio(e.target.naturalWidth / e.target.naturalHeight || 1.5)} className="pointer-events-none block h-full w-full" />
      {children}
    </div>
  );
}

/**
 * The whole picture, with a ring on what must stay in view when it is cropped.
 * Click or drag to move the ring; the arrow keys move it by 1 % (Shift: 10 %).
 * It is set once, when the pointer lets go: one undo step.
 */
export default function FocalPointPicker({ x = 50, y = 50, imageUrl, onChange, onBroken, label = 'What must stay in view' }) {
  const box = useRef(null);
  const [drag, setDrag] = useState(null);
  const at = drag || { x: clamp(x ?? 50), y: clamp(y ?? 50) };
  const pointOf = (e) => {
    const r = box.current.getBoundingClientRect();
    return { x: clamp(((e.clientX - r.left) / (r.width || 1)) * 100), y: clamp(((e.clientY - r.top) / (r.height || 1)) * 100) };
  };
  return (
    <PictureBox
      src={imageUrl}
      onBroken={onBroken}
      boxRef={box}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={at.x}
      aria-valuetext={`${at.x}% from the left, ${at.y}% from the top`}
      className="cursor-crosshair touch-none select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.focus(); e.currentTarget.setPointerCapture?.(e.pointerId); setDrag(pointOf(e)); }}
      onPointerMove={(e) => { if (drag) setDrag(pointOf(e)); }}
      onPointerUp={(e) => { if (drag) { setDrag(null); onChange?.(pointOf(e)); } }}
      onPointerCancel={() => setDrag(null)}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 10 : 1;
        const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
        if (!move) return;
        e.preventDefault();
        onChange?.({ x: clamp(at.x + move[0]), y: clamp(at.y + move[1]) });
      }}
    >
      <span
        className="pointer-events-none absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_0_0_1.5px_rgba(15,23,42,.7),inset_0_0_0_1.5px_rgba(15,23,42,.45)]"
        style={{ left: `${at.x}%`, top: `${at.y}%` }}
        aria-hidden="true"
      />
    </PictureBox>
  );
}
