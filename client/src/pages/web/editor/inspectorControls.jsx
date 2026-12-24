/**
 * Controls shared by the settings panel's tabs.
 *
 * Fields commit once — on blur, Enter, or when a slider is released — so a
 * value typed as "120" or dragged through fifty steps is one undo step (and
 * one autosave). Sliders show the change on the page while you drag.
 */
import { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, AlignLeft, AlignCenter, AlignRight, AlertTriangle, MoveHorizontal, RotateCcw } from 'lucide-react';
import ColorPicker from '../../../components/ColorPicker';
import Drawing from '../Drawing';
import { GROUP_ICONS, ICONS, PICTURES } from './settingArt';
import { BLOCK_SHADOWS } from '../../../site/buttonStyle';
import { groundOf } from '../../../site/SiteSections';
import './settings.css';

export const inputCls = 'w-full h-9 px-2.5 text-sm font-normal border border-border rounded-md bg-surface text-text-base focus:outline-none focus:ring-2 focus:ring-primary';
export const labelCls = 'block text-xs font-medium text-muted';
/** In a sentence: "… set in Styles." */
export const StylesLink = () => <a className="text-primary hover:underline" href="/hub-admin/web/styles" target="_blank" rel="noreferrer">Styles</a>;
/** "'DM Sans', sans-serif" → "DM Sans" */
export const fontName = (font) => String(font || '').split(',')[0].trim().replace(/^["']|["']$/g, '');
const focusRing = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary';

/** Text/number input that commits on blur or Enter. Empty → undefined. `flat`: no space above it. */
export function CommitInput({ value, onCommit, type = 'text', placeholder, min, max, ariaLabel, suffix, flat = false, className = '' }) {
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
      className={`${inputCls} ${flat ? '' : 'mt-1'} ${suffix ? 'pr-8' : ''} ${className}`}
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
      <span className={`absolute right-2.5 ${flat ? 'top-1/2' : 'top-[calc(50%+2px)]'} -translate-y-1/2 text-xs text-subtle pointer-events-none`} aria-hidden="true">{suffix}</span>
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
 * there is none), in grey. `behind` = what you see then, when there is none:
 * the swatch is always a plain colour. `mark`: something drawn on the swatch.
 */
export function ColorField({ label, value, onCommit, inherited, behind, placeholder, mark }) {
  const { presets } = useContext(SiteLookContext);
  const isHex = isHexColor(value);
  const [draft, setDraft] = useState(null);
  const draftRef = useRef(null);
  const clearDraft = () => { draftRef.current = null; setDraft(null); };
  return (
    <div className="relative flex items-center gap-2.5">
      {mark && !draft && <span aria-hidden="true" className="pointer-events-none absolute left-0.5 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center overflow-hidden rounded-[calc(var(--radius-base-value)-2px)]">{mark}</span>}
      <ColorPicker
        className="!flex shrink-0"
        value={draft || (isHex ? value : '#ffffff')}
        empty={!draft && !isHex}
        fallback={inherited || behind || '#ffffff'}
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
      <span className="flex min-w-0 flex-1 items-center gap-0.5 text-[13px] leading-tight text-text-base">
        {label}
        {value && (
          <button type="button" onClick={() => onCommit(undefined)} aria-label={`Clear ${label}`} title="Back to the default" className={`-my-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-raised hover:text-text-base ${focusRing}`}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </span>
      <CommitInput value={value} onCommit={onCommit} placeholder={placeholder || inherited || (inherited === null ? 'None' : 'Default')} ariaLabel={label} flat className="!w-[84px] shrink-0 !px-2 text-[13px] tabular-nums" />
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

/**
 * One choice out of a few, as a row of buttons. options: [value, label, Icon?]
 *  fit    each as wide as its text needs, for rows mixing "S" and "Custom"
 *  named  the icons have their names under them (left / center / right don't
 *         need one)
 */
export function Segmented({ label, value, options, onChange, set, onReset, hideLabel = false, fit = false, named = false }) {
  return (
    <div>
      {!hideLabel && <FieldLabel label={label} set={set} onReset={onReset} />}
      <div className="mt-1 flex gap-0.5 rounded-[10px] bg-[hsl(var(--text-muted)/0.1)] p-0.5" role="radiogroup" aria-label={label}>
        {options.map(([v, l, Icon]) => (
          <button
            key={String(v)}
            type="button"
            role="radio"
            aria-checked={value === v}
            aria-label={Icon && !named ? l : undefined}
            title={Icon && !named ? l : undefined}
            onClick={() => onChange(v)}
            className={`${fit ? 'flex-auto px-2' : 'min-w-0 flex-1 px-0.5'} ${named ? 'flex-col gap-1 pb-1.5 pt-2 text-[11px] leading-[14px]' : 'min-h-[32px] py-1.5 text-xs'} inline-flex items-center justify-center rounded-[8px] font-medium transition-colors ${focusRing} ${value === v ? 'bg-surface text-primary font-semibold shadow-sm ring-1 ring-primary/40' : 'text-muted hover:text-text-base'}`}
          >
            {Icon && <Icon className={named ? 'h-[18px] w-[18px]' : 'h-4 w-4'} aria-hidden="true" />}
            {(!Icon || named) && l}
          </button>
        ))}
      </div>
    </div>
  );
}

/** On or off: a checkbox, drawn as a switch. */
export function Switch({ label, checked, onChange, disabled = false }) {
  return (
    <label className="flex min-h-[28px] cursor-pointer items-center justify-between gap-3 text-[13px] leading-tight text-text-base">
      {label}
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className={`relative h-5 w-9 shrink-0 cursor-pointer disabled:cursor-not-allowed appearance-none rounded-full bg-[hsl(var(--text-subtle)/0.75)] transition-colors before:absolute before:left-0.5 before:top-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:shadow-sm before:transition-transform before:content-[''] checked:bg-primary checked:before:translate-x-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface`}
      />
    </label>
  );
}

const ALIGN_ICONS = { left: AlignLeft, center: AlignCenter, right: AlignRight, full: MoveHorizontal };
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

/**
 * A choice, shown the way its options ask for (settingArt.jsx): drawings, icons
 * with a name, or words — buttons for a few short ones, else a menu. Left /
 * center / right (/ full width) are always the known icons.
 */
export function ChoiceField({ label, value, options, onChange }) {
  const id = useId();
  const labels = options.map(([, l]) => String(l));
  if (options.length > 2 && options.every(([v]) => ALIGN_ICONS[v])) {
    return <Segmented label={label} value={value} options={options.map(([v, name]) => [v, name, ALIGN_ICONS[v]])} onChange={onChange} />;
  }
  if (options.every(([, , art]) => PICTURES[art])) {
    return <Tiles label={label} value={value} options={options} onChange={onChange}>{(v, art) => <Drawing small layers={PICTURES[art]} className="h-8 w-12 max-w-full" />}</Tiles>;
  }
  if (options.every(([, , art]) => ICONS[art])) {
    return <Segmented named label={label} value={value} options={options.map(([v, l, art]) => [v, l, ICONS[art]])} onChange={onChange} />;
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

/** The selected block's root element on the canvas. (The header's is there twice, for computers and for phones: the one that shows.) */
export const blockRoot = (blockId) => {
  const all = [...(document.querySelector('iframe[title="Page canvas"]')?.contentDocument?.querySelectorAll(`[data-block-id="${blockId}"] .site-block`) || [])];
  return all.find((el) => el.getClientRects().length) || all[0] || null;
};

/**
 * Slider + number. Unset shows the value in use (`inherited`) and stores
 * nothing. `preview(el, value)` draws the value on the page while dragging;
 * saving it re-renders the block with the same look. `ends`: what the two ends
 * mean, where the number alone doesn't say it.
 */
export function SliderField({ label, value, inherited = 0, min, max, step = 1, unit = 'px', numberMax = max, resettable = true, ends, onCommit, preview, blockId, target }) {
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
  // A value set some other way can be further out than the slider goes.
  const least = set && value < min ? value : min;
  const most = Math.max(max, shown || 0);
  const at = (v) => `${((v - least) / ((most - least) || 1)) * 100}%`;
  const zero = Math.max(least, 0); // one that goes both ways is filled from its middle
  return (
    <div>
      <FieldLabel label={label} set={set && resettable} onReset={() => onCommit(undefined)} />
      <div className="flex items-center gap-3">
        <input
          ref={slider}
          type="range"
          min={least}
          max={most}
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
          className="web-editor-range min-w-0 flex-1"
          style={{ '--from': at(Math.min(zero, draft)), '--to': at(Math.max(zero, draft)) }}
        />
        <div className="w-[76px] shrink-0">
          <CommitInput type="number" min={min} max={numberMax} value={value} placeholder={String(inherited)} suffix={unit} className="no-spin !pl-2 !pr-7" ariaLabel={unit ? `${label} (${unit})` : label} onCommit={onCommit} />
        </div>
      </div>
      {ends && <div className="flex justify-between pr-[88px] text-[11px] text-subtle" aria-hidden="true"><span>{ends[0]}</span><span>{ends[1]}</span></div>}
    </div>
  );
}

/**
 * One choice as tiles: a picture — `children(value, art)` — over its name.
 * Up to five in a row, else in rows of three or four. options: [value, name,
 * art?, what it does?]
 */
export function Tiles({ label, value, options, onChange, set, onReset, cols = options.length < 6 ? options.length : options.length === 6 ? 3 : 4, children }) {
  return (
    <div>
      <FieldLabel label={label} set={set} onReset={onReset} />
      <div role="radiogroup" aria-label={label} className="mt-1 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {options.map(([v, name, art, hint]) => {
          const on = value === v;
          return (
            <button
              key={String(v)}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={name}
              title={hint}
              onClick={() => onChange(v)}
              className={`group/tile flex min-w-0 flex-col items-center gap-1 overflow-hidden rounded-[10px] border px-1 pb-1.5 pt-2 ${focusRing} ${on ? 'border-primary bg-primary-light ring-1 ring-primary' : 'border-border hover:border-border-strong'}`}
            >
              {children(v, art)}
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

/** What few people need, under the setting it belongs to (`of`). */
export function FineTune({ of, hint, children }) {
  const [open, setOpen] = useState(false);
  const Arrow = open ? ChevronDown : ChevronRight;
  return (
    <div className="-mt-2 space-y-1">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`Fine-tune: ${of}`} className={`flex min-h-8 items-center gap-1 rounded text-xs font-medium text-muted hover:text-text-base ${focusRing}`}>
        <Arrow className="h-3.5 w-3.5" aria-hidden="true" /> Fine-tune
      </button>
      {open && (
        <div className="space-y-3 rounded-[10px] border border-border p-3">
          {hint && <p className="text-[11.5px] leading-snug text-subtle">{hint}</p>}
          {children}
        </div>
      )}
    </div>
  );
}

// `remember`: open groups stay open while you move between blocks, so changing
// the same thing on several of them doesn't mean opening the group each time.
const openGroups = new Map();
export function Group({ title, defaultOpen = true, changed = false, remember = false, label, children }) {
  const [open, setOpen] = useState(() => (remember ? openGroups.get(title) : undefined) ?? defaultOpen);
  const Icon = GROUP_ICONS[title];
  return (
    <div className="border-t border-border" role="group" aria-label={label || title}>
      <button
        type="button"
        onClick={() => { if (remember) openGroups.set(title, !open); setOpen(!open); }}
        aria-expanded={open}
        className={`flex min-h-[44px] w-full items-center gap-2 rounded py-3 text-left text-[13px] font-semibold text-text-base ${focusRing}`}
      >
        {Icon && <Icon className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />}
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
/** What lies behind an element: the box around it; behind a section, its ground where it has one. */
const boxBehind = (el) => {
  const ground = groundOf(el);
  return ground === el ? el.parentElement : ground;
};
function measureBlockContrast(blockId, target) {
  const block = blockRoot(blockId);
  const root = target ? block?.querySelector(target) : block;
  if (!root) return null;
  const win = root.ownerDocument.defaultView;
  // Rich text has its own colour (site/textTone.js).
  const fg = parseRgb(win.getComputedStyle(root.querySelector('.prose') || root).color);
  for (let el = root; el; el = boxBehind(el)) {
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
  return <ContrastNote ratio={ratio} />;
}

/** Says so when text is hard to read on its background. `ratio`: the contrast between the two, or null. */
export function ContrastNote({ ratio }) {
  if (ratio == null || ratio >= 4.5) return null;
  return (
    <p className="flex items-start gap-1.5 rounded-md bg-warning-light px-2.5 py-2 text-xs text-text-base" role="status">
      <AlertTriangle className="w-3.5 h-3.5 mt-px shrink-0 text-warning" aria-hidden="true" />
      <span>
        Hard to read: the text and background contrast is {(Math.floor(ratio * 10) / 10).toFixed(1)}:1 (aim for at least 4.5:1).
        Change the text color or the background{ratio < 1.6 ? ' — the text is nearly invisible' : ''}.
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
/** The first plain colour behind an element, itself left out. */
const colorBehind = (el) => {
  for (let up = boxBehind(el); up; up = boxBehind(up)) {
    const hex = toHex(el.ownerDocument.defaultView.getComputedStyle(up).backgroundColor);
    if (hex) return hex;
  }
  return '#ffffff';
};
/** { background, behind } of an element on the canvas (a section, a block). */
const measureBackground = (el) => ({
  background: toHex(el.ownerDocument.defaultView.getComputedStyle(el).backgroundColor),
  behind: colorBehind(el),
});
/** What the block looks like on the page now, for fields left at "default". */
/** Is there something at the block's corner, so that rounding it shows? */
function paintsCorner(root, win) {
  const at = root.getBoundingClientRect();
  return [root, ...root.querySelectorAll('*')].some((el) => {
    const box = el.getBoundingClientRect();
    if (!box.width || box.left > at.left + 2 || box.top > at.top + 2 || el.closest('.site-editor-chrome')) return false;
    const cs = win.getComputedStyle(el);
    return /^(img|video|iframe)$/i.test(el.tagName) || !!toHex(cs.backgroundColor) || cs.backgroundImage !== 'none' || cs.boxShadow !== 'none' || (px(cs.borderTopWidth) > 0 && !!toHex(cs.borderTopColor));
  });
}
function measureBlock(blockId) {
  const root = blockRoot(blockId);
  const win = root?.ownerDocument.defaultView;
  if (!win) return {};
  const cs = win.getComputedStyle(root);

  // What "Heading size" and "Text size" change (index.css, .bh-size and .bt-size).
  const heading = ['h2, .site-heading, .rcmi-ph-title, .rcmi-fc-title', '.prose h1', '.prose h3', '.prose h4'].map((s) => root.querySelector(s)).find(Boolean);
  const words = root.querySelector('.site-text, .prose :is(p, li, blockquote)');
  const title = root.querySelector('h1');
  const button = root.querySelector('.public-slider-button');
  const bcs = button && win.getComputedStyle(button);
  // What "Text color" and "Text alignment" are now: those of the first words.
  const text = root.querySelector('.prose') || title || heading || words || root;
  const align = win.getComputedStyle(text).textAlign;
  return {
    ...measureBackground(root),
    borderColor: px(cs.borderTopWidth) ? toHex(cs.borderTopColor) || undefined : undefined,
    color: toHex(win.getComputedStyle(text).color) || undefined,
    align: { start: 'left', end: 'right' }[align] || align,
    paddingTop: px(cs.paddingTop),
    paddingBottom: px(cs.paddingBottom),
    radius: px(cs.borderTopLeftRadius),
    rounds: paintsCorner(root, win),
    headingSize: heading ? px(win.getComputedStyle(heading).fontSize) : undefined,
    headingFont: heading ? fontName(win.getComputedStyle(heading).fontFamily) : undefined,
    headingWeight: heading ? win.getComputedStyle(heading).fontWeight : undefined,
    textSize: words ? px(win.getComputedStyle(words).fontSize) : undefined,
    titleSize: title ? px(win.getComputedStyle(title).fontSize) : undefined,
    titleWeight: title ? win.getComputedStyle(title).fontWeight : undefined,
    titleAlign: title ? ({ start: 'left', end: 'right' }[win.getComputedStyle(title).textAlign] || win.getComputedStyle(title).textAlign) : undefined,
    ...(bcs ? {
      buttonBg: toHex(bcs.backgroundColor), buttonColor: toHex(bcs.color) || undefined, buttonRadius: px(bcs.borderTopLeftRadius),
      buttonBorderWidth: toHex(bcs.borderTopColor) ? px(bcs.borderTopWidth) : 0, buttonBorderColor: toHex(bcs.borderTopColor),
    } : {}),
  };
}
/** `measure()` now, and again once the canvas has drawn a change (`deps`). */
function useMeasured(measure, deps) {
  const [value, setValue] = useState(measure);
  const latest = useRef(measure);
  latest.current = measure;
  useEffect(() => {
    const t = setTimeout(() => setValue((cur) => {
      const next = latest.current();
      return JSON.stringify(cur) === JSON.stringify(next) ? cur : next;
    }), 120);
    return () => clearTimeout(t);
  }, [deps]);
  return value;
}
export const useBlockLook = (blockId, deps) => useMeasured(() => measureBlock(blockId), `${blockId}|${deps}`);
/** `getEl()` → the section on the canvas. */
export const useSectionLook = (getEl, deps) => useMeasured(() => { const el = getEl(); return el ? measureBackground(el) : {}; }, deps);
/**
 * The colour one of a block's own settings has while it is left at "default".
 * `look` (blockSettingsData) = [the CSS the block draws it with, where in the
 * block]: the browser works it out there, theme and all.
 */
export const useLookColor = (blockId, look, deps) => useMeasured(() => {
  const root = look && blockRoot(blockId);
  const host = root && ((look[1] && root.querySelector(look[1])) || root);
  if (!host) return undefined;
  const probe = host.ownerDocument.createElement('i');
  probe.style.cssText = `display:none;color:${look[0]}`;
  host.appendChild(probe);
  const hex = toHex(host.ownerDocument.defaultView.getComputedStyle(probe).color);
  probe.remove();
  return hex || undefined;
}, `${blockId}|${deps}`);
/** The font one of its texts has (`where`: which one). */
export const useLookFont = (blockId, where, deps) => useMeasured(() => {
  const el = blockRoot(blockId)?.querySelector(where);
  return el ? fontName(el.ownerDocument.defaultView.getComputedStyle(el).fontFamily) : undefined;
}, `${blockId}|${deps}`);
