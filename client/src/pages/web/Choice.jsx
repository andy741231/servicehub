/**
 * One choice out of a few, side by side: a word each, with an icon where that
 * helps to tell them apart. Only a choice about looks gets a picture
 * (menuPictures.jsx), only on or off a switch.
 *  options   [value, name, Icon?, why it can't be chosen now?]
 *  children  draws an option itself, `children(value)`: the name is then said, not shown
 */
export default function Choice({ label, options, value, onChange, disabled = false, className = '', children }) {
  return (
    <div role="group" aria-label={label} className={`grid grid-flow-col auto-cols-fr gap-0.5 rounded-base bg-[hsl(var(--text-muted)/0.1)] p-[3px] ${className}`}>
      {options.map(([id, name, Icon, why]) => {
        const on = value === id;
        return (
          <button
            key={String(id)}
            type="button"
            aria-pressed={on}
            aria-label={children ? name : undefined}
            title={why || (children ? name : undefined)}
            disabled={disabled || !!why}
            onClick={() => onChange(id)}
            className={`min-w-0 min-h-[38px] px-2.5 py-1 flex ${options.length > 2 ? 'flex-col sm:flex-row' : ''} items-center justify-center gap-x-1.5 gap-y-0.5 rounded-[8px] text-[13px] leading-tight text-center transition-colors disabled:cursor-not-allowed ${why ? 'opacity-50' : ''} ${on
              ? 'bg-surface font-semibold text-primary-strong shadow-[0_1px_3px_rgba(16,20,30,0.16)]'
              : 'font-medium text-muted enabled:hover:text-text-base'}`}
          >
            {children ? children(id) : <>{Icon && <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />}{name}</>}
          </button>
        );
      })}
    </div>
  );
}

/** The name of a field, above it. */
export const LABEL = 'block mb-1.5 text-[13px] font-semibold text-muted';
export function Field({ label, className = '', children }) {
  return (
    <div className={className}>
      <p className={LABEL} aria-hidden="true">{label}</p>
      {children}
    </div>
  );
}
