/**
 * Link picker: wherever a link is edited (the text toolbar's link field, a
 * button's link bubble on the canvas, and the link fields of the settings) the
 * site's pages and files are listed under the input, filtered as you type. Pick
 * one to link to it, or type any address.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { fileNameIn, findFiles, formatOf, kindOf } from '../files.js';

// What a link can lead to. A list shows at once what was here the last time,
// and then what is here now: a page or file may have been added in between.
let known = { pages: [], files: [] };

const pagesOf = (data) => (Array.isArray(data) ? data : [])
  .filter((p) => p.slug && !p.href && !p.slug.startsWith('__')) // nav-only links/headings aren't pages
  .map((p) => ({ title: p.title || p.slug, href: p.slug === 'home' ? '/' : `/${p.slug}`, published: !!p.isPublished }));

function useDestinations() {
  const [list, setList] = useState(known);
  useEffect(() => {
    let open = true;
    const load = (api, path, read) => api.get(path)
      .then(({ data }) => { known = { ...known, ...read(data) }; if (open) setList(known); })
      .catch(() => {});
    // Loaded lazily: the API client pulls in the app's stores, which the
    // editor's unit tests (jsdom) can't load.
    import('../../../utils/api').then(({ default: api }) => {
      load(api, '/web/pages', (data) => ({ pages: pagesOf(data) }));
      load(api, '/web/assets', (data) => ({ files: Array.isArray(data) ? data : [] }));
    }).catch(() => {});
    return () => { open = false; };
  }, []);
  return list;
}

const isAddress = (text) => /^(https?:|mailto:|tel:)/.test(text);

/** Pages matching `query` (title or path), at most `max`. Empty query → all. */
export function matchPages(pages, query, max = 8) {
  const q = String(query || '').trim().toLowerCase();
  if (isAddress(q)) return [];
  const hit = q ? pages.filter((p) => p.title.toLowerCase().includes(q) || p.href.toLowerCase().includes(q)) : pages;
  return hit.slice(0, max);
}

/** Files with `query` in their name. Without one: the documents, which people link to. */
export function matchFiles(files, query, max = 4) {
  const q = String(query || '').trim();
  if (isAddress(q) || q.startsWith('/')) return [];
  return (q ? findFiles(files, q) : files.filter((file) => kindOf(file) === 'document')).slice(0, max);
}

/** The list. It is there while the field above it has the cursor: ↑ and ↓ go through it, Enter takes one. */
export function PageSuggestions({ query, onPick, tone = 'light', max = 8 }) {
  const { pages, files } = useDestinations();
  const [at, setAt] = useState(-1);
  const listRef = useRef(null);
  const id = useId();
  const all = [
    ...matchPages(pages, query, max).map((p) => ({ group: 'Pages', href: p.href, name: p.title, about: p.href, draft: !p.published })),
    ...matchFiles(files, query).map((file) => ({ group: 'Files', href: file.url, name: file.originalName, about: formatOf(file) })),
  ].map((item, i) => ({ ...item, i }));

  useEffect(() => { setAt(-1); }, [query]);
  useEffect(() => {
    const doc = listRef.current?.ownerDocument; // the canvas has a document of its own
    if (!doc) return undefined;
    const onKey = (event) => {
      if (doc.activeElement?.tagName !== 'INPUT') return; // on the Done button beside it
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (step) setAt((i) => Math.min(Math.max(i + step, -1), all.length - 1));
      else if (event.key === 'Enter' && all[at]) onPick(all[at].href);
      else return;
      event.preventDefault();
      event.stopPropagation();
    };
    doc.addEventListener('keydown', onKey, true);
    return () => doc.removeEventListener('keydown', onKey, true);
  });
  useEffect(() => {
    if (at < 0 || !listRef.current) return undefined;
    const field = listRef.current.ownerDocument.activeElement;
    listRef.current.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
    field.setAttribute('aria-activedescendant', `${id}-${at}`);
    return () => field.removeAttribute('aria-activedescendant');
  }, [at, id]);

  if (!all.length) return null;
  const dark = tone === 'dark';
  const groups = ['Pages', 'Files'].map((title) => [title, all.filter((item) => item.group === title)]).filter(([, list]) => list.length);
  return (
    <div ref={listRef} role="listbox" aria-label="Pages and files on this site" className={`flex flex-col max-h-64 overflow-y-auto ${dark ? 'mt-1.5 pt-1.5 border-t border-white/15' : 'mt-1 rounded-md border border-border bg-surface shadow-sm p-1'}`} data-page-suggestions="">
      {groups.map(([title, list]) => (
        <div key={title} role="group" aria-label={title} className="flex flex-col [&+&]:mt-1.5">
          <span className={`px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.06em] ${dark ? 'text-white/50' : 'text-subtle'}`} aria-hidden="true">{title}</span>
          {list.map(({ i, href, name, about, draft }) => (
            <button
              key={href}
              id={`${id}-${i}`}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={i === at}
              aria-label={`Link to ${name} (${about})`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPick(href)}
              className={`flex items-baseline gap-2 px-2 py-1.5 rounded text-left ${dark ? 'text-white hover:bg-white/10 aria-selected:bg-white/20' : 'text-text-base hover:bg-surface-raised aria-selected:bg-primary-light'}`}
            >
              <span className="text-[13px] font-medium truncate">{name}</span>
              <span className={`text-[11px] ${title === 'Files' ? 'shrink-0' : 'truncate'} ${dark ? 'text-white/55' : 'text-subtle'}`}>{about}</span>
              {draft && <span className={`ml-auto shrink-0 text-[10px] font-semibold uppercase ${dark ? 'text-amber-300' : 'text-warning'}`}>Draft</span>}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Inspector link field: an input that lists the site's pages while focused —
 * all of them until you type (the current value doesn't filter the list).
 * A link to one of the site's files shows the file's name, and its long address
 * when you click into the field. Anything else given (an id, a label) goes on
 * the input.
 */
export function LinkInput({ value, onChange, placeholder, className, ...input }) {
  const [focused, setFocused] = useState(false);
  const [typed, setTyped] = useState(false);
  const inputRef = useRef(null);
  return (
    <div className="relative">
      <input
        {...input}
        ref={inputRef}
        className={className}
        value={(!focused && fileNameIn(value)) || value || ''}
        placeholder={placeholder}
        onChange={(e) => { setTyped(true); onChange(e.target.value); }}
        onFocus={() => { setFocused(true); setTyped(false); }}
        onBlur={() => setFocused(false)}
        onKeyDown={(e) => { if (e.key === 'Escape' && focused) { e.stopPropagation(); e.currentTarget.blur(); } }}
      />
      {focused && (
        <div className="absolute left-0 right-0 top-full z-20">
          <PageSuggestions query={typed ? value : ''} onPick={(href) => { onChange(href); inputRef.current.blur(); }} />
        </div>
      )}
    </div>
  );
}
