/**
 * Controls shared by the settings panel's tabs.
 *
 * Fields commit once — on blur, Enter, or when a slider is released — so a
 * value typed as "120" or dragged through fifty steps is one undo step (and
 * one autosave). Sliders show the change on the page while you drag.
 */
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, AlignLeft, AlignCenter, AlignRight, AlertTriangle } from 'lucide-react';
import ColorPicker from '../../../components/ColorPicker';
import { resolveSiteTokens, siteThemeStyle } from '../../../site/siteTheme';
import { BLOCK_SHADOWS } from '../../../site/buttonStyle';
import { BUTTON_VARIANTS } from './blockSettingsData';

export const inputCls = 'w-full h-9 px-2.5 text-sm border border-border rounded-md bg-surface text-text-base focus:outline-none focus:ring-2 focus:ring-primary';
export const labelCls = 'block text-xs font-medium text-muted';
const focusRing = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary';

/** Text/number input that commits on blur or Enter. Empty → undefined. */
export function CommitInput({ value, onCommit, type = 'text', placeholder, min, max, ariaLabel, suffix, className = '' }) {
  const shown = value ?? '';
  const [text, setText] = useState(String(shown));
  // Also after each commit: a number limited to what was already saved puts
  // the box back on it.
  const [commits, setCommits] = useState(0);
  useEffect(() => { setText(String(shown)); }, [shown, commits]);
  const commit = () => {
    const raw = text.trim();
    if (raw === String(shown)) return;
    if (raw === '') return onCommit(undefined);
    if (type === 'number') {
      let n = Number(raw);
      if (!Number.isFinite(n)) { setText(String(shown)); return undefined; }
      if (min != null) n = Math.max(min, n);
      if (max != null) n = Math.min(max, n);
      setCommits((c) => c + 1);
      return onCommit(n);
    }
    return onCommit(raw);
  };
  const input = (
    <input
      className={`${inputCls} mt-1 ${suffix ? 'pr-8' : ''} ${className}`}
      type={type === 'number' ? 'number' : 'text'}
      inputMode={type === 'number' ? 'numeric' : undefined}
      value={text}
      placeholder={placeholder}
      min={min}
      max={max}
      aria-label={ariaLabel}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
    />
  );
  if (!suffix) return input;
  return (
    <span className="relative block">
      {input}
      <span className="absolute right-2.5 top-[calc(50%+2px)] -translate-y-1/2 text-xs text-subtle pointer-events-none" aria-hidden="true">{suffix}</span>
    </span>
  );
}

/** { presets, tokens }: the site's colours, for every field in the panel. */
export const SiteLookContext = createContext({});

const isHexColor = (v) => /^#[0-9a-f]{6}$/i.test(v || '');

/**
 * Color: shared ColorPicker (with the site's colors as presets) + hex text
 * field. A preset click commits at once; dragging on the wheel or typing in
 * the popover previews in the swatch and commits when the popover closes.
 * `inherited` = the colour in use while this one is unset (hex, or null when
 * there is none), so "default" shows what it actually is.
 */
export function ColorField({ label, value, onCommit, inherited, placeholder }) {
  const { presets } = useContext(SiteLookContext);
  const isHex = isHexColor(value);
  const [draft, setDraft] = useState(null);
  const draftRef = useRef(null);
  const clearDraft = () => { draftRef.current = null; setDraft(null); };
  return (
    <div>
      <FieldLabel label={label} set={!!value} onReset={() => onCommit(undefined)} resetLabel={`Clear ${label}`} />
      <div className="mt-1 flex items-center gap-2">
        <div className="shrink-0">
          <ColorPicker
            value={draft || (isHex ? value : '#ffffff')}
            empty={!draft && !isHex}
            fallback={inherited || undefined}
            label={label}
            allowAlpha={false}
            presets={presets}
            onChange={(v, meta) => {
              if (meta?.reset) { clearDraft(); if (value) onCommit(undefined); } else if (meta?.preset) {
                clearDraft();
                if (v.toLowerCase() !== (value || '').toLowerCase()) onCommit(v);
              } else {
                draftRef.current = v;
                setDraft(v);
              }
            }}
            onClose={() => {
              const d = draftRef.current;
              clearDraft();
              if (d && d.toLowerCase() !== (value || '').toLowerCase()) onCommit(d);
            }}
          />
        </div>
        <div className="flex-1 -mt-1"><CommitInput value={value} onCommit={onCommit} placeholder={placeholder || (inherited ? `${inherited} (default)` : inherited === null ? 'None' : 'Default')} ariaLabel={label} /></div>
      </div>
    </div>
  );
}

