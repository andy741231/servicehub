/**
 * Link picker (Squarespace comparison §10 P1-4): wherever a link is edited —
 * the text toolbar's link field, a button's link bubble on the canvas, and
 * the inspector's link fields — the site's pages are listed under the input,
 * filtered as you type. Pick one to link to it; or type any URL as before.
 */
import { useEffect, useState } from 'react';

let pagesPromise = null;
/** The site's pages, loaded once per session: [{ title, href, published }]. */
export function useSitePages() {
  const [pages, setPages] = useState([]);
  useEffect(() => {
    let alive = true;
    if (!pagesPromise) {
      // Loaded lazily: the API client pulls in the app's stores, which the
      // editor's unit tests (jsdom) can't load.
      pagesPromise = import('../../../utils/api').then(({ default: api }) => api.get('/web/pages'))
        .then(({ data }) => {
          const list = Array.isArray(data) ? data : (data?.pages || data?.data || []);
          return list
            .filter((p) => p.slug && !p.href && !p.slug.startsWith('__')) // nav-only links/headings aren't pages
            .map((p) => ({ title: p.title || p.slug, href: p.slug === 'home' ? '/' : `/${p.slug}`, published: !!p.isPublished }));
        })
        .catch(() => { pagesPromise = null; return []; });
    }
    pagesPromise.then((list) => { if (alive) setPages(list); });
    return () => { alive = false; };
  }, []);
  return pages;
}

/** Pages matching `query` (title or path), at most `max`. Empty query → all. */
export function matchPages(pages, query, max = 8) {
  const q = String(query || '').trim().toLowerCase();
  if (/^(https?:|mailto:|tel:)/.test(q)) return [];
  const hit = q ? pages.filter((p) => p.title.toLowerCase().includes(q) || p.href.toLowerCase().includes(q)) : pages;
  return hit.slice(0, max);
}

export function PageSuggestions({ query, onPick, tone = 'light', max = 8 }) {
  const pages = useSitePages();
  const list = matchPages(pages, query, max);
  if (!list.length) return null;
  const dark = tone === 'dark';
  return (
    <div role="listbox" aria-label="Pages on this site" className={`flex flex-col max-h-56 overflow-y-auto ${dark ? 'mt-1.5 pt-1.5 border-t border-white/15' : 'mt-1 rounded-md border border-border bg-surface shadow-sm p-1'}`} data-page-suggestions="">
      <span className={`px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.06em] ${dark ? 'text-white/50' : 'text-subtle'}`}>Pages</span>
      {list.map((p) => (
        <button
          key={p.href}
          type="button"
          role="option"
          aria-selected="false"
          aria-label={`Link to ${p.title} (${p.href})`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onPick(p.href)}
          className={`flex items-baseline gap-2 px-2 py-1.5 rounded text-left ${dark ? 'text-white hover:bg-white/10' : 'text-text-base hover:bg-surface-raised'}`}
        >
          <span className="text-[13px] font-medium truncate">{p.title}</span>
          <span className={`text-[11px] truncate ${dark ? 'text-white/55' : 'text-subtle'}`}>{p.href}</span>
          {!p.published && <span className={`ml-auto shrink-0 text-[10px] font-semibold uppercase ${dark ? 'text-amber-300' : 'text-warning'}`}>Draft</span>}
        </button>
      ))}
    </div>
  );
}

/**
 * Inspector link field: an input that lists the site's pages while focused —
 * all of them until you type (the current value doesn't filter the list).
 * Anything else given (an id, a label) goes on the input.
 */
export function LinkInput({ value, onChange, placeholder, className, ...input }) {
  const [focused, setFocused] = useState(false);
  const [typed, setTyped] = useState(false);
  return (
    <div className="relative">
      <input
        {...input}
        className={className}
        value={value || ''}
        placeholder={placeholder}
        onChange={(e) => { setTyped(true); onChange(e.target.value); }}
        onFocus={() => { setFocused(true); setTyped(false); }}
        onBlur={() => setFocused(false)}
        onKeyDown={(e) => { if (e.key === 'Escape' && focused) { e.stopPropagation(); e.currentTarget.blur(); } }}
      />
      {focused && (
        <div className="absolute left-0 right-0 top-full z-20">
          <PageSuggestions query={typed ? value : ''} onPick={(href) => { onChange(href); setFocused(false); }} />
        </div>
      )}
    </div>
  );
}
