import { useState, useEffect, useRef, useCallback, Fragment } from 'react';
import { useParams, useNavigate, useBlocker } from 'react-router-dom';
import { Plus, Edit3, Rows3, AlertCircle } from 'lucide-react';
import api from '../../../utils/api';
import { useConfirm, usePrompt } from '../../../components/Dialog';
import { useToast } from '../../../components/Toast';
import EditorToolbar from './EditorToolbar';
import EditorDialogs from './EditorDialogs';
import BlockPicker from './BlockPicker';
import SectionPicker from './SectionPicker';
import { sectionFromTemplate, sectionToSaved } from './sectionTemplates';
import { sectionColumns, columnSpan, restack, restackSection, shortestColumn, fitColumns, columnOf, DEFAULT_COLUMNS } from './fluid/columnLayout';
import LayersPanel from './LayersPanel';
import EditorInspector from './EditorInspector';
import CanvasFrame from './CanvasFrame';
import EditorErrorBoundary from './EditorErrorBoundary';
import WebVersionHistoryPanel from '../WebVersionHistoryPanel';
import { DEFAULT_SECTION, makeDefaultBlockContent, createBlock, createSection, duplicateBlock as duplicateBlockEntity, duplicateSection as duplicateSectionEntity, autoStackFluid, blockCatalogEntry } from './editorUtils';
import PublicHome from '../../public/Home';
import { resolveSiteTokens, siteThemeStyle, useSiteFonts } from '../../../site/siteTheme';
import { mobilePlacements, isMobileAuto, MOBILE_GRID_COLUMNS } from '../../../site/SiteSections';
import { SiteHeader, SiteFooter } from '../../../site/SiteChrome';
import FluidSection from './fluid/FluidSection.jsx';
import SectionGap from './fluid/SectionGap.jsx';
import { copyBlocks, copyStyle as copyBlockStyle, pasteBlocks, BlockClipboardContext } from './blockClipboard';
import { isTypingTarget, isTextEntryTarget } from './editorUtils';
import { blockTypeLabel } from './BlockSettingsPanel';

// Save / restore responses carry the page only. Keep the site context loaded
// with it (theme, nav, and the shared header/footer the canvas shows) — the
// canvas used to switch to the page's own empty header/footer after the first
// autosave.
const SITE_CONTEXT_KEYS = ['siteStyle', 'nav', 'siteHeader', 'siteFooter', 'headerFooterLive'];
const keepSiteContext = (prev, data) => ({
  ...data,
  ...Object.fromEntries(SITE_CONTEXT_KEYS.map((k) => [k, data?.[k] ?? prev?.[k]])),
});

const MAX_HISTORY = 50; // Bound undo history to prevent memory growth

/**
 * Site header/footer shown on the canvas for context (read-only). They're
 * shared by every page and edited on the Header & Footer screen; hovering
 * offers a link there (new tab, so unsaved canvas edits are never lost).
 */
function SiteFrame({ label, note, children }) {
  return (
    <div className="site-editor-frame">
      <div className="site-editor-frame-content" aria-hidden="true">{children}</div>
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
    </div>
  );
}