/** Field name on the left; "Reset" on the right once a value is set. */
export function FieldLabel({ label, set, onReset, resetLabel, htmlFor }) {
  const Tag = htmlFor ? 'label' : 'span';
  return (
    <div className="flex items-center justify-between gap-2 min-h-[18px]">
      <Tag htmlFor={htmlFor} className={labelCls}>{label}</Tag>
      {set && onReset && (
        <button type="button" onClick={onReset} className={`text-[11px] font-medium text-muted hover:text-text-base hover:underline rounded ${focusRing}`} aria-label={resetLabel || `Reset ${label}`}>Reset</button>
      )}
    </div>
  );
}

/** One choice out of a few, as a row of buttons. options: [value, label, Icon?] */
// `fit`: each choice as wide as its text needs, for rows mixing "S" and "Custom".
export function Segmented({ label, value, options, onChange, set, onReset, hideLabel = false, fit = false }) {
  return (
    <div>
      {!hideLabel && <FieldLabel label={label} set={set} onReset={onReset} />}
      <div className="mt-1 flex gap-0.5 rounded-lg bg-surface-raised p-0.5" role="radiogroup" aria-label={label}>
        {options.map(([v, l, Icon]) => (
          <button
            key={String(v)}
            type="button"
            role="radio"
            aria-checked={value === v}
            aria-label={Icon ? l : undefined}
            title={Icon ? l : undefined}
            onClick={() => onChange(v)}
            className={`${fit ? 'flex-auto px-2' : 'flex-1'} min-h-[32px] py-1.5 rounded-md text-xs font-medium inline-flex items-center justify-center transition-colors ${focusRing} ${value === v ? 'bg-surface text-primary font-semibold shadow-sm ring-1 ring-primary/40' : 'text-muted hover:text-text-base'}`}
          >
            {Icon ? <Icon className="w-4 h-4" aria-hidden="true" /> : l}
          </button>
        ))}
      </div>
    </div>
  );
}

const ALIGN_ICONS = { left: AlignLeft, center: AlignCenter, right: AlignRight };
/** Left / center / right as icons. Unset → the alignment in use is marked. */
export function AlignField({ label = 'Text alignment', value, inherited, onChange }) {
  return (
    <Segmented
      label={label}
      value={value || inherited}
      set={!!value && !!onChange}
      onReset={() => onChange(undefined)}
      options={[['left', 'Left', AlignLeft], ['center', 'Center', AlignCenter], ['right', 'Right', AlignRight]]}
      onChange={onChange}
    />
  );
}

/** A short list of choices → buttons (icons for left/center/right); else a menu. */
export function ChoiceField({ label, value, options, onChange }) {
  const id = useId();
  const labels = options.map(([, l]) => String(l));
  const aligns = options.length === 3 && options.every(([v]) => ALIGN_ICONS[v]);
  if (aligns) {
    return <Segmented label={label} value={value} options={['left', 'center', 'right'].map((v) => [v, options.find(([o]) => o === v)[1], ALIGN_ICONS[v]])} onChange={onChange} />;
  }
  if (options.length <= 5 && labels.every((l) => l.length <= 10 && l.length * options.length <= 40) && labels.join('').length <= 26) {
    return <Segmented label={label} value={value} options={options} onChange={onChange} />;
  }
  return (
    <div>
      <label className={labelCls} htmlFor={id}>{label}</label>
      <select id={id} className={`${inputCls} mt-1`} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  );
}

