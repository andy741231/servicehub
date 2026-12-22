/**
 * Block content settings (shown in the editor inspector's Content tab) —
 * settings that can't be edited in place on the canvas:
 * URLs, styles, toggles, and removing/reordering list items. Text, images and
 * link labels are edited directly on the block (see siteEditBridge.jsx).
 *
 */
import { useEffect, useRef, useState } from 'react';
import { LinkInput } from './LinkPicker';
import { ArrowUp, ArrowDown, Trash2, Upload, Loader2, Images, Plus, ChevronDown, ChevronRight } from 'lucide-react';
import api from '../../../utils/api';
import { blockCatalogEntry } from './editorUtils';
import { BLOCK_SETTINGS, BUTTON_VARIANTS } from './blockSettingsData';
import { ButtonStyleField, ChoiceField, Group } from './inspectorControls';
import AssetLibrary from './AssetLibrary';
import ColorPicker from '../../../components/ColorPicker';
import IconPicker from './IconPicker';
import FocalPointPicker from './FocalPointPicker';

export { BLOCK_SETTINGS, BUTTON_VARIANTS };
export const hasBlockSettings = (type) => (BLOCK_SETTINGS[type] || []).length > 0;

/** Raw code (embed block): kept exactly as typed — committed on blur. */
function CodeInput({ value, onCommit, placeholder, label }) {
  const [text, setText] = useState(value || '');
  useEffect(() => { setText(value || ''); }, [value]);
  return (
    <textarea
      className="w-full mt-1 px-2.5 py-2 text-xs font-mono leading-relaxed border border-border rounded-md bg-surface text-text-base focus:outline-none focus:ring-2 focus:ring-primary resize-y"
      rows={8}
      spellCheck={false}
      value={text}
      placeholder={placeholder}
      aria-label={label}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => { if (text !== (value || '')) onCommit(text); }}
    />
  );
}

/** Number field, committed on blur / Enter and clamped. */
function NumberInput({ value, onCommit, min, max, placeholder }) {
  const [text, setText] = useState(value ?? '');
  useEffect(() => { setText(value ?? ''); }, [value]);
  const commit = () => {
    if (String(text) === String(value ?? '')) return;
    if (String(text).trim() === '') return onCommit(undefined);
    let n = Number(text);
    if (!Number.isFinite(n)) { setText(value ?? ''); return undefined; }
    if (min != null) n = Math.max(min, n);
    if (max != null) n = Math.min(max, n);
    return onCommit(n);
  };
  return (
    <input
      className={`${inputCls} mt-1`}
      type="number"
      inputMode="numeric"
      value={text}
      min={min}
      max={max}
      placeholder={placeholder}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
    />
  );
}

const inputCls = 'w-full px-2.5 py-1.5 text-sm border border-border rounded-md bg-surface text-text-base focus:outline-none focus:ring-2 focus:ring-primary';

// Comma-separated list. Keeps its own text while typing (re-joining on every
// keystroke would swallow a trailing ", ") and commits on blur / Enter.
function CsvInput({ value, onCommit }) {
  const joined = value.join(', ');
  const [text, setText] = useState(joined);
  useEffect(() => { setText(joined); }, [joined]);
  const commit = () => onCommit(text.split(',').map((s) => s.trim()).filter(Boolean));
  return (
    <input
      className={`${inputCls} mt-1`}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
    />
  );
}

/**
 * Image setting (e.g. a hero background): preview, upload to the asset
 * library, or paste an address. Uploading used to be impossible here — the
 * only option was typing a URL.
 */
