import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { ICON_MAP } from '../../../site/iconRegistry';

export { ICON_MAP, LUCIDE_ICONS } from '../../../site/iconRegistry';

const labelFor = (slug) => slug.split('-').map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join(' ');

/** Every icon, to search and pick from. `fallback`: the one shown while none is picked. */
export default function IconPicker({ value, fallback, onChange, label = 'Icon' }) {
  const shown = value || fallback;
  const [query, setQuery] = useState('');
  const entries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.entries(ICON_MAP).filter(([slug]) => !q || slug.includes(q) || labelFor(slug).toLowerCase().includes(q));
  }, [query]);
  const Active = ICON_MAP[shown];
  return (
    <div className="mt-1">
      <div className="flex items-center gap-2 mb-1.5">
        <span className="w-9 h-9 rounded-[8px] bg-surface-tertiary flex items-center justify-center text-primary" aria-hidden="true">
          {Active ? <Active className="h-[18px] w-[18px]" /> : <X className="w-4 h-4 text-subtle" />}
        </span>
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-subtle" aria-hidden="true" />
          <input
            className="w-full h-9 pl-8 pr-2 text-[13px] border border-border rounded-md bg-surface text-text-base focus:outline-none focus:ring-2 focus:ring-primary"
            value={query}
            placeholder={`Search ${label.toLowerCase()}…`}
            aria-label={`Search ${label}`}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {value && <button type="button" className="text-xs text-muted hover:text-text-base" onClick={() => onChange(undefined)}>Reset</button>}
      </div>
      <div className="grid grid-cols-6 gap-1 max-h-40 overflow-y-auto rounded-[10px] border border-border p-1 bg-surface" role="listbox" aria-label={label}>
        {entries.map(([slug, Icon]) => (
          <button
            key={slug}
            type="button"
            role="option"
            aria-selected={shown === slug}
            title={labelFor(slug)}
            onClick={() => onChange(slug)}
            className={`h-8 rounded flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${shown === slug ? 'bg-primary text-primary-foreground' : 'text-muted hover:bg-surface-raised hover:text-text-base'}`}
          >
            <Icon className="w-4 h-4" />
          </button>
        ))}
        {!entries.length && <p className="col-span-6 py-3 text-xs text-subtle text-center">No matching icons.</p>}
      </div>
    </div>
  );
}
