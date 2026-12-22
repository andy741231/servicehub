/**
 * SectionPicker — "Add section" dialog with ready-made sections.
 *
 * Thumbnails are live: each template is rendered with the real site
 * components (src/site) in the site's theme, scaled down — so the preview is
 * exactly what gets inserted. Each thumbnail is as tall as its content
 * (within limits), so a one-line quote isn't cropped like a tall hero is
 * (UX plan 5.4); full-bleed templates carry a "Full width" badge.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import api from '../../../utils/api';
import { AccessibleModal } from '../../../components/Dialog';
import SiteSections from '../../../site/SiteSections';
import { siteThemeStyle } from '../../../site/siteTheme';
import { SECTION_TEMPLATES, SECTION_CATEGORIES, previewSection, savedToTemplate, templateIsFull } from './sectionTemplates';

const THUMB_W = 260;
const RENDER_W = 1280;
const SCALE = THUMB_W / RENDER_W;
const THUMB_H = 150;      // blank section
const THUMB_MIN_H = 72;
const THUMB_MAX_H = 210;

function Thumbnail({ template, themeStyle }) {
  const innerRef = useRef(null);
  const [h, setH] = useState(THUMB_H);
  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return undefined;
    const fit = () => setH(Math.round(Math.min(THUMB_MAX_H, Math.max(THUMB_MIN_H, el.scrollHeight * SCALE))));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  if (template.blocks.length === 0) {
    return (
      <div className="flex items-center justify-center border-2 border-dashed border-border rounded-md text-subtle" style={{ width: THUMB_W, height: THUMB_H }}>
        <Plus className="w-6 h-6" />
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-md border border-border bg-white" style={{ width: THUMB_W, height: h }} aria-hidden="true" inert="" data-thumb-height={h}>
      <div ref={innerRef} style={{ width: RENDER_W, transform: `scale(${SCALE})`, transformOrigin: 'top left', pointerEvents: 'none' }}>
        <div className="public-site site-editor bg-surface text-text-base" style={themeStyle}>
          <SiteSections pageData={{ sections: [previewSection(template)] }} />
        </div>
      </div>
    </div>
  );
}

export default function SectionPicker({ siteTokens, onAdd, onClose, confirm }) {
  const [category, setCategory] = useState('All');
  const themeStyle = useMemo(() => siteThemeStyle(siteTokens), [siteTokens]);
  // The user's saved sections (section toolbar → Save section).
  const [saved, setSaved] = useState([]);
  const [savedError, setSavedError] = useState('');
  useEffect(() => {
    let alive = true;
    api.get('/web/page-templates', { params: { kind: 'section' } })
      .then(({ data }) => { if (alive) setSaved((data?.templates || []).map(savedToTemplate)); })
      .catch(() => { if (alive) setSavedError('Could not load your saved sections.'); });
    return () => { alive = false; };
  }, []);
  const removeSaved = async (t) => {
    const ok = await confirm({ title: `Delete "${t.name}"?`, message: 'Pages that already use this section keep their copy.', confirmLabel: 'Delete' });
    if (!ok) return;
    try {
      await api.delete(`/web/page-templates/${t.savedId}`);
      setSaved((list) => list.filter((x) => x.savedId !== t.savedId));
    } catch { setSavedError('Could not delete that saved section.'); }
  };
  const all = [...saved, ...SECTION_TEMPLATES];
  const shown = category === 'All' ? all : all.filter((t) => t.category === category);

  return (
    <AccessibleModal onClose={onClose} labelledById="section-picker-title" maxWidth="max-w-5xl" className="max-h-[88vh] flex flex-col">
      <div className="px-6 py-4 border-b border-border flex items-center justify-between gap-4">
        <div>
          <h3 id="section-picker-title" className="text-lg font-semibold text-text-base">Add section</h3>
          <p className="text-sm text-muted">A section is a band of your page. These come with blocks already in them — change, move or delete any of them.</p>
        </div>
        <button onClick={onClose} className="p-2 hover:bg-surface-raised rounded-lg" aria-label="Close" title="Close"><X className="w-5 h-5 text-muted" /></button>
      </div>
      <div className="px-6 pt-3 flex gap-1.5 flex-wrap" role="tablist" aria-label="Section categories">
        {['All', 'Saved', ...SECTION_CATEGORIES].map((c) => (
          <button
            key={c}
            type="button"
            role="tab"
            aria-selected={category === c}
            onClick={() => setCategory(c)}
            className={`px-3 py-1.5 min-h-[32px] rounded-full text-xs font-semibold ${category === c ? 'bg-primary text-primary-foreground' : 'bg-surface-raised text-muted hover:text-text-base'}`}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="p-6 overflow-y-auto flex-1">
        {savedError && <p className="mb-3 text-sm text-danger" role="alert">{savedError}</p>}
        {category === 'Saved' && saved.length === 0 && !savedError && (
          <p className="text-sm text-muted">No saved sections yet. Select a section on the page and choose <strong>Save section</strong> in its toolbar to reuse it on other pages.</p>
        )}
        <ul className="grid gap-5 items-start" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${THUMB_W}px, 1fr))` }}>
          {shown.map((t) => (
            <li key={t.id} className="relative">
              {t.saved && (
                <button
                  type="button"
                  onClick={() => removeSaved(t)}
                  className="absolute right-1 top-1 z-10 w-8 h-8 flex items-center justify-center rounded-md bg-surface/95 text-danger shadow hover:bg-danger-light"
                  aria-label={`Delete saved section ${t.name}`}
                  title="Delete saved section"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onAdd(t)}
                className="group w-full text-left rounded-lg p-2 -m-2 hover:bg-surface-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                aria-label={`Add ${t.name} section`}
              >
                <div className="relative group-hover:ring-2 group-hover:ring-primary rounded-md transition-shadow">
                  <Thumbnail template={t} themeStyle={themeStyle} />
                  {templateIsFull(t) && (
                    <span className="absolute left-1.5 top-1.5 inline-flex items-center h-5 px-1.5 rounded text-[10px] font-bold uppercase tracking-[0.06em] text-white" style={{ background: 'hsl(var(--editor-section))' }}>
                      Full width
                    </span>
                  )}
                </div>
                <div className="mt-2 text-sm font-semibold text-text-base">{t.name}</div>
                <div className="text-xs text-muted">{t.description}</div>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </AccessibleModal>
  );
}
