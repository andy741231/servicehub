import { useState, useEffect } from 'react';
import { Save, Check, AlertCircle, RefreshCw, Plus, Trash2 } from 'lucide-react';
import api from '../../utils/api';
import PageHeader from '../../components/PageHeader';
import ColorPicker from '../../components/ColorPicker';
import { DEFAULT_SITE_TOKENS, siteColorPresets, normalizeHex } from '../../site/siteTheme';
import { clearSiteColorPresets } from './useSiteColorPresets';
import { FontField, SiteStyleSample, useFontSpecimens } from './StyleSamples';

const GOOGLE_FONTS = [
  'Inter', 'Roboto', 'Open Sans', 'Lato', 'Poppins', 'Montserrat',
  'Raleway', 'Playfair Display', 'Merriweather', 'Source Sans 3',
  'Nunito', 'DM Sans', 'Outfit', 'Libre Baskerville',
];

// One source of defaults on the client (site/siteTheme.js), incl. the palette.
export const DEFAULT_TOKENS = DEFAULT_SITE_TOKENS;

function ColorSwatch({ label, value, onChange, presets }) {
  return (
    <div className="flex items-center justify-between py-2.5 border-b border-border-soft last:border-0">
      <div>
        <p className="text-sm font-medium text-text-base">{label}</p>
        <p className="text-xs text-subtle font-mono">{value}</p>
      </div>
      <div className="flex items-center gap-2">
        <ColorPicker
          value={value}
          onChange={onChange}
          label={label}
          allowAlpha={false}
          presets={presets}
        />
        <input
          type="text"
          value={value}
          onChange={e => onChange(e.target.value)}
          className="w-24 px-2 py-1.5 text-xs font-mono border border-border rounded-base focus:outline-none focus:ring-2 focus:ring-primary"
        />
      </div>
    </div>
  );
}

// ── Color palette ──────────────────────────────────────────────────────────
// Extra brand colors offered as presets in every site color picker. Blocks
// and sections store the literal hex they were given, so editing or deleting
// a palette color never changes existing content.
const paletteError = (e) => (!String(e.name || '').trim() ? 'Give this color a name' : !normalizeHex(e.value) ? 'Use a hex color like #1a2b3c' : null);
const nextColorName = (palette) => {
  const used = new Set(palette.map((e) => e.name));
  let n = palette.length + 1;
  while (used.has(`Color ${n}`)) n += 1;
  return `Color ${n}`;
};

