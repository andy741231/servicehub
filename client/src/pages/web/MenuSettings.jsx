import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useBlocker } from 'react-router-dom';
import { AlertCircle, Check, Eye } from 'lucide-react';
import { NAV_DEFAULT_SETTINGS, sanitizeNavSettings } from 'shared/webNav.js';
import api from '../../utils/api';
import MenuPreview from './MenuPreview.jsx';

function Choice({ label, options, value, disabled, onChange }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs font-medium text-muted">{label}</span>
      <div role="group" aria-label={label} className="flex rounded-base border border-border overflow-hidden">
        {options.map(([id, text]) => (
          <button key={id} type="button" disabled={disabled} aria-pressed={value === id} onClick={() => onChange(id)} className={`px-3 min-h-[28px] text-xs font-medium disabled:opacity-60 ${value === id ? 'bg-primary text-primary-foreground' : 'bg-surface text-muted hover:bg-surface-raised'}`}>{text}</button>
        ))}
      </div>
    </div>
  );
}

/**
 * "Mega menu settings" on the Pages screen: how every menu opens and looks.
 * Changes stay here until they are saved, so they can be previewed first.
 * `pages` is null until the list is loaded: there is nothing to preview yet.
 */
export default function MenuSettings({ pages, toast, confirmDialog }) {
  const [saved, setSaved] = useState(null); // null until loaded
  const [draft, setDraft] = useState(null); // null: nothing changed
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(false);
  const summaryRef = useRef(null);

  // Until the real settings arrive the controls stay off: they show defaults,
  // and saving those would replace the real ones.
  const load = () => {
    setFailed(false);
    return api.get('/web/nav-settings')
      .then(({ data }) => setSaved(sanitizeNavSettings(data.navSettings || data)))
      .catch(() => setFailed(true));
  };
  useEffect(() => { load(); }, []);

  const settings = draft || saved || NAV_DEFAULT_SETTINGS;
  const change = (patch) => {
    const next = { ...settings, ...patch };
    setDraft(Object.keys(next).some((key) => next[key] !== saved[key]) ? next : null);
  };

  // Buttons go away once there is nothing left to save, and are off while
  // saving. Either would lose a keyboard user's place: keep it in this panel.
  const done = (update) => {
    flushSync(update);
    if (!document.activeElement || document.activeElement === document.body) summaryRef.current?.focus();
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
      message: 'Your changes to the mega menu settings haven’t been saved.',
      confirmLabel: 'Leave without saving',
      cancelLabel: 'Stay',
      variant: 'warning',
    }).then((leave) => (leave ? blocker.proceed() : blocker.reset()));
  }, [blocker.state]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {/* Set once and rarely touched, so folded; opens by itself on an error */}
      <details open={failed || undefined} className="mb-4 rounded-card border border-border bg-surface shadow-sm">
        <summary ref={summaryRef} className="cursor-pointer px-4 py-2.5 text-sm rounded-card">
          <span className="font-semibold text-text-base">Mega menu settings</span>
          {saved && (
            <span className="ml-2 text-muted">
              {settings.openOn === 'click' ? 'Opens on click' : 'Opens on hover'} · {settings.panelWidth === 'full' ? 'Full width' : 'Content width'}{settings.showViewAll ? ' · “View all” links' : ''}
            </span>
          )}
          {unsaved && <span className="ml-2 text-xs px-1.5 py-0.5 rounded-full font-medium bg-warning-light text-warning-strong">Not saved yet</span>}
        </summary>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 px-4 pb-3 pt-1">
          <Choice label="Open dropdowns on" options={[['hover', 'Hover'], ['click', 'Click']]} value={settings.openOn} disabled={!saved || saving} onChange={(openOn) => change({ openOn })} />
          <Choice label="Mega menu and tabs width" options={[['container', 'Content width'], ['full', 'Full width']]} value={settings.panelWidth} disabled={!saved || saving} onChange={(panelWidth) => change({ panelWidth })} />
          <label className="flex items-center gap-2 text-xs font-medium text-muted"><input type="checkbox" disabled={!saved || saving} className="w-4 h-4" checked={settings.showViewAll} onChange={(e) => change({ showViewAll: e.target.checked })} />Show “View all” link in panels</label>
          {failed && (
            <p role="alert" className="flex items-center gap-2 text-xs font-medium text-danger-strong">
              <AlertCircle className="w-4 h-4" />Couldn’t load these settings.
              <button type="button" onClick={load} className="underline underline-offset-2">Try again</button>
            </p>
          )}
        </div>
        {unsaved && (
          <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-3 border-t border-border">
            <p className="mr-auto text-sm text-muted">Visitors don’t see these changes until you save them.</p>
            <button type="button" onClick={() => done(() => setDraft(null))} disabled={saving} className="btn-ghost">Undo changes</button>
            <button type="button" onClick={() => setPreview(true)} disabled={saving || !pages} className="btn-secondary"><Eye className="hidden sm:block w-4 h-4" />Preview</button>
            <button type="button" onClick={save} disabled={saving} className="btn-primary"><Check className="hidden sm:block w-4 h-4" />{saving ? 'Saving…' : 'Save'}</button>
          </div>
        )}
      </details>
      {preview && (
        <MenuPreview
          pages={pages}
          settings={draft}
          saveLabel="Save"
          onClose={() => setPreview(false)}
          onSave={() => { flushSync(() => setPreview(false)); save(); }}
        />
      )}
    </>
  );
}
