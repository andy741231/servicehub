/**
 * BuilderBreakpointSelector.jsx — Unified breakpoint selector for the Web Editor.
 *
 * Replaces the separate "viewport" (Desktop/Mobile edit coordinates) and
 * "previewDevice" (Desktop/Tablet/Mobile frame width) controls with a single
 * segmented control.
 *
 * Behavior:
 * - Desktop  → edits desktop coordinates (24-col), full-width frame
 * - Tablet   → PREVIEW ONLY, edits desktop coordinates, tablet-width frame
 * - Mobile   → edits mobile coordinates (6-col), mobile-width frame
 *
 * Accessibility:
 * - role="radiogroup" with aria-label
 * - Each option is role="radio" with aria-checked
 * - Keyboard: Tab to move between options, arrows to change selection
 * - Active breakpoint shows editable/preview-only label
 */

import { Monitor, Smartphone, Tablet } from 'lucide-react';

const BREAKPOINTS = [
  { id: 'desktop', label: 'Desktop', Icon: Monitor, editable: true,  widthLabel: 'Full width' },
  { id: 'tablet',  label: 'Tablet',  Icon: Tablet,  editable: false, widthLabel: '768 px' },
  { id: 'mobile',  label: 'Mobile',  Icon: Smartphone, editable: true,  widthLabel: '375 px' },
];

/**
 * `mode` (web editor, UX plan 2.4): 'edit' → Desktop and Mobile edit, Tablet
 * opens Preview; 'live' → every device is a preview. Omitted → the original
 * labels (Header & Footer screen).
 */
/**
 * `unseen` (web editor, Squarespace comparison P3-17): device ids whose
 * layout has changed since you last looked at them — a small dot on that
 * device, and "has changes you haven't checked" in its name.
 */
export default function BuilderBreakpointSelector({ value, onChange, mode, unseen = [] }) {
  const active = BREAKPOINTS.find((b) => b.id === value) || BREAKPOINTS[0];
  const state = (bp) => (mode === 'live' ? 'preview'
    : mode === 'edit' && !bp.editable ? 'opens Preview'
      : bp.editable ? 'editable' : 'preview only');

  const handleKeyDown = (e, idx) => {
    let nextIdx = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') nextIdx = (idx + 1) % BREAKPOINTS.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') nextIdx = (idx - 1 + BREAKPOINTS.length) % BREAKPOINTS.length;
    if (nextIdx !== null) {
      e.preventDefault();
      onChange(BREAKPOINTS[nextIdx].id);
      // Move focus to the newly-selected option
      const groupId = 'breakpoint-radiogroup';
      const btn = document.querySelector(`[role=radiogroup][data-group-id="${groupId}"] [data-idx="${nextIdx}"]`);
      btn?.focus();
    }
  };

  // Icon-only segmented control (reskin). Name, editable/preview-only state
  // and width are in each option's label/tooltip and announced below.
  return (
    <div className="flex items-center">
      <div
        className="flex items-center gap-0.5 rounded-lg bg-[color:hsl(var(--editor-chrome-raised))] p-0.5"
        role="radiogroup"
        aria-label="Breakpoint"
        data-group-id="breakpoint-radiogroup"
      >
        {BREAKPOINTS.map((bp, idx) => {
          const isActive = value === bp.id;
          return (
            <button
              key={bp.id}
              type="button"
              role="radio"
              aria-checked={isActive}
              aria-label={`${bp.label} — ${state(bp)}, ${bp.widthLabel}${unseen.includes(bp.id) ? ", has layout changes you haven't checked" : ""}`}
              data-idx={idx}
              onClick={() => onChange(bp.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`relative flex items-center justify-center w-11 h-11 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                isActive ? 'bg-[color:hsl(var(--editor-chrome-active))] text-white shadow-sm' : 'text-[color:hsl(var(--editor-chrome-muted))] hover:text-white'
              }`}
              title={`${bp.label} — ${state(bp)} (${bp.widthLabel})`}
            >
              <bp.Icon className="w-[18px] h-[18px]" aria-hidden="true" />
              {unseen.includes(bp.id) && <span className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-info ring-2 ring-[color:hsl(var(--editor-chrome-raised))]" data-unseen-dot="" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      <span className="sr-only" aria-live="polite">{active.label}: {state(active)}, {active.widthLabel}</span>
    </div>
  );
}