export default function WebEditor() {
  const { slug: routeSlug } = useParams();
  const pageSlug = routeSlug || 'home';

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
  const resetHistory = (entry) => {
    cancelPendingHistory();
    historyRef.current = { entries: [entry], index: 0 };
    syncHistoryState();
  };
  useEffect(() => () => clearTimeout(historyTimerRef.current), []);
  const [showKeyboardHelp, setShowKeyboardHelp] = useState(false);
  const [showVersionHistory, setShowVersionHistory] = useState(false);
  const [showLayersPanel, setShowLayersPanel] = useState(false);
  const [announcement, setAnnouncement] = useState(''); // screen-reader-only live region
  const [templateSaving, setTemplateSaving] = useState(false);
  const [lastChangeTime, setLastChangeTime] = useState(0);
  // Opening a page goes straight into editing; 'live' is the chrome-free preview.
  const [viewMode, setViewMode] = useState('edit'); // 'edit' | 'live'
  const navigate = useNavigate();
  // Last state known to match the server — "Exit without saving" restores it.
  const savedSnapshotRef = useRef(null);
  const [hasPublishedSnapshot, setHasPublishedSnapshot] = useState(false);
  const [publishSaving, setPublishSaving] = useState(false);
  const [viewport, setViewport] = useState('desktop'); // 'desktop' | 'mobile'
  const saveRef = useRef();
  const [selectedBlockIds, setSelectedBlockIds] = useState(() => new Set());
  // Selected section (null when a block — or nothing — is selected). Block and
  // section selection are mutually exclusive; the inspector shows whichever.
  const [selectedSectionIndex, setSelectedSectionIndex] = useState(null);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  // Desktop canvas lays out at the window's width (what a visitor with this
  // window sees) and scales down when side panels take room (U40).
  const [windowWidth, setWindowWidth] = useState(() => document.documentElement.clientWidth);
  useEffect(() => {
    const onResize = () => setWindowWidth(document.documentElement.clientWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  // Document inside the canvas iframe (CanvasFrame) — keyboard shortcuts and
  // DOM lookups must also cover it.
  const [canvasDoc, setCanvasDoc] = useState(null);
  // Pointer position over the canvas, for the one-pill-per-gap "Add Section"
  // affordance (SectionGap) and for Ctrl+V's target section.
  const [hoveredSectionIndex, setHoveredSectionIndex] = useState(null);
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
    const ok = await confirmDialog({
      title: 'Publish this page?',
      message: 'Your saved changes will go live on the public site immediately.',
      confirmLabel: 'Publish',
    });
    if (!ok) return;
    setPublishSaving(true);
    try {
      // Save first (waits for any in-flight save) — never publish stale drafts
      await saveNow();
      await api.post(`/web/${pageSlug}/publish`);
      setHasPublishedSnapshot(true);
      setIsPublished(true);
      toast('Page published', 'success');
    } catch (error) {
      console.error('Failed to publish page:', error);
      toast('Failed to publish page. Please try again.', 'error');
    } finally {
      setPublishSaving(false);
    }
  };

  // Mode switches are instant: the old View Transition + 320ms slide-in left
  // the canvas unclickable (and moving) for ~1s after pressing Edit.
  const transitionToViewMode = useCallback((nextMode) => {
    setViewMode(nextMode);
  }, []);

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
    navigate('/hub-admin/web/pages');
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
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;

      // Ctrl/Cmd + S: Save — works everywhere, including while typing
      // (otherwise the browser's "Save page" dialog opens).
      if (mod && key === 's') {
        e.preventDefault();
        saveRef.current();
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

      // Ctrl/Cmd + P: toggle in-editor Preview (matches the Preview toolbar button)
      if (mod && key === 'p') {
        e.preventDefault();
        setViewMode((m) => (m === 'live' ? 'edit' : 'live'));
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
  }, [sections, selectedBlockIds, selectedSectionIndex, blockPaletteTarget, addSectionAfterIndex, header, footer, viewport, canvasDoc, blockClipboard, styleClipboard, hoveredSectionIndex, viewMode, previewDevice]);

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
    setTimeout(() => (canvasDoc || document).querySelector(selector)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60);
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

  const updateSection = (sIdx, updates) => {
    const newSections = sections.map((s, i) => i === sIdx ? { ...s, ...updates } : s);
    setSections(newSections);
    saveToHistory(newSections, header, footer);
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
   */
  const addBlockToSection = (sIdx, type, row = null, col = null) => {
    let targetIdx = sIdx;
    let workingSections = sections;
    if (!sections[targetIdx]) {
      // No sections yet — create a blank one to hold the block.
      const blank = createSection({ fluidConfig: { ...DEFAULT_SECTION.fluidConfig, columns: DEFAULT_COLUMNS } });
      workingSections = [...sections, blank];
      targetIdx = workingSections.length - 1;
    }
    const sec = workingSections[targetIdx];
    const blocks = sec.blocks || [];
    const gridColumns = sec.fluidConfig?.gridColumns || 24;
    const rows = blockCatalogEntry(type)?.rows ?? 2;
    let newBlocks;
    let newBlock;
    const n = sectionColumns(sec);
    if (n) {
      // Column mode: one column wide, stacked into its column at the drop row
      // (or at the bottom); blocks below are pushed down.
      const w = columnSpan(n, gridColumns);
      const placed = blocks.map((b) => b.fluid || { colStart: 1, colEnd: gridColumns + 1, rowStart: 1, rowEnd: 3 });
      const c = col ?? shortestColumn(placed, n, gridColumns).col;
      const at = row ?? 100000;
      newBlock = createBlock(type, { fluid: { colStart: c * w + 1, colEnd: (c + 1) * w + 1, rowStart: at, rowEnd: at + rows, zIndex: 0 } });
      const next = restack([...placed, newBlock.fluid], n, gridColumns, { movedIndex: placed.length });
      newBlock = { ...newBlock, fluid: next[placed.length] };
      newBlocks = [...blocks.map((b, i) => ({ ...b, fluid: next[i] })), newBlock];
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
    setBlockPaletteTarget((t) => (t ? { sectionIndex: targetIdx, lastAdded: blockCatalogEntry(type)?.name || type } : t));
    handleSelectBlock(newBlock.id);
    revealAfterRender(`[data-block-id="${newBlock.id}"]`);
  };

  const updateBlock = (sIdx, bIdx, updates) => {
    const sec = sections[sIdx];
    const newBlocks = (sec.blocks || []).map((b, i) => i === bIdx ? { ...b, ...updates } : b);
    updateSectionBlocks(sIdx, newBlocks);
  };

  const updateBlockContent = (sIdx, bIdx, contentUpdates) => {
    const sec = sections[sIdx];
    const newBlocks = (sec.blocks || []).map((b, i) => {
      if (i !== bIdx) return b;
      return { ...b, content: { ...b.content, ...contentUpdates } };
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
      working = [...sections, createSection({ fluidConfig: { ...DEFAULT_SECTION.fluidConfig, columns: DEFAULT_COLUMNS } })];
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
  const sectionWantsGaps = (i) => i >= 0 && i < sections.length
    && (hoveredSectionIndex === i || selectedSectionIndex === i) && !sectionHasSelectedBlock(i);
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

  /** A block dragged onto another section: moves there (one undo step). */
  const moveBlockToSection = (fromS, bIdx, target) => {
    const src = sections[fromS];
    const dst = sections[target.sectionIndex];
    const block = src?.blocks?.[bIdx];
    if (!block || !dst || fromS === target.sectionIndex) return;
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
            <a
              href="/hub-admin/web/pages"
              className="px-4 py-2 text-sm font-medium text-text-base bg-surface border border-border rounded-lg hover:bg-surface-raised focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary min-h-[44px] inline-flex items-center"
            >
              Back to Pages
            </a>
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


  // ── Live view mode: renders the actual public site (read-only) ──────────
  if (viewMode === 'live') {
    // Build a preview payload from the editor's current state so the live
    // view reflects unpublished draft edits, not just the saved DB row.
    const previewData = {
      ...pageData,
      sections,
      header,
      footer,
      // Keep siteStyle / title / template coming from the fetched page so the
      // public renderer has the same tokens & chrome as the real site.
      siteStyle: pageData?.siteStyle,
      title: pageData?.title,
      template: pageData?.template,
    };

    return (
      <div className="fixed inset-0 z-[100] overflow-y-auto bg-surface">{/* full screen, like the editor — not inside the admin shell */}
        {/* Minimal live view toolbar */}
        <div className="bg-surface border-b border-border px-6 py-3 sticky top-0 z-40 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {/* Edit button — top left */}
              <button
                onClick={() => transitionToViewMode('edit')}
                className="px-5 py-2 min-h-[40px] bg-primary text-primary-foreground rounded-lg hover:bg-primary-hover flex items-center gap-2 transition-colors font-medium text-sm shadow-sm"
              >
                <Edit3 className="w-4 h-4" />
                Back to editor
              </button>
              {/* Publish status badge */}
              {hasPublishedSnapshot && isPublished && (
                <span className="flex items-center gap-1.5 text-xs text-success bg-success/10 px-2 py-1 rounded-full">
                  <div className="w-1.5 h-1.5 rounded-full bg-success" />
                  Published
                </span>
              )}
              {!hasPublishedSnapshot && (
                <span className="flex items-center gap-1.5 text-xs text-muted bg-surface-raised px-2 py-1 rounded-full">
                  <div className="w-1.5 h-1.5 rounded-full bg-muted" />
                  Not yet published
                </span>
              )}
              {hasPublishedSnapshot && !isPublished && (
                <span className="flex items-center gap-1.5 text-xs text-warning bg-warning/10 px-2 py-1 rounded-full">
                  <div className="w-1.5 h-1.5 rounded-full bg-warning" />
                  Unpublished
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Live preview — render the actual public site. Links stay inert:
            following one left the editor (U36). */}
        <div
          className="bg-surface"
          onClickCapture={(e) => {
            const a = e.target.closest?.('a[href]');
            if (!a) return;
            e.preventDefault();
            e.stopPropagation();
            toast(`Links are disabled in preview (${a.getAttribute('href')})`, 'info');
          }}
        >
          {sections.length === 0 ? (
            <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
              <p className="text-muted">This page has no content yet</p>
              <button
                onClick={() => transitionToViewMode('edit')}
                className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground rounded-xl font-semibold"
              >
                <Edit3 className="w-5 h-5" />
                Back to editor
              </button>
            </div>
          ) : (
            <PublicHome previewMode previewData={previewData} />
          )}
        </div>
        {ToastMount}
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

  // ── Edit mode: full-screen overlay editor ──────────────────────────────
  return (
    <div className="fixed inset-0 z-[100] bg-surface-raised overflow-y-auto">
      <EditorToolbar
        saveStatus={saveStatus}
        lastSavedAt={lastSavedAt}
        saveRef={saveRef}
        onExit={handleExitEdit}
        onPreview={() => transitionToViewMode('live')}
        pageTitle={pageData?.title}
        pageSlug={pageSlug}
        hasPublishedSnapshot={hasPublishedSnapshot}
        isPublished={isPublished}
        viewport={viewport}
        previewDevice={previewDevice}
        onBreakpointChange={(bp) => {
          if (bp === 'mobile') {
            setViewport('mobile');
            setPreviewDevice('mobile');
          } else if (bp === 'tablet') {
            setViewport('desktop');
            setPreviewDevice('tablet');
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
        // One left panel at a time: Layers and Add block side by side left
        // the page a sliver (U40 review).
        onToggleLayersPanel={() => { if (!showLayersPanel) setBlockPaletteTarget(null); setShowLayersPanel(!showLayersPanel); }}
        showLayersPanel={showLayersPanel}
        toast={toast}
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
        const btn = 'px-3 min-h-[32px] rounded-md text-xs font-semibold border border-danger/30 bg-white text-danger hover:bg-danger-light';
        return (
          <div role="alert" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] w-[min(760px,calc(100vw-32px))] flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 rounded-xl bg-danger-light border border-danger/30 shadow-[0_8px_24px_rgba(16,20,30,0.18)] text-sm text-text-base">
            <span className="flex-1 min-w-[240px]"><strong className="text-danger">Your changes {since} aren’t saved:</strong> {what}</span>
            <span className="flex gap-2">
              {blockExists && (
                <button type="button" className={btn} onClick={() => { handleSelectBlock(saveError.blockId); setInspectorOpen(true); revealAfterRender(`[data-block-id="${saveError.blockId}"]`); }}>Show block</button>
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
          onClose={() => setShowVersionHistory(false)}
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
            setSelectedBlockIds(new Set());
            setSaveStatus('clean');
            setLastChangeTime(0);
            setShowVersionHistory(false);
          }}
        />
      )}

      {/* Main editor area — sections + optional layers panel */}
      <div className="flex min-h-screen">
        {/* Add-block panel (docked so blocks can be dragged onto the page) */}
        {blockPaletteTarget !== null && (
          <BlockPicker
            targetSectionIndex={blockPaletteTarget.sectionIndex}
            lastAdded={blockPaletteTarget.lastAdded}
            sectionCount={sections.length}
            onAdd={(type, sIdx, row) => addBlockToSection(sIdx, type, row)}
            onClose={() => setBlockPaletteTarget(null)}
          />
        )}
        {showLayersPanel && (
          <LayersPanel
            sections={sections}
            selectedBlockIds={selectedBlockIds}
            onSelectSection={(sIdx) => { selectSection(sIdx); setInspectorOpen(true); revealAfterRender(`[role="group"][aria-label^="Section ${sIdx + 1}"]`); }}
            onSelectBlock={(sIdx, bIdx) => {
              const block = sections[sIdx]?.blocks?.[bIdx];
              if (block) setSelectedBlockIds(new Set([block.id]));
            }}
            onMoveSection={moveSection}
            onDuplicateSection={duplicateSection}
            onDeleteSection={deleteSection}
            onDuplicateBlock={duplicateBlock}
            onDeleteBlock={deleteBlock}
            onClose={() => setShowLayersPanel(false)}
          />
        )}
        <div className="flex-1 min-w-0">
          <div className={`min-h-screen ${(previewDevice !== 'desktop' || viewport === 'mobile') ? 'py-8 bg-surface-raised' : ''}`}>
            {/* The canvas is an iframe so Tablet/Mobile are real 768px/390px
                viewports: blocks' responsive styles behave as on a device. */}
            <CanvasFrame
              width={viewport === 'mobile' ? 375 : previewDevice === 'tablet' ? 768 : '100%'}
              layoutWidth={viewport === 'mobile' || previewDevice === 'tablet' ? undefined : windowWidth}
              minHeight="calc(100vh - 52px)"
              onDocument={setCanvasDoc}
              className={(viewport === 'mobile' || previewDevice === 'tablet') ? 'rounded-xl shadow-dropdown bg-surface' : 'bg-surface'}
            >

              {/* ── Layout grid canvas ────────────────────────────────────────
                  Rendered inside the real site theme (.public-site) with the
                  same block components as the published page, so what you
                  edit is what visitors see. Each section is a 24-column CSS
                  grid; blocks are dragged/resized on it. Press "G" to toggle
                  the grid overlay. Editor chrome opts back into admin styling
                  with .site-editor-chrome.
              */}
              <EditorErrorBoundary>
              <div className="public-site site-editor bg-surface text-text-base" style={siteThemeStyle(siteTokens)}>
              <SiteFrame label="Header" note="Shared across all pages">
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
                  onOpenInspector={() => setInspectorOpen(true)}
                  isLastSection={sIdx === sections.length - 1}
                  selectedBlockIds={selectedBlockIds}
                  onSelectBlock={handleSelectBlock}
                  onClearSelection={clearSelection}
                  onUpdateBlock={updateBlock}
                  onUpdateBlockContent={updateBlockContent}
                  onUpdateSection={updateSection}
                  onDeleteBlock={deleteBlock}
                  onDuplicateBlock={duplicateBlock}
                  onAddBlock={(sIdx) => { setShowLayersPanel(false); setBlockPaletteTarget({ sectionIndex: sIdx }); }}
                  onDropBlock={(sIdx, type, row, col) => addBlockToSection(sIdx, type, row, col)}
                  onMoveBlockToSection={moveBlockToSection}
                  isJustAdded={isJustAdded}
                  onDeleteSection={deleteSection}
                  onDuplicateSection={duplicateSection}
                  onSaveSection={saveSection}
                  onMoveSectionUp={(i) => moveSection(i, -1)}
                  onMoveSectionDown={(i) => moveSection(i, 1)}
                  hovered={hoveredSectionIndex === sIdx}
                  onHoverChange={onSectionHover}
                  onAddNestedBlock={(sIdx, bIdx, colIndex, type) => addNestedBlock(sIdx, bIdx, colIndex, type)}
                  readOnly={previewDevice === 'tablet'}
                  viewport={viewport}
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
                  <button
                    onClick={() => setAddSectionAfterIndex(sections.length - 1)}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-surface-raised border border-border text-muted hover:text-primary hover:border-primary rounded-xl transition-colors"
                  >
                    <Plus className="w-5 h-5" />
                    Add Section
                  </button>
                  <p className="text-xs text-muted mt-2">
                    or press <kbd className="px-2 py-0.5 bg-surface-tertiary rounded text-xs font-mono">+</kbd> to add a section
                  </p>
                </div>
              )}

              <SiteFrame label="Footer" note="Shared across all pages">
                <SiteFooter pageData={siteChromeData} />
              </SiteFrame>
              </div>
              </EditorErrorBoundary>
            </CanvasFrame>
          </div>
        </div>
        {/* Inspector — settings for the selected block or section */}
        {inspectorOpen && previewDevice !== 'tablet' && (
          <EditorInspector
            selection={inspectorSelection}
            isMobile={viewport === 'mobile'}
            onUpdateBlockContent={updateBlockContent}
            onUpdateBlock={updateBlock}
            onUpdateSection={updateSection}
            onClose={() => setInspectorOpen(false)}
            page={pageData ? { id: pageData.id, title: pageData.title, slug: pageData.slug } : null}
            onUpdatePageMeta={updatePageMeta}
            onPlaceInColumns={placeInColumns}
            siteTokens={pageData?.siteStyle?.tokens}
          />
        )}
      </div>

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