export function ImageField({ label, value, onChange, kind = 'image' }) {
  const isVideo = kind === 'video';
  const isAudio = kind === 'audio';
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [text, setText] = useState(value || '');
  const [showLibrary, setShowLibrary] = useState(false);
  useEffect(() => { setText(value || ''); }, [value]);
  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true); setError('');
    try {
      const form = new FormData();
      form.append('file', file);
      const { data } = await api.post('/web/assets', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      onChange(data.url);
    } catch {
      setError('Upload failed — check the file type and size.');
    } finally { setBusy(false); }
  };
  const commit = () => { if (text.trim() !== (value || '')) onChange(text.trim() || undefined); };
  return (
    <div>
      <div className="text-xs font-medium text-muted mb-1">{label}</div>
      {value && (isAudio
        ? <audio src={value} controls preload="none" className="w-full mb-2" />
        : isVideo
        ? <video src={value} muted playsInline preload="metadata" className="w-full h-28 object-cover rounded-md border border-border mb-2 bg-surface-raised" aria-hidden="true" />
        : <img src={value} alt="" className="w-full h-28 object-cover rounded-md border border-border mb-2" />)}
      <div className="flex gap-2">
        <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[36px] text-sm font-medium rounded-md bg-primary text-primary-foreground hover:bg-primary-hover disabled:opacity-60">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />} {value ? `Change ${isAudio ? 'file' : kind}` : `Upload ${isAudio ? 'audio' : kind}`}
        </button>
        <button type="button" onClick={() => setShowLibrary((v) => !v)} aria-expanded={showLibrary} className={`px-3 py-2 min-h-[36px] text-sm rounded-md border inline-flex items-center gap-1.5 ${showLibrary ? 'border-primary text-primary bg-primary-light' : 'border-border text-muted hover:bg-surface-raised'}`} title={`Choose ${isVideo ? 'a video' : isAudio ? 'an audio file' : 'an image'} you've already uploaded`}><Images className="w-4 h-4" /> Library</button>
        {value && <button type="button" onClick={() => onChange(undefined)} className="px-3 py-2 min-h-[36px] text-sm rounded-md border border-border text-muted hover:bg-surface-raised">Remove</button>}
      </div>
      {showLibrary && <div className="mt-2"><AssetLibrary kind={kind} selected={value} onPick={(url) => { onChange(url); setShowLibrary(false); }} /></div>}
      <input
        className={`${inputCls} mt-2`}
        value={text}
        placeholder={`or paste ${isVideo ? 'a video' : isAudio ? 'an audio file' : 'an image'} address`}
        aria-label={`${label} URL`}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
      />
      {error && <p className="mt-1 text-xs text-danger" role="alert">{error}</p>}
      <input ref={inputRef} type="file" accept={isVideo ? 'video/mp4,video/webm' : isAudio ? 'audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/ogg' : 'image/*'} onChange={upload} className="hidden" aria-hidden="true" tabIndex={-1} />
    </div>
  );
}

/** Hex color setting using the shared picker; one undo step per committed change. */
function SettingsColorField({ label, value, onCommit, presets }) {
  const isHex = /^#[0-9a-f]{6}$/i.test(value || '');
  const [draft, setDraft] = useState(null);
  const draftRef = useRef(null);
  const commitDraft = () => {
    const d = draftRef.current;
    draftRef.current = null;
    setDraft(null);
    if (d && d.toLowerCase() !== (value || '').toLowerCase()) onCommit(d);
  };
  return (
    <div className="mt-1">
      <div className="flex items-center gap-2">
        <ColorPicker
          value={draft || (isHex ? value : '#ffffff')}
          empty={!draft && !isHex}
          label={label}
          allowAlpha={false}
          presets={presets}
          onChange={(v, meta) => {
            if (meta?.preset) {
              draftRef.current = null;
              setDraft(null);
              onCommit(v);
            } else {
              draftRef.current = v;
              setDraft(v);
            }
          }}
          onClose={commitDraft}
        />
        <input
          className={`${inputCls} flex-1`}
          value={value || ''}
          placeholder="Default"
          aria-label={label}
          onChange={(e) => onCommit(e.target.value)}
        />
        {value && <button type="button" className="text-xs text-muted hover:text-text-base" onClick={() => onCommit(undefined)}>Reset</button>}
      </div>
    </div>
  );
}

/** Slider that previews live but commits once on pointer-up / blur. */
function RangeField({ label, value, min = 0, max = 100, step = 1, suffix = '', onCommit }) {
  const actual = value ?? min;
  const [local, setLocal] = useState(actual);
  useEffect(() => { setLocal(actual); }, [actual]);
  const commit = () => { if (Number(local) !== Number(actual)) onCommit(Number(local)); };
  return (
    <div className="mt-1">
      <div className="flex items-center gap-2">
        <input
          type="range"
          className="flex-1 accent-primary"
          min={min}
          max={max}
          step={step}
          value={local}
          aria-label={label}
          onChange={(e) => setLocal(e.target.value)}
          onPointerUp={commit}
          onBlur={commit}
          onKeyUp={(e) => { if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) commit(); }}
        />
        <span className="w-16 text-right text-xs text-muted tabular-nums">{local}{suffix}</span>
      </div>
    </div>
  );
}

