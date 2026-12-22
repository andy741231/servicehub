import { useState, useEffect, useRef, useCallback, Fragment } from 'react';
import { useParams, useNavigate, useBlocker } from 'react-router-dom';
import { Plus, Rows3, AlertCircle } from 'lucide-react';
import api from '../../../utils/api';
import { useConfirm, usePrompt } from '../../../components/Dialog';
import { useToast } from '../../../components/Toast';
import EditorToolbar from './EditorToolbar';
import EditorDialogs from './EditorDialogs';
import BlockPicker from './BlockPicker';
import SectionPicker from './SectionPicker';
import { sectionFromTemplate, sectionToSaved } from './sectionTemplates';
import { sectionColumns, columnSpan, restack, restackSection, fitColumns, columnOf, DEFAULT_COLUMNS, newBlockColumns, naturalSlot, shortestColumn } from './fluid/columnLayout';
import LayersPanel from './LayersPanel';
import EditorInspector from './EditorInspector';
import { layerOrder } from './blockPanelRules';
import { withoutButtonColors } from '../../../site/buttonStyle';
import InspectorPopover from './InspectorPopover';
import EditorTooltips from './EditorTooltips';
import LayoutsPopover from './LayoutsPopover';
import CanvasFrame from './CanvasFrame';
import EditorErrorBoundary from './EditorErrorBoundary';
import WebVersionHistoryPanel from '../WebVersionHistoryPanel';
import { DEFAULT_SECTION, LEGACY_TEXT_STARTER, makeDefaultBlockContent, createBlock, createSection, duplicateBlock as duplicateBlockEntity, duplicateSection as duplicateSectionEntity, autoStackFluid, blockCatalogEntry, naturalCols, wantsFullSection, newSectionConfig, fullBleedPatch, sectionName, sectionLabel } from './editorUtils';
import { resolveSiteTokens, siteThemeStyle, useSiteFonts } from '../../../site/siteTheme';
import SiteSections, { mobilePlacements, isMobileAuto, MOBILE_GRID_COLUMNS } from '../../../site/SiteSections';
import { SiteHeader, SiteFooter } from '../../../site/SiteChrome';
import FluidSection from './fluid/FluidSection.jsx';
import SectionGap from './fluid/SectionGap.jsx';
import { copyBlocks, copyStyle as copyBlockStyle, pasteBlocks, BlockClipboardContext } from './blockClipboard';
import { isTypingTarget, isTextEntryTarget } from './editorUtils';
import { blockTypeLabel } from './BlockSettingsPanel';
// New-layout chrome styles: scoped to [data-editor-prototype] / .prototype-*
// so importing them in the real app is inert unless the layout is mounted.
import './prototype/prototype.css';

// Save / restore responses carry the page only. Keep the site context loaded
// with it (theme, nav, and the shared header/footer the canvas shows) — the
// canvas used to switch to the page's own empty header/footer after the first
// autosave.
const SITE_CONTEXT_KEYS = ['siteStyle', 'nav', 'navSettings', 'siteHeader', 'siteFooter', 'headerFooterLive'];
const keepSiteContext = (prev, data) => ({
  ...data,
  ...Object.fromEntries(SITE_CONTEXT_KEYS.map((k) => [k, data?.[k] ?? prev?.[k]])),
});

// Which layout the editor opens in, and whether its side panels were left
// collapsed. Remembered per browser (a convenience — storage may be missing).
const LAYOUT_KEY = 'webEditor.layout'; // 'classic' = opted out of the default layout
const OUTLINE_KEY = 'webEditor.outlinePanel'; // '0' = collapsed
const SETTINGS_KEY = 'webEditor.settingsPanel'; // '1' = open
const readPref = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const writePref = (key, value) => { try { localStorage.setItem(key, value); } catch { /* ignore */ } };
const WIDE = 1050; // narrower, the side panels stack above the page (prototype.css)

const MAX_HISTORY = 50; // Bound undo history to prevent memory growth

/**
 * Site header/footer shown on the canvas for context (read-only). They're
 * shared by every page and edited on the Header & Footer screen; hovering
 * offers a link there (new tab, so unsaved canvas edits are never lost).
 */
function SiteFrame({ label, note, prototype = false, children }) {
  return (
    <div className="site-editor-frame">
      <div className="site-editor-frame-content" inert="" aria-hidden="true">{children}</div>
      {!prototype && (
        <div className="site-editor-frame-cta site-editor-chrome">
          <a
            href="/hub-admin/web/header-footer"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white text-text-base text-xs font-semibold shadow-[0_2px_8px_rgba(16,20,30,0.18)] hover:text-primary"
          >
            Edit {label.toLowerCase()} · <span className="font-normal text-muted">{note}</span>
          </a>
        </div>
      )}
    </div>
  );
}

