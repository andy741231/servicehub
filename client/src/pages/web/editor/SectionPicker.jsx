/**
 * SectionPicker — "Add a section": the list of ready-made sections.
 *
 * All of them under each other as live pictures (SectionPicture: the site's
 * own components, colours and fonts), three across, grouped by what they're
 * for: Hero first, then stories, cards, photos, visiting, and the sections
 * people saved themselves. The rail on the left jumps to a group and shows
 * which one is in view. Blank adds an empty section right away.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { X, Trash2 } from 'lucide-react';
import api from '../../../utils/api';
import { AccessibleModal } from '../../../components/Dialog';
import { siteThemeStyle } from '../../../site/siteTheme';
import { BLANK_SECTION, SECTION_GROUPS, SECTION_TEMPLATES, savedToTemplate } from './sectionTemplates';
import { SectionGlyph } from './blockGlyphs';
import SectionPicture, { PICTURE_BUTTON } from './SectionPicture';
import { arrowKeys } from './pictureKeys';

const indigo = (alpha = 1) => `hsl(var(--editor-section) / ${alpha})`;
const ring = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--editor-section))]';

function Card({ template, themeStyle, onAdd, onDelete }) {
  return (
    <li className="group/card relative min-w-0">
      <div className="overflow-hidden rounded-xl border border-border transition-shadow group-hover/card:border-[hsl(var(--editor-section))] group-hover/card:shadow-[0_0_0_1px_hsl(var(--editor-section))]">
        <SectionPicture template={template} themeStyle={themeStyle} />
      </div>
      <div className="mt-2 truncate px-1 text-center text-sm font-semibold leading-5 text-text-base">{template.name}</div>
      <button type="button" data-pick="" onClick={() => onAdd(template)} className={`${PICTURE_BUTTON} rounded-xl`} aria-label={`Add ${template.name} section`} title={template.description} />
      {onDelete && (
        <button
          type="button"
          onClick={() => onDelete(template)}
          className={`absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-md border border-border bg-surface text-danger shadow-sm hover:bg-danger-light ${ring}`}
          aria-label={`Delete saved section ${template.name}`}
          title="Delete saved section"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      )}
    </li>
  );
}

export default function SectionPicker({ siteTokens, onAdd, onClose, confirm }) {
  const themeStyle = useMemo(() => siteThemeStyle(siteTokens), [siteTokens]);
  // The user's saved sections (a section's menu → Save section for reuse).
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

  const groups = [
    ...SECTION_GROUPS.map((g) => ({ ...g, list: SECTION_TEMPLATES.filter((t) => t.group === g.id) })),
    { id: 'saved', name: 'Saved', list: saved },
  ];

  // The group in view. After a jump it is the one jumped to, until the list is
  // scrolled by hand: the last groups can't reach the top.
  const listRef = useRef(null);
  const [current, setCurrent] = useState(SECTION_GROUPS[0].id);
  const jumpedRef = useRef(false);
  const groupEl = (id) => listRef.current?.querySelector(`[data-group="${id}"]`);
  const onScroll = () => {
    if (jumpedRef.current) return;
    const top = listRef.current.scrollTop + 80;
    const inView = groups.filter((g) => (groupEl(g.id)?.offsetTop ?? Infinity) <= top).pop();
    if (inView) setCurrent(inView.id);
  };
  const jump = (id, e) => {
    const el = groupEl(id);
    if (!el) return;
    jumpedRef.current = true;
    setCurrent(id);
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    listRef.current.scrollTo({ top: el.offsetTop - 12, behavior: still ? 'instant' : 'smooth' });
    // By keyboard, carry on in the group.
    if (e.detail === 0) el.querySelector('[data-pick]')?.focus({ preventScroll: true });
  };
  const handsOn = () => { jumpedRef.current = false; };

  const railItem = `flex shrink-0 items-center gap-3 rounded-[10px] px-3.5 text-left text-sm font-medium whitespace-nowrap h-11 ${ring}`;
  return (
    <AccessibleModal onClose={onClose} labelledById="section-picker-title" maxWidth="max-w-[1100px]" className="flex h-[min(88vh,1010px)] flex-col">
      <div className="flex shrink-0 items-center justify-between border-b border-border py-3 pl-6 pr-4">
        <h3 id="section-picker-title" className="text-lg font-semibold text-text-base">Add a section</h3>
        <button type="button" onClick={onClose} className={`flex h-10 w-10 items-center justify-center rounded-lg text-text-base hover:bg-surface-raised ${ring}`} aria-label="Close" title="Close (Esc)"><X className="h-5 w-5" /></button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <nav aria-label="Kinds of sections" className="flex shrink-0 gap-1 overflow-x-auto border-b border-border p-3 md:w-[196px] md:flex-col md:overflow-y-auto md:border-b-0 md:border-r">
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              aria-current={current === g.id ? 'true' : undefined}
              onClick={(e) => jump(g.id, e)}
              className={`${railItem} ${current === g.id ? '' : 'text-text-base hover:bg-surface-raised'}`}
              style={current === g.id ? { background: indigo(0.09), color: 'hsl(var(--editor-section-text))' } : undefined}
            >
              <SectionGlyph group={g.id} className="h-5 w-5 shrink-0" />{g.name}
            </button>
          ))}
          <button type="button" onClick={() => onAdd(BLANK_SECTION)} className={`${railItem} text-text-base hover:bg-surface-raised`} aria-label="Add Blank section" title="An empty section to fill yourself">
            <SectionGlyph group="blank" className="h-5 w-5 shrink-0" />Blank
          </button>
        </nav>
        <div
          ref={listRef}
          onScroll={onScroll}
          onWheel={handsOn}
          onTouchMove={handsOn}
          onPointerDown={handsOn}
          onKeyDown={(e) => { handsOn(); arrowKeys(e, [...listRef.current.querySelectorAll('[data-pick]')]); }}
          className="relative min-h-0 flex-1 overflow-y-auto px-6 pb-8 pt-3"
        >
          {savedError && <p className="mb-3 text-sm text-danger" role="alert">{savedError}</p>}
          {groups.map((g) => (
            <section key={g.id} data-group={g.id} aria-label={g.name} className="mb-6 last:mb-0">
              <h4 className="mb-2 text-sm font-medium leading-6 text-muted">{g.name}</h4>
              {g.list.length > 0 && (
                <ul className="grid gap-[18px]" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))' }}>
                  {g.list.map((t) => <Card key={t.id} template={t} themeStyle={themeStyle} onAdd={onAdd} onDelete={t.saved ? removeSaved : undefined} />)}
                </ul>
              )}
              {g.id === 'saved' && !g.list.length && !savedError && (
                <p className="flex items-center gap-3 rounded-xl border border-dashed border-border-strong px-5 py-6 text-sm text-muted">
                  <SectionGlyph group="saved" className="h-6 w-6 shrink-0" />
                  <span>To use one of your own sections again, open its menu on the page and choose <strong className="font-semibold text-text-base">Save section for reuse</strong>.</span>
                </p>
              )}
            </section>
          ))}
        </div>
      </div>
    </AccessibleModal>
  );
}
