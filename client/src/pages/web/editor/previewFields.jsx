/**
 * Settings whose choices are shown as they look on the site: its own button and
 * table colours, the block's own photo, the real hover effect.
 */
import { useContext, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Trash2 } from 'lucide-react';
import ColorPicker from '../../../components/ColorPicker';
import { buildScrimGradient } from '../../../site/parallaxMath';
import { resolveSiteTokens, siteThemeStyle } from '../../../site/siteTheme';
import { CommitInput, Segmented, SiteLookContext, SliderField, Tiles } from './inspectorControls';
import { DARKEN_PLACES, darkenAt, darkeningOf, darkenTo } from './darkening';
import { SAMPLE_PHOTO } from './samplePhotos';

/** The site's colours and fonts, as CSS variables. */
function useSiteTheme() {
  const { tokens } = useContext(SiteLookContext);
  return useMemo(() => siteThemeStyle(resolveSiteTokens({ tokens })), [tokens]);
}
/** (name) → the CSS colour of one of them, e.g. "--accent". */
function useSiteColor() {
  const css = useSiteTheme();
  return (name) => `hsl(${css[name]})`;
}

export function ButtonStyleField({ label = 'Button style', ...choice }) {
  const site = useSiteColor();
  const look = {
    gold: { background: site('--accent'), color: '#fffefa' },
    outline: { border: '1px solid currentColor', color: 'hsl(var(--text-base))' },
    default: { background: site('--primary'), color: site('--primary-foreground') },
  };
  return (
    <Tiles label={label} {...choice}>
      {(v) => <span aria-hidden="true" className="inline-flex h-7 w-full items-center justify-center rounded text-[11px] font-semibold" style={look[v]}>Button</span>}
    </Tiles>
  );
}

// The header row of each theme (rcmiBlocks.css, .public-site .rcmi-table--…).
const TABLE_HEAD = {
  minimal: ['--surface-raised', '--text-base'],
  primary: ['--primary', '--primary-foreground'],
  accent: ['--accent', '--text-inverse'],
  sand: ['--surface-tertiary', '--text-base'],
  dark: ['--text-base', '--surface'],
};
export function TableThemeField({ value, ...choice }) {
  const site = useSiteColor();
  const row = (ink, soft) => <span className="flex items-center gap-1 px-1">{[0, 1, 2].map((i) => <i key={i} className="h-[3px] flex-1 rounded-full" style={{ background: ink, opacity: soft ? 0.32 : 0.9 }} />)}</span>;
  return (
    <Tiles value={value} {...choice}>
      {(v) => (
        <span aria-hidden="true" className="grid h-9 w-full grid-rows-[12px_1fr_1fr] overflow-hidden rounded-[5px] border border-border-strong" style={{ background: site('--surface') }}>
          <span className="grid" style={{ background: site(TABLE_HEAD[v][0]) }}>{row(site(TABLE_HEAD[v][1]))}</span>
          {row(site('--text-base'), true)}
          {row(site('--text-base'), true)}
        </span>
      )}
    </Tiles>
  );
}

const photoLayer = (photo) => `url("${String(photo || SAMPLE_PHOTO).replace(/["\\\n]/g, encodeURIComponent)}") center / cover`;

/** The effect itself, small, on the card's own photo: point at it to see it. */
export function HoverEffectField({ photo, ...choice }) {
  const theme = useSiteTheme();
  return (
    <Tiles {...choice}>
      {(v) => (
        <span aria-hidden="true" className="public-site relative block h-10 w-full overflow-hidden rounded-[5px]" style={theme}>
          <span className="rcmi-fc-grid rcmi-fc-grid--hover !absolute !m-0 left-0 top-0 !block h-[125px] w-[176px] origin-top-left scale-[.32]">
            <figure className={`rcmi-fc rcmi-fc--effect-${v} !m-0 h-full w-full`}>
              <span className="rcmi-fc-img" style={{ background: photoLayer(photo) }} />
              <figcaption>
                <div className="rcmi-fc-cap">
                  <span className="rcmi-fc-title">Title</span>
                  <span className="rcmi-fc-text">A few words</span>
                </div>
              </figcaption>
            </figure>
          </span>
        </span>
      )}
    </Tiles>
  );
}

