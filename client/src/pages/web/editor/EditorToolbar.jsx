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
import { Copy, History, ListTree, ExternalLink, MoreHorizontal, CircleHelp, PanelRight, X, Check, ZoomIn, ChevronDown, RotateCw, Undo2, Redo2, Monitor, Tablet, Smartphone } from 'lucide-react';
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
function MoreMenu({ items, buttonRef }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const internalButtonRef = useRef(null);
  const btnRef = buttonRef || internalButtonRef;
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
                onClick={() => { btnRef.current?.focus({ preventScroll: true }); setOpen(false); onSelect?.(); }}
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
 * Page-level actions shared by the classic ⋯ menu and the new layout's —
 * one definition so the two chromes can't drift apart.
 */
const getPageActions = ({ onShowVersionHistory, onSaveTemplate, templateSaving, isPublished, pageSlug }) => [
  { label: 'Version history', Icon: History, onSelect: onShowVersionHistory },
  { label: templateSaving ? 'Saving template…' : 'Save as template', Icon: Copy, onSelect: onSaveTemplate, disabled: templateSaving },
  // Only once there is a live page to open (on a draft it was a 404).
  ...(isPublished ? [{ label: 'View live page', Icon: ExternalLink, onSelect: () => window.open(pageSlug === 'home' ? '/' : `/${pageSlug}`, '_blank') }] : []),
];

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

/**
 * The default layout's top bar (also the standalone demo's, `sandbox`): one row
 * on wide windows, two below 1050px (prototype.css). Phones have room for Undo
 * only from 360px; Redo — and Undo below that — are in the ⋯ menu.
 */
function PrototypeToolbar({
  saveStatus, lastSavedAt, saveRef,
  onExit, exitButtonRef, mode = 'edit', onModeChange,
  canvasScale = 1, onZoomFull,
  pageTitle, pageSlug, hasPublishedSnapshot, isPublished, hasUnpublishedChanges = false, onOpenPageSettings,
  viewport, previewDevice, onBreakpointChange, mobileUnseen = false,
  onUndo, onRedo, canUndo, canRedo,
  onPublish, publishSaving,
  onShowVersionHistory, onSaveTemplate, templateSaving,
  onShowKeyboardHelp, moreButtonRef,
  onToggleLayersPanel, showLayersPanel, outlineButtonRef,
  onToggleInspector, showInspector,
  windowWidth = 1440,
  // sandbox = the standalone demo (simulated labels, no real page actions);
  // onToggleLayout = switch to the classic chrome.
  sandbox = false,
  onToggleLayout,
}) {
  const previewing = mode === 'live';
  const publishLabel = publishSaving ? 'Publishing…' : (!sandbox && isPublished && hasUnpublishedChanges ? 'Publish changes' : 'Publish');
  const publicationLabel = sandbox
    ? (!hasPublishedSnapshot
      ? 'Draft saved'
      : hasUnpublishedChanges
        ? 'Changes not published'
        : isPublished ? 'Live in demo' : 'Draft saved')
    : (!isPublished
      ? (hasPublishedSnapshot ? 'Unpublished · hidden from the site' : 'Draft · not published')
      : hasUnpublishedChanges ? 'Changes not published' : 'Live');
  const statusClass = publicationLabel === 'Live in demo' || publicationLabel === 'Live'
    ? 'prototype-status--live'
    : publicationLabel === 'Changes not published' ? 'prototype-status--changes' : '';
  const saveState = saveStatus === 'dirty' || saveStatus === 'saving' || saveStatus === 'error';
  const pageActions = sandbox ? [] : getPageActions({ onShowVersionHistory, onSaveTemplate, templateSaving, isPublished, pageSlug });
  const menuItems = [
    ...(saveStatus === 'error' ? [{ label: 'Retry save', Icon: RotateCw, onSelect: () => saveRef.current?.() }] : []),
    ...(windowWidth < 600 ? [
      ...(windowWidth < 360 ? [{ label: 'Undo', Icon: Undo2, onSelect: onUndo, disabled: !canUndo || previewing }] : []),
      { label: 'Redo', Icon: Redo2, onSelect: onRedo, disabled: !canRedo || previewing },
      { separator: true },
    ] : []),
    { label: 'Keyboard shortcuts', Icon: CircleHelp, onSelect: onShowKeyboardHelp, title: 'Keyboard shortcuts (?)' },
    ...(onZoomFull && canvasScale < 0.995 ? [{ label: 'View at 100 % (hide panels)', Icon: ZoomIn, onSelect: onZoomFull, title: 'The page is scaled to fit beside the open panels' }] : []),
    ...(pageActions.length ? [{ separator: true }, ...pageActions] : []),
    ...(onToggleLayout ? [{ label: 'Use classic layout', Icon: PanelRight, onSelect: onToggleLayout }] : []),
  ];

  return (
    <div className="prototype-toolbar" data-editor-mode={mode}>
      <div className="prototype-identity">
        <button
          type="button"
          ref={exitButtonRef}
          onClick={onExit}
          className="prototype-exit"
          title={sandbox ? 'Save and close the demo' : 'Save and return to Pages'}
          aria-label="Exit editor"
        >
          Exit
        </button>
        <button
          type="button"
          onClick={previewing ? undefined : onOpenPageSettings}
          disabled={previewing || !onOpenPageSettings}
          className="prototype-title-button"
          title={previewing ? undefined : 'Page settings'}
          aria-label={`Page settings: ${pageTitle || pageSlug}`}
        >
          <span className="prototype-title-copy">
            <span className="prototype-title-text">{pageTitle || pageSlug}</span>
            <span className={`prototype-status on-editor-chrome ${statusClass}`} data-testid="page-subtitle">
              {saveState
                ? <BuilderSaveStatus status={saveStatus} lastSavedAt={lastSavedAt} />
                : publicationLabel}
            </span>
          </span>
          <ChevronDown className="prototype-title-chevron" aria-hidden="true" />
        </button>
        {sandbox && <span className="prototype-badge">Prototype</span>}
      </div>

      <div className="prototype-tools" role="group" aria-label="Editor panels">
        <button
          type="button"
          ref={outlineButtonRef}
          className="prototype-tool"
          aria-pressed={!!showLayersPanel}
          onClick={onToggleLayersPanel}
          disabled={previewing}
        >
          <ListTree className="w-4 h-4" aria-hidden="true" /> Outline
        </button>
        <button
          type="button"
          className="prototype-tool"
          aria-pressed={!!showInspector}
          onClick={onToggleInspector}
          disabled={previewing}
        >
          <PanelRight className="w-4 h-4" aria-hidden="true" /> Settings
        </button>
        <span className={`prototype-history ${previewing ? 'invisible' : ''}`}>
          <BuilderHistoryControls size="chrome" onUndo={onUndo} onRedo={onRedo} canUndo={canUndo} canRedo={canRedo} />
        </span>
      </div>

      <div className="prototype-breakpoints">
        <BuilderBreakpointSelector
          value={viewport === 'mobile' ? 'mobile' : previewDevice}
          onChange={onBreakpointChange}
          mode={mode}
          unseen={mobileUnseen ? ['mobile'] : []}
        />
      </div>

      <div className="prototype-actions">
        <button
          type="button"
          onClick={() => onModeChange?.(previewing ? 'edit' : 'live')}
          className="prototype-preview-button"
          aria-label={previewing ? 'Back to editor' : 'Preview'}
          title={previewing ? 'Back to editing (Esc)' : sandbox ? 'Preview the demo page (Ctrl+P)' : 'Preview the page (Ctrl+P)'}
        >
          <span className="prototype-action-label">{previewing ? 'Back to editor' : 'Preview'}</span>
          <span className="prototype-action-label-phone" aria-hidden="true">{previewing ? 'Back' : 'Preview'}</span>
        </button>
        <button
          type="button"
          onClick={onPublish}
          disabled={publishSaving}
          className="prototype-publish"
          aria-label={publishLabel}
          title={sandbox ? 'Simulate publishing this demo. No live site changes.' : 'Publish this page'}
        >
          <Check className="prototype-publish-icon w-4 h-4" aria-hidden="true" />
          <span className="prototype-publish-label">{publishLabel}</span>
          <span className="prototype-publish-label-phone" aria-hidden="true">Publish</span>
        </button>
        <MoreMenu buttonRef={moreButtonRef} items={menuItems} />
      </div>
    </div>
  );
}

export default function EditorToolbar({
  // Save
  saveStatus, lastSavedAt, onSave, saveRef,
  // Exit / mode ('edit' | 'live')
  onExit, exitButtonRef, mode = 'edit', onModeChange,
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
  onShowVersionHistory, onShowKeyboardHelp, moreButtonRef,
  onToggleLayersPanel, showLayersPanel, outlineButtonRef,
  onToggleInspector, showInspector,
  // Toast (for template save feedback)
  toast,
  // prototype = the default layout's bar; false = the classic one.
  prototype = false,
  windowWidth = 1440,
  // sandbox = the standalone demo; onToggleLayout = switch between the two.
  sandbox = false,
  onToggleLayout,
}) {
  if (prototype) {
    return (
      <PrototypeToolbar
        saveStatus={saveStatus}
        lastSavedAt={lastSavedAt}
        onSave={onSave}
        saveRef={saveRef}
        onExit={onExit}
        exitButtonRef={exitButtonRef}
        mode={mode}
        onModeChange={onModeChange}
        canvasScale={canvasScale}
        onZoomFull={onZoomFull}
        pageTitle={pageTitle}
        pageSlug={pageSlug}
        hasPublishedSnapshot={hasPublishedSnapshot}
        isPublished={isPublished}
        hasUnpublishedChanges={hasUnpublishedChanges}
        onOpenPageSettings={onOpenPageSettings}
        viewport={viewport}
        previewDevice={previewDevice}
        onBreakpointChange={onBreakpointChange}
        mobileUnseen={mobileUnseen}
        onUndo={onUndo}
        onRedo={onRedo}
        canUndo={canUndo}
        canRedo={canRedo}
        onPublish={onPublish}
        publishSaving={publishSaving}
        onShowVersionHistory={onShowVersionHistory}
        onSaveTemplate={onSaveTemplate}
        templateSaving={templateSaving}
        onShowKeyboardHelp={onShowKeyboardHelp}
        moreButtonRef={moreButtonRef}
        onToggleLayersPanel={onToggleLayersPanel}
        showLayersPanel={showLayersPanel}
        outlineButtonRef={outlineButtonRef}
        onToggleInspector={onToggleInspector}
        showInspector={showInspector}
        windowWidth={windowWidth}
        sandbox={sandbox}
        onToggleLayout={onToggleLayout}
      />
    );
  }
  const previewing = mode === 'live';
  // Narrow windows: everything the bar can't fit moves to ⋯ (it used to slide
  // under its neighbours, out of reach). Tablets drop the reserved Close
  // preview slot, the page title and the wording of the save status; phones
  // keep Exit, Undo, Preview, ⋯ and Publish.
  const narrow = windowWidth < 1024;
  const phone = windowWidth < 600;
  const device = viewport === 'mobile' ? 'mobile' : previewDevice;
  // Publish state (UX plan 5.3): Live · Changes not published · Draft.
  const status = !isPublished
    ? { label: hasPublishedSnapshot ? 'Unpublished · hidden from the site' : 'Draft · not published', dot: 'hsl(var(--editor-chrome-muted))', changes: false }
    : hasUnpublishedChanges
      ? { label: 'Changes not published', dot: '#f5b544', changes: true }
      : { label: 'Live', dot: 'hsl(var(--editor-success))', changes: false };
  return (
    <div
      className="sticky top-0 z-40 grid items-center gap-2 xl:gap-4 px-3 xl:px-5 text-[13px]"
      style={{ height: 52, gridTemplateColumns: narrow ? '1fr auto' : '1fr auto 1fr', background: 'hsl(var(--editor-chrome))', color: 'hsl(var(--editor-chrome-text))' }}
      data-editor-mode={mode}
    >
      {/* Left — Exit, autosave status, undo/redo. Preview keeps the history
          controls' room but takes them out of the accessibility tree. */}
      <div className="flex items-center gap-1.5 xl:gap-3 min-w-0 justify-self-start overflow-hidden">
        <button
          ref={exitButtonRef}
          onClick={onExit}
          className="text-[color:hsl(var(--editor-chrome-muted))] hover:text-white transition-colors text-[13px] px-2 xl:px-3 py-2 rounded min-h-[44px] min-w-[44px] flex items-center shrink-0 focus:outline-none focus:ring-2 focus:ring-primary"
          title="Save and return to Pages"
          aria-label="Exit editor"
        >
          Exit
        </button>
        <div className="on-editor-chrome flex justify-center shrink-0 whitespace-nowrap">
          <BuilderSaveStatus
            status={saveStatus}
            lastSavedAt={lastSavedAt}
            compact={narrow}
            onRetry={phone ? null : () => saveRef.current()}
          />
        </div>
        <div className={`shrink-0 ${previewing ? 'invisible' : ''}`}>
          {phone
            ? <button type="button" onClick={onUndo} disabled={!canUndo} className={`${chromeIcon} disabled:opacity-30`} title="Undo (Ctrl+Z)" aria-label="Undo"><Undo2 className="h-4 w-4" /></button>
            : <BuilderHistoryControls size="chrome" onUndo={onUndo} onRedo={onRedo} canUndo={canUndo} canRedo={canRedo} />}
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
        {!phone && (
          <BuilderBreakpointSelector
            value={device}
            onChange={onBreakpointChange}
            mode={mode}
            unseen={mobileUnseen ? ['mobile'] : []}
          />
        )}
        {!phone && onModeChange && <ModeToggle mode={mode} onChange={onModeChange} />}
        {phone && onModeChange && (
          <button type="button" onClick={() => onModeChange(previewing ? 'edit' : 'live')} className="h-11 px-2 rounded-md text-[13px] font-semibold text-white">
            {previewing ? 'Edit' : 'Preview'}
          </button>
        )}

        {!narrow && <div className="relative w-[136px] h-11 shrink-0">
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
        </div>}

        <MoreMenu
          buttonRef={moreButtonRef}
          items={[
            ...(phone ? [
              { label: 'Redo', Icon: Redo2, onSelect: onRedo, disabled: !canRedo || previewing },
              ...[['desktop', 'Desktop view', Monitor], ['tablet', 'Tablet preview', Tablet], ['mobile', 'Mobile view', Smartphone]]
                .map(([id, label, Icon]) => ({ label, Icon, onSelect: () => onBreakpointChange(id), pressed: device === id })),
              { separator: true },
            ] : []),
            { label: 'Outline', Icon: ListTree, onSelect: onToggleLayersPanel, pressed: !!showLayersPanel, disabled: previewing, title: 'Outline: every section and block on this page' },
            ...(onToggleInspector ? [{ label: 'Settings panel', Icon: PanelRight, onSelect: onToggleInspector, pressed: !!showInspector, disabled: previewing, title: showInspector ? 'Hide settings panel' : 'Show settings panel' }] : []),
            ...(onZoomFull && canvasScale < 0.995 ? [{ label: 'View at 100 % (hide panels)', Icon: ZoomIn, onSelect: onZoomFull, title: 'The page is scaled to fit beside the open panels' }] : []),
            { separator: true },
            { label: 'Keyboard shortcuts', Icon: CircleHelp, onSelect: onShowKeyboardHelp, title: 'Keyboard shortcuts (?)' },
            ...getPageActions({ onShowVersionHistory, onSaveTemplate, templateSaving, isPublished, pageSlug }),
            ...(onToggleLayout ? [{ label: 'Use the new layout', Icon: PanelRight, onSelect: onToggleLayout }] : []),
          ]}
        />

        {/* Publish — solid primary (the text + dot treatment was too quiet) */}
        <button
          onClick={onPublish}
          disabled={publishSaving}
          className="ml-1 inline-flex items-center justify-center h-11 min-w-[72px] lg:min-w-[88px] px-3 lg:px-4 rounded-[8px] bg-primary text-primary-foreground text-[13px] font-semibold shadow-sm hover:bg-primary-hover transition-colors disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[color:hsl(var(--editor-chrome))] whitespace-nowrap"
          title={status.changes ? 'Publish your changes to the public site' : 'Publish this page to the public site'}
        >
          {status.changes && !publishSaving && <span className="w-2 h-2 rounded-full bg-white mr-2" aria-hidden="true" />}
          {publishSaving ? 'Publishing…' : status.changes && !narrow ? 'Publish changes' : 'Publish'}
        </button>
      </div>
    </div>
  );
}
