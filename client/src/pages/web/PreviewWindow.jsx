/**
 * The window of a template: on the left (on a phone: on top) the page as visitors
 * will see it, on the right what to fill in, and the one thing to do at the bottom.
 * With a `pictureLabel` the picture is a whole page, to scroll through.
 */
import { AlertCircle, X } from 'lucide-react';
import { AccessibleModal } from '../../components/Dialog';

export default function PreviewWindow({ title, picture, pictureLabel, children, error, busy, action, onSubmit, onClose }) {
  return (
    <AccessibleModal onClose={busy ? () => {} : onClose} labelledById="template-window-title" maxWidth="max-w-[1180px]">
      <form
        noValidate
        className="flex flex-col max-h-[94vh]"
        onSubmit={(event) => { event.preventDefault(); if (!busy) onSubmit(); }}
      >
        <div className="shrink-0 flex items-center justify-between gap-3 pl-4 sm:pl-6 pr-2 py-2 border-b border-border">
          <h3 id="template-window-title" className="min-w-0 truncate text-lg font-bold text-text-base">{title}</h3>
          <button type="button" onClick={onClose} disabled={busy} className="shrink-0 w-11 h-11 flex items-center justify-center rounded-base text-muted hover:bg-surface-raised" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>

        <div className="min-h-0 flex flex-col overflow-y-auto lg:flex-row lg:overflow-visible">
          <div
            className={`shrink-0 lg:shrink lg:flex-1 lg:min-w-0 bg-[hsl(var(--editor-desk))] p-4 sm:p-6 ${pictureLabel ? 'h-[38vh] lg:h-[min(680px,68vh)] overflow-y-auto [scrollbar-gutter:stable_both-edges]' : 'flex'}`}
            {...(pictureLabel ? { role: 'region', 'aria-label': pictureLabel, tabIndex: 0 } : {})}
          >
            <div className={`m-auto w-full rounded-xl overflow-hidden shadow-lg ${pictureLabel ? '' : 'max-w-[500px] lg:max-w-none'}`}>{picture}</div>
          </div>
          <div className="lg:w-[400px] lg:shrink-0 lg:border-l border-border lg:overflow-y-auto p-4 sm:p-6 space-y-5">{children}</div>
        </div>

        {error && (
          <p role="alert" className="shrink-0 flex items-start gap-2 px-4 sm:px-6 py-3 border-t border-border bg-danger-light text-sm text-danger-strong">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />{error}
          </p>
        )}
        <div className="shrink-0 flex items-center justify-end gap-2 sm:gap-3 px-4 sm:px-6 py-3 border-t border-border">
          <button type="button" onClick={onClose} disabled={busy} className="btn-ghost">Cancel</button>
          <button type="submit" disabled={busy} className="btn-primary min-w-[96px] min-h-[42px]">{action}</button>
        </div>
      </form>
    </AccessibleModal>
  );
}