/** The selected block's root element on the canvas. */
const blockRoot = (blockId) => document.querySelector('iframe[title="Page canvas"]')?.contentDocument?.querySelector(`[data-block-id="${blockId}"] .site-block`) || null;

/**
 * Slider + number. Unset shows the value in use (`inherited`) and stores
 * nothing. `preview(el, value)` draws the value on the page while dragging;
 * saving it re-renders the block with the same look.
 */
export function SliderField({ label, value, inherited = 0, min, max, step = 1, unit = 'px', numberMax = max, resettable = true, onCommit, preview, blockId, target }) {
  const shown = value ?? inherited;
  const [draft, setDraft] = useState(shown);
  // Also after each release: a value rounded to what was already saved (a
  // width snaps to grid columns) puts the slider back on it.
  const [releases, setReleases] = useState(0);
  useEffect(() => { setDraft(shown); }, [shown, releases]);
  const slider = useRef(null);
  const commit = useRef(onCommit);
  commit.current = onCommit;
  // The native "change" fires when the slider is let go (React's onChange
  // fires for every pixel).
  useEffect(() => {
    const el = slider.current;
    const done = () => { commit.current(Number(el.value)); setReleases((n) => n + 1); };
    el.addEventListener('change', done);
    return () => el.removeEventListener('change', done);
  }, []);
  const set = value != null;
  return (
    <div>
      <FieldLabel label={label} set={set && resettable} onReset={() => onCommit(undefined)} />
      <div className="flex items-center gap-3">
        <input
          ref={slider}
          type="range"
          min={min}
          max={Math.max(max, shown || 0)}
          step={step}
          value={draft}
          aria-label={label}
          aria-valuetext={`${draft}${unit}${set ? '' : ' (default)'}`}
          onChange={(e) => {
            const v = Number(e.target.value);
            setDraft(v);
            const el = preview && (target ? target() : blockRoot(blockId));
            if (el) preview(el, v);
          }}
          className="flex-1 min-w-0 h-2 accent-[hsl(var(--primary))] cursor-pointer"
        />
        <div className="w-[84px] shrink-0">
          <CommitInput type="number" min={min} max={numberMax} value={value} placeholder={String(inherited)} suffix={unit} className="no-spin !pl-2 !pr-7" ariaLabel={`${label} (${unit})`} onCommit={onCommit} />
        </div>
      </div>
    </div>
  );
}

