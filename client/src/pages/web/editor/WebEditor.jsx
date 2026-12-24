import { useState, useEffect, useRef, useCallback, useMemo, Fragment } from 'react';
import { useParams, useNavigate, useBlocker, useLocation } from 'react-router-dom';
import { Plus, AlertCircle } from 'lucide-react';
import api from '../../../utils/api';
import { useConfirm, usePrompt } from '../../../components/Dialog';
import { useToast } from '../../../components/Toast';
import EditorToolbar from './EditorToolbar';
import EditorDialogs from './EditorDialogs';
import BlockPicker from './BlockPicker';
import SectionPicker from './SectionPicker';
import { sectionFromTemplate, sectionToSaved } from './sectionTemplates';
import { sectionColumns, columnSpan, placeInColumns as placedInColumns, restack, restackSection, fitColumns, DEFAULT_COLUMNS, newBlockColumns, naturalSlot, shortestColumn } from './fluid/columnLayout';
import LayersPanel from './LayersPanel';
import EditorInspector from './EditorInspector';
import { layerOrder } from './blockPanelRules';
import { changeBlock, changeContent, changeSection, changeStyle, locateBlock as findBlock, nudge, takeBack } from './pageChanges';
import { codeOf, otherPerson, refuseTooBig, saveProblem, timeOf } from '../saving';
import { useSaveConflict } from '../SaveConflict';
import PagePicture from '../PagePicture';
import { chromeOf, navOf } from '../chromeSections';
import { HEADER_FOOTER_PATH } from '../editorRoute';
import { HEADER_FOOTER, pageSubject } from './subject';
import EditorTooltips from './EditorTooltips';
import LayoutsPopover from './LayoutsPopover';
import BackgroundPopover from './BackgroundPopover';
import HeaderFooterPopover from './HeaderFooterPopover';
import HeaderFooterCanvas, { windowPlace } from './HeaderFooterCanvas';
import SiteFrame from './SiteFrame';
import CanvasFrame from './CanvasFrame';
import EditorErrorBoundary from './EditorErrorBoundary';
import WebVersionHistoryPanel from '../WebVersionHistoryPanel';
import { DEFAULT_SECTION, LEGACY_TEXT_STARTER, makeDefaultBlockContent, createBlock, createSection, duplicateBlock as duplicateBlockEntity, duplicateSection as duplicateSectionEntity, autoStackFluid, blockCatalogEntry, naturalCols, isUntouchedSection, newSectionConfig, sectionName, sectionLabel } from './editorUtils';
import { resolveSiteTokens, siteThemeStyle, useSiteFonts } from '../../../site/siteTheme';
import SiteSections, { mobilePlacements, isMobileAuto, MOBILE_GRID_COLUMNS, shapeAbove, shownSections } from '../../../site/SiteSections';
import { SiteHeader, SiteFooter } from '../../../site/SiteChrome';
import FluidSection from './fluid/FluidSection.jsx';
import SectionGap from './fluid/SectionGap.jsx';
import { copyBlocks, copyStyle as copyBlockStyle, pasteBlocks, BlockClipboardContext } from './blockClipboard';
import { blockTypeLabel, isTypingTarget, isTextEntryTarget } from './editorUtils';
import './editor.css';

// Save / restore responses carry the page only. Keep the site context loaded
// with it (theme, nav, and the shared header/footer the canvas shows) — the
// canvas used to switch to the page's own empty header/footer after the first
// autosave.
const SITE_CONTEXT_KEYS = ['siteStyle', 'nav', 'navSettings', 'siteHeader', 'siteFooter', 'headerFooterLive'];
const keepSiteContext = (prev, data) => ({
  ...data,
  ...Object.fromEntries(SITE_CONTEXT_KEYS.map((k) => [k, data?.[k] ?? prev?.[k]])),
});

/** What the editor keeps free for its scrollbar (editor.css): nothing where those float over the page. */
const scrollbarWidth = () => {
  const box = document.body.appendChild(Object.assign(document.createElement('div'), { style: 'position:absolute;width:100px;overflow-y:auto;scrollbar-gutter:stable;visibility:hidden' }));
  const width = box.offsetWidth - box.clientWidth;
  box.remove();
  return width;
};

// How much of the editor fits (editor.css lays it out by the same value): both
// panels beside the page, one of them, or — small windows — a panel that comes
// up from the bottom, under a top bar of two rows.
const sizeOf = (width) => (width >= 1200 ? 'wide' : width >= 768 ? 'medium' : 'small');
const BAR_HEIGHT = { wide: 56, medium: 56, small: 104 };
const SETTINGS_WIDTH = 304;

// Whether a side panel was left open. Remembered per browser (a convenience —
// storage may be missing).
const OUTLINE_KEY = 'webEditor.outlinePanel'; // '0' = shut
const SETTINGS_KEY = 'webEditor.settingsPanel'; // '1' = open
const readPref = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const writePref = (key, value) => { try { localStorage.setItem(key, value); } catch { /* ignore */ } };
// Left behind by the time there were two layouts to choose from.
const OLD_KEYS = ['webEditor.layout', 'webEditor.inspectorOpen', 'webEditor.inspectorPinned'];

const NO_HEADER = { logo: { text: '', imageUrl: '' }, navigation: [], styles: {} };
const NO_FOOTER = { sections: [], copyright: '', styles: {} };

const MAX_HISTORY = 50; // Bound undo history to prevent memory growth

/**
 *  headerFooter  edits the header and footer of the site instead of a page: two
 *                sections with a `part`, which can't be moved, removed or added
 *                to. The footer is worked on like any section, the header has a
 *                canvas and windows of its own (HeaderFooterCanvas).
 *  demo          the standalone demo page (editor-preview.html): a made-up page
 *                kept in the tab, and a simulated Publish
 */
