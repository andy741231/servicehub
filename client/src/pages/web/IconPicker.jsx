import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { MENU_ICONS, MENU_ICON_NAMES } from '../../site/menuIcons';

/** Curated icon grid. Stored values are names; rendering uses the static map. */
export default function IconPicker({ value, onChange, label = 'Icon' }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const Selected = MENU_ICONS[value];
  return (
    <div
      onKeyDown={(e) => {
        // Escape closes the grid, not the window it sits in.
        if (e.key !== 'Escape' || !open) return;
        e.stopPropagation();
        setOpen(false);
        buttonRef.current?.focus();
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="block text-xs font-semibold text-muted">{label}</span>
        <div className="flex items-center gap-1">
          {value && <button type="button" onClick={() => onChange(undefined)} className="p-1.5 rounded text-subtle hover:text-danger" aria-label={`Clear ${label}`}><X className="w-3.5 h-3.5" /></button>}
          <button
            ref={buttonRef}
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-base border border-border text-xs font-medium text-muted hover:bg-surface-raised"
          >
            {Selected ? <Selected className="w-4 h-4" /> : null}
            {value || 'Choose'}
          </button>
        </div>
      </div>
      {open && (
        <div className="mt-2 grid grid-cols-6 gap-1 max-h-44 overflow-y-auto rounded-base border border-border bg-surface-raised p-2">
          {MENU_ICON_NAMES.map((name) => {
            const Icon = MENU_ICONS[name];
            return (
              <button
                key={name}
                type="button"
                title={name}
                aria-label={`Use ${name} icon`}
                onClick={() => { onChange(name); setOpen(false); }}
                className={`flex items-center justify-center min-h-[36px] rounded-md transition-colors ${value === name ? 'bg-primary text-primary-foreground' : 'bg-surface text-muted hover:bg-primary-light hover:text-primary'}`}
              >
                <Icon className="w-4 h-4" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
