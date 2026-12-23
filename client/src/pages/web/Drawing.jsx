/**
 * Drawing — a small picture of what a choice looks like (the web editor's
 * settings, the Pages screen). Drawn on 96 × 64 in up to seven layers, back to
 * front, in the colours of the admin theme.
 *
 * A picture is for a choice a word doesn't show: a shape, an arrangement. A
 * number, a speed or a yes/no stays in words.
 */
const LAYERS = [
  ['page', 'fill-border'], // what is around it
  ['panel', 'fill-surface-tertiary stroke-primary', 1.6],
  ['lines', 'fill-none stroke-chart-muted', 2.6],
  ['marks', 'fill-none stroke-primary', 2.8], // what the picture is about
  ['solid', 'fill-primary'],
  ['cut', 'fill-none stroke-surface', 2.8], // on the solid part
  ['pointer', 'fill-text-base stroke-surface', 1.4],
];

/** Paths: a box with round corners, a circle. */
export const box = (x, y, w, h, r = 0) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
export const circle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

/** `layers`: { page, panel, lines, marks, solid, cut, pointer }. `small`: heavier lines, for a picture of 50 pixels or so. */
export default function Drawing({ layers, small = false, className = 'w-[84px] h-14' }) {
  return (
    <svg viewBox="0 0 96 64" className={`shrink-0 ${className}`} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {LAYERS.map(([layer, colours, width]) => layers[layer] && (
        <path key={layer} d={layers[layer]} className={colours} strokeWidth={width && (small ? width + 0.8 : width)} />
      ))}
    </svg>
  );
}