/** Tiles in a grid, one of which is picked. */
function Tiles({ label, value, options, onChange, cols, children, set, onReset }) {
  return (
    <div>
      <FieldLabel label={label} set={set} onReset={onReset} />
      <div role="radiogroup" aria-label={label} className="mt-1 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {options.map(([v, name]) => {
          const on = value === v;
          return (
            <button
              key={String(v)}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={name}
              onClick={() => onChange(v)}
              className={`group/tile flex flex-col items-center gap-1 rounded-md border px-1 pt-2 pb-1 ${focusRing} ${on ? 'border-primary ring-1 ring-primary' : 'border-border hover:border-border-strong'}`}
            >
              {children(v)}
              <span className={`text-[11px] leading-tight ${on ? 'font-semibold text-primary' : 'text-muted'}`}>{name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ShadowField({ value, onChange }) {
  return (
    <Tiles label="Shadow" cols={4} value={value || ''} options={[['', 'None'], ['soft', 'Soft'], ['medium', 'Medium'], ['strong', 'Strong']]} onChange={(v) => onChange(v || undefined)}>
      {(v) => <span aria-hidden="true" className="my-1 w-8 h-6 rounded bg-white border border-black/10" style={{ boxShadow: BLOCK_SHADOWS[v] }} />}
    </Tiles>
  );
}

/** The site's button styles, drawn in the site's own colours. */
export function ButtonStyleField({ label = 'Button style', value, onChange }) {
  const { tokens } = useContext(SiteLookContext);
  const css = useMemo(() => siteThemeStyle(resolveSiteTokens({ tokens })), [tokens]);
  const look = {
    gold: { background: `hsl(${css['--accent']})`, color: '#fffefa' },
    outline: { border: '1px solid currentColor', color: 'hsl(var(--text-base))' },
    default: { background: `hsl(${css['--primary']})`, color: `hsl(${css['--primary-foreground']})` },
  };
  return (
    <Tiles label={label} cols={3} value={value} options={BUTTON_VARIANTS} onChange={onChange}>
      {(v) => <span aria-hidden="true" className="w-full h-7 inline-flex items-center justify-center rounded text-[11px] font-semibold" style={look[v]}>Button</span>}
    </Tiles>
  );
}

/** Animation presets: each tile plays its movement on hover or focus. */
export function AnimationField({ label, value, options, onChange, kind }) {
  return (
    <Tiles label={label} cols={3} value={value || ''} options={options} onChange={(v) => onChange(v || undefined)}>
      {(v) => (
        <span aria-hidden="true" className="my-1 h-7 w-full flex items-center justify-center overflow-hidden">
          <span className="motion-tile w-8 h-5 rounded bg-primary/70" data-motion={v ? `${kind}-${v}` : kind === 'appear' ? 'appear-up' : undefined} />
        </span>
      )}
    </Tiles>
  );
}

// `remember`: open groups stay open while you move between blocks, so changing
// the same thing on several of them doesn't mean opening the group each time.
const openGroups = new Map();
export function Group({ title, defaultOpen = true, changed = false, remember = false, label, children }) {
  const [open, setOpen] = useState(() => (remember ? openGroups.get(title) : undefined) ?? defaultOpen);
  return (
    <div className="border-t border-border" role="group" aria-label={label || title}>
      <button
        type="button"
        onClick={() => { if (remember) openGroups.set(title, !open); setOpen(!open); }}
        aria-expanded={open}
        className={`w-full flex items-center gap-2 py-3 min-h-[44px] text-[13px] font-semibold text-text-base rounded ${focusRing}`}
      >
        {title}
        {changed && !open && <span className="w-1.5 h-1.5 rounded-full bg-primary" title="Has changes"><span className="sr-only"> (has changes)</span></span>}
        {open ? <ChevronDown className="ml-auto w-4 h-4 text-muted" aria-hidden="true" /> : <ChevronRight className="ml-auto w-4 h-4 text-muted" aria-hidden="true" />}
      </button>
      {open && <div className="pb-4 space-y-4">{children}</div>}
    </div>
  );
}

// ── Contrast check ─────────────────────────────────────────────────────────
// Reads the rendered block on the canvas: its text colour against the first
// solid background behind it (block, section or page). Stays quiet when a
// photo is behind the text — that can't be measured reliably.
let paint = null;
const parseRgb = (c) => {
  const m = String(c || '').match(/^rgba?\(([^)]+)\)/);
  if (!m) {
    // Browsers report oklch() and friends as written: paint one pixel of it.
    if (!c || !/\(/.test(c)) return null;
    paint ||= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    if (!paint) return null;
    paint.clearRect(0, 0, 1, 1);
    paint.fillStyle = c;
    paint.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = paint.getImageData(0, 0, 1, 1).data;
    return { r, g, b, a: a / 255 };
  }
  const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
  return { r, g, b, a };
};
const luminance = ({ r, g, b }) => {
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};
export const contrastRatio = (fg, bg) => {
  const [hi, lo] = [luminance(fg), luminance(bg)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
function measureBlockContrast(blockId, target) {
  const doc = document.querySelector('iframe[title="Page canvas"]')?.contentDocument;
  const block = doc?.querySelector(`[data-block-id="${blockId}"] .site-block`);
  const root = target ? block?.querySelector(target) : block;
  if (!root) return null;
  const win = doc.defaultView;
  // Rich text has its own colour (site/textTone.js).
  const fg = parseRgb(win.getComputedStyle(root.querySelector('.prose') || root).color);
  for (let el = root; el && el.nodeType === 1; el = el.parentElement) {
    const cs = win.getComputedStyle(el);
    if (cs.backgroundImage && cs.backgroundImage !== 'none') return null; // photo / gradient
    const bg = parseRgb(cs.backgroundColor);
    if (bg && bg.a > 0.9) return fg ? contrastRatio(fg, bg) : null;
  }
  return null;
}
export function ContrastCheck({ blockId, deps, target }) {
  const [ratio, setRatio] = useState(null);
  useEffect(() => {
    // After the canvas re-renders with the new style.
    const t = setTimeout(() => setRatio(measureBlockContrast(blockId, target)), 150);
    return () => clearTimeout(t);
  }, [blockId, deps, target]); // eslint-disable-line react-hooks/exhaustive-deps
  if (ratio == null || ratio >= 4.5) return null;
  return (
    <p className="flex items-start gap-1.5 rounded-md bg-warning-light px-2.5 py-2 text-xs text-text-base" role="status">
      <AlertTriangle className="w-3.5 h-3.5 mt-px shrink-0 text-warning" aria-hidden="true" />
      <span>
        Hard to read: the text and background contrast is {ratio.toFixed(1)}:1 (aim for at least 4.5:1).
        Change the text colour or the background{ratio < 1.6 ? ' — the text is nearly invisible' : ''}.
      </span>
    </p>
  );
}

// ── Values in use ──────────────────────────────────────────────────────────
const toHex = (c) => {
  const p = parseRgb(c);
  return p && p.a > 0.02 ? `#${[p.r, p.g, p.b].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}` : null;
};
const px = (v) => Math.round(parseFloat(v)) || 0;
/** What the block looks like on the page now, for fields left at "default". */
function measureBlock(blockId) {
  const root = blockRoot(blockId);
  const win = root?.ownerDocument.defaultView;
  if (!win) return {};
  const cs = win.getComputedStyle(root);
  const text = root.querySelector('.prose') || root;
  const heading = root.querySelector('h2, .rcmi-ph-title, .rcmi-fc-title');
  const title = root.querySelector('h1');
  const button = root.querySelector('.public-slider-button');
  const bcs = button && win.getComputedStyle(button);
  const align = win.getComputedStyle(text).textAlign;
  return {
    background: toHex(cs.backgroundColor),
    color: toHex(win.getComputedStyle(text).color) || undefined,
    align: { start: 'left', end: 'right' }[align] || align,
    paddingTop: px(cs.paddingTop),
    paddingBottom: px(cs.paddingBottom),
    radius: px(cs.borderTopLeftRadius),
    headingSize: heading ? px(win.getComputedStyle(heading).fontSize) : undefined,
    titleSize: title ? px(win.getComputedStyle(title).fontSize) : undefined,
    titleAlign: title ? ({ start: 'left', end: 'right' }[win.getComputedStyle(title).textAlign] || win.getComputedStyle(title).textAlign) : undefined,
    ...(bcs ? {
      buttonBg: toHex(bcs.backgroundColor), buttonColor: toHex(bcs.color) || undefined, buttonRadius: px(bcs.borderTopLeftRadius),
      buttonBorderWidth: toHex(bcs.borderTopColor) ? px(bcs.borderTopWidth) : 0, buttonBorderColor: toHex(bcs.borderTopColor),
    } : {}),
  };
}
export function useBlockLook(blockId, deps) {
  const [look, setLook] = useState(() => measureBlock(blockId));
  useEffect(() => {
    // After the canvas re-renders with the new value.
    const t = setTimeout(() => setLook((cur) => {
      const next = measureBlock(blockId);
      return JSON.stringify(cur) === JSON.stringify(next) ? cur : next;
    }), 120);
    return () => clearTimeout(t);
  }, [blockId, deps]);
  return look;
}
