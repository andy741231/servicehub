import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useBlocker } from 'react-router-dom';
import { AlertCircle, Check, ChevronDown, Eye, FoldHorizontal, MousePointer2, MousePointerClick, Undo2, UnfoldHorizontal } from 'lucide-react';
import { sanitizeNavSettings } from 'shared/webNav.js';
import api from '../../utils/api';
import { resolveSiteTokens, siteThemeStyle } from '../../site/siteTheme';
import Choice, { LABEL } from './Choice.jsx';
import MenuPreview from './MenuPreview.jsx';
import { Switch } from './editor/inspectorControls.jsx';
import { menuWithSettings } from './unsavedMenu';
import { useMedia } from './useMedia';

const CHOICES = [
  ['openOn', 'Menus open when you', [['hover', 'Point at them', MousePointer2], ['click', 'Click them', MousePointerClick]]],
  ['panelWidth', 'Mega menu width', [['container', 'Content', FoldHorizontal], ['full', 'Full width', UnfoldHorizontal]]],
];

/** What is in an open menu, as short columns: [{ label, links: [label, …] }]. */
function columnsOf(item) {
  const names = (links) => (links || []).map((link) => link.label);
  if (item?.mega) return item.mega.columns.filter((column) => column.heading).map((column) => ({ label: column.heading.label, links: names(column.links) }));
  if (item?.tabs) return item.tabs.map((tab) => ({ label: tab.label, links: tab.columns.flatMap((column) => names(column.links)) }));
  return (item?.children || []).map((child) => ({ label: child.label, links: names(child.children) }));
}

/** The user's own menu, drawn small in the site's colours, with the settings chosen. */
function Example({ pages, settings, site }) {
  const { nav, openId } = menuWithSettings(pages || [], settings);
  const at = Math.max(0, nav.findIndex((item) => item.id === openId));
  const open = nav[at];
  // The open item has to be among the few names there is room for.
  const names = nav.slice(Math.max(0, at - 2), Math.max(4, at + 2));
  const columns = columnsOf(open).slice(0, 2);
  const hasCard = open?.mega?.columns.some((column) => column.type === 'promo');
  return (
    <div aria-hidden="true" className="public-site relative h-[176px] overflow-hidden rounded-xl text-xs leading-4 select-none" style={{ ...siteThemeStyle(resolveSiteTokens(site?.siteStyle)), background: 'hsl(var(--surface-tertiary))' }}>
      <div className="relative z-10 flex items-center gap-4 h-[38px] px-4 bg-surface whitespace-nowrap overflow-x-clip">
        <span className="shrink-0 w-5 h-5 rounded-full bg-primary" />
        {names.length === 0 && <span className="w-40 h-1.5 rounded-full bg-border-strong" />}
        {names.map((item) => (item === open
          ? (
            <span key={item.id} className="relative py-0.5 font-bold border-b-2 border-primary">
              {item.label}
              <svg viewBox="0 0 34 34" className="absolute left-1/2 top-4 w-[34px] h-[34px]">
                <path d="M12 10l0 17 4.6-4.2 3 6.8 3.3-1.5-3-6.7 6.2-.5z" fill="#1C2B2A" stroke="#fff" strokeWidth="1.5" />
                {settings.openOn === 'click' && <path d="M7 9L3 6M12 5V1M18 8l3-3" fill="none" stroke="#0D9488" strokeWidth="2.4" strokeLinecap="round" />}
              </svg>
            </span>
          )
          : <span key={item.id}>{item.label}</span>))}
      </div>
      <div className={`mx-auto mt-px bg-surface shadow-[0_12px_26px_rgba(20,30,50,.18)] transition-[width] duration-200 ${settings.panelWidth === 'full' ? 'w-full' : 'w-[82%] rounded-b-lg'}`}>
        <div className="grid grid-cols-3 gap-3 px-4 pt-3.5 pb-3 min-h-[86px]">
          {columns.map((column, i) => (
            <div key={i} className="min-w-0 flex flex-col gap-1.5">
              <span className="truncate font-bold">{column.label}</span>
              {column.links.slice(0, 2).map((name, j) => <span key={j} className="truncate">{name}</span>)}
            </div>
          ))}
          {columns.length === 0 && [28, 40, 32].map((width) => <span key={width} className="h-1.5 rounded-full bg-border-strong" style={{ width: `${width * 2}%` }} />)}
          {hasCard && <div className="rounded-md bg-primary" />}
        </div>
        {settings.showViewAll && <div className="truncate px-4 pt-1.5 pb-2 border-t border-border font-bold text-primary">View {open?.label || 'all'} →</div>}
      </div>
    </div>
  );
}

/**
 * How every menu opens and looks: a line at the top of the Pages screen. A
 * choice stays here until it is saved, so it can be tried out first: only then
 * is there an example to look at.
 * `pages` is null until the list is loaded: there is nothing to preview yet.
 */
