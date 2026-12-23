/**
 * EditorToolbar — the web editor's top bar.
 *
 *   ← Exit  Outline  Page title ⌄       ↶ ↷  devices       Settings  Preview  Publish  ⋯
 *                    ● Live
 *
 * Outline and Settings each sit above the panel they open. Below 1050 px Exit,
 * Outline and Settings are icons only. A 'small' window (WebEditor's `size`,
 * which the panels follow too) has the bar in two rows.
 */
import { forwardRef } from 'react';
import { ArrowLeft, ChevronDown, CircleHelp, Copy, ExternalLink, History, ListTree, MoreHorizontal, Redo2, RotateCw, SlidersHorizontal, Undo2, ZoomIn } from 'lucide-react';
import BuilderBreakpointSelector from '../../../components/builder/BuilderBreakpointSelector';
import BuilderHistoryControls from '../../../components/builder/BuilderHistoryControls';
import BuilderSaveStatus from '../../../components/builder/BuilderSaveStatus';
import EditorMenu from './EditorMenu';

const BarButton = forwardRef(function BarButton({ Icon, label, name = label, showLabel = true, ...props }, ref) {
  return (
    <button ref={ref} type="button" className="web-editor-tool" aria-label={name} {...props}>
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      {showLabel && <span>{label}</span>}
    </button>
  );
});

/** What visitors get of this page now: [the words, the colour of the dot]. */
function publicationOf({ demo, isPublished, hasPublishedSnapshot, hasUnpublishedChanges }) {
  if (demo && !hasPublishedSnapshot) return ['Draft saved', ''];
  if (isPublished || demo) return hasUnpublishedChanges ? ['Changes not published', 'changes'] : [demo ? 'Live in demo' : 'Live', 'live'];
  return [hasPublishedSnapshot ? 'Unpublished · hidden from the site' : 'Draft · not published', ''];
}