/**
 * Where and how strongly a photo is darkened, shown on the photo itself.
 * `value` = { stops, type, angle }; the gradient behind it is under "Fine-tune".
 */
export function DarkenField({ label, value, photo, onChange }) {
  const { presets } = useContext(SiteLookContext);
  const [fine, setFine] = useState(false);
  const { place, strength } = darkeningOf(value);
  const stops = value.stops || [];
  const setStop = (i, patch) => onChange({ ...value, stops: stops.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const css = (v) => (v.stops?.length ? buildScrimGradient(v.stops, v.type, v.angle) : 'none');
  return (
    <div className="space-y-3">
      <Tiles label={label} value={place} options={DARKEN_PLACES} onChange={(v) => { if (v !== place) onChange(darkenAt(v, value)); }}>
        {(v) => {
          const shade = css(v === place ? value : darkenAt(v, value));
          return <span aria-hidden="true" className="h-9 w-full rounded-[5px]" style={{ background: `${shade === 'none' ? '' : `${shade}, `}${photoLayer(photo)}` }} />;
        }}
      </Tiles>
      {place !== 'none' && (
        <>
          <SliderField label="How dark" value={strength} min={5} max={95} step={5} unit="%" resettable={false} onCommit={(v) => v && onChange({ ...value, stops: darkenTo(v, value) })} />
          <button type="button" onClick={() => setFine(!fine)} aria-expanded={fine} className="-my-1 flex min-h-8 items-center gap-1 rounded text-xs font-medium text-muted hover:text-text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            {fine ? <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />} Fine-tune
          </button>
          {fine && (
            <div className="space-y-3 rounded-[10px] border border-border p-3">
              <Segmented label="Spreads" value={value.type || 'linear'} options={[['linear', 'In a line'], ['radial', 'From the middle']]} onChange={(type) => onChange({ ...value, type })} />
              {value.type !== 'radial' && <SliderField label="Direction" value={value.angle ?? 180} min={0} max={360} step={5} unit="°" resettable={false} onCommit={(angle) => onChange({ ...value, angle: angle ?? 180 })} />}
              <div className="space-y-1.5" role="group" aria-label="Colors along the way">
                <div className="grid grid-cols-[36px_1fr_1fr_28px] gap-2 text-[11px] text-muted" aria-hidden="true"><span>Color</span><span>Dark</span><span>At</span></div>
                {stops.map((stop, i) => (
                  <div key={i} className="grid grid-cols-[36px_1fr_1fr_28px] items-center gap-2">
                    <ColorPicker className="!flex" value={stop.color || '#000000'} label={`Color ${i + 1}`} allowAlpha={false} presets={presets} onChange={(color) => setStop(i, { color })} />
                    <CommitInput type="number" min={0} max={100} suffix="%" value={stop.opacity ?? 0} ariaLabel={`Color ${i + 1}: how dark`} flat className="no-spin !px-2" onCommit={(v) => setStop(i, { opacity: v ?? 0 })} />
                    <CommitInput type="number" min={0} max={100} suffix="%" value={stop.position ?? 0} ariaLabel={`Color ${i + 1}: where`} flat className="no-spin !px-2" onCommit={(v) => setStop(i, { position: v ?? 0 })} />
                    <button type="button" disabled={stops.length <= 2} onClick={() => onChange({ ...value, stops: stops.filter((_, j) => j !== i) })} aria-label={`Remove color ${i + 1}`} title="Remove" className="flex h-7 w-7 items-center justify-center rounded text-muted hover:bg-danger-light hover:text-danger disabled:opacity-30">
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
              {stops.length < 3 && <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => onChange({ ...value, stops: [...stops, { color: stops[0]?.color || '#000000', opacity: 50, position: 100 }] })}>+ Add a color</button>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