function PaletteRow({ entry, index, presets, onChange, onDelete }) {
  const err = paletteError(entry);
  const hex = normalizeHex(entry.value);
  return (
    <div className="py-2.5 border-b border-border-soft last:border-0">
      <div className="flex items-center gap-2">
        <ColorPicker value={hex || '#000000'} onChange={(v) => onChange({ ...entry, value: v })} label={entry.name || `Palette color ${index + 1}`} allowAlpha={false} presets={presets} />
        <input
          type="text"
          value={entry.name}
          onChange={(e) => onChange({ ...entry, name: e.target.value })}
          aria-label={`Name of palette color ${index + 1}`}
          placeholder="Color name"
          className="flex-1 min-w-0 h-11 px-3 text-sm border border-border rounded-base bg-surface focus:outline-none focus:ring-2 focus:ring-primary"
        />
        <input
          type="text"
          value={entry.value}
          onChange={(e) => onChange({ ...entry, value: e.target.value })}
          aria-label={`Hex value of ${entry.name || `palette color ${index + 1}`}`}
          spellCheck={false}
          className="w-28 h-11 px-2 text-xs font-mono border border-border rounded-base bg-surface focus:outline-none focus:ring-2 focus:ring-primary"
        />
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Delete ${entry.name || `palette color ${index + 1}`}`}
          title="Delete (existing content keeps its color)"
          className="w-11 h-11 flex items-center justify-center rounded-base text-muted hover:text-danger hover:bg-danger-light focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
      {err && <p className="mt-1 text-xs text-danger" role="alert">{err}</p>}
    </div>
  );
}

export default function Styles() {
  const [tokens, setTokens] = useState(DEFAULT_TOKENS);
  const [original, setOriginal] = useState(null);
  const [saveStatus, setSaveStatus] = useState('idle'); // idle | saving | saved | error
  const [loading, setLoading] = useState(true);
  useFontSpecimens(GOOGLE_FONTS);

  useEffect(() => {
    // Only the last question's answer counts (React asks twice in development):
    // a late one would undo what was picked since.
    let wanted = true;
    api.get('/web/styles').then(({ data }) => {
      if (!wanted) return;
      const t = data.tokens || DEFAULT_TOKENS;
      // Merge with defaults so any missing keys are filled. Keys this page
      // doesn't edit (e.g. `buttons`) are kept — the old 4-key merge dropped
      // them, so saving the Styles page deleted them from the theme.
      const merged = {
        ...t,
        colors:       { ...DEFAULT_TOKENS.colors,       ...(t.colors || {}) },
        fonts:        { ...DEFAULT_TOKENS.fonts,        ...(t.fonts  || {}) },
        spacing:      { ...DEFAULT_TOKENS.spacing,      ...(t.spacing || {}) },
        borderRadius: { ...DEFAULT_TOKENS.borderRadius, ...(t.borderRadius || {}) },
        layout:       { ...DEFAULT_TOKENS.layout,       ...(t.layout || {}) },
        // Kept as stored (even emptied on purpose); default only when absent.
        palette:      Array.isArray(t.palette) ? t.palette : DEFAULT_TOKENS.palette,
      };
      setTokens(merged);
      setOriginal(merged);
    }).catch(() => {
      if (!wanted) return;
      setTokens(DEFAULT_TOKENS);
      setOriginal(DEFAULT_TOKENS);
    }).finally(() => { if (wanted) setLoading(false); });
    return () => { wanted = false; };
  }, []);

  const setColor = (key, val) => setTokens(t => ({ ...t, colors: { ...t.colors, [key]: val } }));
  const setFont  = (key, val) => setTokens(t => ({ ...t, fonts:  { ...t.fonts,  [key]: val } }));
  const palette = tokens.palette || [];
  const setPalette = (next) => setTokens(t => ({ ...t, palette: next }));
  const paletteInvalid = palette.some(paletteError);
  // Presets for every picker on this page: theme colors + palette, as edited.
  const presets = siteColorPresets(tokens);

  const handleSave = async () => {
    if (paletteInvalid) return;
    setSaveStatus('saving');
    const toSave = { ...tokens, palette: palette.map((e) => ({ name: e.name.trim(), value: normalizeHex(e.value) })) };
    try {
      await api.put('/web/styles', { tokens: toSave });
      setTokens(toSave);
      setOriginal(toSave);
      clearSiteColorPresets(); // other screens pick up the new colors
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus('idle'), 2000);
    } catch {
      setSaveStatus('error');
      setTimeout(() => setSaveStatus('idle'), 3000);
    }
  };

  const handleReset = () => setTokens(original || DEFAULT_TOKENS);

  const isDirty = JSON.stringify(tokens) !== JSON.stringify(original);

  const colorLabels = {
    primary:    'Primary',
    secondary:  'Secondary',
    accent:     'Accent',
    background: 'Background',
    text:       'Body Text',
    muted:      'Muted Text',
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto p-6 lg:p-8">
        <div className="space-y-4 animate-pulse">
          <div className="h-8 bg-surface-tertiary rounded w-32" />
          <div className="h-64 bg-surface-raised rounded-card" />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto p-6 lg:p-8">
      <PageHeader>
        {isDirty && (
          <button onClick={handleReset} className="btn-ghost">
            <RefreshCw className="w-4 h-4" />
            Reset
          </button>
        )}
        <button
          onClick={handleSave}
          disabled={!isDirty || saveStatus === 'saving' || paletteInvalid}
          title={paletteInvalid ? 'Fix the palette colors marked in red first' : undefined}
          className="btn-primary"
        >
            {saveStatus === 'saving' && <AlertCircle className="w-4 h-4 animate-spin" />}
            {saveStatus === 'saved'  && <Check className="w-4 h-4" />}
            {(saveStatus === 'idle' || saveStatus === 'error') && <Save className="w-4 h-4" />}
            {saveStatus === 'saving' ? 'Saving…' : saveStatus === 'saved' ? 'Saved' : 'Save'}
          </button>
      </PageHeader>

      {/* Settings on the left; on the right, a sample of the site drawn with
          them (UX plan 4.5), so every change shows as the real thing. */}
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-6 lg:items-start">
      <div className="space-y-6">
        {/* Colors */}
        <section className="bg-surface border border-border rounded-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border-soft bg-surface-raised">
            <h2 className="text-sm font-semibold text-text-base uppercase tracking-wide">Colors</h2>
          </div>
          <div className="px-5 py-2">
            {Object.entries(colorLabels).map(([key, label]) => (
              <ColorSwatch key={key} label={label} value={tokens.colors[key] || '#2563eb'} onChange={v => setColor(key, v)} presets={presets} />
            ))}
          </div>

        </section>

        {/* Typography */}
        <section className="bg-surface border border-border rounded-card">{/* no overflow-hidden: the font lists open over the next card */}
          <div className="px-5 py-3.5 border-b border-border-soft bg-surface-raised rounded-t-card">
            <h2 className="text-sm font-semibold text-text-base uppercase tracking-wide">Typography</h2>
          </div>
          <div className="px-5 py-4 space-y-4">
            {[
              { key: 'heading', label: 'Heading font', sample: 'Come curious. Leave encouraged.' },
              { key: 'body', label: 'Body font', sample: 'No dress code, no pressure — a seat saved for you.' },
              { key: 'serif', label: 'Serif font', sample: '“We found a family here.”' },
            ].map(({ key, label, sample }) => (
              <FontField
                key={key}
                id={`font-${key}`}
                label={label}
                value={tokens.fonts[key]}
                fonts={GOOGLE_FONTS}
                sampleText={sample}
                onChange={(f) => setFont(key, `${f}, ${key === 'serif' ? 'serif' : 'sans-serif'}`)}
              />
            ))}

          </div>
        </section>

        {/* Color palette */}
        <section className="bg-surface border border-border rounded-card overflow-hidden" aria-labelledby="palette-heading">
          <div className="px-5 py-3.5 border-b border-border-soft bg-surface-raised flex items-center justify-between gap-3">
            <div>
              <h2 id="palette-heading" className="text-sm font-semibold text-text-base uppercase tracking-wide">Color palette</h2>
              <p className="text-xs text-subtle mt-0.5 normal-case tracking-normal">Brand colors offered as presets wherever you pick a color. Blocks keep the color they were given — removing one here never changes existing content.</p>
            </div>
            <button
              type="button"
              onClick={() => setPalette([...palette, { name: nextColorName(palette), value: normalizeHex(palette.at(-1)?.value) || tokens.colors.primary || '#152b45' }])}
              className="btn-secondary shrink-0"
            >
              <Plus className="w-4 h-4" /> Add color
            </button>
          </div>
          <div className="px-5 py-2">
            {palette.length === 0 ? (
              <p className="py-4 text-sm text-muted">No palette colors. Add your brand colors — they’ll appear as presets everywhere you pick a color.</p>
            ) : palette.map((entry, i) => (
              <PaletteRow
                key={i}
                entry={entry}
                index={i}
                presets={presets}
                onChange={(next) => setPalette(palette.map((e, j) => (j === i ? next : e)))}
                onDelete={() => setPalette(palette.filter((_, j) => j !== i))}
              />
            ))}
          </div>
        </section>

        {/* Page layout: what "Standard" means for section widths */}
        <section className="bg-surface border border-border rounded-card overflow-hidden" aria-labelledby="layout-heading">
          <div className="px-5 py-3.5 border-b border-border-soft bg-surface-raised">
            <h2 id="layout-heading" className="text-sm font-semibold text-text-base uppercase tracking-wide">Page layout</h2>
          </div>
          <div className="px-5 py-4 space-y-4">
            <p className="text-xs text-subtle">Sections set to <strong>Standard</strong> width line up at this width. Full sections run edge to edge; Custom sections use their own width.</p>
            {[
              { key: 'standardWidth', label: 'Standard width', min: 720, max: 1600, step: 8, hint: ['720px', '1600px'] },
              { key: 'siteMargin', label: 'Site margin', min: 0, max: 96, step: 4, hint: ['0', '96px'], note: 'Space kept at the left and right of Standard and Custom sections. Shrinks to 16px on phones.' },
            ].map(({ key, label, min, max, step, hint, note }) => (
              <div key={key}>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor={`layout-${key}`} className="text-sm font-medium text-text-base">{label}</label>
                  <span className="text-sm font-mono text-muted">{tokens.layout?.[key]}px</span>
                </div>
                <input
                  id={`layout-${key}`}
                  type="range" min={min} max={max} step={step}
                  value={tokens.layout?.[key] ?? DEFAULT_TOKENS.layout[key]}
                  onChange={(e) => setTokens((t) => ({ ...t, layout: { ...DEFAULT_TOKENS.layout, ...t.layout, [key]: Number(e.target.value) } }))}
                  className="w-full accent-primary"
                />
                <div className="flex justify-between text-xs text-subtle mt-0.5"><span>{hint[0]}</span><span>{hint[1]}</span></div>
                {note && <p className="text-xs text-subtle mt-1">{note}</p>}
              </div>
            ))}
            {/* Preview: the page (grey) with a Standard section (primary) inside it */}
            <div className="rounded-md border border-border-soft bg-surface-raised p-2" aria-hidden="true">
              <div className="h-8 mx-auto rounded-sm bg-primary opacity-70" style={{ width: `${Math.min(100, ((tokens.layout?.standardWidth || 1152) / 1600) * 100)}%` }} />
              <p className="mt-1 text-center text-[11px] text-subtle">Standard width on a 1600px screen</p>
            </div>
          </div>
        </section>

        {/* Spacing */}
        <section className="bg-surface border border-border rounded-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border-soft bg-surface-raised">
            <h2 className="text-sm font-semibold text-text-base uppercase tracking-wide">Spacing</h2>
          </div>
          <div className="px-5 py-4 space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-sm font-medium text-text-base">Base Spacing</label>
                <span className="text-sm font-mono text-muted">{tokens.spacing.base}px</span>
              </div>
              <input
                type="range" min={8} max={32} step={2}
                value={tokens.spacing.base}
                onChange={e => setTokens(t => ({ ...t, spacing: { ...t.spacing, base: Number(e.target.value) } }))}
                className="w-full accent-primary"
              />
              <div className="flex justify-between text-xs text-subtle mt-0.5"><span>8px</span><span>32px</span></div>
            </div>
            {/* No Border Radius control: the site's cards and buttons don't read
                that token (see the UX plan, Phase 4 status), so the slider did
                nothing. The stored value rides along untouched on save. */}
          </div>
        </section>
      </div>
      <aside className="mt-6 lg:mt-0">
        <SiteStyleSample tokens={tokens} />
      </aside>
      </div>
    </div>
  );
}
