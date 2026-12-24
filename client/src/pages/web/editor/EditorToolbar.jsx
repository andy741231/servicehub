/**
 * EditorToolbar — the web editor's top bar, in three parts:
 *
 *   ← Pages  ≡ Home Page  Outline  ↶ ↷     Edit|Preview  devices     ✓ Saved · not live yet  Publish  ⋯
 *   the page, and the tools for it         how you look at it        getting it to the visitors
 *
 * Preview is for looking: the tools go, the other two parts stay where they are.
 * The one color in the bar is Publish, while there is something to publish.
 *
 * What is selected has its settings on the page itself (a block, a section), the
 * page has them at its name. That button and Outline light up while their panel
 * is open, and shut it again. Under 1200 px "Pages" and "Outline" are icons and
 * the state stands under the page's name. A 'small' window (WebEditor's `size`,
 * which the panels follow too) has the bar in two rows.
 *
 * The header and footer have the same bar, with less in it: they have no
 * settings of their own, no outline and no template (those without a handler).
 */
import { forwardRef } from 'react';
import { ArrowLeft, Check, CircleAlert, CircleHelp, Copy, createLucideIcon, ExternalLink, Eye, History, Loader2, MoreHorizontal, PencilLine, Redo2, SlidersHorizontal, Undo2, ZoomIn } from 'lucide-react';
import BuilderBreakpointSelector from '../../../components/builder/BuilderBreakpointSelector';
import BuilderHistoryControls from '../../../components/builder/BuilderHistoryControls';
import { PAGE_WORDS } from '../saving';
import EditorMenu from './EditorMenu';
import { pageState } from './pageState';

/** What the outline is: a section, and its blocks under it. */
const bullet = (x, y) => ['rect', { x, y, width: 4, height: 4, rx: 1.1, fill: 'currentColor', stroke: 'none', key: `${x} ${y}` }];
const OutlineIcon = createLucideIcon('page-outline', [
  bullet(2.5, 3), bullet(7, 10), bullet(7, 17),
  ['path', { d: 'M9.5 5H21M14 12h7M14 19h7', key: 'lines' }],
]);

const BarButton = forwardRef(function BarButton({ Icon, label, name = label, showLabel = true, ...props }, ref) {
  return (
    <button ref={ref} type="button" className="web-editor-tool" aria-label={name} {...props}>
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      {showLabel && <span className="max-w-[160px] truncate">{label}</span>}
    </button>
  );
});

const MODES = [
  ['edit', 'Edit', PencilLine, 'Make changes (Esc)'],
  ['live', 'Preview', Eye, 'What visitors will see (Ctrl+P)'],
];
const TO_PAGES = { label: 'Pages', title: 'Back to your pages. Your edits are saved.' };
const STATE_ICONS = { saving: Loader2, error: CircleAlert, saved: Check };

