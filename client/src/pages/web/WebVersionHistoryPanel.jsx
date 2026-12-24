import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AlertCircle, ChevronDown, ChevronUp, Clock, History, PanelTop, RefreshCw, RotateCcw, User, X } from 'lucide-react';
import api from '../../utils/api';

const formatDateTime = (value) => value ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';

/**
 * The earlier versions of a page, each with a way back to it. The home page's
 * hold the header and footer of the whole site as well: `headerFooter` lists
 * those in which these two changed, and brings back nothing else.
 */
export default function WebVersionHistoryPanel({ slug, headerFooter = false, onClose, onRestored, onBeforeRestore }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [restoring, setRestoring] = useState(null); // { id, part }
  const restoringId = restoring?.id;

  const loadVersions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/web/page/${slug}/versions`);
      setVersions((data.versions || []).filter((v) => !headerFooter || (v.lastWithIt && v.headerFooter !== 'none')));
    } catch (requestError) {
      setError(requestError?.response?.data?.error || 'Failed to load version history.');
    } finally {
      setLoading(false);
    }
  }, [slug, headerFooter]);

  useEffect(() => { loadVersions(); }, [loadVersions]);

  // A layout effect: the dialog is closed while it is still on the page, so the
  // browser gives the keyboard back to the button that opened it.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    closeRef.current?.focus();
    return () => dialog.close();
  }, []);

  const onKeyDown = (event) => {
    if (event.key !== 'Tab') return;
    const dialog = dialogRef.current;
    const buttons = [...dialog.querySelectorAll('button:not([disabled])')];
    if (!buttons.length) {
      event.preventDefault();
      dialog.focus();
      return;
    }
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
      event.preventDefault();
      first.focus();
    }
  };

  // The home page holds the header and footer of the whole site. They stay as
  // they are, unless you ask for them: `part` 'headerFooter' brings back just those.
  const restore = async (versionId, part) => {
    setRestoring({ id: versionId, part });
    setError('');
    try {
      await onBeforeRestore?.();
      const { data } = await api.post(`/web/page/${slug}/versions/${versionId}/restore`, part ? { part } : {});
      onRestored(data.page);
    } catch (requestError) {
      setError(requestError?.response?.data?.error || 'Failed to save your latest changes and restore this version.');
    } finally {
      setRestoring(null);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      aria-modal="true"
      aria-label={headerFooter ? 'Version history of the header and footer' : 'Page version history'}
      onCancel={(event) => { event.preventDefault(); if (!restoringId) onClose(); }}
      onKeyDown={onKeyDown}
      className="fixed inset-y-0 left-auto right-0 m-0 h-full max-h-none w-full max-w-md flex-col border-l border-border bg-surface p-0 text-text-base shadow-2xl open:flex"
    >
      <header className="border-b border-border px-5 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2"><History className="h-5 w-5 text-primary" /><h2 className="font-semibold text-text-base">Version History</h2></div>
          <div className="flex gap-1">
            <button onClick={loadVersions} disabled={loading || !!restoringId} className="p-2 text-muted hover:bg-surface-raised rounded disabled:opacity-50" aria-label="Refresh history" title="Refresh history"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button>
            <button ref={closeRef} onClick={onClose} disabled={!!restoringId} className="p-2 text-muted hover:bg-surface-raised rounded disabled:opacity-50" aria-label="Close history" title="Close (Esc)"><X className="h-4 w-4" /></button>
          </div>
        </div>
        <p className="mt-3 text-xs text-muted">
          {headerFooter ? 'Each time the header or the footer changed. ' : ''}Restoring replaces your draft. Visitors see it once you publish.
          {slug === 'home' && (headerFooter ? ' The home page itself stays as it is now.' : ' The site’s header and footer stay as they are now.')}
        </p>
      </header>
      <div className="flex-1 overflow-y-auto p-4">
        {loading && <div className="py-12 text-center text-muted">Loading versions…</div>}
        {!loading && error && <div className="rounded-base border border-danger/20 bg-danger-light p-3 text-sm text-danger"><div className="flex gap-2"><AlertCircle className="h-4 w-4 shrink-0" />{error}</div></div>}
        {!loading && !error && versions.length === 0 && <div className="py-12 text-center text-muted"><History className="mx-auto mb-3 h-10 w-10" /><p>No saved versions yet.</p><p className="mt-1 text-sm">{headerFooter ? 'Your first change to the header or the footer makes one.' : 'Saving a page creates a recoverable version.'}</p></div>}
        {!loading && versions.length > 0 && <ol className="space-y-2">{versions.map((version, index) => {
          const expanded = expandedId === version.id;
          const latest = index === 0;
          return <li key={version.id} className="rounded-base border border-border bg-background">
            <button className="flex w-full items-center gap-3 p-3 text-left disabled:opacity-50" onClick={() => setExpandedId(expanded ? null : version.id)} disabled={!!restoringId} aria-expanded={expanded}>
              <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${latest ? 'bg-primary text-primary-foreground' : 'bg-surface-raised text-muted'}`} title={latest ? 'Most recent checkpoint' : undefined}>v{version.versionNumber}</span>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-text-base">{headerFooter ? 'Header & footer' : version.title}</span><span className="mt-1 flex items-center gap-1 text-xs text-muted"><Clock className="h-3 w-3" />{formatDateTime(version.createdAt)}</span></span>
              {expanded ? <ChevronUp className="h-4 w-4 text-muted" /> : <ChevronDown className="h-4 w-4 text-muted" />}
            </button>
            {expanded && <div className="space-y-3 border-t border-border px-3 pb-3 pt-3"><p className="flex items-center gap-1.5 text-sm text-muted"><User className="h-3.5 w-3.5" />Saved by {version.savedByName}</p>
              {headerFooter && version.headerFooter === 'same'
                ? <p className="text-sm text-muted">The header and footer are like this now.</p>
                : <button onClick={() => restore(version.id, headerFooter ? 'headerFooter' : undefined)} disabled={!!restoringId} className="flex w-full items-center justify-center gap-2 rounded-base bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-50"><RotateCcw className="h-3.5 w-3.5" />{restoringId === version.id && (headerFooter || !restoring.part) ? 'Restoring…' : 'Restore this version'}</button>}
              {slug === 'home' && !headerFooter && version.headerFooter === 'other' && (
                <div className="border-t border-border pt-3">
                  <p className="mb-2 text-xs text-muted">This version had another header or footer. They are on every page of the site.</p>
                  <button onClick={() => restore(version.id, 'headerFooter')} disabled={!!restoringId} className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-base border border-border bg-surface px-3 py-2 text-sm font-medium text-text-base hover:bg-surface-raised disabled:opacity-50"><PanelTop className="h-3.5 w-3.5" aria-hidden="true" />{restoringId === version.id && restoring.part ? 'Restoring…' : 'Restore only its header and footer'}</button>
                </div>
              )}
            </div>}
          </li>;
        })}</ol>}
      </div>
    </dialog>
  );
}