export default function MenuStrip({ pages, site, toast, confirmDialog }) {
  const [saved, setSaved] = useState(null); // null until loaded
  const [draft, setDraft] = useState(null); // null: nothing changed
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(false);
  const roomy = useMedia('(min-width: 640px)');
  const [unfolded, setUnfolded] = useState(false); // on a phone
  const stripRef = useRef(null);

  // Until the real settings arrive nothing is chosen, and nothing can be:
  // saving the defaults would replace the real ones.
  const load = () => {
    setFailed(false);
    return api.get('/web/nav-settings')
      .then(({ data }) => setSaved(sanitizeNavSettings(data.navSettings || data)))
      .catch(() => setFailed(true));
  };
  useEffect(() => { load(); }, []);

  const settings = draft || saved;
  const change = (patch) => {
    const next = { ...settings, ...patch };
    setDraft(Object.keys(next).some((key) => next[key] !== saved[key]) ? next : null);
  };

  // Buttons go away once there is nothing left to save, and are off while
  // saving. Either would lose a keyboard user's place: keep it in the strip.
  const done = (update) => {
    flushSync(update);
    if (!document.activeElement || document.activeElement === document.body) stripRef.current?.focus();
  };
  const save = async () => {
    setSaving(true);
    try {
      const { data } = await api.put('/web/nav-settings', { navSettings: draft });
      done(() => { setSaved(sanitizeNavSettings(data.navSettings)); setDraft(null); setSaving(false); });
      toast('Menu settings saved. They’re live now.');
    } catch {
      done(() => setSaving(false));
      toast('Couldn’t save the menu settings. Your changes are still here: try again.', 'error');
    }
  };

  // Leaving with unsaved changes asks first, as in Header & Footer.
  const unsaved = !!draft;
  useEffect(() => {
    if (!unsaved) return undefined;
    const ask = (event) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [unsaved]);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => unsaved && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    confirmDialog({
      title: 'Leave without saving?',
      message: 'Your changes to how the menus open and look haven’t been saved.',
      confirmLabel: 'Leave without saving',
      cancelLabel: 'Stay',
      variant: 'warning',
    }).then((leave) => (leave ? blocker.proceed() : blocker.reset()));
  }, [blocker.state]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
    <section ref={stripRef} tabIndex={-1} aria-label="How menus open and look" className="mb-5 rounded-card border border-border bg-surface shadow-sm">
      {!roomy && (
        <button type="button" aria-expanded={unfolded || unsaved} disabled={unsaved} onClick={() => setUnfolded(!unfolded)} className="flex w-full min-h-[46px] items-center justify-between gap-3 px-4 text-sm font-semibold text-text-base">
          How menus open and look<ChevronDown className={`w-4 h-4 text-muted transition-transform ${unfolded || unsaved ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
      )}
      {(roomy || unfolded || unsaved) && (
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-x-9 gap-y-3 px-4 pb-4 sm:px-5 sm:py-3">
          {CHOICES.map(([key, label, options]) => (
            <div key={key} className="sm:flex sm:items-center sm:gap-3">
              <span className={`${LABEL} sm:mb-0`} aria-hidden="true">{label}</span>
              <Choice label={label} options={options} value={settings?.[key]} disabled={!saved || saving} onChange={(value) => change({ [key]: value })} />
            </div>
          ))}
          <Switch label="“View all” link" checked={!!settings?.showViewAll} disabled={!saved || saving} onChange={(showViewAll) => change({ showViewAll })} />
        </div>
      )}
      {failed && (
        <p role="alert" className="flex items-center gap-2 px-4 sm:px-5 pb-4 text-sm font-medium text-danger-strong">
          <AlertCircle className="w-4 h-4" />Couldn’t load these settings.
          <button type="button" onClick={load} className="underline underline-offset-2">Try again</button>
        </p>
      )}
      {unsaved && (
        <div className="flex items-center gap-5 p-4 sm:px-5 border-t border-border">
          {roomy && <div className="w-[380px] shrink-0"><Example pages={pages} settings={settings} site={site.data} /></div>}
          <div className="flex-1 min-w-0 flex flex-wrap items-center justify-end gap-2">
            <p className="mr-auto min-w-0 text-sm text-muted">Visitors see this once you save it.</p>
            <span className="flex gap-2">
              <button type="button" onClick={() => done(() => setDraft(null))} disabled={saving} className="btn-ghost"><Undo2 className="w-4 h-4" />Undo</button>
              <button type="button" onClick={() => setPreview(true)} disabled={saving || !pages} className="btn-secondary"><Eye className="w-4 h-4" />Preview</button>
              <button type="button" onClick={save} disabled={saving} className="btn-primary"><Check className="w-4 h-4" />{saving ? 'Saving…' : 'Save'}</button>
            </span>
          </div>
        </div>
      )}
    </section>
    {preview && (
      <MenuPreview
        pages={pages}
        site={site}
        settings={draft}
        saveLabel="Save"
        onClose={() => setPreview(false)}
        onSave={() => { flushSync(() => setPreview(false)); save(); }}
      />
    )}
    </>
  );
}
