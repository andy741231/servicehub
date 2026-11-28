/**
 * EditorToolbar.jsx — The dark top toolbar for the Web Editor edit mode.
 *
 * Extracted from WebEditor.jsx for modularity. Contains:
 * - Left: Exit + Preview + autosave status
 * - Center: page title + publish status
 * - Right: breakpoint selector, undo/redo, publish, secondary actions
 *
 * All icon buttons have 44px touch targets and aria-labels. Rarely used
 * actions live in the ⚙ "More actions" menu.
 */

import { useEffect, useRef, useState } from 'react';
import { Copy, History, ListTree, ExternalLink, MoreHorizontal, CircleHelp, PanelRight, X, Check } from 'lucide-react';
import BuilderBreakpointSelector from '../../../components/builder/BuilderBreakpointSelector';
import BuilderHistoryControls from '../../../components/builder/BuilderHistoryControls';
import BuilderSaveStatus from '../../../components/builder/BuilderSaveStatus';

const chromeIcon = 'inline-flex items-center justify-center w-11 h-11 rounded-md text-[color:hsl(var(--editor-chrome-muted))] hover:text-white hover:bg-[color:hsl(var(--editor-chrome-raised))] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary';

/**
 * ⋯ More: the less frequent actions (version history, save as template,
 * view live page). Help (shortcuts) is its own ? button — a gear with no
 * settings in it was a wrong signpost (UX plan 4.3). Menu button pattern:
 * arrows move, Esc / outside click closes and returns focus.
 */