export default function WebEditor({ demo = false, headerFooter = false } = {}) {
  const { slug: routeSlug } = useParams();
  const pageSlug = headerFooter ? HEADER_FOOTER.slug : demo ? 'editor-demo' : routeSlug || 'home';
  const subject = useMemo(() => (headerFooter ? HEADER_FOOTER : pageSubject(pageSlug)), [headerFooter, pageSlug]);

  // The window's width decides what fits (sizeOf). The Desktop canvas is laid
  // out at what a visitor's scrollbar leaves of it, and scales down when side
  // panels take room (U40).
  const [windowWidth, setWindowWidth] = useState(() => document.documentElement.clientWidth);
  const [scrollbar] = useState(scrollbarWidth);
  useEffect(() => {
    const onResize = () => setWindowWidth(document.documentElement.clientWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const size = sizeOf(windowWidth);
  const barHeight = BAR_HEIGHT[size];

  // The side panels. On a wide window the outline starts open, and Settings
  // stays shut until you ask for it (the button of a block, of a section, or at
  // the page's name); then both stay the way you leave them.
  const leftOpen = (key) => demo || (key === SETTINGS_KEY ? readPref(key) === '1' : readPref(key) !== '0');
  const [outlineShown, setOutlineOpen] = useState(() => size === 'wide' && leftOpen(OUTLINE_KEY));
  const outlineOpen = !headerFooter && outlineShown; // two sections need none
  const [settingsOpen, setSettingsOpen] = useState(() => size === 'wide' && leftOpen(SETTINGS_KEY));
  /** Open or shut a panel; where only one fits, the other makes way for it. */
  const showPanel = (key, open, lookingAt) => keepPlace(() => {
    const [set, setOther] = key === OUTLINE_KEY ? [setOutlineOpen, setSettingsOpen] : [setSettingsOpen, setOutlineOpen];
    set(open);
    if (size !== 'wide') { if (open) setOther(false); } else if (!demo) writePref(key, open ? '1' : '0');
  }, lookingAt);
  // The window got wider or narrower: put away what no longer fits, or bring
  // back what was left open.
  const sizeRef = useRef(size);
  useEffect(() => {
    if (sizeRef.current === size) return;
    sizeRef.current = size;
    if (size === 'wide') {
      setOutlineOpen((open) => open || leftOpen(OUTLINE_KEY));
      setSettingsOpen((open) => open || leftOpen(SETTINGS_KEY));
    } else {
      setOutlineOpen(false);
      if (size === 'small') setSettingsOpen(false);
    }
  }, [size]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { try { OLD_KEYS.forEach((key) => localStorage.removeItem(key)); } catch { /* ignore */ } }, []);

  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null); // { status, message } | null
  const [saving, setSaving] = useState(false);
  const [pageData, setPageData] = useState(null);
  // The page itself: `sections` is what this render shows, `pageRef.current`
  // what it is now. They differ between a change and the next render, and in
  // whatever was started by an earlier one (an upload, a timer): changes always
  // start from pageRef.current (commit).
  const [sections, setShownSections] = useState([]);
  const pageRef = useRef(sections);
  const setSections = (next) => { pageRef.current = next; setShownSections(next); };
  const [previewDevice, setPreviewDevice] = useState('desktop');
  // Block palette: { sectionIndex, colIndex (for multi-col) }
  const [blockPaletteTarget, setBlockPaletteTarget] = useState(null);
  // Section modal: null = closed, number = insert after that index (-1 = at top)
  const [addSectionAfterIndex, setAddSectionAfterIndex] = useState(null);
  // The section list was opened from the block list, for that section: chosen
  // there, a ready-made section takes the place of an untouched empty one.
  const [sectionListFills, setSectionListFills] = useState(false);
  useEffect(() => { if (addSectionAfterIndex === null) setSectionListFills(false); }, [addSectionAfterIndex]);
  const [saveStatus, setSaveStatus] = useState('clean'); // 'clean' | 'dirty' | 'saving' | 'saved' | 'error'
  const [lastSavedAt, setLastSavedAt] = useState(null);
  // Why the last save failed (saveProblem). Offline or a server error → keep
  // trying; anything else can't succeed that way, so the banner explains it and
  // offers a way out.
  const [saveError, setSaveError] = useState(null);
  // Somebody else (or another tab) saved the page in the meantime: { page,
  // changed }. Nothing is saved until you have chosen between the two.
  const [conflict, setConflictState] = useState(null);
  const conflictRef = useRef(null);
  const setConflict = (next) => { conflictRef.current = next; setConflictState(next); };
  const [isPublished, setIsPublished] = useState(true);
  // Undo history lives in a ref (always current — no stale closures from
  // keyboard handlers or timers); historyVersion re-renders undo/redo buttons.
  // An entry is the page after a step: { sections, step }. `step` stays with it
  // when an automatic follow-up is folded in, so a message can find its own.
  const historyRef = useRef({ entries: [], index: -1 });
  const stepRef = useRef(0);
  const [, setHistoryVersion] = useState(0);
  const syncHistoryState = () => setHistoryVersion((v) => v + 1);
  const pendingHistoryRef = useRef(null); // latest uncommitted typing state
  const historyTimerRef = useRef(null);
  // These helpers touch only refs + stable setters, so it is safe to call
  // them from timers or handlers created in an earlier render.
  const pushHistoryEntry = (entry) => {
    const h = historyRef.current;
    const entries = h.entries.slice(0, h.index + 1);
    stepRef.current += 1;
    entries.push({ ...entry, step: stepRef.current });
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
    entries[entries.length - 1] = { ...entry, step: entries[entries.length - 1].step };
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
  const { from: cameFrom, part: openAt } = useLocation().state || {}; // the header or footer, opened on the canvas of a page
  const [hasPublishedSnapshot, setHasPublishedSnapshot] = useState(false);
  // Draft differs from what visitors see (server-computed; UX plan 5.3).
  const [hasUnpublishedChanges, setHasUnpublishedChanges] = useState(false);
  const [publishSaving, setPublishSaving] = useState(false);
  // 'desktop' | 'mobile' — on a phone you start on the phone layout.
  const [viewport, setViewport] = useState(() => (windowWidth < 600 ? 'mobile' : 'desktop'));
  const saveRef = useRef();
  const outlineButtonRef = useRef(null);
  const [selectedBlockIds, setSelectedBlockIds] = useState(() => new Set());
  // Selected section (null when a block — or nothing — is selected). Block and
  // section selection are mutually exclusive; the inspector shows whichever.
  const [selectedSectionIndex, setSelectedSectionIndex] = useState(null);
  // The window open beside a button on the page (PagePopover), one at a time:
  // { kind: 'layouts' | 'background', id, anchor, returnFocus, byKeyboard } — of the section with that id;
  // or beside a part of the header: { kind: 'logo' | 'menu' | 'button', index, … } (openPart).
  const [popover, setPopover] = useState(null);
  const closePopover = useCallback(() => setPopover(null), []);
  // Where a block would land that is dragged over another section, or placed in
  // the settings: { sectionIndex, placement }.
  const [movePreview, setMovePreviewState] = useState(null);
  const setMovePreview = (next) => setMovePreviewState((cur) => (JSON.stringify(cur) === JSON.stringify(next) ? cur : next));
  /** Settings of what is selected (`lookingAt`: of what is about to be). */
  const openSettings = (lookingAt) => {
    // One floating panel at a time: they used to open on top of each other.
    closePopover();
    setBlockPaletteTarget(null);
    showPanel(SETTINGS_KEY, true, lookingAt);
  };
  const selectionKeyRef = useRef('page'); // what the settings are of: 'page', 'section:2' or 'block:…'
  /**
   * A settings button (at the page's name, on a section, on a block): opens them
   * for its own, and shuts them once that is what they show.
   */
  const toggleSettings = (key, select, lookingAt) => {
    if (settingsOpen && selectionKeyRef.current === key) { showPanel(SETTINGS_KEY, false, lookingAt); return; }
    select?.();
    openSettings(lookingAt);
  };
  // On a small window Settings cover the lower half of the page: bring the
  // block they are for into the part that still shows.
  useEffect(() => {
    const [kind, id] = selectionKeyRef.current.split(/:(.*)/s);
    if (size !== 'small' || !settingsOpen || kind === 'page') return;
    revealAfterRender(kind === 'block' ? `[data-block-id="${CSS.escape(id)}"]` : `[data-section-index="${id}"]`, { ifHidden: true });
  }, [size, settingsOpen]); // eslint-disable-line react-hooks/exhaustive-deps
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
  const { choose, SaveConflictMount } = useSaveConflict();

  // ─── Dirty-exit protection ────────────────────────────────────────────────
  // beforeunload (below) covers tab close, refresh and external navigation;
  // in-app navigation is held by useBlocker until the save finishes (see the
  // Saving section), and Exit saves before leaving.

  // Site theme for the canvas — same tokens/fonts as the public site.
  const siteTokens = resolveSiteTokens(pageData?.siteStyle);
  useSiteFonts(siteTokens, !!pageData);
  // The canvas shows the shared site header/footer (the home page's), as the
  // public page does. A page never sends them, not even the home page: they are
  // edited, and saved, on their own.
  const siteChromeData = {
    ...pageData,
    ...(headerFooter && sections.length ? chromeOf(sections) : {
      header: (pageSlug === 'home' ? pageData?.header : pageData?.siteHeader ?? pageData?.header) || NO_HEADER,
      footer: (pageSlug === 'home' ? pageData?.footer : pageData?.siteFooter ?? pageData?.footer) || NO_FOOTER,
    }),
  };
  /** What the canvas shows between the two: the page itself, or, while they are edited, the home page. */
  const pageSections = headerFooter ? pageSubject('home').sectionsOf(pageData || {}) : sections;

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

  // Only the last question's answer counts: React asks twice in development,
  // and "Try again" can be pressed twice. A late one would throw away what was
  // done since.
  const askedRef = useRef(0);
  const revisionRef = useRef(null); // of the page as this editor last got or saved it
  const sentRef = useRef(null); // the last save, as text
  const publicationOf = (page) => {
    const state = subject.stateOf(page);
    if (typeof state.isPublished === 'boolean') setIsPublished(state.isPublished);
    if (typeof state.hasPublishedSnapshot === 'boolean') setHasPublishedSnapshot(state.hasPublishedSnapshot);
    if (typeof state.hasUnpublishedChanges === 'boolean') setHasUnpublishedChanges(state.hasUnpublishedChanges);
  };
  const fetchPage = useCallback(async () => {
    askedRef.current += 1;
    const mine = askedRef.current;
    try {
      setLoading(true);
      setFetchError(null);
      const { data } = await api.get(`/web/admin/${pageSlug}`);
      if (mine !== askedRef.current) return;
      const loaded = subject.sectionsOf(data);
      setPageData(data);
      revisionRef.current = subject.revisionOf(data);
      setSections(loaded);
      publicationOf(data);
      resetHistory({ sections: loaded });
    } catch (error) {
      if (mine !== askedRef.current) return;
      console.error('Failed to fetch page data:', error);
      const status = error?.response?.status;
      let message = `Something went wrong while loading ${subject.words.this}.`;
      if (status === 401) message = 'Your session has expired. Please sign in again.';
      else if (status === 403) message = `You do not have permission to edit ${subject.words.this}.`;
      else if (status === 404) message = `Page "${pageSlug}" was not found.`;
      else if (error?.code === 'ERR_NETWORK' || error?.message?.includes('Network')) message = 'Network error — check your connection and try again.';
      setFetchError({ status, message });
    } finally {
      if (mine === askedRef.current) setLoading(false);
    }
  }, [pageSlug, subject]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    fetchPage();
  }, [fetchPage]);

  // The keyboard starts in the editor, so Tab goes to its first button and the
  // one-key shortcuts work. (Not on that button: a ring around Exit was the
  // first thing you saw.)
  useEffect(() => {
    if (!loading && !fetchError) editorScrollRef.current?.focus({ preventScroll: true });
  }, [loading, fetchError]);

  // ── Saving ─────────────────────────────────────────────────────────────
  // Drafts autosave ~1.5s after the last change (Ctrl+S saves immediately).
  // changeSeq counts edits; a save records the seq it sent, so edits made
  // while a request is in flight are never mistaken for saved. Saves run
  // one at a time through saveChainRef and always send the LATEST state
  // (pageRef), so overlapping requests can't land out of order.
  // Each save says which version of the page it started from (revisionRef). If
  // that isn't the newest any more, the server changes nothing and sends the
  // newest one: `conflict`.
  const changeSeqRef = useRef(0);
  const savedSeqRef = useRef(0);
  const saveChainRef = useRef(Promise.resolve());

  function markDirty() {
    changeSeqRef.current += 1;
    setSaveStatus((s) => (s === 'saving' ? s : 'dirty'));
  }

  const runSave = async ({ autosave, over = null }) => {
    flushPendingHistory();
    const seq = changeSeqRef.current;
    if (seq === savedSeqRef.current && !over) return; // nothing new
    // Until you have chosen, asking the server again changes nothing.
    if (autosave && conflictRef.current) return;
    setSaveStatus('saving');
    const page = pageRef.current;
    const send = async (revision) => {
      const body = { autosave, ...subject.toSave(page), ...subject.startedFrom(revision) };
      refuseTooBig(body);
      const { data } = await api.put(`/web/${pageSlug}`, body);
      return data;
    };
    try {
      let data;
      const before = sentRef.current;
      try {
        sentRef.current = subject.textOf(page);
        data = await send(over || revisionRef.current);
      } catch (error) {
        const newest = codeOf(error) === 'CHANGED' ? error.response.data.page : null;
        // The last save did arrive, only its answer never came: it is our own.
        if (!newest || !before || subject.textOf(subject.sectionsOf(newest)) !== before) throw error;
        data = await send(subject.revisionOf(newest));
      }
      savedSeqRef.current = seq;
      revisionRef.current = subject.revisionOf(data) || revisionRef.current;
      publicationOf(data);
      // The save response has no siteStyle/nav — keep the ones we loaded.
      setPageData((prev) => keepSiteContext(prev, data));
      setLastSavedAt(new Date());
      setSaveError(null);
      setConflict(null);
      if (changeSeqRef.current !== seq) {
        setSaveStatus('dirty'); // edited during the request — autosave again
      } else {
        setSaveStatus('saved');
        setTimeout(() => setSaveStatus((s) => (s === 'saved' ? 'clean' : s)), 2000);
      }
    } catch (error) {
      if (codeOf(error) === 'CHANGED') {
        setConflict(error.response.data);
        setSaveError(null);
      } else {
        console.error('Failed to save page:', error);
        setSaveError(saveProblem(error, page, blockTypeLabel, subject.words));
      }
      setSaveStatus('error');
      throw error;
    }
  };

  /** Goes on with a page as the server has it: a restored version, or the other one. */
  const takeOver = (page) => {
    const theirs = subject.sectionsOf(page);
    revisionRef.current = subject.revisionOf(page);
    sentRef.current = null;
    setPageData((prev) => keepSiteContext(prev, page));
    setSections(theirs);
    savedSeqRef.current = changeSeqRef.current; // the server already has it
    resetHistory({ sections: theirs });
    clearSelection();
    publicationOf(page);
    setSaveError(null);
    setConflict(null);
    setSaveStatus('clean');
    setLastChangeTime(0);
  };

  /** Queue a save; resolves when everything up to now is saved (rejects on failure). */
  const saveNow = (how = {}) => {
    const run = saveChainRef.current.catch(() => {}).then(() => runSave({ autosave: false, ...how }));
    saveChainRef.current = run;
    return run;
  };

  /** Asks which of the two versions to go on with: 'mine', 'theirs', or null. */
  const chooseVersion = () => {
    const { page, changed: by } = conflictRef.current;
    const other = subject.sectionsOf(page);
    const picture = (list, others) => {
      const shown = list.filter((s) => !s.fluidConfig?.hidden);
      const at = subject.differences(list, others);
      return {
        different: at.length ? `Different here: ${at.map((i) => sectionLabel(list[i], i)).join(', ')}` : '',
        first: at.length ? Math.max(0, shown.indexOf(list[at[0]])) : 0,
        look: (
          <PagePicture pageWidth={subject.width}>
            <div className="public-site site-editor bg-surface text-text-base" style={siteThemeStyle(siteTokens)}>
              <subject.Look sections={list} site={pageData} />
            </div>
          </PagePicture>
        ),
      };
    };
    return choose({
      words: subject.words,
      changed: by,
      since: timeOf(lastSavedAt),
      mine: picture(pageRef.current, other),
      theirs: picture(other, pageRef.current),
      keep: async (which) => {
        if (which === 'mine') { await saveNow({ over: subject.revisionOf(page) }); toast('Your version is saved', 'success'); return; }
        const { data } = await api.post(`/web/page/${pageSlug}/versions`, subject.toSave(pageRef.current));
        takeOver(page);
        toast(`Your version is in the version history, as v${data.versionNumber}`, { type: 'info', duration: 8000 });
      },
    });
  };
  /**
   * Does `work`; whenever that meets a newer version of the page, asks and goes
   * on. Answers what was chosen last, if anything. "Decide later" ends it as
   * failed: the error has `later`.
   */
  const withNewest = async (work) => {
    let chosen;
    for (;;) {
      try {
        await work();
        return chosen;
      } catch (error) {
        if (codeOf(error) !== 'CHANGED') throw error;
        if (!conflictRef.current) setConflict(error.response.data);
        chosen = await chooseVersion();
        if (!chosen) throw Object.assign(error, { later: true });
        if (chosen === 'theirs') return chosen; // look at that first
      }
    }
  };
  const saveForSure = () => withNewest(() => saveNow());
  saveRef.current = () => saveForSure().catch(() => {}); // Ctrl+S / retry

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
        await saveForSure();
        if (!cancelled) blocker.proceed();
      } catch (error) {
        if (cancelled) return;
        if (error.later) { blocker.reset(); return; }
        const ok = await confirmDialog({
          title: "Couldn't save your latest changes",
          message: `Your edits since ${lastSavedAt ? lastSavedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : `you opened ${subject.words.this}`} could not be saved. Leave anyway and lose them?`,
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
    if (conflict || (saveStatus === 'error' && saveError && !saveError.retry)) return undefined;
    const t = setTimeout(() => saveNow({ autosave: true }).catch(() => {}), saveStatus === 'error' ? 10000 : 1500);
    return () => clearTimeout(t);
  }, [saveStatus, lastChangeTime, saveError, conflict]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePublish = async () => {
    if (publishSaving) return;
    const hasStarterText = pageRef.current.some(section => (section.blocks || []).some(block => block.type === 'text' && [LEGACY_TEXT_STARTER, `<p>${LEGACY_TEXT_STARTER}</p>`].includes(block.content?.content?.trim?.())));
    // The header and footer are kept with the home page, and go live with it.
    const withChrome = pageSlug === 'home' && pageData?.headerFooterLive === false ? ' So will the header and footer: they have changes too.' : '';
    const ok = await confirmDialog({
      title: demo ? 'Publish in this demo?' : `Publish ${subject.words.this}?`,
      message: demo
        ? 'This only simulates publishing. No live site or database changes.'
        : headerFooter
          ? 'They are on every page: your changes will show on the whole site immediately.'
          : hasStarterText
            ? `Your draft still contains the starter text "Start writing your content here...". It will appear on the public page if you publish.${withChrome}`
            : `Your saved changes will go live on the public site immediately.${withChrome}`,
      confirmLabel: demo ? 'Publish in demo' : hasStarterText ? 'Publish anyway' : 'Publish',
    });
    if (!ok) return;
    setPublishSaving(true);
    try {
      // Save first (waits for any in-flight save) — never publish stale drafts
      const chosen = await withNewest(async () => {
        await saveNow();
        await api.post(subject.publishTo, subject.startedFrom(revisionRef.current));
      });
      if (chosen === 'theirs') return; // nobody has looked at that one here
      setHasPublishedSnapshot(true);
      setIsPublished(true);
      setHasUnpublishedChanges(false);
      if (pageSlug === 'home') setPageData((prev) => ({ ...prev, headerFooterLive: true }));
      toast(demo ? 'Published in demo' : headerFooter ? 'Header and footer published' : 'Page published', 'success');
    } catch (error) {
      if (error.later) return;
      console.error('Failed to publish page:', error);
      toast(`Failed to publish ${subject.words.the}. Please try again.`, 'error');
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
  /** The header isn't selected like a section: its parts have windows of their own. */
  const isHeader = (i) => headerFooter && i === 0;
  /**
   * Opens the window `kind` for section `i`, beside the button on the page that
   * asks for it (`el`). The same button shuts it again.
   */
  const openPopover = (kind, i, el) => {
    const id = pageRef.current[i]?.id ?? i;
    if (isHeader(i)) clearSelection(); else selectSection(i);
    setBlockPaletteTarget(null);
    setPopover((now) => (now?.kind === kind && now.id === id ? null : {
      kind, id, anchor: elementWindowRect(el), returnFocus: el.tagName === 'BUTTON' ? el : null, byKeyboard: el.matches(':focus-visible'),
    }));
  };
  /**
   * … for a part of the header: { kind, index }. `typing`: you clicked into its
   * words, and go on with those; `by`: the button it was opened with.
   */
  const openPart = (part, { typing = false, by = null } = {}) => {
    clearSelection();
    setBlockPaletteTarget(null);
    setPopover({
      ...part, typing, id: pageRef.current[0].id, returnFocus: by, byKeyboard: !!by,
      anchor: () => {
        const at = windowPlace(canvasDoc, part);
        const { left, top, right, bottom } = (at && elementWindowRect(at.el)) || {};
        return at && { left, top, right, bottom, beside: at.beside };
      },
    });
  };
  const popoverIndex = popover ? sections.findIndex((s, i) => (s.id ?? i) === popover.id) : -1;
  useEffect(closePopover, [viewMode, previewDevice, viewport, closePopover]);
  /**
   * `change()` opens or shuts a panel: the page gets another width, so another
   * scale and other line breaks, and would jump by a screen or so further down.
   * Keep what you are looking at where it is: `lookingAt` (a selector), else
   * the selected block or section, else what is in the middle of the window.
   */
  const keepPlaceRef = useRef(null); // stops the one still at it
  // Beside a panel the page is drawn smaller, so shorter: at its end there would
  // be nothing left to scroll. Then it gets room below, until that is out of view.
  const roomBelowRef = useRef(0);
  const setRoomBelow = (px) => {
    roomBelowRef.current = Math.max(0, px);
    editorScrollRef.current.style.setProperty('--web-editor-room-below', `${roomBelowRef.current}px`);
  };
  const trimRoomBelow = () => {
    if (!roomBelowRef.current) return;
    const { scrollHeight, clientHeight, scrollTop } = editorScrollRef.current;
    setRoomBelow(roomBelowRef.current - Math.max(0, scrollHeight - clientHeight - scrollTop));
  };
  const keepPlace = (change, lookingAt) => {
    keepPlaceRef.current?.();
    const scroller = editorScrollRef.current;
    const iframe = canvasIframe();
    const doc = iframe?.contentDocument;
    // Small windows: the panel lies over the page. At the very top you stay there.
    if (!doc || size === 'small' || viewMode !== 'edit' || !scroller.scrollTop) { change(); return; }
    const boxOf = (el) => toWindowRect(el.getBoundingClientRect());
    const inView = (el) => { const box = el && boxOf(el); return !!box && box.bottom > barHeight && box.top < scroller.clientHeight; };
    const selected = [lookingAt, selectedBlockIds.size && `[data-block-id="${CSS.escape([...selectedBlockIds][0])}"]`, selectedSectionIndex !== null && `[data-section-index="${selectedSectionIndex}"]`]
      .filter(Boolean).map((selector) => doc.querySelector(selector)).find(inView);
    const middle = (barHeight + scroller.clientHeight) / 2;
    const frame = iframe.getBoundingClientRect();
    const el = selected || doc.elementFromPoint(iframe.offsetWidth / 2, ((middle - frame.top) / frame.height) * doc.documentElement.clientHeight)?.closest('[data-block-id], [data-section-index]') || doc.body;
    const box = boxOf(el);
    const at = selected ? Math.max(box.top, barHeight) : middle; // the line that stays where it is
    const share = (at - box.top) / (box.bottom - box.top || 1); // … how far down the element
    change();
    let stopped = false;
    const stop = () => { stopped = true; scroller.removeEventListener('wheel', stop); keepPlaceRef.current = null; };
    keepPlaceRef.current = stop;
    scroller.addEventListener('wheel', stop, { passive: true }); // you scroll yourself: that goes first
    let quiet = 0;
    let frames = 0;
    const follow = () => {
      if (stopped) return;
      const now = boxOf(el);
      const off = now.top + share * (now.bottom - now.top) - at;
      if (Math.abs(off) >= 1) {
        const was = scroller.scrollTop;
        scroller.scrollTop += off;
        const missing = off - (scroller.scrollTop - was);
        if (missing >= 1) { setRoomBelow(roomBelowRef.current + Math.ceil(missing)); scroller.scrollTop += missing; }
      }
      quiet = Math.abs(off) < 1 ? quiet + 1 : 0;
      frames += 1;
      if (quiet < 6 && frames < 40 && el.isConnected) requestAnimationFrame(follow); else stop();
    };
    requestAnimationFrame(follow);
  };
  const openBlockPicker = (sIdx, from) => {
    closePopover();
    let rect = elementWindowRect(from);
    const iframe = canvasIframe();
    const toWindow = toWindowRect;
    if (!rect && iframe && canvasDoc) {
      const el = canvasDoc.querySelector(`[data-section-index="${sIdx}"]`);
      if (el) { const r = toWindow(el.getBoundingClientRect()); rect = { left: r.left + 16, right: r.left + 16, top: Math.max(r.top, barHeight + 8), bottom: Math.max(r.top, barHeight + 8) + 8 }; }
    }
    setBlockPaletteTarget({
      sectionIndex: sIdx,
      anchor: rect ? { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom } : { left: 64, top: barHeight + 8, right: 64, bottom: barHeight + 16 },
      // The element that opened the picker: the keyboard goes back to it.
      returnFocus: from?.nodeType === 1 ? from : null,
    });
  };
  // Tablet opened the preview by itself: another device ends it again.
  const tabletPreviewRef = useRef(false);
  const transitionToViewMode = useCallback((nextMode) => {
    if (nextMode === viewMode) return;
    tabletPreviewRef.current = false;
    const iframe = canvasIframe();
    const scale = Number(iframe?.dataset.canvasScale) || 1;
    carryScrollRef.current = nextMode === 'live'
      ? (editorScrollRef.current?.scrollTop || 0) / scale
      : (iframe?.contentWindow?.scrollY || 0);
    // Tablet is preview-only (UX plan 2.4): back in Edit it's Desktop.
    if (nextMode === 'edit' && previewDevice === 'tablet') setPreviewDevice('desktop');
    setViewMode(nextMode);
    // Announce the mode change (UX plan §8: "the Preview state is announced")
    setAnnouncement(nextMode === 'live' ? 'Previewing the page. Press Escape to go back to editing.' : `Editing ${subject.words.the}.`);
  }, [viewMode, previewDevice, subject]);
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

  // Opened on the footer of a page: there you go on.
  useEffect(() => {
    if (!loading && !fetchError && openAt === 'footer') revealAfterRender('[data-section-index="1"]');
  }, [loading, fetchError]); // eslint-disable-line react-hooks/exhaustive-deps

  // Exit = make sure everything is saved, then back to where you came from: the
  // Pages list, or the page whose header or footer you clicked.
  // (No "discard" step: edits autosave as a draft; undo and version history
  // cover mistakes, and nothing goes live until Publish.)
  const handleExitEdit = async () => {
    try {
      await saveForSure();
    } catch (error) {
      if (error.later) return;
      const ok = await confirmDialog({
        title: "Couldn't save your latest changes",
        message: 'Your most recent edits could not be saved. Leave anyway and lose them?',
        confirmLabel: 'Leave without saving',
        cancelLabel: 'Stay',
        variant: 'warning',
      });
      if (!ok) return;
    }
    navigate(demo ? '/editor-preview.html?closed=1' : cameFrom ? `/hub-admin/web/editor/${cameFrom.slug}` : '/hub-admin/web/pages');
  };

  // Undo and Redo bring back exactly what was there: until the next change no
  // block grows to fit its text (FluidSection growBlock).
  const restoredRef = useRef(null);
  const isRestored = useCallback(() => restoredRef.current === pageRef.current, []);
  const applyHistoryEntry = (state) => {
    restoredRef.current = state.sections;
    setSections(state.sections);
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

  /**
   * "Undo" in a message: takes back the step the message is about. Like Ctrl+Z
   * when that is the latest one; else only that step, and what came after it
   * stays. Undone already: nothing.
   */
  const undoStep = (step, before, options) => {
    flushPendingHistory();
    const { entries, index } = historyRef.current;
    const at = entries.findIndex((entry) => entry.step === step);
    if (at < 0 || at > index) return;
    if (at === index) handleUndo();
    else commit(takeBack(pageRef.current, before, entries[at].sections, options));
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
        if (document.querySelector('[aria-modal="true"]')) return; // a window on top (the section list, a question) closes itself
        if (popover) {
          closePopover();
        } else if (blockPaletteTarget) {
          setBlockPaletteTarget(null);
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

      // Arrow keys: move the selected block(s) by a grid cell (Shift = 3), or
      // in a section with columns by a place. (Desktop only — phone layouts
      // are usually auto-stacked.)
      if (selectedBlockIds.size > 0 && viewport !== 'mobile' && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        commit(nudge(pageRef.current, selectedBlockIds, e.key, e.shiftKey ? 3 : 1));
      }

      // Delete/Backspace: Delete selected block(s)
      if (selectedBlockIds.size > 0 && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault();
        deleteBlocks([...selectedBlockIds]);
        return;
      }

      // + : Add section
      if (e.key === '+' && !mod && !headerFooter) {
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
  }, [sections, selectedBlockIds, selectedSectionIndex, popover, blockPaletteTarget, addSectionAfterIndex, viewport, canvasDoc, blockClipboard, styleClipboard, hoveredSectionIndex, viewMode, previewDevice, transitionToViewMode, showVersionHistory]);

  /**
   * Every change to the page goes through here: `next` is the new page, made
   * from pageRef.current. The same page = no change.
   *  typing  groups what follows quickly into one step (after ~800ms of idle)
   *  auto    a consequence of the last step (a block fitting its content): part of it
   * Answers the step, for undoStep.
   */
  const commit = (next, { typing = false, auto = false } = {}) => {
    if (next === pageRef.current) return null;
    if (!typing && !auto) flushPendingHistory(); // typing before this one is a step of its own
    setSections(next);
    markDirty();
    if (auto) { amendHistory({ sections: next }); return null; }
    setLastChangeTime(Date.now());
    if (typing) {
      pendingHistoryRef.current = { sections: next };
      clearTimeout(historyTimerRef.current);
      historyTimerRef.current = setTimeout(flushPendingHistory, 800);
      return null;
    }
    pushHistoryEntry({ sections: next });
    return stepRef.current;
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

  /**
   * Bring a block or section into view: in the middle of the room under the
   * top bar, or from its start if it is taller than that. It can be brand new:
   * wait until the canvas has grown to hold it, as before that there is
   * nowhere to scroll to. `ifHidden`: leave the page be if it shows already.
   */
  const revealAfterRender = (selector, { ifHidden = false } = {}) => {
    const behavior = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    let last = '';
    let looks = 0;
    const look = () => {
      const scroller = editorScrollRef.current;
      const canvasWindow = canvasIframe()?.contentWindow;
      if (!canvasWindow) return;
      const box = canvasWindow.document.querySelector(selector)?.getBoundingClientRect();
      const now = box && box.bottom <= canvasWindow.innerHeight + 1 ? `${box.top} ${box.bottom}` : '';
      looks += 1;
      if ((!now || now !== last) && looks < 14) { last = now; setTimeout(look, 50); return; }
      if (!box) return;
      const { top, bottom } = toWindowRect(box);
      // On a small window an open panel covers the lower part of the page.
      const sheet = size === 'small' && scroller.querySelector('.web-editor-panel');
      const until = sheet ? sheet.getBoundingClientRect().top : scroller.clientHeight;
      if (ifHidden && top >= barHeight && Math.min(bottom, top + 160) <= until) return;
      const spare = until - barHeight - (bottom - top);
      const above = selector.startsWith('[data-block-id') ? 64 : 24; // a block's buttons sit above it
      keepPlaceRef.current?.();
      scroller.scrollBy({ top: top - barHeight - Math.max(spare / 2, above), behavior });
    };
    setTimeout(look, 60);
  };

  /**
   * Insert a ready-made section after `afterIndex` — or, chosen from the block
   * list (`fill`) for an empty section nobody has touched, in its place.
   */
  const addSectionFromTemplate = (template, afterIndex, { fill = false } = {}) => {
    let newSection = sectionFromTemplate(template);
    // Column layout: new sections use columns (default 3). A ready-made
    // section says how many, or gets the count that represents its layout
    // exactly (halves → 2), or stays freeform if none does. Saved sections
    // keep their own setting.
    if (!template.saved) {
      const n = template.columns ?? fitColumns((newSection.blocks || []).map((b) => b.fluid || {}), newSection.fluidConfig?.gridColumns || 24);
      if (n) {
        newSection = { ...newSection, fluidConfig: { ...newSection.fluidConfig, columns: n } };
        newSection = { ...newSection, blocks: restackSection(newSection) };
      }
    }
    const replace = fill && isUntouchedSection(pageRef.current[afterIndex]) ? 1 : 0;
    const insertAt = afterIndex == null ? pageRef.current.length : afterIndex + 1 - replace;
    const newSections = [...pageRef.current.slice(0, insertAt), newSection, ...pageRef.current.slice(insertAt + replace)];
    markJustAdded(newSection.blocks.map((b) => b.id));
    commit(newSections);
    setAddSectionAfterIndex(null);
    setBlockPaletteTarget(null);
    selectSection(insertAt);
    revealAfterRender(`[role="group"][aria-label^="Section ${insertAt + 1}"]`);
  };

  // Rename a section (fluidConfig.name — shown on the section, in its settings
  // and in the outline; editor only). Empty = back to "Section N".
  const renameSection = async (sIdx) => {
    const sec = pageRef.current[sIdx];
    if (!sec) return;
    const name = await promptDialog({
      title: 'Rename section',
      message: 'The name is for you — it shows here in the editor, not on the site. Leave it empty to call it "Section ' + (sIdx + 1) + '".',
      defaultValue: sectionName(sec),
      placeholder: 'e.g. Welcome, Service times',
      confirmLabel: 'Rename',
    });
    if (name == null) return;
    const next = name.trim();
    if (next === sectionName(sec)) return;
    updateSection(sec.id ?? sIdx, (now) => ({ fluidConfig: { ...(now.fluidConfig || DEFAULT_SECTION.fluidConfig), name: next || undefined } }));
    setAnnouncement(next ? `Section ${sIdx + 1} renamed to ${next}` : `Section ${sIdx + 1} name cleared`);
  };

  // Save a section for reuse (Add section → Saved). Stored as a { kind: 'section' }
  // template: content, layout and styles, no ids.
  const saveSection = async (sIdx) => {
    const section = pageRef.current[sIdx];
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
      const body = { name: name.trim(), snapshot: { kind: 'section', sections: [sectionToSaved(section)] } };
      refuseTooBig(body);
      await api.post('/web/page-templates', body);
      toast(`Saved "${name.trim()}" — find it in Add section → Saved`, 'success');
    } catch (error) {
      console.error('Failed to save section:', error);
      toast(codeOf(error) === 'TOO_LARGE' ? 'This section is too big to save. Take pictures out of its text first.' : 'Failed to save the section. Please try again.', 'error');
    }
  };

  const saveAsTemplate = async () => {
    const name = await promptDialog({
      title: 'Save as page template',
      message: 'Its sections can be used again on another page. You find it under Templates.',
      defaultValue: pageData?.title || pageSlug,
      placeholder: 'Template name',
      confirmLabel: 'Save template',
    });
    if (!name?.trim() || templateSaving) return;
    setTemplateSaving(true);
    try {
      const body = { name: name.trim(), snapshot: { template: pageData?.template, sections: pageRef.current } };
      refuseTooBig(body);
      await api.post('/web/page-templates', body);
      toast('Template saved. You find it under Templates.', 'success');
    } catch (error) {
      console.error('Failed to save page template:', error);
      toast(`${codeOf(error) === 'TOO_LARGE' ? 'This page is too big for a template.' : 'Failed to save template.'} ${codeOf(error) === 'TOO_LARGE' ? 'Take pictures out of its text first.' : 'Please try again.'}`, 'error');
    } finally {
      setTemplateSaving(false);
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
    const sec = pageRef.current[sIdx];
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
    deleteSection(sec.id ? pageRef.current.findIndex((s) => s.id === sec.id) : sIdx);
    return true;
  };

  const deleteSection = (sIdx) => {
    const before = pageRef.current;
    if (!before[sIdx]) return;
    const step = commit(before.filter((_, i) => i !== sIdx));
    toast('Section deleted', {
      type: 'info',
      duration: 6000,
      action: { label: 'Undo', onClick: () => { undoStep(step, before); setAnnouncement('Section restored'); } },
    });
    setAnnouncement(`Section ${sIdx + 1} deleted`);
  };

  const duplicateSection = (sIdx) => {
    const sec = pageRef.current[sIdx];
    const newSec = duplicateSectionEntity(sec);
    const newSections = [...pageRef.current.slice(0, sIdx + 1), newSec, ...pageRef.current.slice(sIdx + 1)];
    commit(newSections);
  };

  const moveSection = (sIdx, direction) => {
    const newIdx = sIdx + direction;
    if (newIdx < 0 || newIdx >= pageRef.current.length) return;
    const newSections = [...pageRef.current];
    [newSections[sIdx], newSections[newIdx]] = [newSections[newIdx], newSections[sIdx]];
    commit(newSections);
  };

  // Outline drag-to-reorder (UX plan 5.5): move section `from` so it ends up
  // at index `to`; the moved section stays selected.
  const moveSectionTo = (from, to) => {
    if (from === to || from < 0 || from >= pageRef.current.length) return;
    const newSections = [...pageRef.current];
    const [moved] = newSections.splice(from, 1);
    const at = Math.max(0, Math.min(newSections.length, to));
    newSections.splice(at, 0, moved);
    commit(newSections);
    selectSection(at);
    setAnnouncement(`${sectionLabel(moved, from)} moved to position ${at + 1}`);
  };
  // Inline rename from the outline (elsewhere: renameSection's dialog).
  const setSectionName = (sIdx, name) => {
    const sec = pageRef.current[sIdx];
    if (!sec) return;
    const next = String(name || '').trim();
    if (next === sectionName(sec)) return;
    updateSection(sIdx, { fluidConfig: { ...(sec.fluidConfig || DEFAULT_SECTION.fluidConfig), name: next || undefined } });
  };

  // Apply a generated arrangement. A column-mode section keeps a column
  // count that fits the arrangement (Centered is freeform); a freeform one
  // stays freeform. One history step — Undo brings the old layout back.
  const LAYOUT_COLUMNS = { stack: 1, two: 2, three: 3, 'feature-left': 3 };
  const applyLayout = (sIdx, layoutId, placements, name) => {
    const sec = pageRef.current[sIdx];
    if (!sec) return;
    const cfg = sec.fluidConfig || DEFAULT_SECTION.fluidConfig;
    let columns = cfg.columns;
    if (columns) {
      if (layoutId === 'feature-top') columns = Math.min(3, Math.max(1, (sec.blocks || []).length - 1));
      else columns = LAYOUT_COLUMNS[layoutId];
    }
    const blocks = (sec.blocks || []).map((b, i) => ({ ...b, fluid: { ...(b.fluid || {}), ...placements[i] } }));
    const newSections = pageRef.current.map((x, i) => (i === sIdx ? { ...x, blocks, fluidConfig: { ...cfg, columns } } : x));
    const before = pageRef.current;
    const step = commit(newSections);
    closePopover();
    toast(`Layout "${name}" applied`, { type: 'info', duration: 6000, action: { label: 'Undo', onClick: () => undoStep(step, before, { layout: sec.id }) } });
    setAnnouncement(`${sectionLabel(sec, sIdx)}: layout "${name}" applied`);
  };

  // `ref`: the place of a section, or its id where it can have moved by then.
  // `updates`: a patch, or a function of what is there now (pageChanges.js).
  const updateSection = (ref, updates, opts) => commit(changeSection(pageRef.current, ref, updates), opts);

  // —— Block-level operations (within a section) ———————————————————————————————

  const updateSectionBlocks = (ref, blocks) => updateSection(ref, { blocks });

  /**
   * Add a block from the block picker. `row` null → bottom of the section;
   * otherwise (dropped on the page) it goes in at that row and blocks at or
   * below it move down to make room — never on top of another block.
   *
   * Width: a new block fills the section's content width (it used to come in
   * one column wide — a third of a new section). Dropped next to other blocks
   * in a column section, it fills the free columns of that row.
   *
   * Every block lands where it is added, a Slideshow too. For one from edge to
   * edge there is a ready-made section (or "Make edge-to-edge" in the settings).
   */
  const addBlockToSection = (sIdx, type, row = null, col = null) => {
    let targetIdx = sIdx;
    let workingSections = pageRef.current;
    if (!pageRef.current[targetIdx]) {
      // No sections yet — create a blank one to hold the block.
      const blank = createSection({ fluidConfig: newSectionConfig({ columns: DEFAULT_COLUMNS }) });
      workingSections = [...pageRef.current, blank];
      targetIdx = workingSections.length - 1;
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
    commit(newSections);
    // Keep the Add block panel open (adding several blocks used to take a
    // round trip each); further clicks add to the section just used.
    setBlockPaletteTarget((t) => (t ? { ...t, sectionIndex: targetIdx, lastAdded: blockCatalogEntry(type)?.name || type } : t));
    handleSelectBlock(newBlock.id);
    revealAfterRender(`[data-block-id="${newBlock.id}"]`);
  };

  const updateBlock = (section, block, updates) => commit(changeBlock(pageRef.current, section, block, updates));
  const updateBlockStyle = (section, block, patch) => commit(changeStyle(pageRef.current, section, block, patch));

  /** Bring a block to the front / send it to the back of the section's blocks. */
  const layerBlock = (sIdx, bIdx, action) => {
    const blocks = pageRef.current[sIdx].blocks || [];
    const key = viewport === 'mobile' ? 'fluidMobile' : 'fluid';
    const at = viewport === 'mobile' ? mobilePlacements(blocks) : blocks.map((b) => b.fluid || {});
    const z = layerOrder(at.map((p) => p.zIndex ?? 0), bIdx, action);
    updateSectionBlocks(sIdx, blocks.map((b, i) => ({ ...b, [key]: { ...at[i], zIndex: z[i] } })));
  };

  // Typing: grouped into one step.
  const updateBlockContent = (section, block, updates) => commit(changeContent(pageRef.current, section, block, updates), { typing: true });

  const deleteBlock = (sIdx, bIdx, options) => {
    const block = pageRef.current[sIdx]?.blocks?.[bIdx];
    if (block) deleteBlocks([block.id], options);
  };

  const locateBlock = (id) => findBlock(pageRef.current, id);

  /** Delete blocks (any sections) as one undo step. Column-mode sections are re-stacked. */
  const deleteBlocks = (ids, { verb = 'deleted' } = {}) => {
    const idSet = new Set(ids);
    const before = pageRef.current;
    const step = commit(before.map((sec) => {
      if (!(sec.blocks || []).some((b) => idSet.has(b.id))) return sec;
      const next = { ...sec, blocks: sec.blocks.filter((b) => !idSet.has(b.id)) };
      return { ...next, blocks: restackSection(next) };
    }));
    setSelectedBlockIds(new Set());
    const what = idSet.size === 1 ? 'Block' : `${idSet.size} blocks`;
    toast(`${what} ${verb}`, {
      type: 'info',
      duration: 6000,
      action: { label: 'Undo', onClick: () => { undoStep(step, before); setAnnouncement(`${what} restored`); } },
    });
    setAnnouncement(`${what} ${verb}`);
  };

  // —— Clipboard (cut / copy / paste blocks, copy / paste style) ———————————————

  /** Blocks by id, in page order (so a multi-block paste keeps their order). */
  const blocksInPageOrder = (ids) => {
    const idSet = new Set(ids);
    return pageRef.current.flatMap((s) => (s.blocks || []).filter((b) => idSet.has(b.id)));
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
    else if (selectedSectionIndex != null && pageRef.current[selectedSectionIndex]) sIdx = selectedSectionIndex;
    else if (hoveredSectionIndex != null && pageRef.current[hoveredSectionIndex]) sIdx = hoveredSectionIndex;
    else sIdx = pageRef.current.length - 1;
    let working = pageRef.current;
    if (!working[sIdx]) {
      working = [...pageRef.current, createSection({ fluidConfig: newSectionConfig({ columns: DEFAULT_COLUMNS }) })];
      sIdx = working.length - 1;
    }
    const { blocks, ids } = pasteBlocks(working[sIdx], blockClipboard, { afterIndex });
    const newSections = working.map((s, i) => (i === sIdx ? { ...s, blocks } : s));
    commit(newSections);
    setSelectedSectionIndex(null);
    setSelectedBlockIds(new Set(ids));
    const what = `${ids.length === 1 ? `${blockTypeLabel(blockClipboard[0].type) || 'Block'} pasted` : `${ids.length} blocks pasted`} into ${headerFooter ? 'the footer' : `section ${sIdx + 1}`}`;
    toast(what, { type: 'success', duration: 2500 });
    setAnnouncement(what);
    revealAfterRender(`[data-block-id="${ids[0]}"]`);
  };

  const copyStyleFrom = (id) => {
    const at = locateBlock(id);
    if (!at) return;
    const block = pageRef.current[at.sIdx].blocks[at.bIdx];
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
    const newSections = pageRef.current.map((sec) => ((sec.blocks || []).some((b) => idSet.has(b.id))
      ? { ...sec, blocks: sec.blocks.map((b) => (idSet.has(b.id) ? { ...b, style: JSON.parse(JSON.stringify(styleClipboard)) } : b)) }
      : sec));
    commit(newSections);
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
    const i = hoveredSectionIndex ?? selectedSectionIndex;
    return i != null && !sectionHasSelectedBlock(i) ? i : null;
  })();
  const footerControls = {
    onAddBlock: (i, el) => openBlockPicker(i, el),
    onSettings: (i) => toggleSettings(`section:${i}`, () => selectSection(i), `[data-section-index="${i}"]`),
    onBackground: (i, el) => openPopover('background', i, el),
  };
  const sectionControls = headerFooter ? footerControls : {
    ...footerControls,
    onLayouts: (i, el) => openPopover('layouts', i, el),
    onMove: (i, dir) => { moveSection(i, dir); selectSection(i + dir); },
    onDuplicate: (i) => { duplicateSection(i); selectSection(i + 1); },
    onDelete: async (i) => { if (await confirmDeleteSection(i)) clearSelection(); },
    onToggleHidden: (i) => updateSection(i, { fluidConfig: { ...(sections[i]?.fluidConfig || DEFAULT_SECTION.fluidConfig), hidden: !sections[i]?.fluidConfig?.hidden } }),
    onRename: renameSection,
    onSave: demo ? null : saveSection,
    onPaste: (i) => clipboardActions.pasteIntoSection(i),
    canPaste: !!blockClipboard?.length,
  };
  const sectionWantsGaps = (i) => i >= 0 && i < sections.length
    && (isSectionHovered(i) || selectedSectionIndex === i) && !sectionHasSelectedBlock(i);
  const gapActive = (g) => !sectionHasSelectedBlock(g) && !sectionHasSelectedBlock(g + 1)
    && (hoveredGap === g || sectionWantsGaps(g) || sectionWantsGaps(g + 1));

  const duplicateBlock = (sIdx, bIdx) => {
    const sec = pageRef.current[sIdx];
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
    const src = pageRef.current[fromS];
    const dst = pageRef.current[target.sectionIndex];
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
    const newSections = pageRef.current.map((s, i) => (i === fromS ? { ...s, blocks: srcBlocks } : i === target.sectionIndex ? { ...s, blocks: dstBlocks } : s));
    commit(newSections);
    setSelectedBlockIds(new Set([block.id]));
    setAnnouncement(`${blockTypeLabel(block.type) || 'Block'} moved to section ${target.sectionIndex + 1}`);
  };

  /**
   * Column-mode placement from the inspector: { col, span } (0-based column,
   * width in columns), { rows } (height) or { move: -1 | 1 } (up/down within
   * its column). Everything is re-stacked afterwards.
   */
  const placeInColumns = (sIdx, bIdx, change) => {
    const sec = pageRef.current[sIdx];
    const n = sectionColumns(sec);
    if (!n) return;
    const grid = sec.fluidConfig?.gridColumns || 24;
    const next = placedInColumns(sec.blocks.map((b) => b.fluid || { colStart: 1, colEnd: grid + 1, rowStart: 1, rowEnd: 3 }), bIdx, change, n, grid);
    if (next) updateSectionBlocks(sIdx, sec.blocks.map((b, i) => ({ ...b, fluid: next[i] })));
  };

  /** A block moved from the settings can end up outside the window. */
  const keepInView = (sIdx, bIdx) => {
    const id = pageRef.current[sIdx].blocks[bIdx].id;
    if (id) revealAfterRender(`[data-block-id="${CSS.escape(id)}"]`, { ifHidden: true });
  };

  const addNestedBlock = (sIdx, parentBIdx, colIndex, type) => {
    const sec = pageRef.current[sIdx];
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
          <h2 className="text-xl font-semibold text-text-base mb-2">Couldn't load {subject.words.the}</h2>
          <p className="text-sm text-muted mb-6">{fetchError.message}</p>
          <div className="flex gap-3 justify-center">
            <button
              onClick={() => fetchPage()}
              className="px-4 py-2 text-sm font-medium text-primary-foreground bg-primary hover:bg-primary-hover rounded-lg focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary min-h-[44px]"
            >
              Retry
            </button>
            {demo ? (
              <button
                type="button"
                onClick={() => navigate('/editor-preview.html?closed=1')}
                className="px-4 py-2 text-sm font-medium text-text-base bg-surface border border-border rounded-lg hover:bg-surface-raised focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary min-h-[44px] inline-flex items-center"
              >
                Close the demo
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

  const selectionKey = inspectorSelection
    ? (inspectorSelection.kind === 'block' ? `block:${inspectorSelection.block.id}` : `section:${inspectorSelection.sIdx}`)
    : 'page';
  selectionKeyRef.current = selectionKey;
  // A section as drawn on the canvas: its height, and the height of its content.
  const measureSection = (sIdx) => {
    const el = canvasDoc?.querySelector(`[data-section-index="${sIdx}"]`);
    const grid = el?.querySelector('[data-fluid-grid]');
    if (!grid) return null;
    const css = el.ownerDocument.defaultView.getComputedStyle(el);
    return { el, height: el.offsetHeight, content: Math.round(grid.offsetHeight + parseFloat(css.paddingTop) + parseFloat(css.paddingBottom)) };
  };
  // ── Editor: full-screen overlay. Edit and Preview share the top bar and
  // the canvas iframe; Preview swaps the editing tree for the public
  // renderer and drops every editor layer (UX plan 2.3). ────────────────
  const previewing = viewMode === 'live';
  const closeVersionHistory = () => setShowVersionHistory(false);

  const mobileUnseen = mobileSeenSig != null && viewport !== 'mobile' && layoutSig !== mobileSeenSig;
  // The phone and tablet views show the page as a device on the desk; on a
  // phone it simply fills the screen.
  const phone = windowWidth <= 440;
  const deviceView = viewport === 'mobile' || previewDevice === 'tablet';
  const framed = deviceView && !phone;
  // What lies around what you edit leads to where that is edited.
  const linked = !demo && !phone;
  const toHeaderFooter = (part) => (linked ? { to: HEADER_FOOTER_PATH, state: { from: { slug: pageSlug, title: pageData?.title }, part }, name: part, note: 'Shared across all pages' } : {});
  const fluidSection = (section, sIdx) => (
    <FluidSection
      section={section}
      sectionIndex={sIdx}
      under={headerFooter ? 0 : shapeAbove(sections[sIdx - 1], section)}
      selected={selectedSectionIndex === sIdx}
      onSelectSection={selectSection}
      onBlockSettings={(id) => toggleSettings(`block:${id}`)}
      settingsOf={settingsOpen ? selectionKey : null}
      isLastSection={sIdx === sections.length - 1}
      selectedBlockIds={selectedBlockIds}
      onSelectBlock={handleSelectBlock}
      onClearSelection={clearSelection}
      onUpdateBlock={updateBlock}
      onUpdateBlockContent={updateBlockContent}
      onUpdateSection={updateSection}
      onDeleteBlock={deleteBlock}
      onDuplicateBlock={duplicateBlock}
      onDropBlock={addBlockToSection}
      onMoveBlockToSection={headerFooter ? undefined : moveBlockToSection}
      onMovePreview={previewMove}
      incoming={movePreview?.sectionIndex === sIdx ? movePreview.placement : null}
      isJustAdded={isJustAdded}
      isRestored={isRestored}
      hovered={isSectionHovered(sIdx)}
      controlsVisible={controlsIndex === sIdx}
      controls={sectionControls}
      backgroundOpen={popover?.kind === 'background' && popoverIndex === sIdx}
      layoutsOpen={popover?.kind === 'layouts' && popoverIndex === sIdx}
      targeted={blockPaletteTarget != null && (blockPaletteTarget.sectionIndex ?? sections.length - 1) === sIdx}
      onHoverChange={onSectionHover}
      onAddNestedBlock={addNestedBlock}
      readOnly={previewDevice === 'tablet'}
      viewport={viewport}
      compact={phone}
    />
  );
  return (
    <div
      ref={editorScrollRef}
      role="region"
      aria-label="Page editor"
      tabIndex={-1}
      className="fixed inset-0 z-[100] bg-surface-raised overflow-y-auto focus:outline-none"
      data-web-editor=""
      data-previewing={previewing ? '' : undefined}
      data-size={size}
      data-panel-open={!previewing && (outlineOpen || settingsOpen) ? '' : undefined}
      // In Preview the page has the scrollbar, not the window: the bar keeps
      // that much free, so its buttons stay where they are.
      style={{ '--web-editor-bar': `${barHeight}px`, '--web-editor-scrollbar': previewing ? `${scrollbar}px` : undefined }}
      onScroll={trimRoomBelow}
    >
      <EditorTooltips rootRef={editorScrollRef} canvasDoc={canvasDoc} />
      <EditorToolbar
        saveStatus={saveStatus}
        lastSavedAt={lastSavedAt}
        onExit={handleExitEdit}
        mode={viewMode}
        onModeChange={transitionToViewMode}
        canvasScale={canvasScale}
        onZoomFull={outlineOpen || settingsOpen ? () => keepPlace(() => { setOutlineOpen(false); setSettingsOpen(false); setBlockPaletteTarget(null); }) : undefined}
        pageTitle={headerFooter ? 'Header & footer' : pageData?.title}
        pageSlug={pageSlug}
        words={subject.words}
        back={cameFrom && { label: cameFrom.title || 'The page', title: `Back to ${cameFrom.title || 'the page'}. Your edits are saved.` }}
        liveLabel={headerFooter ? 'View live site' : undefined}
        hasPublishedSnapshot={hasPublishedSnapshot}
        isPublished={isPublished}
        // Unsaved edits on a published page are unpublished changes too.
        hasUnpublishedChanges={(isPublished || hasPublishedSnapshot) && (hasUnpublishedChanges || isDirty)}
        onTogglePageSettings={headerFooter ? undefined : () => toggleSettings('page', clearSelection)}
        pageSettingsOpen={settingsOpen && selectionKey === 'page'}
        viewport={viewport}
        previewDevice={previewDevice}
        mobileUnseen={mobileUnseen}
        onBreakpointChange={(bp) => {
          if (bp === 'tablet') {
            // Tablet is preview-only (UX plan 2.4 / D4): choosing it while
            // editing opens Preview, with a note saying so.
            setViewport('desktop');
            setPreviewDevice('tablet');
            if (!previewing) {
              transitionToViewMode('live');
              tabletPreviewRef.current = true;
              toast('Tablet is preview-only — showing Preview. Choose Desktop or Mobile to edit.', 'info');
            }
            return;
          }
          if (previewing && tabletPreviewRef.current) transitionToViewMode('edit');
          const device = bp === 'mobile' ? 'mobile' : 'desktop';
          setViewport(device);
          setPreviewDevice(device);
        }}
        onUndo={handleUndo}
        onRedo={handleRedo}
        canUndo={historyRef.current.index > 0 || !!pendingHistoryRef.current}
        canRedo={historyRef.current.index < historyRef.current.entries.length - 1}
        onPublish={handlePublish}
        publishSaving={publishSaving}
        onSaveTemplate={headerFooter ? undefined : saveAsTemplate}
        templateSaving={templateSaving}
        onShowVersionHistory={() => setShowVersionHistory(true)}
        onShowKeyboardHelp={() => setShowKeyboardHelp(true)}
        onToggleOutline={headerFooter ? undefined : () => showPanel(OUTLINE_KEY, !outlineOpen)}
        outlineOpen={outlineOpen}
        outlineButtonRef={outlineButtonRef}
        size={size}
        room={windowWidth - scrollbar}
        demo={demo}
      />

      {/* Not saved: say why, since when, and what to do. */}
      {(conflict || (saveStatus === 'error' && saveError)) && (() => {
        const btn = 'px-3 min-h-[36px] rounded-md text-xs font-semibold border border-danger/30 bg-surface text-danger-strong hover:bg-danger-light focus:outline-none focus-visible:ring-2 focus-visible:ring-danger';
        const since = lastSavedAt ? `since ${timeOf(lastSavedAt)}` : `since you opened ${subject.words.this}`;
        const box = (words, actions) => (
          <div role="alert" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] w-[min(760px,calc(100vw-32px))] flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 rounded-xl bg-danger-light border border-danger/30 shadow-[0_8px_24px_rgba(16,20,30,0.18)] text-sm text-text-base">
            <span className="flex-1 min-w-[240px]">{words}</span>
            <span className="flex flex-wrap gap-2">{actions}</span>
          </div>
        );
        if (conflict) {
          const at = timeOf(conflict.changed?.at);
          return box(
            <><strong className="text-danger-strong">{otherPerson(conflict.changed).who} {conflict.changed?.you ? `changed ${subject.words.either} in another tab` : `also changed ${subject.words.either}`}{at && ` at ${at}`}.</strong> Your changes {since} aren’t saved until you choose a version.</>,
            <button type="button" className={btn} onClick={() => saveRef.current()}>Choose…</button>,
          );
        }
        const block = saveError.blockId && findBlock(sections, saveError.blockId);
        return box(
          <><strong className="text-danger-strong">Your changes {since} aren’t saved:</strong> {saveError.text}</>,
          <>
            {block && <button type="button" className={btn} onClick={() => { handleSelectBlock(saveError.blockId); openSettings(); revealAfterRender(`[data-block-id="${saveError.blockId}"]`); }}>Show block</button>}
            {saveError.template && !demo && !headerFooter && <button type="button" className={btn} onClick={saveAsTemplate}>Save as template</button>}
            {!saveError.template && <button type="button" className={btn} onClick={handleUndo} disabled={historyRef.current.index <= 0}>Undo last change</button>}
            <button type="button" className={btn} onClick={() => saveRef.current()}>Retry</button>
          </>,
        );
      })()}

      {showVersionHistory && (
        <WebVersionHistoryPanel
          slug={pageSlug}
          headerFooter={headerFooter}
          onBeforeRestore={async () => {
            try {
              await saveNow();
            } catch (error) {
              if (codeOf(error) !== 'CHANGED') throw error;
              closeVersionHistory(); // which version to go on with comes first
              saveRef.current();
              throw error;
            }
          }}
          onClose={closeVersionHistory}
          onRestored={(page) => { takeOver(page); closeVersionHistory(); }}
        />
      )}

      {/* Main editor area — sections + optional layers panel */}
      <div className="web-editor-workspace">
        {/* Add-block panel (docked so blocks can be dragged onto the page) */}
        {!previewing && blockPaletteTarget !== null && (
          <BlockPicker
            targetSectionIndex={blockPaletteTarget.sectionIndex}
            lastAdded={blockPaletteTarget.lastAdded}
            sectionCount={sections.length}
            targetLabel={(() => { const i = blockPaletteTarget.sectionIndex ?? sections.length - 1; return sections[i] ? sectionLabel(sections[i], i) : null; })()}
            onAdd={(type, sIdx, row) => addBlockToSection(sIdx, type, row)}
            siteTokens={siteTokens}
            footer={headerFooter}
            onAddSection={(template, sIdx) => addSectionFromTemplate(template, sIdx, { fill: true })}
            onAllSections={(sIdx) => { closeBlockPicker(); setSectionListFills(true); setAddSectionAfterIndex(sIdx); }}
            onClose={closeBlockPicker}
            onDismiss={() => {
              const opener = blockPaletteTarget?.returnFocus;
              closeBlockPicker();
              requestAnimationFrame(() => {
                if (opener?.isConnected) opener.focus({ preventScroll: true });
                else outlineButtonRef.current?.focus({ preventScroll: true });
              });
            }}
            anchor={blockPaletteTarget.anchor}
            outsideDocs={[canvasDoc]}
            topInset={barHeight + 8}
          />
        )}
        {!previewing && outlineOpen && (
          <LayersPanel
            onAddSection={() => setAddSectionAfterIndex(sections.length - 1)}
            onAddBlock={sections.length ? (element) => { if (size === 'small') setOutlineOpen(false); openBlockPicker(inspectorSelection?.sIdx ?? sections.length - 1, element); } : undefined}
            sections={sections}
            selectedBlockIds={selectedBlockIds}
            onSelectSection={(sIdx) => {
              selectSection(sIdx);
              if (size === 'small') setOutlineOpen(false);
              revealAfterRender(`[data-section-index="${sIdx}"]`);
            }}
            onSelectBlock={(sIdx, bIdx) => {
              const block = sections[sIdx]?.blocks?.[bIdx];
              if (!block) return;
              handleSelectBlock(block.id);
              if (size === 'small') setOutlineOpen(false);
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
            onClose={() => showPanel(OUTLINE_KEY, false)}
          />
        )}
        <div className="web-editor-canvas-area">
          {/* The desk (UX plan 2.1): the page lies on it, with an edge of its
              own beside an open panel and as a device in the phone and tablet
              views. In Preview on Desktop there is none: the page runs edge to
              edge, as visitors see it. */}
          <div
            data-editor-desk={previewing ? undefined : ''}
            data-previewing={previewing && !framed ? '' : undefined}
            className={`web-editor-desk ${framed ? 'py-8' : ''}`}
          >
            {/* The canvas is an iframe so Tablet/Mobile are real 768px/375px
                viewports: blocks' responsive styles behave as on a device. */}
            <div className="web-editor-page" data-device={framed ? '' : undefined}>
            <CanvasFrame
              width={viewport === 'mobile' && !phone ? 375 : previewDevice === 'tablet' ? 768 : '100%'}
              layoutWidth={deviceView || previewing ? undefined : windowWidth - scrollbar}
              minHeight={`calc(100dvh - ${barHeight}px)`}
              viewportHeight={previewing ? `calc(100dvh - ${barHeight + (framed ? 64 : 0)}px)` : undefined}
              onDocument={setCanvasDoc}
              onScale={setCanvasScale}
              className={framed ? 'rounded-xl shadow-dropdown bg-surface ring-1 ring-[color:hsl(var(--editor-desk-edge))]' : 'bg-surface'}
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
                    {pageSections.length === 0
                      ? <p className="py-32 text-center text-muted">This page has no content yet.</p>
                      : <SiteSections pageData={{ ...siteChromeData, sections: pageSections }} />}
                  </main>
                  <SiteFooter pageData={siteChromeData} under={shapeAbove(shownSections(pageSections).at(-1))} />
                </div>
              ) : (
              <EditorErrorBoundary>
              <div
                className="public-site site-editor bg-surface text-text-base"
                style={siteThemeStyle(siteTokens)}
              >
              <BlockClipboardContext.Provider value={clipboardActions}>
              {headerFooter ? (
                <HeaderFooterCanvas
                  header={sections[0]}
                  footer={sections[1]}
                  site={pageData}
                  home={shownSections(pageSections)}
                  homeLink={linked ? '/hub-admin/web/editor/home' : undefined}
                  minHeight={`calc((var(--canvas-vh, 1vh) * 100 - ${barHeight + (framed ? 64 : 0)}px) * var(--ui-scale, 1))`}
                  open={popover?.kind in { logo: 1, menu: 1, button: 1 } ? popover : null}
                  onOpen={openPart}
                  onRest={() => { closePopover(); clearSelection(); }}
                  onContent={(change) => updateBlockContent(0, navOf(sections[0]).id, change)}
                  colorsOpen={popover?.kind === 'background' && popoverIndex === 0}
                  onColors={(el) => openPopover('background', 0, el)}
                  compact={phone || viewport === 'mobile'}
                >
                  {fluidSection(sections[1], 1)}
                </HeaderFooterCanvas>
              ) : (
              <>
              <SiteFrame {...toHeaderFooter('header')}>
                <SiteHeader pageData={siteChromeData} currentPath={pageSlug === 'home' ? '/' : `/${pageSlug}`} sticky={false} />
              </SiteFrame>

              {/* Empty state */}
              {sections.length === 0 && (
                <div className="site-editor-chrome flex flex-col items-center justify-center min-h-[60vh] gap-6 px-4 text-center">
                  <h2 className="text-2xl font-bold text-text-base">Start building your page</h2>
                  <button
                    onClick={() => setAddSectionAfterIndex(-1)}
                    className="inline-flex items-center gap-3 px-8 py-4 bg-primary text-primary-foreground rounded-xl hover:bg-primary-hover transition-all duration-200 shadow-lg font-semibold text-lg"
                  >
                    <Plus className="w-6 h-6" aria-hidden="true" />
                    Add Section
                  </button>
                </div>
              )}

              {/* Fluid sections, each with an "Add Section" pill on its bottom
                  line (SectionGap; the first one also on its top line). A pill
                  shows when a neighbour is hovered or selected — never next to
                  a section whose block is selected (that block's toolbar owns
                  the area). The one below the last section is always there. */}
              {sections.map((section, sIdx) => (
                <Fragment key={section.id || sIdx}>
                {previewDevice !== 'tablet' && sIdx === 0 && (
                  <SectionGap index={-1} active={gapActive(-1)} compact={phone || viewport === 'mobile'} onAdd={(g) => setAddSectionAfterIndex(g)} onHoverChange={onGapHover} />
                )}
                {fluidSection(section, sIdx)}
                {previewDevice !== 'tablet' && (
                  <SectionGap
                    index={sIdx}
                    active={gapActive(sIdx)}
                    last={sIdx === sections.length - 1}
                    compact={phone || viewport === 'mobile'}
                    blockSelected={sectionHasSelectedBlock(sIdx)}
                    onAdd={(g) => setAddSectionAfterIndex(g)}
                    onHoverChange={onGapHover}
                  />
                )}
                </Fragment>
              ))}

              <SiteFrame {...toHeaderFooter('footer')}>
                <SiteFooter pageData={siteChromeData} under={shapeAbove(sections.at(-1))} />
              </SiteFrame>
              </>
              )}
              </BlockClipboardContext.Provider>
              </div>
              </EditorErrorBoundary>
              )}
            </CanvasFrame>
            </div>
          </div>
        </div>
        {/* Settings of the selected block or section, else of the page */}
        {!previewing && settingsOpen && (
          <EditorInspector
            demo={demo}
            selection={inspectorSelection}
            isMobile={viewport === 'mobile'}
            onUpdateBlockContent={updateBlockContent}
            onUpdateStyle={updateBlockStyle}
            onUpdateSection={updateSection}
            onClose={() => showPanel(SETTINGS_KEY, false)}
            page={headerFooter ? null : { id: pageData.id, title: pageData.title, slug: pageData.slug }}
            onUpdatePageMeta={updatePageMeta}
            onPlaceBlock={(sIdx, bIdx, placement) => {
              updateBlock(sIdx, bIdx, { [viewport === 'mobile' ? 'fluidMobile' : 'fluid']: placement });
              keepInView(sIdx, bIdx);
            }}
            onPlaceInColumns={(sIdx, bIdx, change) => { placeInColumns(sIdx, bIdx, change); keepInView(sIdx, bIdx); }}
            onPreviewPlace={(sIdx, placement) => setMovePreview(placement && { sectionIndex: sIdx, placement })}
            onLayerBlock={layerBlock}
            onSelectSection={(i) => selectSection(i)}
            onSelectPage={clearSelection}
            onRenameSection={headerFooter ? undefined : renameSection}
            measureSection={measureSection}
            siteTokens={pageData?.siteStyle?.tokens}
          />
        )}
      </div>

      {!previewing && popover && sections[popoverIndex] && (() => {
        const shared = {
          section: sections[popoverIndex],
          sectionLabel: sectionLabel(sections[popoverIndex], popoverIndex),
          anchor: popover.anchor,
          returnFocus: popover.returnFocus,
          byKeyboard: popover.byKeyboard,
          topInset: barHeight + 8,
          // Beside the settings, never over them.
          rightInset: scrollbar + (settingsOpen && size !== 'small' ? SETTINGS_WIDTH : 0),
          onClose: closePopover,
          outsideDocs: [canvasDoc],
        };
        if (headerFooter) {
          return (
            <HeaderFooterPopover
              key={`${popover.kind} ${popover.index} ${popover.id}`}
              {...shared}
              kind={popover.kind}
              index={popover.index}
              typing={popover.typing}
              links={siteChromeData.nav || []}
              tokens={siteTokens}
              phone={viewport === 'mobile'}
              onUpdate={(change) => updateSection(popover.id, change)}
              onContent={(change) => updateBlockContent(0, navOf(sections[0]).id, change)}
            />
          );
        }
        return popover.kind === 'background' ? (
          <BackgroundPopover
            key={popover.id}
            {...shared}
            tokens={siteTokens}
            onUpdate={(patch) => updateSection(popover.id, patch)}
            sectionEl={() => measureSection(popoverIndex)?.el}
          />
        ) : (
          <LayoutsPopover
            {...shared}
            themeStyle={siteThemeStyle(siteTokens)}
            onApply={(placements, name, id) => applyLayout(popoverIndex, id, placements, name)}
          />
        );
      })()}

      {/* Add-section picker (ready-made sections) */}
      {addSectionAfterIndex !== null && (
        <SectionPicker
          siteTokens={siteTokens}
          confirm={confirmDialog}
          onAdd={(template) => addSectionFromTemplate(template, addSectionAfterIndex, { fill: sectionListFills })}
          onClose={() => setAddSectionAfterIndex(null)}
        />
      )}

      {/* Keyboard shortcuts help */}
      <EditorDialogs
        headerFooter={headerFooter}
        showKeyboardHelp={showKeyboardHelp}
        onCloseKeyboardHelp={() => setShowKeyboardHelp(false)}
      />

      {/* Accessible confirm dialog mount (dirty-exit protection) */}
      {ConfirmDialogMount}
      {PromptDialogMount}
      {SaveConflictMount}
      {/* Toast notifications (delete undo, etc.) */}
      {ToastMount}
      {/* Screen-reader-only live region for announcements (selection, deletion, etc.) */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</div>
    </div>
  );
}
