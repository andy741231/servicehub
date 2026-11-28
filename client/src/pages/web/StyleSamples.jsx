/**
 * Rendered samples for the Styles screen (UX plan 4.5): show the thing
 * itself — a type specimen, the site's real buttons, a card at the chosen
 * radius, the palette — instead of icons or admin-coloured stand-ins.
 * Everything renders inside `.public-site` with the edited tokens, so it is
 * exactly what the published site will draw.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { siteThemeStyle, normalizeHex } from '../../site/siteTheme';
import { buttonClass } from '../../site/siteRichText';

/** Load every offered font once (this screen only), so each can show itself. */
export function useFontSpecimens(fonts) {
  useEffect(() => {
    const id = 'styles-font-specimens';
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?${fonts.map((f) => `family=${f.replace(/ /g, '+')}:wght@400;700`).join('&')}&display=swap`;
    document.head.appendChild(link);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * Font field: a listbox whose options are each drawn in their own font.
 * The button shows the current font the same way. Keyboard: ↑/↓, Home/End,
 * Enter/Space to choose, Esc to close (focus returns to the button).
 */
export function FontField({ id, label, value, fonts, onChange, sampleText }) {
  const [open, setOpen] = useState(false);
  const current = String(value || '').split(',')[0].trim() || fonts[0];
  const [active, setActive] = useState(Math.max(0, fonts.indexOf(current)));
  const boxRef = useRef(null);
  const btnRef = useRef(null);
  const listRef = useRef(null);

  // Focus the list as it opens (layout effect, not a timeout): a key pressed
  // right after the click — End, Enter — went to the button and was lost.
  useLayoutEffect(() => {
    if (!open) return;
    setActive(Math.max(0, fonts.indexOf(current)));
    listRef.current?.focus();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!boxRef.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // Scroll the list only — scrollIntoView also scrolled the app shell's
    // clipped wrappers and pushed the top bar off screen.
    const list = listRef.current;
    const opt = open && list?.querySelector(`[data-i="${active}"]`);
    if (!opt) return;
    if (opt.offsetTop < list.scrollTop) list.scrollTop = opt.offsetTop;
    else if (opt.offsetTop + opt.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = opt.offsetTop + opt.offsetHeight - list.clientHeight;
  }, [open, active]);

  const choose = (f) => { onChange(f); setOpen(false); btnRef.current?.focus(); };
  const onListKey = (e) => {
    const n = fonts.length;
    const move = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (move) { e.preventDefault(); setActive((a) => (a + move + n) % n); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
    else if (e.key === 'End') { e.preventDefault(); setActive(n - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(fonts[active]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); btnRef.current?.focus(); }
    else if (e.key === 'Tab') setOpen(false);
  };

  return (
    <div ref={boxRef} className="relative">
      <span id={`${id}-label`} className="block text-sm font-medium text-text-base mb-1.5">{label}</span>
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${id}-label ${id}-value`}
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-3 px-3 py-2 border border-border rounded-base bg-surface text-left hover:border-border-strong focus:outline-none focus:ring-2 focus:ring-primary"
      >
        <span className="text-2xl leading-none text-text-base w-10 shrink-0" style={{ fontFamily: `'${current}'` }} aria-hidden="true">Aa</span>
        <span className="min-w-0 flex-1">
          <span id={`${id}-value`} className="block text-[15px] text-text-base truncate" style={{ fontFamily: `'${current}'` }}>{current}</span>
          {sampleText && <span className="block text-xs text-subtle truncate" style={{ fontFamily: `'${current}'` }}>{sampleText}</span>}
        </span>
        <ChevronDown className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
      </button>
      {open && (
        <ul
          ref={listRef}
          role="listbox"
          tabIndex={-1}
          aria-labelledby={`${id}-label`}
          aria-activedescendant={`${id}-opt-${active}`}
          onKeyDown={onListKey}
          className="absolute z-30 left-0 right-0 mt-1 max-h-72 overflow-y-auto rounded-lg border border-border bg-surface shadow-[0_8px_24px_rgba(16,20,30,0.18)] p-1 focus:outline-none"
        >
          {fonts.map((f, i) => (
            <li
              key={f}
              id={`${id}-opt-${i}`}
              data-i={i}
              role="option"
              aria-selected={f === current}
              // mousemove, not mouseenter: scrolling the list under a resting
              // pointer must not steal the keyboard's highlight.
              onMouseMove={() => { if (active !== i) setActive(i); }}
              onClick={() => choose(f)}
              className={`flex items-center gap-3 px-3 py-2 rounded-md cursor-pointer ${i === active ? 'bg-surface-raised' : ''}`}
            >
              <span className="text-lg text-text-base flex-1" style={{ fontFamily: `'${f}'` }}>{f}</span>
              {f === current && <Check className="w-4 h-4 text-primary" aria-hidden="true" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A small page of the site, drawn with the tokens being edited. */
export function SiteStyleSample({ tokens }) {
  const swatches = [
    ...Object.entries(tokens.colors || {}).map(([k, v]) => ({ name: k, hex: v })),
    ...(tokens.palette || []).map((e) => ({ name: e.name, hex: normalizeHex(e.value) })).filter((e) => e.hex),
  ];
  return (
    <figure className="m-0" aria-label="Sample of your site with these styles">
      <figcaption className="text-xs font-semibold uppercase tracking-wide text-subtle mb-2">Your site, with these styles</figcaption>
      <div
        className="public-site rounded-card border border-border overflow-hidden shadow-sm"
        style={{ ...siteThemeStyle(tokens), background: 'hsl(var(--background))', color: 'hsl(var(--text-base))', fontFamily: 'var(--font-body)' }}
        data-testid="style-sample"
      >
        <div className="p-6 space-y-4">
          <p className="public-eyebrow">Your first Sunday</p>
          <h3 className="text-3xl font-bold leading-tight" style={{ color: 'hsl(var(--text-base))' }}>Come curious.</h3>
          <p className="text-[15px] leading-relaxed" style={{ color: 'hsl(var(--text-muted))' }}>
            There’s no dress code and no pressure — just good people and a seat saved for you.
          </p>
          <blockquote className="text-lg italic leading-snug border-l-2 pl-3" style={{ fontFamily: 'var(--font-serif)', borderColor: 'hsl(var(--accent))' }}>
            “We found a family here.”
          </blockquote>
          <div className="flex flex-wrap gap-3 pt-1">
            <span className={buttonClass('gold')}>Plan a visit</span>
            <span className={buttonClass('outline')}>Learn more</span>
          </div>
          <div className="rounded-card border p-4" style={{ background: 'hsl(var(--surface))', borderColor: 'hsl(var(--border))' }}>
            <p className="font-semibold" style={{ fontFamily: 'var(--font-heading)' }}>Groups</p>
            <p className="text-sm" style={{ color: 'hsl(var(--text-muted))' }}>Friendships around shared meals.</p>
            <a href="#sample" onClick={(e) => e.preventDefault()} className="text-sm font-semibold" style={{ color: 'hsl(var(--primary))' }}>Find a group →</a>
          </div>
        </div>
        <div className="flex h-7" aria-label="Colours">
          {swatches.map((s, i) => <span key={`${s.name}-${i}`} className="flex-1" style={{ background: s.hex }} title={`${s.name} ${s.hex}`} />)}
        </div>
      </div>
    </figure>
  );
}