export default function WebEditor({ prototype: sandbox = false } = {}) {
  const { slug: routeSlug } = useParams();
  // sandbox = the standalone demo (editor-preview.html): fake adapter, demo
  // slug, simulated publish. `prototype` below is the flag for the default
  // layout (outline, page and settings side by side; it began as that demo).
  // The classic layout stays available from the ⋯ menu: "Use classic layout".
  const allowLayoutSwitch = !sandbox;
  const [newLayoutEnabled, setNewLayoutEnabled] = useState(() => readPref(LAYOUT_KEY) !== 'classic');
  const prototype = sandbox || newLayoutEnabled;
  const pageSlug = sandbox ? 'editor-demo' : routeSlug || 'home';
  const prototypeWide = prototype && document.documentElement.clientWidth >= WIDE;
  // Panel choices only stick in the real editor, at widths where they dock.
  // The outline starts open; Settings stays shut until you ask for it (a
  // block's or section's Settings button, or the one in the top bar).
  const panelPref = (key) => sandbox || (key === SETTINGS_KEY ? readPref(key) === '1' : readPref(key) !== '0');
  const rememberPanel = (key, open) => { if (prototype && !sandbox && windowWidth >= WIDE) writePref(key, open ? '1' : '0'); };

  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null); // { status, message } | null
  const [saving, setSaving] = useState(false);
  const [pageData, setPageData] = useState(null);
  // sections is the canonical top-level state; blocks is kept only for legacy grid nested blocks
  const [sections, setSections] = useState([]);
  const [header, setHeader] = useState({ logo: { text: '', imageUrl: '' }, navigation: [], styles: {} });
  const [footer, setFooter] = useState({ sections: [], copyright: '', styles: {} });
  const [previewDevice, setPreviewDevice] = useState('desktop');
  // Block palette: { sectionIndex, colIndex (for multi-col) }
  const [blockPaletteTarget, setBlockPaletteTarget] = useState(null);
  // Section modal: null = closed, number = insert after that index (-1 = at top)
  const [addSectionAfterIndex, setAddSectionAfterIndex] = useState(null);
  const [saveStatus, setSaveStatus] = useState('clean'); // 'clean' | 'dirty' | 'saving' | 'saved' | 'error'
  const [lastSavedAt, setLastSavedAt] = useState(null);
  // Why the last save failed: { transient, code, message, blockId, blockType }.
  // Transient (offline / server error) → keep retrying; anything else can't
  // succeed by retrying, so the banner explains it and offers a way out.
  const [saveError, setSaveError] = useState(null);
  const [isPublished, setIsPublished] = useState(true);
  // Undo history lives in a ref (always current — no stale closures from
  // keyboard handlers or timers); historyVersion re-renders undo/redo buttons.
  const historyRef = useRef({ entries: [], index: -1 });
  const [, setHistoryVersion] = useState(0);
  const syncHistoryState = () => setHistoryVersion((v) => v + 1);
  const pendingHistoryRef = useRef(null); // latest uncommitted typing state
  const historyTimerRef = useRef(null);
  // These helpers touch only refs + stable setters, so it is safe to call
  // them from timers or handlers created in an earlier render.
  const pushHistoryEntry = (entry) => {
    const h = historyRef.current;
    const entries = h.entries.slice(0, h.index + 1);
    entries.push(entry);
    while (entries.length > MAX_HISTORY) entries.shift();
    historyRef.current = { entries, index: entries.length - 1 };
    syncHistoryState();
  };
  const flushPendingHistory = () => {
    clearTimeout(historyTimerRef.current);
    historyTimerRef.current = null;
    const pending = pendingHistoryRef.current;
    if (!pending) return;
    pendingHistoryRef.current = null;
    pushHistoryEntry(pending);
  };
  const cancelPendingHistory = () => {
    clearTimeout(historyTimerRef.current);
    historyTimerRef.current = null;
    pendingHistoryRef.current = null;
  };
  // Fold an automatic follow-up (a block fitting its content after a layout
  // change) into the latest step, so one Undo reverts the user's action and
  // its consequences — it used to take two, the first undoing only the fit.
  const amendHistory = (entry) => {
    if (pendingHistoryRef.current) { pendingHistoryRef.current = entry; return; }
    const h = historyRef.current;
    if (!h.entries.length) { pushHistoryEntry(entry); return; }
    const entries = h.entries.slice(0, h.index + 1);
    entries[entries.length - 1] = entry;
    historyRef.current = { entries, index: entries.length - 1 };
    syncHistoryState();
  };
  const resetHistory = (entry) => {
    cancelPendingHistory();
    historyRef.current = { entries: [entry], index: 0 };
    syncHistoryState();
  };
  useEffect(() => () => clearTimeout(historyTimerRef.current), []);
  const [showKeyboardHelp, setShowKeyboardHelp] = useState(false);
  const [showVersionHistory, setShowVersionHistory] = useState(false);
  const [showLayersPanel, setShowLayersPanel] = useState(() => prototypeWide && panelPref(OUTLINE_KEY));
  const [announcement, setAnnouncement] = useState(''); // screen-reader-only live region
  const [templateSaving, setTemplateSaving] = useState(false);
  const [lastChangeTime, setLastChangeTime] = useState(0);
  // Opening a page goes straight into editing; 'live' is the chrome-free preview,
  // which ?preview=1 starts in ("Preview" on a draft, Pages screen).
  const [viewMode, setViewMode] = useState(() => (new URLSearchParams(window.location.search).has('preview') ? 'live' : 'edit'));
  const [canvasScale, setCanvasScale] = useState(1); // zoom readout (UX plan 2.6)
  // Unchecked phone layout (Squarespace comparison P3-17): desktop edits that
  // move, add, remove or resize blocks restack the phone layout; Mobile gets
  // a dot until you look at it. The signature covers desktop placements only.
  const [mobileSeenSig, setMobileSeenSig] = useState(null);
  const navigate = useNavigate();
  // Last state known to match the server — "Exit without saving" restores it.
  const savedSnapshotRef = useRef(null);
  const [hasPublishedSnapshot, setHasPublishedSnapshot] = useState(false);
  // Draft differs from what visitors see (server-computed; UX plan 5.3).
  const [hasUnpublishedChanges, setHasUnpublishedChanges] = useState(false);
  const [publishSaving, setPublishSaving] = useState(false);
  const [viewport, setViewport] = useState(() => (
    prototype && document.documentElement.clientWidth < 600 ? 'mobile' : 'desktop'
  )); // 'desktop' | 'mobile'
  const saveRef = useRef();
  const exitButtonRef = useRef(null);
  const moreActionsRef = useRef(null);
  const outlineButtonRef = useRef(null);
  // Classic panel open states remembered while the new layout is opted in —
  // switching back restores them without touching the stored prefs.
  const classicPanelsRef = useRef(null);
  const [selectedBlockIds, setSelectedBlockIds] = useState(() => new Set());
  // Selected section (null when a block — or nothing — is selected). Block and
  // section selection are mutually exclusive; the inspector shows whichever.
  const [selectedSectionIndex, setSelectedSectionIndex] = useState(null);
  // Remembered per browser (a convenience — storage may be unavailable).
  const readInspectorOpenPref = () => {
    try { return localStorage.getItem('webEditor.inspectorOpen') !== '0'; } catch { return true; }
  };
  const [inspectorOpen, setInspectorOpenState] = useState(() => (prototype ? prototypeWide && panelPref(SETTINGS_KEY) : readInspectorOpenPref()));
  const setInspectorOpen = useCallback((open) => {
    setInspectorOpenState(open);
    if (prototype) return;
    try { localStorage.setItem('webEditor.inspectorOpen', open ? '1' : '0'); } catch { /* ignore */ }
  }, [prototype]);
  // Settings beside the selection (Squarespace comparison P1-1): by default
  // the inspector is a popover opened by "Settings" / "Background & layout" /
  // the page title; "Dock" pins it on the right (the old panel), remembered
  // per browser. `popoverKey` says what the popover is for — "block:<id>",
  // "section:<i>" or "page" — so it closes when the selection moves on.
  // classicInspectorPinned is the classic layout's stored preference only —
  // the new layout always docks the inspector.
  const [classicInspectorPinned, setClassicInspectorPinnedState] = useState(() => {
    try { return localStorage.getItem('webEditor.inspectorPinned') === '1'; } catch { return false; }
  });
  const inspectorPinned = prototype || classicInspectorPinned;
  const setInspectorPinned = useCallback((pinned) => {
    setClassicInspectorPinnedState(pinned);
    if (prototype) return;
    try { localStorage.setItem('webEditor.inspectorPinned', pinned ? '1' : '0'); } catch { /* ignore */ }
  }, [prototype]);
  const [popoverKey, setPopoverKey] = useState(null);
  // View Layouts (Squarespace comparison P3-18): { sIdx, anchor } while open.
  const [layoutsFor, setLayoutsFor] = useState(null);
  const closeLayouts = useCallback(() => setLayoutsFor(null), []);
  // A block being dragged over another section: { sectionIndex, placement }.
  const [movePreview, setMovePreviewState] = useState(null);
  const setMovePreview = (next) => setMovePreviewState((cur) => (JSON.stringify(cur) === JSON.stringify(next) ? cur : next));
  const openSettings = (key) => {
    // One floating panel at a time: they used to open on top of each other.
    closeLayouts();
    setBlockPaletteTarget(null);
    if (inspectorPinned) { setInspectorOpen(true); rememberPanel(SETTINGS_KEY, true); }
    else setPopoverKey(key);
    if (prototype && windowWidth < 1050) setShowLayersPanel(false);
  };
  // The docked column is showing (and taking room from the canvas).
  const dockedInspector = inspectorPinned && inspectorOpen;
  // Desktop canvas lays out at the window's width (what a visitor with this
  // window sees) and scales down when side panels take room (U40).
  const [windowWidth, setWindowWidth] = useState(() => document.documentElement.clientWidth);
  useEffect(() => {
    const onResize = () => setWindowWidth(document.documentElement.clientWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  // Narrowing the window stacks the docked panels over the page: fold them
  // away then, and bring back the ones that were open when it widens again.
  const wideWindow = windowWidth >= WIDE;
  const wasWideRef = useRef(wideWindow);
  useEffect(() => {
    if (wasWideRef.current === wideWindow) return;
    wasWideRef.current = wideWindow;
    if (!prototype) return;
    setShowLayersPanel(wideWindow && panelPref(OUTLINE_KEY));
    setInspectorOpenState(wideWindow && panelPref(SETTINGS_KEY));
  }, [wideWindow, prototype]); // eslint-disable-line react-hooks/exhaustive-deps
  // Stacked (narrow windows), an opening Settings panel can land on the very
  // block it is for: scroll the page so the block shows below the panel.
  const selectionKeyRef = useRef('page');
  useEffect(() => {
    if (!prototype || wideWindow || !dockedInspector) return undefined;
    const raf = requestAnimationFrame(() => {
      const key = selectionKeyRef.current;
      const scroller = editorScrollRef.current;
      const panel = scroller?.querySelector('.prototype-inspector-panel');
      const iframe = scroller?.querySelector('iframe[title="Page canvas"]');
      const block = key.startsWith('block:') && iframe?.contentDocument?.querySelector(`[data-block-id="${key.slice(6)}"]`);
      if (!panel || !block) return;
      const k = Number(iframe.dataset.canvasScale) || 1;
      const r = block.getBoundingClientRect();
      const frameTop = iframe.getBoundingClientRect().top;
      const clear = panel.getBoundingClientRect().bottom + 56; // room for the block's toolbar
      const bottom = frameTop + r.bottom * k;
      // Enough of the block already shows under the panel: leave the page be.
      if (bottom >= clear + Math.min(r.height * k, 120)) return;
      scroller.scrollBy({ top: frameTop + r.top * k - clear, behavior: 'instant' });
    });
    return () => cancelAnimationFrame(raf);
  }, [prototype, wideWindow, dockedInspector]);
  // Document inside the canvas iframe (CanvasFrame) — keyboard shortcuts and
  // DOM lookups must also cover it.
  const [canvasDoc, setCanvasDoc] = useState(null);
  // Pointer position over the canvas, for the one-pill-per-gap "Add Section"
  // affordance (SectionGap) and for Ctrl+V's target section.
  const [hoveredSectionIndex, setHoveredSectionIndex] = useState(null);
  const isSectionHovered = (i) => hoveredSectionIndex === i;
  const [hoveredGap, setHoveredGap] = useState(null);
  const onSectionHover = useCallback((i, on) => setHoveredSectionIndex((cur) => (on ? i : cur === i ? null : cur)), []);
  const onGapHover = useCallback((g, on) => setHoveredGap((cur) => (on ? g : cur === g ? null : cur)), []);
  // While a block is dragged in from the Add Block panel, mark the canvas
  // document so the "Add Section" pills let the drop through (index.css).
  // Set synchronously at dragstart — a React re-render could come after the
  // drop on a fast drag. (Bubble phase: the picker's own handler, which
  // sets the drag data, has run by then.)
  useEffect(() => {
    if (!canvasDoc) return undefined;
    const root = canvasDoc.documentElement;
    const on = (e) => { if (Array.from(e.dataTransfer?.types || []).includes('application/x-site-block')) root.setAttribute('data-block-drag', ''); };
    const off = () => root.removeAttribute('data-block-drag');
    document.addEventListener('dragstart', on);
    document.addEventListener('dragend', off);
    canvasDoc.addEventListener('drop', off);
    return () => {
      document.removeEventListener('dragstart', on);
      document.removeEventListener('dragend', off);
      canvasDoc.removeEventListener('drop', off);
      off();
    };
  }, [canvasDoc]);
  // In-app clipboards (blockClipboard.js) — never the OS clipboard. Both
  // last until replaced or the editor closes.
  const [blockClipboard, setBlockClipboard] = useState(null); // [{ type, content, style, cols, rows }]
  const [styleClipboard, setStyleClipboard] = useState(null); // a block's style object

  // Accessible confirm dialog (replaces window.confirm)
  const { confirmDialog, ConfirmDialogMount } = useConfirm();
  const { promptDialog, PromptDialogMount } = usePrompt();
  // Toast notifications (used for delete-undo pattern)
  const { toast, ToastMount } = useToast();

  // ─── Dirty-exit protection ────────────────────────────────────────────────
  // beforeunload (below) covers tab close, refresh and external navigation;
  // in-app navigation is held by useBlocker until the save finishes (see the
  // Saving section), and Exit saves before leaving.

  // Site theme for the canvas — same tokens/fonts as the public site.
  const siteTokens = resolveSiteTokens(pageData?.siteStyle);
  useSiteFonts(siteTokens, !!pageData);
  // The canvas shows the shared site header/footer (the home page's), as the
  // public page does. `header`/`footer` state stays the page's own for saving.
  const siteChromeData = pageSlug === 'home' || !pageData
    ? { ...pageData, header, footer }
    : { ...pageData, header: pageData.siteHeader ?? header, footer: pageData.siteFooter ?? footer };

  const isDirty = saveStatus === 'dirty' || saveStatus === 'error' || saveStatus === 'saving';
  useEffect(() => {
    if (!isDirty) return;
    const handler = (e) => {
      e.preventDefault();
      e.returnValue = ''; // Chrome requires this
      return '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  // Selection handler — supports Cmd/Ctrl+click for multi-select
  const handleSelectBlock = useCallback((id, { additive = false } = {}) => {
    setSelectedSectionIndex(null);
    setSelectedBlockIds((prev) => {
      if (additive) {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
      }
      return new Set([id]);
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedBlockIds(new Set());
    setSelectedSectionIndex(null);
  }, []);
  const selectSection = useCallback((sIdx) => {
    setSelectedBlockIds(new Set());
    setSelectedSectionIndex(sIdx);
  }, []);

  const fetchPage = useCallback(async () => {
    try {
      setLoading(true);
      setFetchError(null);
      const { data } = await api.get(`/web/admin/${pageSlug}`);
      setPageData(data);
      const loadedSections = data.sections && data.sections.length > 0
        ? data.sections
        : (data.blocks && data.blocks.length > 0)
          // Legacy: wrap flat blocks into a single section
          ? [{ ...DEFAULT_SECTION, id: 'legacy', order: 0, blocks: data.blocks }]
          : [];
      setSections(loadedSections);
      setHeader(data.header || { logo: { text: '', imageUrl: '' }, navigation: [], styles: {} });
      setFooter(data.footer || { sections: [], copyright: '', styles: {} });
      setIsPublished(data.isPublished ?? true);
      setHasPublishedSnapshot(data.hasPublishedSnapshot ?? false);
      setHasUnpublishedChanges(!!data.hasUnpublishedChanges);

      const initialState = { sections: loadedSections, header: data.header || {}, footer: data.footer || {} };
      savedSnapshotRef.current = {
        sections: loadedSections,
        header: data.header || { logo: { text: '', imageUrl: '' }, navigation: [], styles: {} },
        footer: data.footer || { sections: [], copyright: '', styles: {} },
      };
      resetHistory(initialState);
    } catch (error) {
      console.error('Failed to fetch page data:', error);
      const status = error?.response?.status;
      let message = 'Something went wrong while loading this page.';
      if (status === 401) message = 'Your session has expired. Please sign in again.';
      else if (status === 403) message = 'You do not have permission to edit this page.';
      else if (status === 404) message = `Page "${pageSlug}" was not found.`;
      else if (error?.code === 'ERR_NETWORK' || error?.message?.includes('Network')) message = 'Network error — check your connection and try again.';
      setFetchError({ status, message });
    } finally {
      setLoading(false);
    }
  }, [pageSlug]);

  useEffect(() => {
    fetchPage();
  }, [fetchPage]);

  useEffect(() => {
    if (!loading && !fetchError) exitButtonRef.current?.focus({ preventScroll: true });
  }, [loading, fetchError]);

  // ── Saving ─────────────────────────────────────────────────────────────
  // Drafts autosave ~1.5s after the last change (Ctrl+S saves immediately).
  // changeSeq counts edits; a save records the seq it sent, so edits made
  // while a request is in flight are never mistaken for saved. Saves run
  // one at a time through saveChainRef and always send the LATEST state
  // (latestRef), so overlapping requests can't land out of order.
  const changeSeqRef = useRef(0);
  const savedSeqRef = useRef(0);
  const saveChainRef = useRef(Promise.resolve());
  const latestRef = useRef(null);
  latestRef.current = { sections, header, footer };

  function markDirty() {
    changeSeqRef.current += 1;
    setSaveStatus((s) => (s === 'saving' ? s : 'dirty'));
  }

  const runSave = async ({ autosave }) => {
    flushPendingHistory();
    const seq = changeSeqRef.current;
    if (seq === savedSeqRef.current) return; // nothing new
    setSaveStatus('saving');
    const { sections: secs, header: hdr, footer: ftr } = latestRef.current;
    try {
      const { data } = await api.put(`/web/${pageSlug}`, {
        autosave,
        header: hdr,
        footer: ftr,
        sections: secs.map((sec, sIdx) => ({
          ...sec,
          order: sIdx,
          blocks: (sec.blocks || []).map((b, bIdx) => ({ ...b, order: bIdx })),
        })),
      });
      savedSeqRef.current = seq;
      savedSnapshotRef.current = { sections: secs, header: hdr, footer: ftr };
      if (typeof data?.hasUnpublishedChanges === 'boolean') setHasUnpublishedChanges(data.hasUnpublishedChanges);
      if (typeof data?.hasPublishedSnapshot === 'boolean') setHasPublishedSnapshot(data.hasPublishedSnapshot);
      // The save response has no siteStyle/nav — keep the ones we loaded.
      setPageData((prev) => keepSiteContext(prev, data));
      setLastSavedAt(new Date());
      setSaveError(null);
      if (changeSeqRef.current !== seq) {
        setSaveStatus('dirty'); // edited during the request — autosave again
      } else {
        setSaveStatus('saved');
        setTimeout(() => setSaveStatus((s) => (s === 'saved' ? 'clean' : s)), 2000);
      }
    } catch (error) {
      console.error('Failed to save page:', error);
      const res = error?.response;
      setSaveError({
        transient: !res || res.status >= 500,
        code: res?.data?.code || null,
        message: res?.data?.error || null,
        blockId: res?.data?.blockId || null,
        blockType: res?.data?.blockType || null,
      });
      setSaveStatus('error');
      throw error;
    }
  };

  /** Queue a save; resolves when everything up to now is saved (rejects on failure). */
  const saveNow = ({ autosave = false } = {}) => {
    const run = saveChainRef.current.catch(() => {}).then(() => runSave({ autosave }));
    saveChainRef.current = run;
    return run;
  };
  saveRef.current = () => saveNow().catch(() => {}); // Ctrl+S / retry

  // In-app navigation away (sidebar, browser back) waits for unsaved edits to
  // be saved; if that fails, ask before leaving. (Closing the tab is covered
  // by the beforeunload prompt below.)
  const hasUnsaved = () => changeSeqRef.current !== savedSeqRef.current || !!pendingHistoryRef.current;
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    hasUnsaved() && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== 'blocked') return undefined;
    let cancelled = false;
    (async () => {
      try {
        await saveNow();
        if (!cancelled) blocker.proceed();
      } catch {
        const ok = await confirmDialog({
          title: "Couldn't save your latest changes",
          message: `Your edits since ${lastSavedAt ? lastSavedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'you opened this page'} could not be saved. Leave anyway and lose them?`,
          confirmLabel: 'Leave without saving',
          cancelLabel: 'Stay',
          variant: 'warning',
        });
        if (cancelled) return;
        if (ok) blocker.proceed(); else blocker.reset();
      }
    })();
    return () => { cancelled = true; };
  }, [blocker.state]); // eslint-disable-line react-hooks/exhaustive-deps

  // Autosave after a pause in editing; retry a failed save every 10s — but
  // only when retrying can help (offline / server error). A new edit (e.g.
  // undoing the change that was refused) sets 'dirty' and saves again.
  useEffect(() => {
    if (saveStatus !== 'dirty' && saveStatus !== 'error') return undefined;
    if (saveStatus === 'error' && saveError && !saveError.transient) return undefined;
    const t = setTimeout(() => saveNow({ autosave: true }).catch(() => {}), saveStatus === 'error' ? 10000 : 1500);
    return () => clearTimeout(t);
  }, [saveStatus, lastChangeTime, saveError]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePublish = async () => {
    if (publishSaving) return;
    const hasStarterText = latestRef.current.sections.some(section => (section.blocks || []).some(block => block.type === 'text' && [LEGACY_TEXT_STARTER, `<p>${LEGACY_TEXT_STARTER}</p>`].includes(block.content?.content?.trim?.())));
    const ok = await confirmDialog({
      title: sandbox ? 'Publish in this demo?' : 'Publish this page?',
      message: sandbox
        ? 'This simulates publishing inside the prototype. No live site or database changes.'
        : hasStarterText
          ? 'Your draft still contains the starter text "Start writing your content here...". It will appear on the public page if you publish.'
          : 'Your saved changes will go live on the public site immediately.',
      confirmLabel: sandbox ? 'Publish in demo' : hasStarterText ? 'Publish anyway' : 'Publish',
    });
    if (!ok) return;
    setPublishSaving(true);
    try {
      // Save first (waits for any in-flight save) — never publish stale drafts
      await saveNow();
      await api.post(`/web/${pageSlug}/publish`);
      setHasPublishedSnapshot(true);
      setIsPublished(true);
      setHasUnpublishedChanges(false);
      toast(sandbox ? 'Published in demo' : 'Page published', 'success');
    } catch (error) {
      console.error('Failed to publish page:', error);
      toast('Failed to publish page. Please try again.', 'error');
    } finally {
      setPublishSaving(false);
    }
  };

  // Mode switches are instant: the old View Transition + 320ms slide-in left
  // the canvas unclickable (and moving) for ~1s after pressing Edit.
  //
  // Preview renders in the same canvas iframe (UX plan 2.3), so the page
  // stays where you were: in Edit the editor window scrolls a full-height
  // iframe; in Preview the iframe is a viewport that scrolls itself. Carry
  // the scroll offset across (in page px — the canvas may be scaled).
  const editorScrollRef = useRef(null);
  const carryScrollRef = useRef(null);
  const canvasIframe = () => editorScrollRef.current?.querySelector('iframe[title="Page canvas"]');

  // Add Block opens as a popover beside the control that was clicked (UX
  // plan 5.1). Controls on the canvas live in the (scaled) iframe: map their
  // box into the editor window. No control → the section's top-left.
  const closeBlockPicker = useCallback(() => setBlockPaletteTarget(null), []);
  const toWindowRect = (r) => {
    const iframe = canvasIframe();
    if (!iframe) return r;
    const f = iframe.getBoundingClientRect();
    const k = Number(iframe.dataset.canvasScale) || 1;
    return { left: f.left + r.left * k, top: f.top + r.top * k, right: f.left + r.right * k, bottom: f.top + r.bottom * k };
  };
  // An element (in the editor window or in the canvas iframe) → a window rect.
  const elementWindowRect = (from) => {
    if (from && typeof from.getBoundingClientRect === 'function') {
      const r = from.getBoundingClientRect();
      return from.ownerDocument === document ? r : (canvasIframe() ? toWindowRect(r) : null);
    }
    return from && typeof from.left === 'number' ? from : null;
  };
  const openBlockPicker = (sIdx, from) => {
    let rect = elementWindowRect(from);
    const iframe = canvasIframe();
    const toWindow = toWindowRect;
    if (!rect && iframe && canvasDoc) {
      const el = canvasDoc.querySelector(`[data-section-index="${sIdx}"]`);
      if (el) { const r = toWindow(el.getBoundingClientRect()); rect = { left: r.left + 16, right: r.left + 16, top: Math.max(r.top, 60), bottom: Math.max(r.top, 60) + 8 }; }
    }
    setBlockPaletteTarget({
      sectionIndex: sIdx,
      anchor: rect ? { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom } : { left: 64, top: 60, right: 64, bottom: 68 },
      // The element that opened the picker — focus goes back to it on
      // Esc/Close in the prototype (undefined elsewhere).
      returnFocus: from?.nodeType === 1 ? from : null,
    });
  };
  const transitionToViewMode = useCallback((nextMode) => {
    if (nextMode === viewMode) return;
    const iframe = canvasIframe();
    const scale = Number(iframe?.dataset.canvasScale) || 1;
    carryScrollRef.current = nextMode === 'live'
      ? (editorScrollRef.current?.scrollTop || 0) / scale
      : (iframe?.contentWindow?.scrollY || 0);
    // Tablet is preview-only (UX plan 2.4): back in Edit it's Desktop.
    if (nextMode === 'edit' && previewDevice === 'tablet') setPreviewDevice('desktop');
    setViewMode(nextMode);
    // Announce the mode change (UX plan §8: "the Preview state is announced")
    setAnnouncement(nextMode === 'live' ? 'Previewing the page. Press Escape to go back to editing.' : 'Editing the page.');
  }, [viewMode, previewDevice]);
  useEffect(() => {
    const y = carryScrollRef.current;
    if (y == null) return undefined;
    carryScrollRef.current = null;
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        const iframe = canvasIframe();
        if (viewMode === 'live') iframe?.contentWindow?.scrollTo(0, y);
        else editorScrollRef.current?.scrollTo(0, y * (Number(iframe?.dataset.canvasScale) || 1));
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [viewMode]);
  // Preview plays blocks' appear animations like the published site
  // (Squarespace comparison P2-9): the same reveal-on-scroll observer, run in
  // the preview frame (public/Home.jsx's observer only sees the top window).
  useEffect(() => {
    if (viewMode !== 'live' || !canvasDoc) return undefined;
    const win = canvasDoc.defaultView;
    if (!win?.IntersectionObserver) return undefined;
    let io = null;
    const raf = win.requestAnimationFrame(() => {
      io = new win.IntersectionObserver((entries) => {
        entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-visible'); io.unobserve(e.target); } });
      }, { threshold: 0.12 });
      canvasDoc.querySelectorAll('.site-preview .public-reveal').forEach((el) => io.observe(el));
    });
    return () => { win.cancelAnimationFrame(raf); io?.disconnect(); };
  }, [viewMode, canvasDoc, previewDevice]);
  // Desktop layout signature (see mobileSeenSig): the phone view is "seen"
  // as of when it was loaded or last shown.
  // Blocks, their columns and their reading order — not row numbers, which
  // auto-fit nudges on every render without anyone changing the layout.
  const layoutSig = JSON.stringify(sections.map((sec) => [...(sec.blocks || [])]
    .sort((a, b) => (a.fluid?.rowStart ?? 0) - (b.fluid?.rowStart ?? 0) || (a.fluid?.colStart ?? 0) - (b.fluid?.colStart ?? 0))
    .map((b) => [b.id, b.fluid?.colStart, b.fluid?.colEnd])));
  useEffect(() => {
    if (loading) return;
    if (mobileSeenSig === null || viewport === 'mobile') setMobileSeenSig(layoutSig);
  }, [loading, viewport, layoutSig]); // eslint-disable-line react-hooks/exhaustive-deps

  // Exit = make sure everything is saved, then back to the Pages list.
  // (No "discard" step: edits autosave as a draft; undo and version history
  // cover mistakes, and nothing goes live until Publish.)
  const handleExitEdit = async () => {
    try {
      await saveNow();
    } catch {
      const ok = await confirmDialog({
        title: "Couldn't save your latest changes",
        message: 'Your most recent edits could not be saved. Leave anyway and lose them?',
        confirmLabel: 'Leave without saving',
        cancelLabel: 'Stay',
        variant: 'warning',
      });
      if (!ok) return;
    }
    navigate(sandbox ? '/editor-preview.html?closed=1' : '/hub-admin/web/pages');
  };

  const applyHistoryEntry = (state) => {
    setSections(state.sections);
    if (state.header) setHeader(state.header);
    if (state.footer) setFooter(state.footer);
    markDirty();
    // Drop selected blocks that no longer exist in the restored state
    setSelectedBlockIds((prev) => {
      if (prev.size === 0) return prev;
      const allBlockIds = new Set((state.sections || []).flatMap((s) => (s.blocks || []).map((b) => b.id)));
      const surviving = new Set([...prev].filter((id) => allBlockIds.has(id)));
      return surviving.size === prev.size ? prev : surviving;
    });
  };

  const handleUndo = () => {
    flushPendingHistory();
    const h = historyRef.current;
    if (h.index <= 0) return;
    h.index -= 1;
    syncHistoryState();
    applyHistoryEntry(h.entries[h.index]);
  };

  const handleRedo = () => {
    flushPendingHistory();
    const h = historyRef.current;
    if (h.index >= h.entries.length - 1) return;
    h.index += 1;
    syncHistoryState();
    applyHistoryEntry(h.entries[h.index]);
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (showVersionHistory) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;

      // Ctrl/Cmd + S: Save — works everywhere, including while typing
      // (otherwise the browser's "Save page" dialog opens).
      if (mod && key === 's') {
        e.preventDefault();
        saveRef.current();
        return;
      }

      // Ctrl/Cmd + P: Edit ⇄ Preview — like Ctrl+S, from anywhere (otherwise
      // the browser's print dialog opens).
      if (mod && !e.shiftKey && !e.altKey && key === 'p') {
        e.preventDefault();
        transitionToViewMode(viewMode === 'live' ? 'edit' : 'live');
        return;
      }

      // Preview is read-only: only the ways out (and help) work. Delete or
      // an arrow key must never change a selection you can't see.
      if (viewMode === 'live') {
        if (e.target?.closest?.('[role="dialog"], [role="menu"]')) return;
        if (e.key === 'Escape') { e.preventDefault(); transitionToViewMode('edit'); }
        else if (e.key === '?' && !mod && !isTypingTarget(e.target)) { e.preventDefault(); setShowKeyboardHelp(true); }
        return;
      }

      // Text entry keeps its native undo, arrows, Delete, etc.
      if (isTextEntryTarget(e.target)) return;

      // Ctrl/Cmd + Z: Undo · Ctrl/Cmd + Shift + Z or Ctrl + Y: Redo
      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo(); else handleUndo();
        return;
      }
      if (mod && key === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      // Escape: close pickers, otherwise walk the selection up one level
      // (text editing → block is handled by the text field itself;
      //  block → its section → nothing).
      if (e.key === 'Escape') {
        if (blockPaletteTarget || addSectionAfterIndex !== null) {
          setBlockPaletteTarget(null);
          setAddSectionAfterIndex(null);
        } else if (popoverKey) {
          // Settings beside the block: Esc closes them and keeps the block.
          setPopoverKey(null);
          const id = selectedBlockIds.size ? [...selectedBlockIds][0] : null;
          if (id) canvasDoc?.querySelector(`[data-block-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
        } else if (selectedBlockIds.size > 0) {
          const sIdx = sections.findIndex((sec) => (sec.blocks || []).some((b) => selectedBlockIds.has(b.id)));
          if (sIdx >= 0) selectSection(sIdx); else clearSelection();
        } else if (selectedSectionIndex !== null) {
          clearSelection();
        }
        return;
      }

      // Clipboard (in-app, never the OS clipboard — blockClipboard.js):
      //   Ctrl/Cmd+X / C / V           cut / copy / paste blocks
      //   Ctrl/Cmd+Alt(Option)+C / V   copy / paste style
      // Text fields returned above, so native cut/copy/paste of text is
      // untouched; so is copying text selected on the canvas, and anything
      // inside a dialog or menu. The style pair is matched on e.code: on a
      // Mac, Option+C types "ç", so e.key isn't "c".
      if (mod && !e.shiftKey && viewMode === 'edit' && previewDevice !== 'tablet' && !e.target?.closest?.('[role="dialog"], [role="menu"]')) {
        const code = e.code;
        const textSelected = !!(canvasDoc || document).getSelection?.()?.toString() || !!document.getSelection?.()?.toString();
        if (e.altKey) {
          if (code === 'KeyC' && selectedBlockIds.size > 0) { e.preventDefault(); copyStyleFrom([...selectedBlockIds].pop()); return; }
          if (code === 'KeyV' && selectedBlockIds.size > 0 && styleClipboard) { e.preventDefault(); pasteStyleTo([...selectedBlockIds]); return; }
        } else {
          if ((key === 'x' || key === 'c') && selectedBlockIds.size > 0 && !textSelected) {
            e.preventDefault();
            if (key === 'x') cutBlocks([...selectedBlockIds]); else copyBlocksToClipboard([...selectedBlockIds]);
            return;
          }
          if (key === 'v' && blockClipboard) { e.preventDefault(); pasteFromClipboard(); return; }
        }
      }

      // Single-key shortcuts below must not fire while a button, menu or
      // dialog has focus (e.g. Delete on a focused <select> deleted the block).
      if (isTypingTarget(e.target)) return;

      // Arrow keys: Nudge selected block(s) by 1 grid cell (Shift = 3 cells)
      // (desktop grid only — phone layouts are usually auto-stacked)
      if (selectedBlockIds.size > 0 && viewport !== 'mobile' && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        const step = e.shiftKey ? 3 : 1;
        const isMobile = viewport === 'mobile';
        const newSections = sections.map((sec) => {
          const gridColumns = isMobile ? 6 : (sec.fluidConfig?.gridColumns || 24);
          const blocks = (sec.blocks || []).map((block) => {
            if (!selectedBlockIds.has(block.id)) return block;
            const fluidKey = isMobile ? 'fluidMobile' : 'fluid';
            const defaultFluid = isMobile
              ? { colStart: 1, colEnd: 7, rowStart: 1, rowEnd: 3, zIndex: 0 }
              : { colStart: 1, colEnd: 5, rowStart: 1, rowEnd: 3, zIndex: 0 };
            const fluid = block[fluidKey] || defaultFluid;
            let { colStart, colEnd, rowStart, rowEnd } = fluid;
            if (e.key === 'ArrowLeft')  { colStart = Math.max(1, colStart - step); colEnd = colStart + (fluid.colEnd - fluid.colStart); }
            if (e.key === 'ArrowRight') { colEnd = Math.min(gridColumns + 1, colEnd + step); colStart = colEnd - (fluid.colEnd - fluid.colStart); }
            if (e.key === 'ArrowUp')    { rowStart = Math.max(1, rowStart - step); rowEnd = rowStart + (fluid.rowEnd - fluid.rowStart); }
            if (e.key === 'ArrowDown')  { rowEnd = rowEnd + step; rowStart = rowEnd - (fluid.rowEnd - fluid.rowStart); }
            return { ...block, [fluidKey]: { ...fluid, colStart, colEnd, rowStart, rowEnd } };
          });
          return { ...sec, blocks };
        });
        setSections(newSections);
        saveToHistory(newSections, header, footer);
      }

      // Delete/Backspace: Delete selected block(s)
      if (selectedBlockIds.size > 0 && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault();
        deleteBlocks([...selectedBlockIds]);
        return;
      }

      // + : Add section
      if (e.key === '+' && !mod) {
        e.preventDefault();
        setAddSectionAfterIndex(sections.length - 1);
      }

      // ?: Show keyboard shortcuts
      if (e.key === '?' && !mod) {
        e.preventDefault();
        setShowKeyboardHelp(true);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    canvasDoc?.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      canvasDoc?.removeEventListener('keydown', handleKeyDown);
    };
  }, [sections, selectedBlockIds, selectedSectionIndex, blockPaletteTarget, addSectionAfterIndex, header, footer, viewport, canvasDoc, blockClipboard, styleClipboard, hoveredSectionIndex, viewMode, previewDevice, transitionToViewMode, showVersionHistory, popoverKey]);

  const saveToHistory = (newSections, newHeader, newFooter) => {
    flushPendingHistory(); // keep typing entries ordered before this one
    pushHistoryEntry({ sections: newSections, header: newHeader, footer: newFooter });
    setLastChangeTime(Date.now());
    // Mark unsaved — but don't overwrite an in-flight saving/error status
    markDirty();
  };

  // Debounced history commit for typing — groups rapid contentEditable
  // changes into one history entry after ~800ms of idle.
  const saveToHistoryDebounced = (newSections, newHeader, newFooter) => {
    // Update state immediately, but defer the history push
    setSections(newSections);
    setLastChangeTime(Date.now());
    markDirty();
    pendingHistoryRef.current = { sections: newSections, header: newHeader, footer: newFooter };
    clearTimeout(historyTimerRef.current);
    historyTimerRef.current = setTimeout(flushPendingHistory, 800);
  };

  // —— Section-level operations ————————————————————————————————————————————————

  // Newly inserted blocks fit themselves to their content once rendered
  // (FluidBlock autoFit). Tracked briefly by id; loading a page never fits.
  const justAddedRef = useRef(new Set());
  const markJustAdded = (ids) => {
    ids.forEach((id) => justAddedRef.current.add(id));
    setTimeout(() => ids.forEach((id) => justAddedRef.current.delete(id)), 1500);
  };
  const isJustAdded = useCallback((id) => justAddedRef.current.has(id), []);

  /** Bring a freshly inserted block/section into view. */
  const revealAfterRender = (selector) => {
    const behavior = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    setTimeout(() => (canvasDoc || document).querySelector(selector)?.scrollIntoView({ block: 'center', behavior }), 60);
  };

  /** Insert a ready-made section (from the section picker) after `afterIndex`. */
  const addSectionFromTemplate = (template, afterIndex) => {
    let newSection = sectionFromTemplate(template);
    // Column layout: new sections use columns (default 3). A ready-made
    // section gets the count that represents its layout exactly (halves → 2),
    // or stays freeform if none does. Saved sections keep their own setting.
    if (!template.saved) {
      const n = fitColumns((newSection.blocks || []).map((b) => b.fluid || {}), newSection.fluidConfig?.gridColumns || 24);
      if (n) {
        newSection = { ...newSection, fluidConfig: { ...newSection.fluidConfig, columns: n } };
        newSection = { ...newSection, blocks: restackSection(newSection) };
      }
    }
    const insertAt = afterIndex == null ? sections.length : afterIndex + 1;
    const newSections = [...sections.slice(0, insertAt), newSection, ...sections.slice(insertAt)];
    markJustAdded(newSection.blocks.map((b) => b.id));
    setSections(newSections);
    saveToHistory(newSections, header, footer);
    setAddSectionAfterIndex(null);
    selectSection(insertAt);
    revealAfterRender(`[role="group"][aria-label^="Section ${insertAt + 1}"]`);
  };

  // Rename a section (fluidConfig.name — shown in the rail, inspector and
  // Layers; editor only). Empty = back to "Section N".
  const renameSection = async (sIdx) => {
    const sec = sections[sIdx];
    if (!sec) return;
    const name = await promptDialog({
      title: 'Rename section',
      message: 'The name is for you — it shows in the editor (section rail, settings and Layers), not on the site. Leave it empty to call it "Section ' + (sIdx + 1) + '".',
      defaultValue: sectionName(sec),
      placeholder: 'e.g. Welcome, Service times',
      confirmLabel: 'Rename',
    });
    if (name == null) return;
    const next = name.trim();
    if (next === sectionName(sec)) return;
    updateSection(sIdx, { fluidConfig: { ...(sec.fluidConfig || DEFAULT_SECTION.fluidConfig), name: next || undefined } });
    setAnnouncement(next ? `Section ${sIdx + 1} renamed to ${next}` : `Section ${sIdx + 1} name cleared`);
  };

  // Save a section for reuse (Add section → Saved). Stored as a { kind: 'section' }
  // template: content, layout and styles, no ids.
  const saveSection = async (sIdx) => {
    const section = sections[sIdx];
    if (!section) return;
    const name = await promptDialog({
      title: 'Save section',
      message: 'Reuse this section on other pages from Add section → Saved. Later edits here do not change the saved copy.',
      defaultValue: `${pageData?.title || pageSlug} section ${sIdx + 1}`,
      placeholder: 'Section name',
      confirmLabel: 'Save section',
    });
    if (!name?.trim()) return;
    try {
      await api.post('/web/page-templates', { name: name.trim(), snapshot: { kind: 'section', sections: [sectionToSaved(section)] } });
      toast(`Saved "${name.trim()}" — find it in Add section → Saved`, 'success');
    } catch (error) {
      console.error('Failed to save section:', error);
      toast('Failed to save the section. Please try again.', 'error');
    }
  };

  // Page tab (title): page details, saved straight away —
  // not part of the page content, its autosave or undo history.
  const updatePageMeta = async (patch) => {
    if (!pageData?.id) return;
    try {
      await api.patch(`/web/pages/${pageData.id}`, patch);
      setPageData((prev) => ({ ...prev, ...patch }));
      toast('Page details saved', 'success');
    } catch (error) {
      console.error('Failed to save page details:', error);
      toast('Could not save the page details. Please try again.', 'error');
    }
  };

  // Removing a whole section asks first (Squarespace comparison P1-5) — it
  // takes every block in it; the toast's Undo stays as a second net.
  const confirmDeleteSection = async (sIdx) => {
    const sec = sections[sIdx];
    if (!sec) return false;
    const n = (sec.blocks || []).length;
    const ok = await confirmDialog({
      title: `Remove ${sectionLabel(sec, sIdx)}?`,
      message: n ? `Its ${n} block${n === 1 ? '' : 's'} will be removed too. You can undo this.` : 'This empty section will be removed. You can undo this.',
      confirmLabel: 'Remove section',
      cancelLabel: 'Cancel',
      variant: 'danger',
    });
    if (!ok) return false;
    deleteSection(sIdx);
    return true;
  };

  const deleteSection = (sIdx) => {
    const deletedSection = sections[sIdx];
    if (!deletedSection) return;
    const newSections = sections.filter((_, i) => i !== sIdx);
    setSections(newSections);
    saveToHistory(newSections, header, footer);
    // Undo toast — same as Ctrl+Z when nothing else changed since the delete,
    // otherwise re-insert the section at its original position.
    const deleteEntryIndex = historyRef.current.index;
    toast('Section deleted', {
      type: 'info',
      duration: 6000,
      action: {
        label: 'Undo',
        onClick: () => {
          flushPendingHistory();
          if (historyRef.current.index === deleteEntryIndex) {
            handleUndo();
          } else {
            const latest = historyRef.current.entries[historyRef.current.index];
            const base = latest?.sections ?? [];
            const restored = [...base.slice(0, sIdx), deletedSection, ...base.slice(sIdx)];
            setSections(restored);
            saveToHistory(restored, latest?.header ?? header, latest?.footer ?? footer);
          }
          setAnnouncement('Section restored');
        },
      },
    });
    setAnnouncement(`Section ${sIdx + 1} deleted`);
  };

  const duplicateSection = (sIdx) => {
    const sec = sections[sIdx];
    const newSec = duplicateSectionEntity(sec);
    const newSections = [...sections.slice(0, sIdx + 1), newSec, ...sections.slice(sIdx + 1)];
    setSections(newSections);
    saveToHistory(newSections, header, footer);
  };

  const moveSection = (sIdx, direction) => {
    const newIdx = sIdx + direction;
    if (newIdx < 0 || newIdx >= sections.length) return;
    const newSections = [...sections];
    [newSections[sIdx], newSections[newIdx]] = [newSections[newIdx], newSections[sIdx]];
    setSections(newSections);
    saveToHistory(newSections, header, footer);
  };

  // Outline drag-to-reorder (UX plan 5.5): move section `from` so it ends up
  // at index `to`; the moved section stays selected.
  const moveSectionTo = (from, to) => {
    if (from === to || from < 0 || from >= sections.length) return;
    const newSections = [...sections];
    const [moved] = newSections.splice(from, 1);
    const at = Math.max(0, Math.min(newSections.length, to));
    newSections.splice(at, 0, moved);
    setSections(newSections);
    saveToHistory(newSections, header, footer);
    selectSection(at);
    setAnnouncement(`${sectionLabel(moved, from)} moved to position ${at + 1}`);
  };
  // Inline rename from the outline (the rail / inspector use renameSection's dialog).
  const setSectionName = (sIdx, name) => {
    const sec = sections[sIdx];
    if (!sec) return;
    const next = String(name || '').trim();
    if (next === sectionName(sec)) return;
    updateSection(sIdx, { fluidConfig: { ...(sec.fluidConfig || DEFAULT_SECTION.fluidConfig), name: next || undefined } });
  };

  // Apply a generated arrangement. A column-mode section keeps a column
  // count that fits the arrangement (Centred is freeform); a freeform one
  // stays freeform. One history step — Undo brings the old layout back.
  const LAYOUT_COLUMNS = { stack: 1, two: 2, three: 3, 'feature-left': 3 };
  const applyLayout = (sIdx, layoutId, placements, name) => {
    const sec = sections[sIdx];
    if (!sec) return;
    const cfg = sec.fluidConfig || DEFAULT_SECTION.fluidConfig;
    let columns = cfg.columns;
    if (columns) {
      if (layoutId === 'feature-top') columns = Math.min(3, Math.max(1, (sec.blocks || []).length - 1));
      else columns = LAYOUT_COLUMNS[layoutId];
    }
    const blocks = (sec.blocks || []).map((b, i) => ({ ...b, fluid: { ...(b.fluid || {}), ...placements[i] } }));
    const newSections = sections.map((x, i) => (i === sIdx ? { ...x, blocks, fluidConfig: { ...cfg, columns } } : x));
    setSections(newSections);
    saveToHistory(newSections, header, footer);
    setLayoutsFor(null);
    toast(`Layout "${name}" applied`, { type: 'info', duration: 6000, action: { label: 'Undo', onClick: () => handleUndo() } });
    setAnnouncement(`${sectionLabel(sec, sIdx)}: layout "${name}" applied`);
  };

  const updateSection = (sIdx, updates, opts) => {
    const newSections = sections.map((s, i) => i === sIdx ? { ...s, ...updates } : s);
    setSections(newSections);
    if (opts?.auto) { amendHistory({ sections: newSections, header, footer }); markDirty(); }
    else saveToHistory(newSections, header, footer);
  };

  // —— Block-level operations (within a section) ———————————————————————————————

  const updateSectionBlocks = (sIdx, newBlocks) => {
    const newSections = sections.map((s, i) => i === sIdx ? { ...s, blocks: newBlocks } : s);
    setSections(newSections);
    saveToHistory(newSections, header, footer);
  };

  /**
   * Add a block from the block picker. `row` null → bottom of the section;
   * otherwise (dropped on the page) it goes in at that row and blocks at or
   * below it move down to make room — never on top of another block.
   *
   * Width: a new block fills the section's content width (it used to come in
   * one column wide — a third of a new section). Dropped next to other blocks
   * in a column section, it fills the free columns of that row.
   *
   * Parallax hero and Slideshow are made to run edge to edge: into an empty
   * section they turn it Full width with no padding; into a section that
   * already has content they get a new Full-width section right after it.
   */
  const addBlockToSection = (sIdx, type, row = null, col = null) => {
    let targetIdx = sIdx;
    let workingSections = sections;
    let ownSection = false;
    if (!sections[targetIdx]) {
      // No sections yet — create a blank one to hold the block.
      const blank = createSection({ fluidConfig: newSectionConfig({ columns: DEFAULT_COLUMNS }) });
      workingSections = [...sections, blank];
      targetIdx = workingSections.length - 1;
    }
    if (wantsFullSection(type)) {
      const target = workingSections[targetIdx];
      if ((target.blocks || []).length === 0) {
        workingSections = workingSections.map((s, i) => (i === targetIdx ? { ...s, ...fullBleedPatch(s) } : s));
      } else {
        const own = createSection({ ...fullBleedPatch(null), fluidConfig: newSectionConfig({ width: 'full', columns: 1 }) });
        workingSections = [...workingSections.slice(0, targetIdx + 1), own, ...workingSections.slice(targetIdx + 1)];
        targetIdx += 1;
        ownSection = true;
        row = null;
        col = null;
      }
    }
    const sec = workingSections[targetIdx];
    const blocks = sec.blocks || [];
    const gridColumns = sec.fluidConfig?.gridColumns || 24;
    const rows = blockCatalogEntry(type)?.rows ?? 2;
    let newBlocks;
    let newBlock;
    const n = sectionColumns(sec);
    // Small blocks go in at their natural width (Squarespace comparison
    // P1-2); composite blocks fill the width as before.
    const natural = naturalCols(type, gridColumns);
    const placedAll = blocks.map((b) => b.fluid || { colStart: 1, colEnd: gridColumns + 1, rowStart: 1, rowEnd: 3 });
    if (n) {
      // Column mode: across the free columns (all of them for a click),
      // stacked at the drop row (or at the bottom); blocks below move down.
      // A natural-size block takes one column — the dropped one, or the
      // shortest — instead of spanning.
      const w = columnSpan(n, gridColumns);
      const placed = placedAll;
      const { col: c, span } = natural
        ? { col: col ?? shortestColumn(placed, n, gridColumns).col, span: 1 }
        : newBlockColumns(placed, n, gridColumns, { col, row });
      const at = row ?? 100000;
      newBlock = createBlock(type, { fluid: { colStart: c * w + 1, colEnd: (c + span) * w + 1, rowStart: at, rowEnd: at + rows, zIndex: 0 } });
      const next = restack([...placed, newBlock.fluid], n, gridColumns, { movedIndex: placed.length });
      newBlock = { ...newBlock, fluid: next[placed.length] };
      newBlocks = [...blocks.map((b, i) => ({ ...b, fluid: next[i] })), newBlock];
    } else if (natural) {
      // Freeform: beside the bottom row's blocks if there's room, else on a
      // new row; a drop centres it under the pointer when that spot is free.
      const slot = naturalSlot(placedAll, natural, rows, gridColumns, row != null ? { row, col } : null);
      if (row != null && slot.rowStart !== row) {
        // Dropped on an occupied spot: insert at the drop row (below the
        // block it lands in — blocks aren't split) and push the blocks below
        // down, as a full-width insert does.
        const at = blocks.reduce((r, b) => {
          const fl = b.fluid || {};
          return (fl.rowStart < r && fl.rowEnd > r) ? Math.max(r, fl.rowEnd) : r;
        }, row);
        const w = slot.colEnd - slot.colStart;
        const c = Math.max(1, Math.min(gridColumns + 1 - w, (col ?? 0) + 1 - Math.floor(w / 2)));
        newBlock = createBlock(type, { fluid: { colStart: c, colEnd: c + w, rowStart: at, rowEnd: at + rows, zIndex: 0 } });
        newBlocks = [
          ...blocks.map((b) => {
            const fl = b.fluid || {};
            return fl.rowStart >= at ? { ...b, fluid: { ...fl, rowStart: fl.rowStart + rows, rowEnd: fl.rowEnd + rows } } : b;
          }),
          newBlock,
        ];
      } else {
        newBlock = createBlock(type, { fluid: slot });
        newBlocks = [...blocks, newBlock];
      }
    } else if (row == null) {
      newBlock = createBlock(type, { fluid: autoStackFluid(blocks, gridColumns, rows) });
      newBlocks = [...blocks, newBlock];
    } else {
      // Don't split a block: if the row is inside one, insert below it.
      const at = blocks.reduce((r, b) => {
        const f = b.fluid || {};
        return (f.rowStart < r && f.rowEnd > r) ? Math.max(r, f.rowEnd) : r;
      }, row);
      newBlock = createBlock(type, { fluid: { colStart: 1, colEnd: gridColumns + 1, rowStart: at, rowEnd: at + rows, zIndex: 0 } });
      newBlocks = [
        ...blocks.map((b) => {
          const f = b.fluid || {};
          return f.rowStart >= at ? { ...b, fluid: { ...f, rowStart: f.rowStart + rows, rowEnd: f.rowEnd + rows } } : b;
        }),
        newBlock,
      ];
    }
    const newSections = workingSections.map((s, i) => (i === targetIdx ? { ...s, blocks: newBlocks } : s));
    markJustAdded([newBlock.id]);
    setSections(newSections);
    saveToHistory(newSections, header, footer);
    // Keep the Add block panel open (adding several blocks used to take a
    // round trip each); further clicks add to the section just used.
    setBlockPaletteTarget((t) => (t ? { ...t, sectionIndex: targetIdx, lastAdded: blockCatalogEntry(type)?.name || type } : t));
    handleSelectBlock(newBlock.id);
    revealAfterRender(`[data-block-id="${newBlock.id}"]`);
    if (ownSection) {
      const name = blockCatalogEntry(type)?.name || 'Block';
      toast(`${name} added in its own full-width section`, { type: 'info', duration: 6000, action: { label: 'Undo', onClick: () => handleUndo() } });
      setAnnouncement(`${name} added in a new full-width section (section ${targetIdx + 1})`);
    }
  };

  const updateBlock = (sIdx, bIdx, updates) => {
    const sec = sections[sIdx];
    const newBlocks = (sec.blocks || []).map((b, i) => i === bIdx ? { ...b, ...updates } : b);
    updateSectionBlocks(sIdx, newBlocks);
  };

  /** Bring a block forward / send it back among the section's blocks. */
  const layerBlock = (sIdx, bIdx, action) => {
    const blocks = sections[sIdx].blocks || [];
    const key = viewport === 'mobile' ? 'fluidMobile' : 'fluid';
    const at = viewport === 'mobile' ? mobilePlacements(blocks) : blocks.map((b) => b.fluid || {});
    const z = layerOrder(at.map((p) => p.zIndex ?? 0), bIdx, action);
    updateSectionBlocks(sIdx, blocks.map((b, i) => ({ ...b, [key]: { ...at[i], zIndex: z[i] } })));
  };

  const updateBlockContent = (sIdx, bIdx, contentUpdates) => {
    const sec = sections[sIdx];
    const newBlocks = (sec.blocks || []).map((b, i) => {
      if (i !== bIdx) return b;
      // A button style brings its own colours; ones picked before would hide it.
      const style = b.type === 'button' && contentUpdates.buttonVariant ? withoutButtonColors(b.style) : b.style;
      return { ...b, style, content: { ...b.content, ...contentUpdates } };
    });
    const newSections = sections.map((s, i) => i === sIdx ? { ...s, blocks: newBlocks } : s);
    // Use debounced history for content changes (typing) to group keystrokes
    saveToHistoryDebounced(newSections, header, footer);
  };

  const deleteBlock = (sIdx, bIdx, { verb = 'deleted' } = {}) => {
    const sec = sections[sIdx];
    const deletedBlock = sec?.blocks?.[bIdx];
    if (!deletedBlock) return;
    const remaining = (sec.blocks || []).filter((_, i) => i !== bIdx);
    updateSectionBlocks(sIdx, sectionColumns(sec) ? restackSection({ ...sec, blocks: remaining }) : remaining);
    // Undo toast — same as Ctrl+Z when nothing else changed since the delete,
    // otherwise re-insert the block at its original position.
    const deleteEntryIndex = historyRef.current.index;
    toast(`Block ${verb}`, {
      type: 'info',
      duration: 6000,
      action: {
        label: 'Undo',
        onClick: () => {
          flushPendingHistory();
          if (historyRef.current.index === deleteEntryIndex) {
            handleUndo();
          } else {
            const latest = historyRef.current.entries[historyRef.current.index];
            const base = latest?.sections ?? [];
            const restored = base.map((s, i) => {
              if (i !== sIdx) return s;
              const blocks = s.blocks || [];
              return { ...s, blocks: [...blocks.slice(0, bIdx), deletedBlock, ...blocks.slice(bIdx)] };
            });
            setSections(restored);
            saveToHistory(restored, latest?.header ?? header, latest?.footer ?? footer);
          }
          setAnnouncement('Block restored');
        },
      },
    });
    setAnnouncement(`Block ${verb} from section ${sIdx + 1}`);
  };

  /** Where a block is: { sIdx, bIdx }, or null. */
  const locateBlock = (id, list = sections) => {
    for (let sIdx = 0; sIdx < list.length; sIdx++) {
      const bIdx = (list[sIdx].blocks || []).findIndex((b) => b.id === id);
      if (bIdx >= 0) return { sIdx, bIdx };
    }
    return null;
  };

  /**
   * Delete several blocks (any sections) as one undo step. One block goes
   * through deleteBlock, so it gets the same Undo toast as the toolbar's
   * Delete. Column-mode sections are re-stacked.
   */
  const deleteBlocks = (ids, { verb = 'deleted' } = {}) => {
    const idSet = new Set(ids);
    if (idSet.size === 1) {
      const at = locateBlock(ids[0]);
      if (at) deleteBlock(at.sIdx, at.bIdx, { verb });
      setSelectedBlockIds(new Set());
      return;
    }
    const newSections = sections.map((sec) => {
      if (!(sec.blocks || []).some((b) => idSet.has(b.id))) return sec;
      const remaining = sec.blocks.filter((b) => !idSet.has(b.id));
      return { ...sec, blocks: sectionColumns(sec) ? restackSection({ ...sec, blocks: remaining }) : remaining };
    });
    setSections(newSections);
    saveToHistory(newSections, header, footer);
    setSelectedBlockIds(new Set());
    toast(`${idSet.size} blocks ${verb}`, { type: 'info', duration: 6000, action: { label: 'Undo', onClick: () => handleUndo() } });
    setAnnouncement(`${idSet.size} blocks ${verb}`);
  };

  // —— Clipboard (cut / copy / paste blocks, copy / paste style) ———————————————

  /** Blocks by id, in page order (so a multi-block paste keeps their order). */
  const blocksInPageOrder = (ids) => {
    const idSet = new Set(ids);
    return sections.flatMap((s) => (s.blocks || []).filter((b) => idSet.has(b.id)));
  };

  const copyBlocksToClipboard = (ids, { quiet = false } = {}) => {
    const blocks = blocksInPageOrder(ids);
    if (!blocks.length) return null;
    setBlockClipboard(copyBlocks(blocks));
    if (!quiet) {
      const what = blocks.length === 1 ? `${blockTypeLabel(blocks[0].type) || 'Block'} copied` : `${blocks.length} blocks copied`;
      toast(`${what} — paste with Ctrl+V`, { type: 'info', duration: 2500 });
      setAnnouncement(what);
    }
    return blocks;
  };

  /** Cut = copy, then the normal delete (same Undo toast). */
  const cutBlocks = (ids) => {
    const blocks = copyBlocksToClipboard(ids, { quiet: true });
    if (!blocks) return;
    deleteBlocks(blocks.map((b) => b.id), { verb: 'cut' });
  };

  /**
   * Paste the block clipboard. Target, in order: after the given block (or
   * the selected block); else the given / selected / hovered section with the
   * normal add-block placement (column mode: next free column slot); else
   * the last section (a blank one is made when the page has none).
   */
  const pasteFromClipboard = ({ afterBlockId = null, sectionIndex = null } = {}) => {
    if (!blockClipboard?.length) return;
    let sIdx = null;
    let afterIndex = null;
    const anchorId = afterBlockId ?? (sectionIndex == null && selectedBlockIds.size ? [...selectedBlockIds].pop() : null);
    const at = anchorId ? locateBlock(anchorId) : null;
    if (at) { sIdx = at.sIdx; afterIndex = at.bIdx; }
    else if (sectionIndex != null) sIdx = sectionIndex;
    else if (selectedSectionIndex != null && sections[selectedSectionIndex]) sIdx = selectedSectionIndex;
    else if (hoveredSectionIndex != null && sections[hoveredSectionIndex]) sIdx = hoveredSectionIndex;
    else sIdx = sections.length - 1;
    let working = sections;
    if (!working[sIdx]) {
      working = [...sections, createSection({ fluidConfig: newSectionConfig({ columns: DEFAULT_COLUMNS }) })];
      sIdx = working.length - 1;
    }
    const { blocks, ids } = pasteBlocks(working[sIdx], blockClipboard, { afterIndex });
    const newSections = working.map((s, i) => (i === sIdx ? { ...s, blocks } : s));
    setSections(newSections);
    saveToHistory(newSections, header, footer);
    setSelectedSectionIndex(null);
    setSelectedBlockIds(new Set(ids));
    const what = ids.length === 1 ? `${blockTypeLabel(blockClipboard[0].type) || 'Block'} pasted` : `${ids.length} blocks pasted`;
    toast(`${what} into section ${sIdx + 1}`, { type: 'success', duration: 2500 });
    setAnnouncement(`${what} into section ${sIdx + 1}`);
    revealAfterRender(`[data-block-id="${ids[0]}"]`);
  };

  const copyStyleFrom = (id) => {
    const at = locateBlock(id);
    if (!at) return;
    const block = sections[at.sIdx].blocks[at.bIdx];
    setStyleClipboard(copyBlockStyle(block));
    toast('Style copied — paste it on another block', { type: 'info', duration: 2500 });
    setAnnouncement(`${blockTypeLabel(block.type) || 'Block'} style copied`);
  };

  /**
   * Replace the style of the given blocks with the copied one (the whole
   * object — keys a block type doesn't render are simply unused). One undo step.
   */
  const pasteStyleTo = (ids) => {
    if (!styleClipboard) return;
    const idSet = new Set(ids);
    const newSections = sections.map((sec) => ((sec.blocks || []).some((b) => idSet.has(b.id))
      ? { ...sec, blocks: sec.blocks.map((b) => (idSet.has(b.id) ? { ...b, style: JSON.parse(JSON.stringify(styleClipboard)) } : b)) }
      : sec));
    setSections(newSections);
    saveToHistory(newSections, header, footer);
    toast(idSet.size === 1 ? 'Style pasted' : `Style pasted on ${idSet.size} blocks`, { type: 'success', duration: 2500 });
    setAnnouncement('Style pasted');
  };

  /** Toolbar/menu actions act on the whole selection when the block is part of it. */
  const withSelection = (id) => (selectedBlockIds.has(id) ? [...selectedBlockIds] : [id]);
  const clipboardActions = {
    canPasteBlock: !!blockClipboard?.length,
    canPasteStyle: !!styleClipboard,
    cutBlock: (id) => cutBlocks(withSelection(id)),
    copyBlock: (id) => copyBlocksToClipboard(withSelection(id)),
    pasteAfter: (id) => pasteFromClipboard({ afterBlockId: id }),
    pasteIntoSection: (sIdx) => pasteFromClipboard({ sectionIndex: sIdx }),
    copyStyle: (id) => copyStyleFrom(id),
    pasteStyle: (id) => pasteStyleTo(withSelection(id)),
  };

  // —— "Add Section" gaps ——————————————————————————————————————————————————————
  // Gap g is the boundary below section g (-1: above the first). One pill per
  // gap, so a selected section next to a hovered one can't show two.
  const sectionHasSelectedBlock = (i) => (sections[i]?.blocks || []).some((b) => selectedBlockIds.has(b.id));
  // Section controls (SectionControls) show on the section under the pointer;
  // with the pointer off the page, on the selected section (Squarespace).
  // Not in the section whose block is being edited: the block's toolbar is
  // the chrome there, and the two would sit on top of each other.
  const controlsIndex = (() => {
    const i = prototype ? selectedSectionIndex : hoveredSectionIndex ?? selectedSectionIndex;
    return i != null && !sectionHasSelectedBlock(i) ? i : null;
  })();
  const sectionControls = {
    onAddBlock: (i, el) => openBlockPicker(i, el),
    onOpenSettings: (i) => { selectSection(i); openSettings(`section:${i}`); },
    onLayouts: (i, el) => { selectSection(i); setPopoverKey(null); setLayoutsFor({ sIdx: i, anchor: elementWindowRect(el) }); },
    onMove: (i, dir) => { moveSection(i, dir); selectSection(i + dir); },
    onDuplicate: (i) => { duplicateSection(i); selectSection(i + 1); },
    onDelete: async (i) => { if (await confirmDeleteSection(i)) clearSelection(); },
    onToggleHidden: (i) => updateSection(i, { fluidConfig: { ...(sections[i]?.fluidConfig || DEFAULT_SECTION.fluidConfig), hidden: !sections[i]?.fluidConfig?.hidden } }),
    onRename: renameSection,
    onSave: sandbox ? null : saveSection,
    onPaste: (i) => clipboardActions.pasteIntoSection(i),
    canPaste: !!blockClipboard?.length,
  };
  const sectionWantsGaps = (i) => i >= 0 && i < sections.length
    && (isSectionHovered(i) || selectedSectionIndex === i) && !sectionHasSelectedBlock(i);
  const gapActive = (g) => !sectionHasSelectedBlock(g) && !sectionHasSelectedBlock(g + 1)
    && (hoveredGap === g || sectionWantsGaps(g) || sectionWantsGaps(g + 1));

  const duplicateBlock = (sIdx, bIdx) => {
    const sec = sections[sIdx];
    const block = sec.blocks[bIdx];
    const newBlock = duplicateBlockEntity(block);
    // Place the copy directly below the original so it's visible — at the
    // same grid coordinates it renders hidden under the source block.
    const shiftDown = (f) => {
      if (!f) return f;
      const span = (f.rowEnd ?? 3) - (f.rowStart ?? 1);
      return { ...f, rowStart: (f.rowEnd ?? 3), rowEnd: (f.rowEnd ?? 3) + span };
    };
    if (newBlock.fluid) newBlock.fluid = shiftDown(newBlock.fluid);
    if (newBlock.fluidMobile) newBlock.fluidMobile = shiftDown(newBlock.fluidMobile);
    let newBlocks = [...sec.blocks.slice(0, bIdx + 1), newBlock, ...sec.blocks.slice(bIdx + 1)];
    if (sectionColumns(sec)) newBlocks = restackSection({ ...sec, blocks: newBlocks }, { movedIndex: bIdx + 1 });
    updateSectionBlocks(sIdx, newBlocks);
    setSelectedBlockIds(new Set([newBlock.id]));
    setAnnouncement(`${blockTypeLabel(block.type) || 'Block'} duplicated`);
  };

  /** Both sections' blocks once a block is dragged from one to another. */
  const movedBetweenSections = (fromS, bIdx, target) => {
    const src = sections[fromS];
    const dst = sections[target.sectionIndex];
    const block = src?.blocks?.[bIdx];
    if (!block || !dst || fromS === target.sectionIndex) return null;
    const grid = dst.fluidConfig?.gridColumns || 24;
    const f = block.fluid || { colStart: 1, colEnd: grid + 1, rowStart: 1, rowEnd: 3 };
    const span = Math.min(grid, f.colEnd - f.colStart);
    const rows = Math.max(1, f.rowEnd - f.rowStart);
    const colStart = Math.min(Math.max(1, target.colStart), grid + 1 - span);
    // A phone layout made for the old section doesn't fit the new one.
    const moved = { ...block, fluid: { ...f, colStart, colEnd: colStart + span, rowStart: target.rowStart, rowEnd: target.rowStart + rows, zIndex: 0 }, fluidMobile: null };
    let dstBlocks = [...(dst.blocks || []), moved];
    if (sectionColumns(dst)) dstBlocks = restackSection({ ...dst, blocks: dstBlocks }, { movedIndex: dstBlocks.length - 1 });
    let srcBlocks = src.blocks.filter((_, i) => i !== bIdx);
    if (sectionColumns(src)) srcBlocks = restackSection({ ...src, blocks: srcBlocks });
    return { block, srcBlocks, dstBlocks };
  };
  // While dragging over another section: where the block would land there.
  const previewMove = (at) => {
    const placement = at && movedBetweenSections(at.fromS, at.bIdx, at)?.dstBlocks.at(-1).fluid;
    setMovePreview(placement ? { sectionIndex: at.sectionIndex, placement } : null);
  };
  /** A block dragged onto another section: moves there (one undo step). */
  const moveBlockToSection = (fromS, bIdx, target) => {
    const moved = movedBetweenSections(fromS, bIdx, target);
    if (!moved) return;
    const { block, srcBlocks, dstBlocks } = moved;
    const newSections = sections.map((s, i) => (i === fromS ? { ...s, blocks: srcBlocks } : i === target.sectionIndex ? { ...s, blocks: dstBlocks } : s));
    setSections(newSections);
    saveToHistory(newSections, header, footer);
    setSelectedBlockIds(new Set([block.id]));
    setAnnouncement(`${blockTypeLabel(block.type) || 'Block'} moved to section ${target.sectionIndex + 1}`);
  };

  /**
   * Column-mode placement from the inspector: { col, span } (0-based column,
   * width in columns), { rows } (height) or { move: -1 | 1 } (up/down within
   * its column). Everything is re-stacked afterwards.
   */
  const placeInColumns = (sIdx, bIdx, change) => {
    const sec = sections[sIdx];
    const n = sectionColumns(sec);
    if (!n) return;
    const grid = sec.fluidConfig?.gridColumns || 24;
    const w = columnSpan(n, grid);
    const placed = sec.blocks.map((b) => b.fluid || { colStart: 1, colEnd: grid + 1, rowStart: 1, rowEnd: 3 });
    const f = { ...placed[bIdx] };
    const { col, span } = columnOf(f, n, grid);
    if (change.col != null || change.span != null) {
      const c = Math.min(n - 1, change.col ?? col);
      const sp = Math.max(1, Math.min(n - c, change.span ?? span));
      f.colStart = c * w + 1;
      f.colEnd = (c + sp) * w + 1;
    }
    if (change.rows != null) f.rowEnd = f.rowStart + Math.max(1, change.rows);
    if (change.move) {
      // Neighbours sharing a column with this block, top to bottom.
      const shares = (g) => g.colStart < f.colEnd && g.colEnd > f.colStart;
      const stack = placed.map((g, i) => ({ g, i })).filter(({ g, i }) => i !== bIdx && shares(g)).sort((a, b) => a.g.rowStart - b.g.rowStart);
      if (change.move < 0) {
        const prev = [...stack].reverse().find(({ g }) => g.rowStart < f.rowStart);
        if (!prev) return;
        const h = f.rowEnd - f.rowStart;
        f.rowStart = prev.g.rowStart;
        f.rowEnd = f.rowStart + h;
      } else {
        const next = stack.find(({ g }) => g.rowStart > f.rowStart);
        if (!next) return;
        const h = f.rowEnd - f.rowStart;
        f.rowStart = next.g.rowEnd;
        f.rowEnd = f.rowStart + h;
      }
    }
    placed[bIdx] = f;
    const next = restack(placed, n, grid, { movedIndex: bIdx });
    updateSectionBlocks(sIdx, sec.blocks.map((b, i) => ({ ...b, fluid: next[i] })));
  };

  const addNestedBlock = (sIdx, parentBIdx, colIndex, type) => {
    const sec = sections[sIdx];
    const block = sec.blocks[parentBIdx];
    const items = [...(block.content.items || [])];
    const column = items[colIndex] || { width: '33.33%', blocks: [] };
    column.blocks = [...column.blocks, { type, content: makeDefaultBlockContent(type) }];
    items[colIndex] = column;
    updateBlockContent(sIdx, parentBIdx, { items });
  };

  // ── Error state: fetch failed — show retry + back to pages ───────────────
  if (fetchError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-raised p-6">
        <div className="max-w-md w-full bg-surface rounded-2xl shadow-modal p-8 text-center">
          <div className="w-14 h-14 rounded-full bg-danger-light flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-7 h-7 text-danger" />
          </div>
          <h2 className="text-xl font-semibold text-text-base mb-2">Couldn't load page</h2>
          <p className="text-sm text-muted mb-6">{fetchError.message}</p>
          <div className="flex gap-3 justify-center">
            <button
              onClick={() => fetchPage()}
              className="px-4 py-2 text-sm font-medium text-primary-foreground bg-primary hover:bg-primary-hover rounded-lg focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary min-h-[44px]"
            >
              Retry
            </button>
            {sandbox ? (
              <button
                type="button"
                onClick={() => navigate('/editor-preview.html?closed=1')}
                className="px-4 py-2 text-sm font-medium text-text-base bg-surface border border-border rounded-lg hover:bg-surface-raised focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary min-h-[44px] inline-flex items-center"
              >
                Back to prototype
              </button>
            ) : (
              <a
                href="/hub-admin/web/pages"
                className="px-4 py-2 text-sm font-medium text-text-base bg-surface border border-border rounded-lg hover:bg-surface-raised focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary min-h-[44px] inline-flex items-center"
              >
                Back to Pages
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-raised">
        <div className="animate-pulse flex flex-col items-center">
          <div className="w-12 h-12 bg-primary-light rounded-full mb-4"></div>
          <div className="h-4 bg-border rounded w-32"></div>
        </div>
      </div>
    );
  }


  // What the inspector shows: the first selected block, else the selected section.
  const inspectorSelection = (() => {
    const isMobileView = viewport === 'mobile';
    if (selectedBlockIds.size > 0) {
      for (let sIdx = 0; sIdx < sections.length; sIdx++) {
        const blocks = sections[sIdx].blocks || [];
        const bIdx = blocks.findIndex((b) => selectedBlockIds.has(b.id));
        if (bIdx >= 0) {
          const columns = isMobileView ? MOBILE_GRID_COLUMNS : (sections[sIdx].fluidConfig?.gridColumns || 24);
          const placement = isMobileView
            ? mobilePlacements(blocks)[bIdx]
            : { colStart: 1, colEnd: columns + 1, rowStart: 1, rowEnd: 3, zIndex: 0, ...(blocks[bIdx].fluid || {}) };
          return {
            kind: 'block', sIdx, bIdx, block: blocks[bIdx], placement, columns, section: sections[sIdx],
            mobileAuto: isMobileView && isMobileAuto(blocks),
          };
        }
      }
    }
    if (selectedSectionIndex !== null && sections[selectedSectionIndex]) {
      return { kind: 'section', sIdx: selectedSectionIndex, section: sections[selectedSectionIndex] };
    }
    return null;
  })();

  // What the settings popover is for (see popoverKey).
  const selectionKey = inspectorSelection
    ? (inspectorSelection.kind === 'block' ? `block:${inspectorSelection.block.id}` : `section:${inspectorSelection.sIdx}`)
    : 'page';
  selectionKeyRef.current = selectionKey;
  // The popover belongs to one selection. Forget it when the selection moves
  // on — kept, it popped open again on the next click on that block.
  if (popoverKey && popoverKey !== selectionKey) setPopoverKey(null);
  // A section as drawn on the canvas: its height, and the height of its content.
  const measureSection = (sIdx) => {
    const el = canvasDoc?.querySelector(`[data-section-index="${sIdx}"]`);
    const grid = el?.querySelector('[data-fluid-grid]');
    if (!grid) return null;
    const css = el.ownerDocument.defaultView.getComputedStyle(el);
    return { el, height: el.offsetHeight, content: Math.round(grid.offsetHeight + parseFloat(css.paddingTop) + parseFloat(css.paddingBottom)) };
  };
  // The popover sits beside the selected block / section (window coords;
  // canvas boxes mapped out of the scaled iframe). Page settings: under the title.
  const selectionAnchor = (() => {
    if (!popoverKey || selectionKey !== popoverKey || selectionKey === 'page' || !canvasDoc) return null;
    const iframe = canvasIframe();
    const el = inspectorSelection.kind === 'block'
      ? canvasDoc.querySelector(`[data-block-id="${inspectorSelection.block.id}"]`)
      : canvasDoc.querySelector(`[data-section-index="${inspectorSelection.sIdx}"]`);
    if (!el || !iframe) return null;
    const fr = iframe.getBoundingClientRect();
    const k = Number(iframe.dataset.canvasScale) || 1;
    const r = el.getBoundingClientRect();
    // `avoid`: the selection's own toolbar, which the panel must not cover.
    const bar = canvasDoc.querySelector(inspectorSelection.kind === 'block'
      ? '[role="toolbar"][aria-label="Block actions"]'
      : `[data-toolbar-for="${inspectorSelection.sIdx}"] > :last-child`);
    return {
      left: fr.left + r.left * k, right: fr.left + r.right * k, top: fr.top + r.top * k, bottom: fr.top + r.bottom * k,
      avoid: bar ? toWindowRect(bar.getBoundingClientRect()) : null,
    };
  })();

  // ── Editor: full-screen overlay. Edit and Preview share the top bar and
  // the canvas iframe; Preview swaps the editing tree for the public
  // renderer and drops every editor layer (UX plan 2.3). ────────────────
  const previewing = viewMode === 'live';
  const closeVersionHistory = () => {
    setShowVersionHistory(false);
    requestAnimationFrame(() => moreActionsRef.current?.focus({ preventScroll: true }));
  };

  // Switch chrome layouts in place: same page, same draft
  // state, selection, undo stack, save queue and URL — only the chrome and
  // panels rearrange. Entering arranges panels like a fresh mount of the new
  // layout; leaving restores the classic layout's panel state (or its
  // defaults) through the raw state setters, so the classic localStorage
  // prefs aren't rewritten by the round trip.
  const toggleEditorLayout = () => {
    const next = !newLayoutEnabled;
    if (next) {
      classicPanelsRef.current = { outline: showLayersPanel, inspector: inspectorOpen };
    }
    writePref(LAYOUT_KEY, next ? 'default' : 'classic');
    setNewLayoutEnabled(next);
    setPopoverKey(null);
    setBlockPaletteTarget(null);
    closeLayouts();
    if (next) {
      const wide = document.documentElement.clientWidth >= WIDE;
      setShowLayersPanel(wide && panelPref(OUTLINE_KEY));
      setInspectorOpenState(wide && panelPref(SETTINGS_KEY));
    } else {
      const restored = classicPanelsRef.current;
      setShowLayersPanel(restored ? restored.outline : false);
      setInspectorOpenState(restored ? restored.inspector : readInspectorOpenPref());
    }
    requestAnimationFrame(() => moreActionsRef.current?.focus({ preventScroll: true }));
  };
  const mobileUnseen = mobileSeenSig != null && viewport !== 'mobile' && layoutSig !== mobileSeenSig;
  const deviceFrame = viewport === 'mobile' || previewDevice === 'tablet';
  const toolbarHeight = prototype ? (windowWidth >= 1050 ? 64 : 104) : 52;
  const prototypeCompact = prototype && windowWidth < 1050;
  const prototypePhone = prototype && (windowWidth < 600 || viewport === 'mobile');
  return (
    <div
      ref={editorScrollRef}
      className={`fixed inset-0 z-[100] bg-surface-raised overflow-y-auto ${prototype ? 'prototype-editor' : ''}`}
      data-editor-prototype={prototype ? '' : undefined}
      style={prototype ? { '--prototype-toolbar-height': `${toolbarHeight}px` } : undefined}
    >
      <EditorTooltips rootRef={editorScrollRef} canvasDoc={canvasDoc} />
      <EditorToolbar
        saveStatus={saveStatus}
        lastSavedAt={lastSavedAt}
        saveRef={saveRef}
        onExit={handleExitEdit}
        exitButtonRef={exitButtonRef}
        mode={viewMode}
        onModeChange={transitionToViewMode}
        canvasScale={canvasScale}
        onZoomFull={() => { setInspectorOpen(false); setShowLayersPanel(false); setBlockPaletteTarget(null); }}
        pageTitle={pageData?.title}
        pageSlug={pageSlug}
        hasPublishedSnapshot={hasPublishedSnapshot}
        isPublished={isPublished}
        // Unsaved edits on a published page are unpublished changes too.
        hasUnpublishedChanges={(isPublished || hasPublishedSnapshot) && (hasUnpublishedChanges || isDirty)}
        onOpenPageSettings={() => { clearSelection(); openSettings('page'); }}
        viewport={viewport}
        previewDevice={previewDevice}
        mobileUnseen={mobileUnseen}
        onBreakpointChange={(bp) => {
          if (bp === 'mobile') {
            setViewport('mobile');
            setPreviewDevice('mobile');
          } else if (bp === 'tablet') {
            // Tablet is preview-only (UX plan 2.4 / D4): choosing it while
            // editing opens Preview, with a note saying so.
            setViewport('desktop');
            setPreviewDevice('tablet');
            if (!previewing) {
              transitionToViewMode('live');
              toast('Tablet is preview-only — showing Preview. Choose Desktop or Mobile to edit.', 'info');
            }
          } else {
            setViewport('desktop');
            setPreviewDevice('desktop');
          }
        }}
        onUndo={handleUndo}
        onRedo={handleRedo}
        canUndo={historyRef.current.index > 0 || !!pendingHistoryRef.current}
        canRedo={historyRef.current.index < historyRef.current.entries.length - 1}
        onPublish={handlePublish}
        publishSaving={publishSaving}
        onSaveTemplate={async () => {
          const name = await promptDialog({
            title: 'Save as page template',
            message: 'Reuse this page layout (header, footer and sections) on other pages.',
            defaultValue: pageData?.title || pageSlug,
            placeholder: 'Template name',
            confirmLabel: 'Save template',
          });
          if (!name?.trim() || templateSaving) return;
          setTemplateSaving(true);
          try {
            await api.post('/web/page-templates', { name: name.trim(), snapshot: { template: pageData?.template, header, footer, sections } });
            toast('Template saved', 'success');
          } catch (error) {
            console.error('Failed to save page template:', error);
            toast('Failed to save template. Please try again.', 'error');
          } finally {
            setTemplateSaving(false);
          }
        }}
        templateSaving={templateSaving}
        onShowVersionHistory={() => setShowVersionHistory(true)}
        onShowKeyboardHelp={() => setShowKeyboardHelp(true)}
        moreButtonRef={moreActionsRef}
        // One left panel at a time: Layers and Add block side by side left
        // the page a sliver (U40 review).
        onToggleLayersPanel={() => {
          const next = !showLayersPanel;
          setShowLayersPanel(next);
          rememberPanel(OUTLINE_KEY, next);
          if (prototype && windowWidth < 1050 && next) setInspectorOpen(false);
        }}
        showLayersPanel={showLayersPanel}
        outlineButtonRef={outlineButtonRef}
        // The top-bar toggle is the docked panel: on = pinned + open; off =
        // back to settings-on-demand (popover).
        onToggleInspector={() => {
          if (prototype) {
            const next = !inspectorOpen;
            setInspectorOpen(next);
            rememberPanel(SETTINGS_KEY, next);
            setPopoverKey(null);
            if (windowWidth < 1050 && next) setShowLayersPanel(false);
          } else if (dockedInspector) { setInspectorPinned(false); setInspectorOpen(false); } else { setInspectorPinned(true); setInspectorOpen(true); setPopoverKey(null); }
        }}
        showInspector={dockedInspector}
        toast={toast}
        prototype={prototype}
        windowWidth={windowWidth}
        sandbox={sandbox}
        onToggleLayout={allowLayoutSwitch ? toggleEditorLayout : undefined}
      />

      {/* Save failed: say why, since when nothing has been saved, and what to do. */}
      {saveStatus === 'error' && saveError && (() => {
        const since = lastSavedAt ? `since ${lastSavedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'since you opened this page';
        const blockExists = saveError.blockId && sections.some((sec) => (sec.blocks || []).some((b) => b.id === saveError.blockId));
        const what = saveError.code === 'TOO_LONG'
          ? `the ${blockTypeLabel(saveError.blockType) || 'block'} block is too long to save. Shorten it, or undo the last change.`
          : saveError.transient
            ? 'the server can’t be reached right now. Retrying every 10 seconds — keep this tab open.'
            : `the server refused them (${saveError.message || 'unknown error'}). Undo the last change or try again.`;
        const btn = 'px-3 min-h-[32px] rounded-md text-xs font-semibold border border-danger/30 bg-surface text-danger hover:bg-danger-light';
        return (
          <div role="alert" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] w-[min(760px,calc(100vw-32px))] flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 rounded-xl bg-danger-light border border-danger/30 shadow-[0_8px_24px_rgba(16,20,30,0.18)] text-sm text-text-base">
            <span className="flex-1 min-w-[240px]"><strong className="text-danger">Your changes {since} aren’t saved:</strong> {what}</span>
            <span className="flex gap-2">
              {blockExists && (
                <button type="button" className={btn} onClick={() => { handleSelectBlock(saveError.blockId); openSettings(`block:${saveError.blockId}`); revealAfterRender(`[data-block-id="${saveError.blockId}"]`); }}>Show block</button>
              )}
              <button type="button" className={btn} onClick={handleUndo} disabled={historyRef.current.index <= 0}>Undo last change</button>
              <button type="button" className={btn} onClick={() => saveRef.current()}>Retry</button>
            </span>
          </div>
        );
      })()}

      {showVersionHistory && (
        <WebVersionHistoryPanel
          slug={pageSlug}
          onBeforeRestore={() => saveNow()}
          onClose={closeVersionHistory}
          onRestored={(page) => {
            // The server has already restored this version, so it's the new
            // saved baseline (not dirty) and the new undo starting point.
            const restored = {
              sections: page?.sections || [],
              header: page?.header || { logo: { text: '', imageUrl: '' }, navigation: [], styles: {} },
              footer: page?.footer || { sections: [], copyright: '', styles: {} },
            };
            if (page) setPageData((prev) => keepSiteContext(prev, page));
            setSections(restored.sections);
            setHeader(restored.header);
            setFooter(restored.footer);
            savedSnapshotRef.current = restored;
            savedSeqRef.current = changeSeqRef.current; // server already has it
            resetHistory(restored);
            clearSelection();
            if (typeof page?.hasUnpublishedChanges === 'boolean') setHasUnpublishedChanges(page.hasUnpublishedChanges);
            if (typeof page?.isPublished === 'boolean') setIsPublished(page.isPublished);
            if (typeof page?.hasPublishedSnapshot === 'boolean') setHasPublishedSnapshot(page.hasPublishedSnapshot);
            setSaveError(null);
            setSaveStatus('clean');
            setLastChangeTime(0);
            closeVersionHistory();
          }}
        />
      )}

      {/* Main editor area — sections + optional layers panel */}
      <div className={`flex min-h-screen ${prototype ? 'prototype-workspace' : ''}`}>
        {/* Add-block panel (docked so blocks can be dragged onto the page) */}
        {!previewing && blockPaletteTarget !== null && (
          <BlockPicker
            targetSectionIndex={blockPaletteTarget.sectionIndex}
            lastAdded={blockPaletteTarget.lastAdded}
            sectionCount={sections.length}
            targetLabel={(() => { const i = blockPaletteTarget.sectionIndex ?? sections.length - 1; return sections[i] ? sectionLabel(sections[i], i) : null; })()}
            onAdd={(type, sIdx, row) => addBlockToSection(sIdx, type, row)}
            onClose={closeBlockPicker}
            onDismiss={prototype ? () => {
              const opener = blockPaletteTarget?.returnFocus;
              closeBlockPicker();
              requestAnimationFrame(() => {
                if (opener?.isConnected) opener.focus({ preventScroll: true });
                else outlineButtonRef.current?.focus({ preventScroll: true });
              });
            } : undefined}
            anchor={blockPaletteTarget.anchor}
            outsideDocs={[canvasDoc]}
            topInset={prototype ? toolbarHeight + 8 : 60}
            constrainToViewport={prototype}
          />
        )}
        {!previewing && showLayersPanel && (
          <LayersPanel
            prototype={prototype}
            onAddSection={() => setAddSectionAfterIndex(sections.length - 1)}
            onAddBlock={inspectorSelection ? (element) => { if (prototypeCompact) setShowLayersPanel(false); openBlockPicker(inspectorSelection.sIdx, element); } : undefined}
            sections={sections}
            selectedBlockIds={selectedBlockIds}
            onSelectSection={(sIdx) => {
              selectSection(sIdx);
              // Settings follow the selection once you've opened them.
              if (inspectorPinned && (!prototype || (windowWidth >= WIDE && panelPref(SETTINGS_KEY)))) setInspectorOpen(true);
              if (prototype && windowWidth < 1050) setShowLayersPanel(false);
              revealAfterRender(`[data-section-index="${sIdx}"]`);
            }}
            onSelectBlock={(sIdx, bIdx) => {
              const block = sections[sIdx]?.blocks?.[bIdx];
              if (!block) return;
              handleSelectBlock(block.id);
              if (inspectorPinned && (!prototype || (windowWidth >= WIDE && panelPref(SETTINGS_KEY)))) setInspectorOpen(true);
              if (prototype && windowWidth < 1050) setShowLayersPanel(false);
              revealAfterRender(`[data-block-id="${CSS.escape(block.id)}"]`);
            }}
            onMoveSection={moveSection}
            onMoveSectionTo={moveSectionTo}
            onRenameSection={setSectionName}
            selectedSectionIndex={selectedSectionIndex}
            onDuplicateSection={duplicateSection}
            onDeleteSection={confirmDeleteSection}
            onDuplicateBlock={duplicateBlock}
            onDeleteBlock={deleteBlock}
            onClose={() => { setShowLayersPanel(false); rememberPanel(OUTLINE_KEY, false); }}
          />
        )}
        <div className={`flex-1 min-w-0 relative ${prototype ? 'prototype-canvas-area' : ''}`}>
          {/* The desk (UX plan 2.1): in Edit the page sits on a neutral desk —
              a hairline edge and soft shadow around the page. Preview has no desk on Desktop: the page runs
              edge to edge, as visitors see it. */}
          <div
            data-editor-desk={previewing ? undefined : ''}
            className={`${deviceFrame ? 'py-8' : ''} ${previewing ? '' : 'min-h-[calc(100vh-52px)]'} ${prototype && !previewing ? 'prototype-desk' : ''}`}
            style={{
              background: (!previewing || deviceFrame) ? 'hsl(var(--editor-desk))' : 'hsl(var(--editor-canvas))',
              ...(prototype && !previewing ? { minHeight: `calc(100dvh - ${toolbarHeight}px)` } : {}),
            }}
          >
            {/* The canvas is an iframe so Tablet/Mobile are real 768px/390px
                viewports: blocks' responsive styles behave as on a device. */}
            <div
              className={prototype && !previewing && !deviceFrame ? 'prototype-page-edge' : ''}
              style={!previewing && !deviceFrame ? { boxShadow: '-1px 0 0 hsl(var(--editor-desk-edge)), -6px 0 16px -8px rgba(15,23,42,0.18)' } : undefined}
            >
            <CanvasFrame
              width={viewport === 'mobile' ? (prototype ? Math.min(375, windowWidth) : 375) : previewDevice === 'tablet' ? 768 : '100%'}
              layoutWidth={deviceFrame || previewing ? undefined : windowWidth}
              minHeight={`calc(100dvh - ${toolbarHeight}px)`}
              viewportHeight={previewing ? (deviceFrame ? `calc(100dvh - ${toolbarHeight}px - 64px)` : `calc(100dvh - ${toolbarHeight}px)`) : undefined}
              onDocument={setCanvasDoc}
              onScale={setCanvasScale}
              className={deviceFrame ? 'rounded-xl shadow-dropdown bg-surface ring-1 ring-[color:hsl(var(--editor-desk-edge))]' : 'bg-surface'}
            >

              {/* ── Layout grid canvas ────────────────────────────────────────
                  Rendered inside the real site theme (.public-site) with the
                  same block components as the published page, so what you
                  edit is what visitors see. Each section is a 24-column CSS
                  grid; blocks are dragged/resized on it. Press "G" to toggle
                  the grid overlay. Editor chrome opts back into admin styling
                  with .site-editor-chrome.
              */}
              {previewing ? (
                // Preview: the public renderer, read-only, with the site's
                // sticky header. Links stay inert — following one left the
                // editor (U36).
                <div
                  className="public-site site-preview min-h-screen bg-surface text-text-base"
                  style={siteThemeStyle(siteTokens)}
                  onClickCapture={(e) => {
                    const a = e.target.closest?.('a[href]');
                    if (!a) return;
                    e.preventDefault();
                    e.stopPropagation();
                    toast(`Links are disabled in preview (${a.getAttribute('href')})`, 'info');
                  }}
                  onSubmitCapture={(e) => { e.preventDefault(); toast('Forms don’t send in preview', 'info'); }}
                >
                  <SiteHeader pageData={siteChromeData} currentPath={pageSlug === 'home' ? '/' : `/${pageSlug}`} />
                  <main id="main-content">
                    {sections.length === 0
                      ? <p className="py-32 text-center text-muted">This page has no content yet.</p>
                      : <SiteSections pageData={{ ...siteChromeData, sections }} />}
                  </main>
                  <SiteFooter pageData={siteChromeData} />
                </div>
              ) : (
              <EditorErrorBoundary>
              <div
                className={`public-site site-editor bg-surface text-text-base ${prototype ? 'prototype-canvas' : ''} ${prototype && prototypePhone ? 'prototype-canvas-compact' : ''}`}
                style={siteThemeStyle(siteTokens)}
              >
              <SiteFrame label="Header" note="Shared across all pages" prototype={sandbox}>
                <SiteHeader pageData={siteChromeData} currentPath={pageSlug === 'home' ? '/' : `/${pageSlug}`} sticky={false} />
              </SiteFrame>

              {/* Empty state */}
              {sections.length === 0 && (
                <div className="site-editor-chrome flex flex-col items-center justify-center min-h-[60vh] gap-6">
                  <div className="w-20 h-20 rounded-2xl bg-primary-light flex items-center justify-center">
                    <Rows3 className="w-10 h-10 text-primary" />
                  </div>
                  <div className="text-center">
                    <h2 className="text-2xl font-bold text-text-base mb-2">Start building your page</h2>
                    <p className="text-muted mb-6">Add your first section to get started</p>
                    <button
                      onClick={() => setAddSectionAfterIndex(-1)}
                      className="inline-flex items-center gap-3 px-8 py-4 bg-primary text-primary-foreground rounded-xl hover:bg-primary-hover transition-all duration-200 shadow-lg font-semibold text-lg"
                    >
                      <Plus className="w-6 h-6" />
                      Add Section
                    </button>
                  </div>
                </div>
              )}

              {/* Fluid sections, with one "Add Section" pill per gap between
                  them (SectionGap). A gap shows when a neighbour is hovered or
                  selected — never next to a section whose block is selected
                  (that block's toolbar owns the area). */}
              <BlockClipboardContext.Provider value={clipboardActions}>
              {sections.map((section, sIdx) => (
                <Fragment key={section.id || sIdx}>
                {previewDevice !== 'tablet' && sIdx === 0 && (
                  <SectionGap index={-1} active={gapActive(-1)} onAdd={(g) => setAddSectionAfterIndex(g)} onHoverChange={onGapHover} />
                )}
                <FluidSection
                  section={section}
                  sectionIndex={sIdx}
                  selected={selectedSectionIndex === sIdx}
                  onSelectSection={selectSection}
                  onOpenInspector={() => openSettings(selectionKey)}
                  isLastSection={sIdx === sections.length - 1}
                  selectedBlockIds={selectedBlockIds}
                  onSelectBlock={handleSelectBlock}
                  onClearSelection={clearSelection}
                  onUpdateBlock={updateBlock}
                  onUpdateBlockContent={updateBlockContent}
                  onUpdateSection={updateSection}
                  onDeleteBlock={deleteBlock}
                  onDuplicateBlock={duplicateBlock}
                  onAddBlock={(sIdx, el) => openBlockPicker(sIdx, el)}
                  onDropBlock={(sIdx, type, row, col) => addBlockToSection(sIdx, type, row, col)}
                  onMoveBlockToSection={moveBlockToSection}
                  onMovePreview={previewMove}
                  incoming={movePreview?.sectionIndex === sIdx ? movePreview.placement : null}
                  isJustAdded={isJustAdded}
                  onDeleteSection={deleteSection}
                  onDuplicateSection={duplicateSection}
                  onSaveSection={saveSection}
                  onMoveSectionUp={(i) => moveSection(i, -1)}
                  onMoveSectionDown={(i) => moveSection(i, 1)}
                  hovered={isSectionHovered(sIdx)}
                  controlsVisible={controlsIndex === sIdx}
                  controls={sectionControls}
                  targeted={blockPaletteTarget != null && (blockPaletteTarget.sectionIndex ?? sections.length - 1) === sIdx}
                  onHoverChange={onSectionHover}
                  onAddNestedBlock={(sIdx, bIdx, colIndex, type) => addNestedBlock(sIdx, bIdx, colIndex, type)}
                  readOnly={previewDevice === 'tablet'}
                  viewport={viewport}
                  prototype={prototype}
                />
                {previewDevice !== 'tablet' && sIdx < sections.length - 1 && (
                  <SectionGap index={sIdx} active={gapActive(sIdx)} onAdd={(g) => setAddSectionAfterIndex(g)} onHoverChange={onGapHover} />
                )}
                </Fragment>
              ))}
              </BlockClipboardContext.Provider>

              {/* Bottom add-section hint */}
              {sections.length > 0 && previewDevice !== 'tablet' && (
                <div className="site-editor-chrome py-8 text-center">
                  {/* Same look as the "+ Section" tabs between sections. */}
                  <button
                    onClick={() => setAddSectionAfterIndex(sections.length - 1)}
                    className="inline-flex items-center gap-2 h-10 px-5 rounded-[4px] text-sm font-semibold text-white shadow-sm hover:opacity-90 transition-opacity"
                    style={{ background: 'hsl(var(--editor-section))' }}
                    aria-label="Add Section"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    Section
                  </button>
                  <p className="text-xs text-muted mt-2">
                    or press <kbd className="px-2 py-0.5 bg-surface-tertiary rounded text-xs font-mono">+</kbd> to add a section
                  </p>
                </div>
              )}

              <SiteFrame label="Footer" note="Shared across all pages" prototype={sandbox}>
                <SiteFooter pageData={siteChromeData} />
              </SiteFrame>
              </div>
              </EditorErrorBoundary>
              )}
            </CanvasFrame>
            </div>
          </div>
        </div>
        {/* Inspector — settings for the selected block or section */}
        {/* Settings: docked on the right (pinned), or a popover beside the
            selection (default) — Squarespace comparison P1-1. */}
        {!previewing && dockedInspector && (
          <EditorInspector
            prototype={prototype}
            sandbox={sandbox}
            pin={prototype ? null : { pinned: true, onToggle: () => { setInspectorPinned(false); setInspectorOpen(false); setPopoverKey(selectionKey); } }}
            selection={inspectorSelection}
            isMobile={viewport === 'mobile'}
            onUpdateBlockContent={updateBlockContent}
            onUpdateBlock={updateBlock}
            onUpdateSection={updateSection}
            onClose={() => { setInspectorOpen(false); rememberPanel(SETTINGS_KEY, false); }}
            page={pageData ? { id: pageData.id, title: pageData.title, slug: pageData.slug } : null}
            onUpdatePageMeta={updatePageMeta}
            onPlaceInColumns={placeInColumns}
            onLayerBlock={layerBlock}
            onSelectSection={(i) => selectSection(i)}
            onSelectPage={clearSelection}
            onRenameSection={renameSection}
            measureSection={measureSection}
            siteTokens={pageData?.siteStyle?.tokens}
          />
        )}
        {!previewing && !inspectorPinned && popoverKey && popoverKey === selectionKey && (
          <InspectorPopover key={popoverKey} anchor={selectionAnchor}>
          <EditorInspector
            floating
            pin={{ pinned: false, onToggle: () => { setInspectorPinned(true); setInspectorOpen(true); setPopoverKey(null); } }}
            selection={inspectorSelection}
            isMobile={viewport === 'mobile'}
            onUpdateBlockContent={updateBlockContent}
            onUpdateBlock={updateBlock}
            onUpdateSection={updateSection}
            onClose={() => setPopoverKey(null)}
            page={pageData ? { id: pageData.id, title: pageData.title, slug: pageData.slug } : null}
            onUpdatePageMeta={updatePageMeta}
            onPlaceInColumns={placeInColumns}
            onLayerBlock={layerBlock}
            onSelectSection={(i) => selectSection(i)}
            onSelectPage={clearSelection}
            onRenameSection={renameSection}
            measureSection={measureSection}
            siteTokens={pageData?.siteStyle?.tokens}
          />
          </InspectorPopover>
        )}
      </div>

      {!previewing && layoutsFor && sections[layoutsFor.sIdx] && (
        <LayoutsPopover
          section={sections[layoutsFor.sIdx]}
          sectionLabel={sectionLabel(sections[layoutsFor.sIdx], layoutsFor.sIdx)}
          anchor={layoutsFor.anchor}
          topInset={toolbarHeight + 8}
          // Beside docked settings, never over them.
          rightInset={dockedInspector && (!prototype || windowWidth >= WIDE) ? (prototype ? 304 : 320) : 0}
          onApply={(placements, name, id) => applyLayout(layoutsFor.sIdx, id, placements, name)}
          onClose={closeLayouts}
          outsideDocs={[canvasDoc]}
        />
      )}

      {/* Add-section picker (ready-made sections) */}
      {addSectionAfterIndex !== null && (
        <SectionPicker
          siteTokens={siteTokens}
          confirm={confirmDialog}
          onAdd={(template) => addSectionFromTemplate(template, addSectionAfterIndex)}
          onClose={() => setAddSectionAfterIndex(null)}
        />
      )}

      {/* Keyboard shortcuts help */}
      <EditorDialogs
        showKeyboardHelp={showKeyboardHelp}
        onCloseKeyboardHelp={() => setShowKeyboardHelp(false)}
      />

      {/* Accessible confirm dialog mount (dirty-exit protection) */}
      {ConfirmDialogMount}
      {PromptDialogMount}
      {/* Toast notifications (delete undo, etc.) */}
      {ToastMount}
      {/* Screen-reader-only live region for announcements (selection, deletion, etc.) */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</div>
    </div>
  );
}