const SCRIM_PRESETS = {
  none: [],
  soft: [{ color: '#000000', opacity: 0, position: 0 }, { color: '#000000', opacity: 35, position: 100 }],
  dark: [{ color: '#000000', opacity: 15, position: 0 }, { color: '#000000', opacity: 70, position: 100 }],
  left: [{ color: '#000000', opacity: 70, position: 0 }, { color: '#000000', opacity: 0, position: 100 }],
  full: [{ color: '#000000', opacity: 55, position: 0 }, { color: '#000000', opacity: 55, position: 100 }],
};

function GradientField({ field, content, onUpdateContent, presets }) {
  const stops = Array.isArray(content[field.key]) ? content[field.key] : [];
  const typeKey = field.typeKey || 'scrimType';
  const angleKey = field.angleKey || 'scrimAngle';
  const updateStops = (next) => onUpdateContent({ [field.key]: next });
  const updateStop = (i, patch) => updateStops(stops.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const preset = (name) => {
    const angle = name === 'left' ? 90 : 180;
    onUpdateContent({ [field.key]: SCRIM_PRESETS[name].map((s) => ({ ...s })), [angleKey]: angle, [typeKey]: 'linear' });
  };
  return (
    <div className="mt-1 space-y-2 rounded-md border border-border p-2">
      <div className="flex flex-wrap gap-1">
        {[['none', 'None'], ['soft', 'Soft bottom'], ['dark', 'Dark bottom'], ['left', 'Left fade'], ['full', 'Full dark']].map(([id, label]) => (
          <button key={id} type="button" className="px-2 py-1 text-[11px] rounded border border-border hover:bg-surface-raised" onClick={() => preset(id)}>{label}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-muted">Type
          <select className={`${inputCls} mt-0.5`} value={content[typeKey] || 'linear'} onChange={(e) => onUpdateContent({ [typeKey]: e.target.value })}>
            <option value="linear">Linear</option><option value="radial">Radial</option>
          </select>
        </label>
        <label className="text-xs text-muted">Angle
          <input className={`${inputCls} mt-0.5`} type="number" min="0" max="360" value={content[angleKey] ?? 180} disabled={(content[typeKey] || 'linear') === 'radial'} onChange={(e) => onUpdateContent({ [angleKey]: Number(e.target.value) })} />
        </label>
      </div>
      {stops.map((stop, i) => (
        // Two rows per stop: the colour gets the full width (a 4-column row
        // truncated the hex to "#eadf"), then opacity / position with "%" as
        // an input suffix so the labels don't wrap.
        <div key={i} className="space-y-1.5 border-t border-border-soft pt-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted">Stop {i + 1}</span>
            <button type="button" className="w-8 h-8 flex items-center justify-center rounded hover:bg-danger-light text-danger disabled:opacity-30" disabled={stops.length <= 2} onClick={() => updateStops(stops.filter((_, j) => j !== i))} aria-label={`Remove stop ${i + 1}`} title="Remove stop"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
          <SettingsColorField label={`Stop ${i + 1} colour`} value={stop.color} presets={presets} onCommit={(v) => updateStop(i, { color: v || '#000000' })} />
          <div className="grid grid-cols-2 gap-2">
            {[['opacity', 'Opacity'], ['position', 'Position']].map(([k, l]) => (
              <label key={k} className="text-[11px] text-muted">{l}
                <span className="relative block mt-0.5">
                  <input className={`${inputCls} pr-7`} type="number" min="0" max="100" value={stop[k] ?? 0} onChange={(e) => updateStop(i, { [k]: Number(e.target.value) })} />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-subtle pointer-events-none" aria-hidden="true">%</span>
                </span>
              </label>
            ))}
          </div>
        </div>
      ))}
      {stops.length < 3 && <button type="button" className="text-xs text-primary hover:underline" onClick={() => updateStops([...stops, { color: '#000000', opacity: 50, position: 100 }])}>+ Add stop</button>}
    </div>
  );
}

function ItemFieldControl({ f, item, update, presets, rootContent }) {
  if (f.showWhenItem && !f.showWhenItem(rootContent, item)) return null;
  if (f.type === 'image') return <ImageField key={f.key} label={f.label} value={item[f.key]} onChange={(v) => update(f.key, v)} />;
  if (f.type === 'color') return <div key={f.key} className="mt-1.5"><div className="text-xs text-muted">{f.label}</div><SettingsColorField label={f.label} value={item[f.key]} presets={presets} onCommit={(v) => update(f.key, v)} /></div>;
  if (f.type === 'range') return <div key={f.key} className="mt-1.5"><div className="text-xs text-muted">{f.label}</div><RangeField label={f.label} value={item[f.key] ?? f.min} min={f.min} max={f.max} step={f.step} suffix={f.suffix} onCommit={(v) => update(f.key, v)} /></div>;
  if (f.type === 'focalPoint') {
    return <div key={f.key} className="mt-1.5"><div className="text-xs text-muted">{f.label}</div><FocalPointPicker x={item[f.xKey || 'positionX'] ?? 50} y={item[f.yKey || 'positionY'] ?? 50} imageUrl={item[f.imageKey || 'imageUrl'] || item.image || item.imageUrl} onChange={(p) => update(f.xKey || 'positionX', p.x, { [f.yKey || 'positionY']: p.y })} /></div>;
  }
  if (f.type === 'icon') return <div key={f.key} className="mt-1.5"><div className="text-xs text-muted">{f.label}</div><IconPicker value={item[f.key]} onChange={(v) => update(f.key, v)} label={f.label} /></div>;
  if (f.type === 'select') {
    return (
      <label key={f.key} className="block mt-1.5 text-xs text-muted">{f.label}
        <select className={`${inputCls} mt-0.5`} value={item[f.key] || f.options[0][0]} onChange={(e) => update(f.key, e.target.value)}>
          {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
    );
  }
  if (f.type === 'checkbox') {
    return <label key={f.key} className="flex items-center gap-2 mt-2 text-xs text-muted"><input type="checkbox" checked={item[f.key] === true} onChange={(e) => update(f.key, e.target.checked)} />{f.label}</label>;
  }
  return (
    <label key={f.key} className="block mt-1.5 text-xs text-muted">{f.label}
      {(/link$/i.test(f.key) || (f.key === 'url' && /URL/.test(f.label || '')))
        ? <LinkInput className={`${inputCls} mt-0.5`} value={item[f.key]} placeholder={f.placeholder} onChange={(v) => update(f.key, v)} />
        : <input className={`${inputCls} mt-0.5`} value={item[f.key] || ''} placeholder={f.placeholder} onChange={(e) => update(f.key, e.target.value)} />}
    </label>
  );
}

function ListField({ field, items, onChange, presets, rootContent }) {
  const collapsible = (field.itemFields?.length || 0) > 2;
  const [expanded, setExpanded] = useState(-1); // items open one at a time
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const updateItem = (i, key, value, extra) => {
    onChange(items.map((it, j) => (j === i ? { ...it, [key]: value, ...(extra || {}) } : it)));
  };
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <div className="text-xs font-medium text-muted">{field.label}</div>
        {field.make && (
          <button type="button" className="text-xs text-primary hover:underline" onClick={() => { onChange([...items, field.make()]); setExpanded(items.length); }}>+ Add</button>
        )}
      </div>
      {items.length === 0 && <p className="text-xs text-subtle italic">None yet — use “+ Add” on the block or above.</p>}
      <ul className="space-y-1.5">
        {items.map((item, i) => {
          const open = !collapsible || expanded === i;
          return (
            <li key={i} className="border border-border rounded-md p-2">
              <div className="flex items-center gap-1">
                {collapsible && (
                  <button type="button" onClick={() => setExpanded(open ? -1 : i)} className="w-7 h-8 flex items-center justify-center rounded hover:bg-surface-raised" aria-label={open ? 'Collapse item' : 'Expand item'}>
                    {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  </button>
                )}
                <span className="flex-1 text-sm text-text-base truncate" title={field.summary(item, i)}>{field.summary(item, i) || `Item ${i + 1}`}</span>
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="w-8 h-8 flex items-center justify-center rounded hover:bg-surface-raised disabled:opacity-30" aria-label="Move up" title="Move up"><ArrowUp className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === items.length - 1} className="w-8 h-8 flex items-center justify-center rounded hover:bg-surface-raised disabled:opacity-30" aria-label="Move down" title="Move down"><ArrowDown className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} className="w-8 h-8 flex items-center justify-center rounded hover:bg-danger-light text-danger" aria-label="Remove item" title="Remove item"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
              {open && field.itemFields?.map((f) => (
                <ItemFieldControl key={f.key} f={f} item={item} presets={presets} rootContent={rootContent} update={(key, value, extra) => updateItem(i, key, value, extra)} />
              ))}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Pick a form from the Hub's Forms app (GET /api/forms). Stores its id (the
 * stable key; slugs live inside each form) and title for display.
 */
function HubFormField({ label, value, onPick }) {
  const [forms, setForms] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    api.get('/forms')
      .then(({ data }) => { if (alive) setForms((data?.forms || data || []).map((f) => ({ id: f.id, title: f.title || 'Untitled form' }))); })
      .catch(() => { if (alive) { setForms([]); setError('Could not load forms.'); } });
    return () => { alive = false; };
  }, []);
  const missing = value && forms && !forms.some((f) => f.id === value);
  return (
    <div>
      <label className="block text-xs font-medium text-muted">{label}
        <select
          className={`${inputCls} mt-1`}
          value={value || ''}
          disabled={!forms}
          onChange={(e) => { const f = forms.find((x) => x.id === e.target.value); onPick(f ? { formId: f.id, formTitle: f.title } : { formId: undefined, formTitle: undefined }); }}
        >
          <option value="">{forms ? 'No form' : 'Loading forms…'}</option>
          {(forms || []).map((f) => <option key={f.id} value={f.id}>{f.title}</option>)}
        </select>
      </label>
      {missing && <p className="mt-1 text-xs text-danger" role="alert">The chosen form was deleted — pick another.</p>}
      {error && <p className="mt-1 text-xs text-danger" role="alert">{error}</p>}
      <p className="mt-1 text-xs text-subtle">
        Submissions go to Forms → Submissions. <a href="/hub-admin/forms" target="_blank" rel="noreferrer" className="text-primary hover:underline">Create or edit forms</a>
      </p>
    </div>
  );
}

/** Human-readable block type name, e.g. "split-banner" → "Split banner". */
export const blockTypeLabel = (type) => {
  // Same name as the block picker (e.g. split-banner → "Service times");
  // the hover label, inspector and layers used to say "Split banner".
  const named = blockCatalogEntry(type)?.name;
  if (named) return named;
  const t = String(type || 'block').replace(/-/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

// Blocks without words of their own on the page.
const NO_PAGE_TEXT = new Set(['image', 'map', 'embed', 'embed-url', 'audio', 'form', 'social', 'search']);

/**
 * One tab's settings for a block. `middle` (Design tab) goes between the
 * loose fields and the collapsible groups; `groups` follows those.
 */
export function BlockSettingsFields({ block, tab = 'content', onUpdateContent, presets, middle = null, groups = null }) {
  const c = block.content || {};
  const fields = (BLOCK_SETTINGS[block.type] || []).filter((f) => (f.tab || 'content') === tab && !(f.showWhen && !f.showWhen(c)));
  const set = (key, value) => onUpdateContent({ [key]: value });

  const renderField = (f) => {
        if (f.options === BUTTON_VARIANTS) return <ButtonStyleField key={f.key} label={f.label} value={c[f.key] || f.default || 'gold'} onChange={(v) => set(f.key, v)} />;
        if (f.type === 'color') return <div key={f.key}><div className="text-xs font-medium text-muted">{f.label}</div><SettingsColorField label={f.label} value={c[f.key]} presets={presets} onCommit={(v) => set(f.key, v)} /></div>;
        if (f.type === 'range') return <div key={f.key}><div className="text-xs font-medium text-muted">{f.label}</div><RangeField label={f.label} value={c[f.key] ?? f.default ?? f.min} min={f.min} max={f.max} step={f.step} suffix={f.suffix} onCommit={(v) => set(f.key, v)} /></div>;
        if (f.type === 'focalPoint') {
          return <div key={f.key}><div className="text-xs font-medium text-muted">{f.label}</div><FocalPointPicker x={c[f.xKey || 'positionX'] ?? 50} y={c[f.yKey || 'positionY'] ?? 50} imageUrl={c[f.imageKey || 'imageUrl']} onChange={(p) => onUpdateContent({ [f.xKey || 'positionX']: p.x, [f.yKey || 'positionY']: p.y })} /></div>;
        }
        if (f.type === 'icon') return <div key={f.key}><div className="text-xs font-medium text-muted">{f.label}</div><IconPicker value={c[f.key]} onChange={(v) => set(f.key, v)} label={f.label} /></div>;
        if (f.type === 'gradient') return <div key={f.key}><div className="text-xs font-medium text-muted">{f.label}</div><GradientField field={f} content={c} onUpdateContent={onUpdateContent} presets={presets} /></div>;
        if (f.type === 'image') return <ImageField key={f.key} label={f.label} value={c[f.key]} onChange={(v) => set(f.key, v)} />;
        if (f.type === 'media') return <ImageField key={f.key} kind={f.kind} label={f.label} value={c[f.key]} onChange={(v) => set(f.key, v)} />;
        if (f.type === 'code') {
          return (
            <label key={f.key} className="block text-xs font-medium text-muted">{f.label}
              <CodeInput value={c[f.key]} placeholder={f.placeholder} label={f.label} onCommit={(v) => set(f.key, v)} />
            </label>
          );
        }
        if (f.type === 'number') {
          return (
            <label key={f.key} className="block text-xs font-medium text-muted">{f.label}
              <NumberInput value={c[f.key] ?? f.default} min={f.min} max={f.max} onCommit={(v) => set(f.key, v)} />
            </label>
          );
        }
        if (f.type === 'list') return <ListField key={f.key} field={f} items={c[f.key] || []} onChange={(v) => set(f.key, v)} presets={presets} rootContent={c} />;
        if (f.type === 'checkbox') {
          return (
            <label key={f.key} className="flex items-center gap-2 text-sm text-text-base">
              <input type="checkbox" checked={(c[f.key] ?? f.default) === true} onChange={(e) => set(f.key, e.target.checked)} />
              {f.label}
            </label>
          );
        }
        if (f.type === 'hubForm') return <HubFormField key={f.key} label={f.label} value={c.formId} onPick={(v) => onUpdateContent(v)} />;
        if (f.type === 'select') {
          return (
            <ChoiceField key={f.key} label={f.label} value={String(c[f.key] || f.default || f.options[0][0])} options={f.options} onChange={(v) => set(f.key, v)} />
          );
        }
        if (f.type === 'csv') {
          return (
            <label key={f.key} className="block text-xs font-medium text-muted">{f.label}
              <CsvInput value={c[f.key] || []} onCommit={(v) => set(f.key, v)} />
            </label>
          );
        }
        // Link fields list the site's pages (Squarespace comparison P1-4).
        if (/link$/i.test(f.key)) {
          return (
            <label key={f.key} className="block text-xs font-medium text-muted">{f.label}
              <LinkInput className={`${inputCls} mt-1`} value={c[f.key]} placeholder={f.placeholder} onChange={(v) => set(f.key, v)} />
            </label>
          );
        }
        return (
          <label key={f.key} className="block text-xs font-medium text-muted">{f.label}
            <input className={`${inputCls} mt-1`} value={c[f.key] || ''} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} />
          </label>
        );
  };

  // Long settings lists (e.g. Parallax hero) declare `group` on their fields:
  // ungrouped fields come first, then one collapsible group per name, in
  // declaration order — the first open, the rest closed.
  const ungrouped = fields.filter((f) => !f.group);
  const groupNames = [...new Set(fields.filter((f) => f.group).map((f) => f.group))];
  if (!fields.length && !middle?.length && !groups) return null;
  return (
    <div className="space-y-4">
      {tab === 'content' && !NO_PAGE_TEXT.has(block.type) && <p className="text-xs text-subtle">Click the block's text on the page to edit it.</p>}
      {ungrouped.map(renderField)}
      {middle}
      {(groupNames.length > 0 || groups) && (
        <div>
          {groupNames.map((name, i) => (
            <Group key={`${block.id}-${name}`} remember title={name} defaultOpen={i === 0 && ungrouped.length === 0 && !middle?.length}>
              {fields.filter((f) => f.group === name).map(renderField)}
            </Group>
          ))}
          {groups}
        </div>
      )}
    </div>
  );
}