function MoreMenu({ items }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const btnRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    boxRef.current?.querySelector('[role="menuitem"]:not([disabled])')?.focus();
    const onDown = (e) => { if (!boxRef.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);
  const onKeyDown = (e) => {
    const list = [...(boxRef.current?.querySelectorAll('[role="menuitem"]:not([disabled])') || [])];
    const i = list.indexOf(document.activeElement);
    if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); btnRef.current?.focus(); }
    else if (e.key === 'ArrowDown' && open) { e.preventDefault(); list[(i + 1) % list.length]?.focus(); }
    else if (e.key === 'ArrowUp' && open) { e.preventDefault(); list[(i - 1 + list.length) % list.length]?.focus(); }
  };
  return (
    <div className="relative" ref={boxRef} onKeyDown={onKeyDown}>
      <button
        ref={btnRef}
        onClick={() => setOpen((v) => !v)}
        className={`${chromeIcon} ${open ? 'text-white bg-[color:hsl(var(--editor-chrome-active))]' : ''}`}
        title="More: version history, templates, live page"
        aria-label="More actions"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <MoreHorizontal className="w-[18px] h-[18px]" />
      </button>
      {open && (
        <div role="menu" aria-label="More actions" className="absolute right-0 top-full mt-2 z-50 min-w-[220px] rounded-lg bg-surface text-text-base border border-border shadow-[0_8px_24px_rgba(16,20,30,0.22)] p-1">
          {items.map(({ label, Icon, onSelect, disabled }) => (
            <button
              key={label}
              type="button"
              role="menuitem"
              disabled={disabled}
              onClick={() => { setOpen(false); onSelect?.(); }}
              className="w-full flex items-center gap-2.5 px-3 min-h-[40px] rounded-md text-[13px] text-left hover:bg-surface-raised focus:bg-surface-raised focus:outline-none disabled:opacity-50"
            >
              <Icon className="w-4 h-4 text-muted" aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Edit | Preview (UX plan 2.2): a two-option segmented control. Toggle
 * buttons (aria-pressed) rather than radios, so each is one click/Enter.
 */
function ModeToggle({ mode, onChange }) {
  const opt = (id, label, hint) => {
    const on = mode === id;
    return (
      <button
        type="button"
        aria-pressed={on}
        onClick={() => { if (!on) onChange(id); }}
        title={hint}
        className={`h-9 px-3.5 rounded-md text-[13px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
          on ? 'bg-white text-[color:hsl(var(--editor-chrome))] shadow-sm' : 'text-[color:hsl(var(--editor-chrome-muted))] hover:text-white'
        }`}
      >
        {label}
      </button>
    );
  };
  return (
    <div role="group" aria-label="Editor mode" className="flex items-center gap-0.5 rounded-lg bg-[color:hsl(var(--editor-chrome-raised))] p-0.5">
      {opt('edit', 'Edit', 'Edit this page (Esc from Preview)')}
      {opt('live', 'Preview', 'See the page as visitors will (Ctrl+P)')}
    </div>
  );
}

/**
 * Zoom readout (UX plan 2.6): shown only while the page is scaled down to fit
 * beside open panels. Offers the way back to 100 %.
 */
function ZoomMenu({ scale, onFull }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    boxRef.current?.querySelector('[role="menuitem"]')?.focus();
    const onDown = (e) => { if (!boxRef.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);
  const pct = Math.round(scale * 100);
  return (
    <div className="relative" ref={boxRef} onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); } }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="h-9 px-2 rounded-md text-[12px] font-semibold tabular-nums text-[color:hsl(var(--editor-chrome-muted))] hover:text-white hover:bg-[color:hsl(var(--editor-chrome-raised))] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        aria-label={`Zoom ${pct} %`}
        aria-haspopup="menu"
        aria-expanded={open}
        title="The page is scaled to fit beside the open panels"
      >
        {pct} %
      </button>
      {open && (
        <div role="menu" aria-label="Zoom" className="absolute left-1/2 -translate-x-1/2 top-full mt-2 z-50 min-w-[220px] rounded-lg bg-surface text-text-base border border-border shadow-[0_8px_24px_rgba(16,20,30,0.22)] p-1">
          <button type="button" role="menuitemradio" aria-checked="true" onClick={() => setOpen(false)} className="w-full flex items-center gap-2.5 px-3 min-h-[40px] rounded-md text-[13px] text-left hover:bg-surface-raised focus:bg-surface-raised focus:outline-none">
            <Check className="w-4 h-4 text-muted" aria-hidden="true" /> Fit beside panels ({pct} %)
          </button>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); onFull(); }} className="w-full flex items-center gap-2.5 px-3 min-h-[40px] rounded-md text-[13px] text-left hover:bg-surface-raised focus:bg-surface-raised focus:outline-none">
            <span className="w-4" aria-hidden="true" /> 100 % (hide panels)
          </button>
        </div>
      )}
    </div>
  );
}

export default function EditorToolbar({
  // Save
  saveStatus, lastSavedAt, onSave, saveRef,
  // Exit / mode ('edit' | 'live')
  onExit, mode = 'edit', onModeChange,
  // Zoom readout
  canvasScale = 1, onZoomFull,
  // Page info
  pageTitle, pageSlug, hasPublishedSnapshot, isPublished, hasUnpublishedChanges = false, onOpenPageSettings,
  // Breakpoint
  viewport, previewDevice, onBreakpointChange, mobileUnseen = false,
  // History
  onUndo, onRedo, canUndo, canRedo,
  // Publish
  onPublish, publishSaving,
  // Template
  onSaveTemplate, templateSaving,
  // Panels
  onShowVersionHistory, onShowKeyboardHelp,
  onToggleLayersPanel, showLayersPanel,
  onToggleInspector, showInspector,
  // Toast (for template save feedback)
  toast,
}) {
  const previewing = mode === 'live';
  // Publish state (UX plan 5.3): Live · Changes not published · Draft.
  const status = !hasPublishedSnapshot
    ? { label: 'Draft · not published', dot: 'hsl(var(--editor-chrome-muted))', changes: false }
    : !isPublished
      ? { label: 'Unpublished · hidden from the site', dot: 'hsl(var(--editor-chrome-muted))', changes: false }
      : hasUnpublishedChanges
        ? { label: 'Changes not published', dot: '#f5b544', changes: true }
        : { label: 'Live', dot: 'hsl(var(--editor-success))', changes: false };
  return (
    <div
      className="sticky top-0 z-40 flex items-center justify-between gap-2 xl:gap-4 px-3 xl:px-5 text-[13px]"
      style={{ height: 52, background: 'hsl(var(--editor-chrome))', color: 'hsl(var(--editor-chrome-text))' }}
      data-editor-mode={mode}
    >
      {/* Left — Exit + autosave status + page title (title truncates; it used to be
          absolutely centered and ran underneath the breakpoint switcher). */}
      <div className="flex items-center gap-1.5 xl:gap-3.5 min-w-0 flex-1 overflow-hidden">
        <button
          onClick={onExit}
          className="text-[color:hsl(var(--editor-chrome-muted))] hover:text-white transition-colors text-[13px] px-2 xl:px-3 py-2 rounded min-h-[44px] flex items-center shrink-0 focus:outline-none focus:ring-2 focus:ring-primary"
          title="Save and return to Pages"
          aria-label="Exit editor"
        >
          Exit
        </button>
        <div className="flex justify-center shrink-0 whitespace-nowrap">
          <BuilderSaveStatus
            status={saveStatus}
            lastSavedAt={lastSavedAt}
            onRetry={() => saveRef.current()}
          />
        </div>
        <div className="w-px h-5 bg-white/10 shrink-0 hidden lg:block" />
        {/* The page title opens the page's settings (UX plan 5.2); the line
            under it says whether visitors see this draft (5.3). */}
        <button
          type="button"
          onClick={previewing ? undefined : onOpenPageSettings}
          disabled={previewing || !onOpenPageSettings}
          className="min-w-0 hidden lg:block text-left rounded-md px-1.5 -mx-1.5 py-0.5 enabled:hover:bg-[color:hsl(var(--editor-chrome-raised))] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-default"
          title={previewing ? undefined : 'Page settings: title, address, SEO'}
          aria-label={`Page settings: ${pageTitle || pageSlug}`}
        >
          <span className="block font-semibold text-white text-[14px] leading-tight truncate">
            {pageTitle || pageSlug}
          </span>
          <span className="flex items-center gap-1.5 text-[color:hsl(var(--editor-chrome-muted))] text-[11px] leading-tight truncate" data-testid="page-subtitle">
            {previewing
              ? <span className="text-white font-semibold">Previewing</span>
              : <><span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: status.dot }} aria-hidden="true" />{status.label}</>}
          </span>
        </button>
      </div>

      {/* Right — Edit | Preview, device switcher, [zoom, history, Outline,
          Settings panel], ⋯ More, ? Help, Publish. Preview hides the bracketed
          editing tools but keeps their room, with "Close preview" in it, so
          the Edit | Preview toggle never moves under the pointer. */}
      <div className="flex items-center gap-1.5 xl:gap-2.5 shrink-0 text-[color:hsl(var(--editor-chrome-muted))]">
        {onModeChange && <ModeToggle mode={mode} onChange={onModeChange} />}
        <BuilderBreakpointSelector
          value={viewport === 'mobile' ? 'mobile' : previewDevice}
          onChange={onBreakpointChange}
          mode={mode}
          unseen={mobileUnseen ? ['mobile'] : []}
        />

        <div className="relative flex items-center">
        <div className={`flex items-center gap-1.5 xl:gap-2.5 ${previewing ? 'invisible' : ''}`}>
        <div className="w-px h-6 bg-white/10 mx-0.5 xl:mx-1" />
        {/* Zoom readout slot: fixed width so showing it doesn't shift the bar. */}
        {onZoomFull && (
          <div className="w-14 flex justify-center">
            {canvasScale < 0.995 && <ZoomMenu scale={canvasScale} onFull={onZoomFull} />}
          </div>
        )}
        <BuilderHistoryControls size="chrome" onUndo={onUndo} onRedo={onRedo} canUndo={canUndo} canRedo={canRedo} />

        <button
          onClick={onToggleLayersPanel}
          className={`${chromeIcon} ${showLayersPanel ? 'text-white bg-[color:hsl(var(--editor-chrome-active))]' : ''}`}
          title="Outline: every section and block on this page"
          aria-label="Outline"
          aria-pressed={showLayersPanel}
        >
          <ListTree className="w-[18px] h-[18px]" />
        </button>

        {/* The inspector could be closed but never reopened from here (X6). */}
        {onToggleInspector && (
          <button
            onClick={onToggleInspector}
            className={`${chromeIcon} ${showInspector ? 'text-white bg-[color:hsl(var(--editor-chrome-active))]' : ''}`}
            title={showInspector ? 'Hide settings panel' : 'Show settings panel'}
            aria-label="Settings panel"
            aria-pressed={!!showInspector}
          >
            <PanelRight className="w-[18px] h-[18px]" />
          </button>
        )}
        </div>
        {previewing && (
          <button
            type="button"
            onClick={() => onModeChange?.('edit')}
            className="absolute right-0 top-1/2 -translate-y-1/2 inline-flex items-center gap-1.5 h-10 px-3.5 rounded-[8px] text-[13px] font-semibold text-white border border-white/25 hover:bg-[color:hsl(var(--editor-chrome-raised))] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary whitespace-nowrap"
            title="Back to editing (Esc)"
          >
            <X className="w-4 h-4" aria-hidden="true" /> Close preview
          </button>
        )}
        </div>

        <MoreMenu
          items={[
            { label: 'Version history', Icon: History, onSelect: onShowVersionHistory },
            { label: templateSaving ? 'Saving template…' : 'Save as template', Icon: Copy, onSelect: onSaveTemplate, disabled: templateSaving },
            // Only once there is a live page to open (on a draft it was a 404).
            ...(hasPublishedSnapshot && isPublished ? [{ label: 'View live page', Icon: ExternalLink, onSelect: () => window.open(pageSlug === 'home' ? '/' : `/${pageSlug}`, '_blank') }] : []),
          ]}
        />
        <button
          onClick={onShowKeyboardHelp}
          className={chromeIcon}
          title="Keyboard shortcuts (?)"
          aria-label="Keyboard shortcuts"
        >
          <CircleHelp className="w-[18px] h-[18px]" />
        </button>

        {/* Publish — solid primary (the text + dot treatment was too quiet) */}
        <button
          onClick={onPublish}
          disabled={publishSaving}
          className="ml-1 inline-flex items-center justify-center h-10 min-w-[88px] px-4 rounded-[8px] bg-primary text-primary-foreground text-[13px] font-semibold shadow-sm hover:bg-primary-hover transition-colors disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[color:hsl(var(--editor-chrome))] whitespace-nowrap"
          title={status.changes ? 'Publish your changes to the public site' : 'Publish this page to the public site'}
        >
          {status.changes && !publishSaving && <span className="w-2 h-2 rounded-full bg-white mr-2" aria-hidden="true" />}
          {publishSaving ? 'Publishing…' : status.changes ? 'Publish changes' : 'Publish'}
        </button>
      </div>
    </div>
  );
}
