/**
 * EditorToolbar.jsx — The dark top toolbar for the Web Editor edit mode.
 *
 * Squarespace-style three-column layout:
 * - Left: Exit + autosave status + undo/redo
 * - Center: page title + publish status
 * - Right: breakpoint selector, Edit/Preview, More, Publish
 *
 * All icon buttons have 44px touch targets and aria-labels. Panel toggles,
 * zoom recovery, keyboard help and the rarely used actions live in the
 * "More actions" menu.
 */

import { useEffect, useRef, useState } from 'react';
import { Copy, History, ListTree, ExternalLink, MoreHorizontal, CircleHelp, PanelRight, X, Check, ZoomIn } from 'lucide-react';
import BuilderBreakpointSelector from '../../../components/builder/BuilderBreakpointSelector';
import BuilderHistoryControls from '../../../components/builder/BuilderHistoryControls';
import BuilderSaveStatus from '../../../components/builder/BuilderSaveStatus';

const chromeIcon = 'inline-flex items-center justify-center w-11 h-11 rounded-md text-[color:hsl(var(--editor-chrome-muted))] hover:text-white hover:bg-[color:hsl(var(--editor-chrome-raised))] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary';

/**
 * ⋯ More: panel toggles, zoom recovery, keyboard help and the less frequent
 * page actions. Menu button pattern: arrows move, Esc / outside click closes
 * and returns focus. Items may carry `pressed` (shown with a check) and a
 * `title` so the editor's quick tooltip still works from the menu.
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
        title="More: panels, shortcuts, history, templates"
        aria-label="More actions"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <MoreHorizontal className="w-[18px] h-[18px]" />
      </button>
      {open && (
        <div role="menu" aria-label="More actions" className="absolute right-0 top-full mt-2 z-50 min-w-[240px] rounded-lg bg-surface text-text-base border border-border shadow-[0_8px_24px_rgba(16,20,30,0.22)] p-1">
          {items.map((item, index) => {
            if (item.separator) return <div key={`separator-${index}`} role="separator" className="h-px my-1 bg-border" />;
            const { label, Icon, onSelect, disabled, pressed, title } = item;
            return (
              <button
                key={label}
                type="button"
                role="menuitem"
                disabled={disabled}
                aria-pressed={typeof pressed === 'boolean' ? pressed : undefined}
                title={title}
                onClick={() => { setOpen(false); onSelect?.(); }}
                className="w-full flex items-center gap-2.5 px-3 min-h-[40px] rounded-md text-[13px] text-left hover:bg-surface-raised focus:bg-surface-raised focus:outline-none disabled:opacity-50"
              >
                <Icon className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
                <span className="flex-1 min-w-0 truncate">{label}</span>
                {typeof pressed === 'boolean' && (
                  <span className="w-4 h-4 inline-flex items-center justify-center shrink-0" aria-hidden="true">
                    {pressed && <Check className="w-4 h-4 text-primary" />}
                  </span>
                )}
              </button>
            );
          })}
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
        className={`h-11 px-3.5 rounded-full text-[13px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
          on ? 'bg-white text-[color:hsl(var(--editor-chrome))] shadow-sm' : 'text-[color:hsl(var(--editor-chrome-muted))] hover:text-white'
        }`}
      >
        {label}
      </button>
    );
  };
  return (
    <div role="group" aria-label="Editor mode" className="flex items-center gap-0.5 rounded-full bg-[color:hsl(var(--editor-chrome-raised))] p-0.5">
      {opt('edit', 'Edit', 'Edit this page (Esc from Preview)')}
      {opt('live', 'Preview', 'See the page as visitors will (Ctrl+P)')}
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
      className="sticky top-0 z-40 grid items-center gap-2 xl:gap-4 px-3 xl:px-5 text-[13px]"
      style={{ height: 52, gridTemplateColumns: '1fr auto 1fr', background: 'hsl(var(--editor-chrome))', color: 'hsl(var(--editor-chrome-text))' }}
      data-editor-mode={mode}
    >
      {/* Left — Exit, autosave status, undo/redo. Preview keeps the history
          controls' room but takes them out of the accessibility tree. */}
      <div className="flex items-center gap-1.5 xl:gap-3 min-w-0 justify-self-start overflow-hidden">
        <button
          onClick={onExit}
          className="text-[color:hsl(var(--editor-chrome-muted))] hover:text-white transition-colors text-[13px] px-2 xl:px-3 py-2 rounded min-h-[44px] min-w-[44px] flex items-center shrink-0 focus:outline-none focus:ring-2 focus:ring-primary"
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
        <div className={`shrink-0 ${previewing ? 'invisible' : ''}`}>
          <BuilderHistoryControls size="chrome" onUndo={onUndo} onRedo={onRedo} canUndo={canUndo} canRedo={canRedo} />
        </div>
      </div>

      {/* Center — the page title opens the page's settings (UX plan 5.2); the
          line under it says whether visitors see this draft (5.3). The equal
          side columns keep this genuinely centered in the window. */}
      <div className="min-w-0 justify-self-center hidden lg:block" style={{ maxWidth: 'min(24vw, 400px)' }}>
        <button
          type="button"
          onClick={previewing ? undefined : onOpenPageSettings}
          disabled={previewing || !onOpenPageSettings}
          className="flex min-h-[44px] min-w-[44px] w-max max-w-full flex-col justify-center text-left rounded-md px-1.5 enabled:hover:bg-[color:hsl(var(--editor-chrome-raised))] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-default"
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

      {/* Right — device switcher, Edit | Preview, the fixed Close-preview
          slot, ⋯ More, Publish. The slot is reserved in Edit too, so adding
          Close preview never moves the mode toggle under the pointer. */}
      <div className="flex items-center gap-1.5 xl:gap-2.5 shrink-0 justify-self-end text-[color:hsl(var(--editor-chrome-muted))]">
        <BuilderBreakpointSelector
          value={viewport === 'mobile' ? 'mobile' : previewDevice}
          onChange={onBreakpointChange}
          mode={mode}
          unseen={mobileUnseen ? ['mobile'] : []}
        />
        {onModeChange && <ModeToggle mode={mode} onChange={onModeChange} />}

        <div className="relative w-[136px] h-11 shrink-0">
          {previewing && (
            <button
              type="button"
              onClick={() => onModeChange?.('edit')}
              className="absolute right-0 top-1/2 -translate-y-1/2 inline-flex items-center gap-1.5 h-11 px-3.5 rounded-[8px] text-[13px] font-semibold text-white border border-white/25 hover:bg-[color:hsl(var(--editor-chrome-raised))] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary whitespace-nowrap"
              title="Back to editing (Esc)"
            >
              <X className="w-4 h-4" aria-hidden="true" /> Close preview
            </button>
          )}
        </div>

        <MoreMenu
          items={[
            { label: 'Outline', Icon: ListTree, onSelect: onToggleLayersPanel, pressed: !!showLayersPanel, disabled: previewing, title: 'Outline: every section and block on this page' },
            ...(onToggleInspector ? [{ label: 'Settings panel', Icon: PanelRight, onSelect: onToggleInspector, pressed: !!showInspector, disabled: previewing, title: showInspector ? 'Hide settings panel' : 'Show settings panel' }] : []),
            ...(onZoomFull && canvasScale < 0.995 ? [{ label: 'View at 100 % (hide panels)', Icon: ZoomIn, onSelect: onZoomFull, title: 'The page is scaled to fit beside the open panels' }] : []),
            { separator: true },
            { label: 'Keyboard shortcuts', Icon: CircleHelp, onSelect: onShowKeyboardHelp, title: 'Keyboard shortcuts (?)' },
            { label: 'Version history', Icon: History, onSelect: onShowVersionHistory },
            { label: templateSaving ? 'Saving template…' : 'Save as template', Icon: Copy, onSelect: onSaveTemplate, disabled: templateSaving },
            // Only once there is a live page to open (on a draft it was a 404).
            ...(hasPublishedSnapshot && isPublished ? [{ label: 'View live page', Icon: ExternalLink, onSelect: () => window.open(pageSlug === 'home' ? '/' : `/${pageSlug}`, '_blank') }] : []),
          ]}
        />

        {/* Publish — solid primary (the text + dot treatment was too quiet) */}
        <button
          onClick={onPublish}
          disabled={publishSaving}
          className="ml-1 inline-flex items-center justify-center h-11 min-w-[88px] px-4 rounded-[8px] bg-primary text-primary-foreground text-[13px] font-semibold shadow-sm hover:bg-primary-hover transition-colors disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[color:hsl(var(--editor-chrome))] whitespace-nowrap"
          title={status.changes ? 'Publish your changes to the public site' : 'Publish this page to the public site'}
        >
          {status.changes && !publishSaving && <span className="w-2 h-2 rounded-full bg-white mr-2" aria-hidden="true" />}
          {publishSaving ? 'Publishing…' : status.changes ? 'Publish changes' : 'Publish'}
        </button>
      </div>
    </div>
  );
}