export default function EditorToolbar({
  size = 'wide', room = 1440, // the bar's width
  saveStatus, lastSavedAt, words = PAGE_WORDS, // what is edited, in a sentence
  onExit, back = TO_PAGES, mode = 'edit', onModeChange,
  canvasScale = 1, onZoomFull,
  pageTitle, pageSlug, hasPublishedSnapshot, isPublished, hasUnpublishedChanges = false, onTogglePageSettings, pageSettingsOpen = false,
  viewport, previewDevice, onBreakpointChange, mobileUnseen = false,
  onUndo, onRedo, canUndo, canRedo,
  onPublish, publishSaving,
  onSaveTemplate, templateSaving, onShowVersionHistory, onShowKeyboardHelp, liveLabel = 'View live page',
  onToggleOutline, outlineOpen, outlineButtonRef,
  demo = false, // the standalone demo page: publishing is simulated, the page's other actions are left out
}) {
  const previewing = mode === 'live';
  const small = size === 'small';
  const wide = size === 'wide';
  const modeWords = room >= 880 || (small && room >= 375);
  // Phones have room for Undo only, the smallest ones not even for that: what
  // is missing is in the ⋯ menu.
  const undoInMenu = room < 360;
  const redoInMenu = room < 480;
  const state = pageState({ demo, saveStatus, lastSavedAt, isPublished, hasPublishedSnapshot, hasUnpublishedChanges, words });
  const StateIcon = STATE_ICONS[state.tone];

  const history = [
    ...(undoInMenu ? [{ label: 'Undo', Icon: Undo2, onSelect: onUndo, disabled: !canUndo }] : []),
    ...(redoInMenu ? [{ label: 'Redo', Icon: Redo2, onSelect: onRedo, disabled: !canRedo }] : []),
  ];
  const menu = [
    ...(history.length ? [...history, { separator: true }] : []),
    ...(demo ? [] : [
      { label: 'Version history', Icon: History, onSelect: onShowVersionHistory },
      ...(onSaveTemplate ? [{ label: templateSaving ? 'Saving template…' : 'Save as template', Icon: Copy, onSelect: onSaveTemplate, disabled: templateSaving }] : []),
      // Only once there is a live page to open (on a draft it was a 404).
      ...(isPublished ? [{ label: liveLabel, Icon: ExternalLink, onSelect: () => window.open(pageSlug === 'home' ? '/' : `/${pageSlug}`, '_blank') }] : []),
      { separator: true },
    ]),
    ...(onZoomFull && canvasScale < 0.995 ? [{ label: 'View at 100% (hide panels)', Icon: ZoomIn, onSelect: onZoomFull, title: 'The page is scaled to fit beside the open panels' }] : []),
    { label: 'Keyboard shortcuts', Icon: CircleHelp, onSelect: onShowKeyboardHelp, shortcut: '?' },
  ];

  const status = (
    <span role="status" className="web-editor-status" data-testid="page-subtitle" data-tone={state.tone} title={state.hint}>
      {StateIcon ? <StateIcon className="web-editor-status-icon" aria-hidden="true" /> : <i aria-hidden="true" />}
      <span className="truncate">{state.text}</span>
    </span>
  );
  const name = <span className="truncate">{pageTitle || pageSlug}</span>;
  const title = (
    <div className="web-editor-title">
      {previewing || !onTogglePageSettings
        ? <span className="web-editor-title-text">{name}</span>
        : (
          <button type="button" onClick={onTogglePageSettings} aria-pressed={pageSettingsOpen} className="web-editor-title-text" title={pageSettingsOpen ? 'Hide the page settings' : 'Page settings'} aria-label={`Page settings: ${pageTitle || pageSlug}`}>
            <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />{name}
          </button>
        )}
      {!wide && status}
    </div>
  );
  const exit = !previewing && <BarButton Icon={ArrowLeft} label={demo ? 'Exit' : back.label} name="Exit editor" showLabel={wide} onClick={onExit} title={demo ? 'Save and close the demo' : back.title} />;
  const outline = !previewing && onToggleOutline && <BarButton ref={outlineButtonRef} Icon={OutlineIcon} label="Outline" showLabel={wide || (small && room >= 580)} aria-pressed={!!outlineOpen} onClick={onToggleOutline} title={outlineOpen ? 'Hide the outline' : 'Every section and block on this page'} />;
  const undoRedo = !previewing && !undoInMenu && (
    <span className="web-editor-history" data-undo-only={redoInMenu ? '' : undefined} data-keeps-popover="">
      <BuilderHistoryControls size="chrome" onUndo={onUndo} onRedo={onRedo} canUndo={canUndo} canRedo={canRedo} />
    </span>
  );
  const look = (
    <>
      <div role="group" aria-label="Edit or preview" className="web-editor-modes">
        {MODES.map(([id, label, Icon, hint]) => (
          <button key={id} type="button" aria-pressed={mode === id} aria-label={label} title={hint} onClick={() => { if (mode !== id) onModeChange?.(id); }}>
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            {modeWords && <span>{label}</span>}
          </button>
        ))}
      </div>
      <BuilderBreakpointSelector value={viewport === 'mobile' ? 'mobile' : previewDevice} onChange={onBreakpointChange} mode={mode} unseen={mobileUnseen ? ['mobile'] : []} />
    </>
  );
  const publish = (
    <button
      type="button"
      onClick={state.canPublish ? onPublish : undefined}
      disabled={publishSaving}
      aria-disabled={!state.canPublish || undefined}
      className="web-editor-publish"
      title={!state.canPublish ? 'Nothing new to publish' : demo ? 'Simulate publishing this demo. No live site changes.' : `Put ${words.this} live on the site`}
    >
      {publishSaving ? 'Publishing…' : 'Publish'}
    </button>
  );
  // It keeps its place in Preview, so Publish does too.
  const more = (
    <span className={previewing ? 'invisible' : undefined}>
      <EditorMenu label="More actions" title={onSaveTemplate ? 'History, template, shortcuts' : 'History, shortcuts'} items={menu} className="web-editor-tool web-editor-tool--square">
        <MoreHorizontal className="h-[18px] w-[18px]" aria-hidden="true" />
      </EditorMenu>
    </span>
  );

  return (
    <header className="web-editor-bar" data-editor-mode={mode} data-rows={small ? 2 : 1} data-wide={wide ? '' : undefined}>
      {small ? (
        <>
          <div className="web-editor-bar-row">{exit}{title}<span className="flex-1" />{publish}{more}</div>
          <div className="web-editor-bar-row">{outline}{undoRedo}<span className="flex-1" />{look}</div>
        </>
      ) : (
        <>
          <div className="web-editor-bar-start">{exit}{title}{outline}{undoRedo}</div>
          <div className="web-editor-bar-middle">{look}</div>
          <div className="web-editor-bar-end">{wide && status}{publish}{more}</div>
        </>
      )}
    </header>
  );
}