export default function EditorToolbar({
  size = 'wide', windowWidth = 1440,
  saveStatus, lastSavedAt, saveRef,
  onExit, mode = 'edit', onModeChange,
  canvasScale = 1, onZoomFull,
  pageTitle, pageSlug, hasPublishedSnapshot, isPublished, hasUnpublishedChanges = false, onOpenPageSettings,
  viewport, previewDevice, onBreakpointChange, mobileUnseen = false,
  onUndo, onRedo, canUndo, canRedo,
  onPublish, publishSaving,
  onSaveTemplate, templateSaving, onShowVersionHistory, onShowKeyboardHelp,
  onToggleOutline, outlineOpen, outlineButtonRef,
  onToggleSettings, settingsOpen,
  demo = false, // the standalone demo page: publishing is simulated, the page's other actions are left out
}) {
  const previewing = mode === 'live';
  const small = size === 'small';
  const roomy = windowWidth >= 1050;
  const words = roomy || small;
  // Phones have room for Undo only, the smallest ones not even for that: what
  // is missing is in the ⋯ menu.
  const undoInMenu = windowWidth < 360;
  const redoInMenu = windowWidth < 480;
  const [publication, dot] = publicationOf({ demo, isPublished, hasPublishedSnapshot, hasUnpublishedChanges });
  const saveNews = ['dirty', 'saving', 'error'].includes(saveStatus);
  const publishLabel = publishSaving ? 'Publishing…' : roomy && !demo && isPublished && hasUnpublishedChanges ? 'Publish changes' : 'Publish';

  const history = [
    ...(undoInMenu ? [{ label: 'Undo', Icon: Undo2, onSelect: onUndo, disabled: !canUndo || previewing }] : []),
    ...(redoInMenu ? [{ label: 'Redo', Icon: Redo2, onSelect: onRedo, disabled: !canRedo || previewing }] : []),
  ];
  const menu = [
    ...(saveStatus === 'error' ? [{ label: 'Retry save', Icon: RotateCw, onSelect: () => saveRef.current?.() }] : []),
    ...(history.length ? [...history, { separator: true }] : []),
    ...(demo ? [] : [
      { label: 'Version history', Icon: History, onSelect: onShowVersionHistory },
      { label: templateSaving ? 'Saving template…' : 'Save as template', Icon: Copy, onSelect: onSaveTemplate, disabled: templateSaving },
      // Only once there is a live page to open (on a draft it was a 404).
      ...(isPublished ? [{ label: 'View live page', Icon: ExternalLink, onSelect: () => window.open(pageSlug === 'home' ? '/' : `/${pageSlug}`, '_blank') }] : []),
      { separator: true },
    ]),
    ...(onZoomFull && canvasScale < 0.995 ? [{ label: 'View at 100% (hide panels)', Icon: ZoomIn, onSelect: onZoomFull, title: 'The page is scaled to fit beside the open panels' }] : []),
    { label: 'Keyboard shortcuts', Icon: CircleHelp, onSelect: onShowKeyboardHelp, shortcut: '?' },
  ];

  const exit = <BarButton Icon={ArrowLeft} label="Exit" name="Exit editor" showLabel={roomy} onClick={onExit} title={demo ? 'Save and close the demo' : 'Save and return to Pages'} />;
  const outline = <BarButton ref={outlineButtonRef} Icon={ListTree} label="Outline" showLabel={words} aria-pressed={!!outlineOpen && !previewing} onClick={onToggleOutline} disabled={previewing} title={outlineOpen ? 'Hide the outline' : 'Every section and block on this page'} />;
  const settings = <BarButton Icon={SlidersHorizontal} label="Settings" showLabel={words} aria-pressed={!!settingsOpen && !previewing} onClick={onToggleSettings} disabled={previewing} title={settingsOpen ? 'Hide the settings' : 'Settings of what you select'} />;
  const title = (
    <button
      type="button"
      onClick={onOpenPageSettings}
      disabled={previewing || !onOpenPageSettings}
      className="web-editor-title"
      title={previewing ? undefined : 'Page settings'}
      aria-label={`Page settings: ${pageTitle || pageSlug}`}
    >
      <span className="web-editor-title-text"><span className="truncate">{pageTitle || pageSlug}</span><ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" /></span>
      <span className="web-editor-status on-editor-chrome" data-testid="page-subtitle" data-tone={saveNews ? undefined : dot}>
        {saveNews
          ? <BuilderSaveStatus status={saveStatus} lastSavedAt={lastSavedAt} />
          : <><i aria-hidden="true" />{publication}{saveStatus === 'saved' && ' · Saved'}</>}
      </span>
    </button>
  );
  const undoRedo = !undoInMenu && (
    <span className={`web-editor-history ${previewing ? 'invisible' : ''}`} data-undo-only={redoInMenu ? '' : undefined}>
      <BuilderHistoryControls size="chrome" onUndo={onUndo} onRedo={onRedo} canUndo={canUndo} canRedo={canRedo} />
    </span>
  );
  const devices = <BuilderBreakpointSelector value={viewport === 'mobile' ? 'mobile' : previewDevice} onChange={onBreakpointChange} mode={mode} unseen={mobileUnseen ? ['mobile'] : []} />;
  const preview = (
    <button type="button" onClick={() => onModeChange?.(previewing ? 'edit' : 'live')} className="web-editor-preview" aria-label={previewing ? 'Back to editor' : 'Preview'} title={previewing ? 'Back to editing (Esc)' : 'See the page as visitors will (Ctrl+P)'}>
      {previewing ? (small ? 'Back' : 'Back to editor') : 'Preview'}
    </button>
  );
  const publish = (
    <button type="button" onClick={onPublish} disabled={publishSaving} className="web-editor-publish" title={demo ? 'Simulate publishing this demo. No live site changes.' : 'Put this page live on the site'}>
      {publishLabel}
    </button>
  );
  const more = (
    <EditorMenu label="More actions" title="History, template, shortcuts" items={menu} className="web-editor-tool web-editor-tool--square">
      <MoreHorizontal className="h-[18px] w-[18px]" aria-hidden="true" />
    </EditorMenu>
  );

  return (
    <header className="web-editor-bar" data-editor-mode={mode} data-rows={small ? 2 : 1} data-roomy={roomy ? '' : undefined}>
      {small ? (
        <>
          <div className="web-editor-bar-row">{exit}{title}<span className="flex-1" />{preview}{publish}{more}</div>
          <div className="web-editor-bar-row">{outline}{settings}{undoRedo}<span className="flex-1" />{devices}</div>
        </>
      ) : (
        <>
          <div className="web-editor-bar-start">{exit}{outline}{title}</div>
          <div className="web-editor-bar-middle">{undoRedo}{devices}</div>
          <div className="web-editor-bar-end">{settings}{preview}{publish}{more}</div>
        </>
      )}
    </header>
  );
}
