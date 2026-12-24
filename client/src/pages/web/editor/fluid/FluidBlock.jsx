import { useRef, useCallback, useState, useEffect, useLayoutEffect } from 'react';
import { Rnd } from 'react-rnd';
import {
  Trash2, Copy, GripVertical, BringToFront, SendToBack, ArrowUpToLine, ArrowDownToLine, Scissors, ClipboardCopy, ClipboardPaste, Paintbrush, PaintBucket, CornerLeftUp, Link2, PencilLine, MoreHorizontal, SlidersHorizontal,
  Image as ImageIcon, Video,
} from 'lucide-react';
import { useBlockClipboard } from '../blockClipboard.js';
import SiteBlock from '../../../../site/SiteBlock.jsx';
import { gridItemStyle as siteGridItemStyle, setsOwnHeight } from '../../../../site/SiteSections.jsx';
import { SiteEditProvider, getPath } from '../siteEditBridge.jsx';
import { createAdds } from '../blockAdds.js';
import EditorErrorBoundary from '../EditorErrorBoundary.jsx';
import { blockTypeLabel } from '../editorUtils.js';
import { SHARES, drawShare, drawnShare, heightOf, isShareOfScreen, percentOfScreen, shareFor, shareName, shareOf } from '../shareOfScreen.js';
import { PageSuggestions } from '../LinkPicker.jsx';
import EditorMenu, { usePressOutside, useSide } from '../EditorMenu.jsx';
import AddToBlock from './AddToBlock.jsx';
import { rowsOf } from './gridRows.js';
import { CARD, ICON_BUTTON, TEXT_BUTTON, barColor, coveredTop, useFollowPage, visibleBottom } from './pageControls.js';

// The dots a block is pulled by: where they are on the line around it.
const DOTS = {
  top: ['50%', '0%'], right: ['100%', '50%'], bottom: ['50%', '100%'], left: ['0%', '50%'],
  topLeft: ['0%', '0%'], topRight: ['100%', '0%'], bottomLeft: ['0%', '100%'], bottomRight: ['100%', '100%'], // after the sides: a corner is in front of them
};

/**
 * FluidBlock — one block on the editor canvas.
 *
 * The visible block is a CSS grid item rendered with the same component the
 * public site uses (SiteBlock), so it looks exactly like the published page.
 * In grid layouts a transparent react-rnd overlay on top handles dragging and
 * resizing; when the block is selected the overlay lets clicks through to the
 * editable text, keeping only the drag handle, resize handles and toolbar.
 *
 * In the auto-stacked mobile flow (`flowStyle` set) there is no grid to drag
 * on: the block is shown read-only in place (still selectable and editable).
 */
export default function FluidBlock({
  block,
  fluid: placement,
  flowStyle,
  gridColumns,
  rowHeight,
  gapH,
  gapV,
  rows, // where the rows of the grid lie (gridRows.js)
  colWidth,
  selected,
  sectionActive = false, // the section's own toolbars are showing (FluidSection)
  onHoverChange,
  layout, // which placement this is: 'fluid' or 'fluidMobile'
  readOnly,
  onSelect,
  onUpdate,
  onLayer,
  columnCells = null, // column mode: grid columns per column (snap step)
  onMoveToSection, // drop over another section → move the block there
  onGrow,
  onFit,
  onUpdateContent,
  onAddNestedBlock,
  onDelete,
  onDuplicate,
  onSettings, // opens its settings, or shuts them
  settingsOpen = false,
  onSelectSection, // select the parent section (same as Esc)
  onShowGrid,
  onHideGrid,
  onGuidesChange,
  onLanding, // ({ sectionIndex, colStart, … } | null) where a drag / resize will land
  allBlocks,
  allPlacements,
  blockIndex,
  sectionIndex,
  autoFit = false,
  compact = false, // a phone, or the phone view: fewer, larger controls
}) {
  const interactive = !flowStyle; // drag/resize available
  const [isHovered, setIsHovered] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const draggingRef = useRef(false);
  // Tell the section (it hides its own hover preview while a block has one).
  const hoverRef = useRef(onHoverChange);
  hoverRef.current = onHoverChange;
  useEffect(() => { hoverRef.current?.(isHovered); }, [isHovered]);
  useEffect(() => () => hoverRef.current?.(false), []);
  const clipboard = useBlockClipboard();

  // Inline text/image editing inside the block (dashed outline, no resize
  // handles while active). Called by the editable site fields. Also ensures
  // the block is selected (in mobile auto-layout, clicking text directly
  // enters editing without hitting the grid click handler).
  const startEditing = useCallback(() => {
    if (draggingRef.current) return;
    setIsEditing(true);
    if (!selected) onSelect?.(false);
  }, [selected, onSelect]);
  // `true`: a window of the block closed (Add photo …): the keyboard comes back.
  const endEditing = useCallback((fromWindow) => {
    setIsEditing(false);
    if (fromWindow === true) focusBlock();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const fluid = { colStart: 1, colEnd: gridColumns + 1, rowStart: 1, rowEnd: 3, zIndex: 0, ...(placement || {}) };
  const itemStyle = flowStyle || siteGridItemStyle(fluid, gridColumns);

  // ── Pixel position for the react-rnd overlay ────────────────────────────
  const cellW = colWidth;
  const cellH = rowHeight + gapV;
  const pxX = (fluid.colStart - 1) * cellW;
  const pxW = (fluid.colEnd - fluid.colStart) * cellW - gapH;
  const pxY = rows.top(fluid.rowStart);
  // A block with a height of its own (site/SiteSections.jsx, setsOwnHeight) has
  // no use for rows: its frame goes around what shows of it.
  const ownHeight = interactive && setsOwnHeight(block);
  const [itsHeight, setItsHeight] = useState(0);
  const pxH = (ownHeight && itsHeight) || rows.top(fluid.rowEnd) - pxY - gapV;

  // react-rnd fires onDragStop/onResizeStop on every mouseup, including plain
  // clicks. Only commit when the grid coordinates actually changed — otherwise
  // a click marks the page dirty and adds an empty undo step.
  const commitPlacement = (next) => {
    if (
      next.colStart === fluid.colStart && next.colEnd === fluid.colEnd &&
      next.rowStart === fluid.rowStart && next.rowEnd === fluid.rowEnd
    ) return;
    onUpdate(next);
  };

  // Clicking the transparent overlay would otherwise move focus to the nearest
  // focusable ancestor — the section — whose Space/Enter handler then steals
  // the selection. Focus the block itself instead (after the browser's own
  // mousedown focus handling has run).
  const itemRef = useRef(null);
  useLayoutEffect(() => {
    const el = ownHeight && itemRef.current.querySelector('.site-block');
    if (!el) return undefined;
    const measure = () => setItsHeight(heightOf(el));
    measure();
    const RO = el.ownerDocument.defaultView?.ResizeObserver || ResizeObserver;
    const ro = new RO(measure);
    [el, ...el.children].forEach((n) => ro.observe(n));
    return () => ro.disconnect();
  }, [ownHeight, block.content]);
  // Whether the block renders inline-editable text (Image, Spacer, Divider,
  // Code… have none): Enter on the selected block edits it.
  const [hasText, setHasText] = useState(true);
  // The picture or video that "Replace …" in the bar is about: the block's only
  // one in view (of slides, the one showing). Of several cards each is clicked
  // itself, but the photos of a parallax are behind its words: there it is
  // the back one.
  const findMedia = () => {
    const inView = [...(itemRef.current?.querySelectorAll('[data-editable-media]') || [])]
      .filter((el) => el.getClientRects().length && !el.closest('[role="group"][aria-hidden="true"]'));
    return inView.length === 1 || block.type === 'parallax-hero' ? inView[0] : undefined;
  };
  const [media, setMedia] = useState(); // "Replace image", "Replace video", "Add image"
  useEffect(() => {
    if (!selected) return;
    setHasText(!!itemRef.current?.querySelector('[contenteditable]'));
    setMedia(findMedia()?.dataset.editableMedia);
  }, [selected, block.content]); // eslint-disable-line react-hooks/exhaustive-deps
  // What the block can still get, reported by its fields: "+ Add" in the bar.
  const [adds] = useState(createAdds);
  useEffect(() => { if (!selected) adds.close(); }, [selected, adds]);
  const addItem = ({ path, add }) => {
    const at = getPath(block.content, path)?.length ?? 0;
    add();
    // Bring it into view once it is drawn. The keyboard stays on the button, so
    // the next press adds another one.
    setTimeout(() => {
      const el = itemRef.current?.querySelector(`[data-field^="${path}.${at}."]`);
      const box = el?.getBoundingClientRect();
      if (!box || (box.top > coveredTop(el) + 48 && box.bottom < visibleBottom(el) - 48)) return;
      const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ block: 'center', behavior: still ? 'instant' : 'smooth' });
    }, 80);
  };
  // A block with nothing in it is as invisible as on the site, except while its
  // section is pointed at or selected: then its place and name show.
  const [bare, setBare] = useState(false);
  useEffect(() => { setBare(isBare(itemRef.current)); }, [block.content, block.style, selected, isEditing]);
  const getTextField = () => itemRef.current?.querySelector('[contenteditable="true"]');
  const editText = () => getTextField()?.focus({ preventScroll: true });
  const MediaIcon = media === 'Replace video' ? Video : ImageIcon;
  const focusBlock = () => {
    setTimeout(() => {
      if (!itemRef.current) return;
      if (itemRef.current.contains(itemRef.current.ownerDocument.activeElement)) return; // editing text inside
      if (document.activeElement?.closest('[role="dialog"]')) return; // the click opened a window (Add image)
      itemRef.current.focus({ preventScroll: true });
    }, 0);
  };

  // ── Auto-grow ───────────────────────────────────────────────────────────
  // When an edit makes the content taller than the block's grid rows, extend
  // the block (and push blocks below it down — FluidSection.growBlock) instead
  // of letting text spill over the next block. Runs after content edits and
  // for blocks that were just added (`autoFit`) — never just because a page
  // was opened, so loading never changes it.
  // Compare against the content last seen (not a "first run" flag: React
  // StrictMode runs effects twice on mount, and a flag made the second run
  // look like an edit — opening the editor then silently grew and saved
  // any block that already overflowed). Compare what it says, too: the same
  // page loaded again is made of new objects.
  //
  // Measuring once is not enough: web fonts can finish loading after the
  // first measurement, and a field re-renders (e.g. its HTML is normalised)
  // when editing ends — both change the height without a content change.
  // So after an edit/insert the block stays "armed" for a few seconds and a
  // ResizeObserver re-measures whenever the rendered content changes size.
  // A freshly inserted block is fitted both ways (grow or shrink) so it
  // doesn't start with a band of empty rows; edits only ever grow.
  const seenContentRef = useRef(block.content);
  const autoFitDoneRef = useRef(false);
  const armRef = useRef({ until: 0, mode: 'grow' });
  const measureRef = useRef(null);
  measureRef.current = () => {
    const el = itemRef.current;
    if (!el || !interactive || !onGrow) return;
    const { until, mode } = armRef.current;
    if (Date.now() > until) return;
    // An FAQ has the height it needs while it is closed; its last row grows by
    // itself as answers open (fluidGridMetrics).
    if (block.type === 'accordion' && (mode === 'grow' || el.querySelector('[data-answers-open]'))) return;
    // A height being tried out isn't its height yet.
    if (isShareOfScreen(block) && drawnShare(el.querySelector('.site-block')) !== shareOf(block)) return;
    // Natural content height: the bottom of the lowest child (the grid item
    // itself is stretched to its rows, so its own height says nothing).
    const top = el.getBoundingClientRect().top;
    let needed = ownHeight ? heightOf(el.querySelector('.site-block')) : 0;
    for (const child of ownHeight ? [] : el.children) {
      if (child.classList?.contains('site-editor-chrome')) continue;
      needed = Math.max(needed, child.getBoundingClientRect().bottom - top);
    }
    needed = Math.max(needed, mode === 'grow' ? el.scrollHeight : 0);
    if (needed <= 0) return;
    const newRowEnd = fluid.rowStart + Math.max(1, Math.ceil((needed - 2 + gapV) / (rowHeight + gapV)));
    if (newRowEnd > fluid.rowEnd) onGrow(newRowEnd);
    else if (mode === 'fit' && newRowEnd < fluid.rowEnd && onFit) onFit(newRowEnd);
  };
  useLayoutEffect(() => {
    const seen = seenContentRef.current;
    const changed = block.content !== seen && JSON.stringify(block.content) !== JSON.stringify(seen);
    seenContentRef.current = block.content;
    const fitNow = autoFit && !autoFitDoneRef.current;
    if (fitNow) {
      autoFitDoneRef.current = true;
      armRef.current = { until: Date.now() + 5000, mode: 'fit' };
    } else if (changed) {
      // The rows of a block with a height of its own follow it both ways.
      const other = ownHeight && ['height', 'heightMode', 'aspect'].some((key) => seen?.[key] !== block.content?.[key]);
      armRef.current = { until: Date.now() + 3000, mode: other || (armRef.current.mode === 'fit' && Date.now() < armRef.current.until) ? 'fit' : 'grow' };
    } else {
      return;
    }
    measureRef.current?.();
  }, [block.content]); // eslint-disable-line react-hooks/exhaustive-deps
  // Narrowing a block reflows its content (container queries: fewer cards
  // across, more lines of text), so it gets taller — grow it to fit, like an
  // edit. Grow only: a width change never shrinks a block's height, unless that
  // is its own (a slideshow with a shape). In another view a block can have
  // other columns (`layout`): looking at it there is no change.
  const cols = `${fluid.colStart}-${fluid.colEnd}`;
  const seenColsRef = useRef({ layout, cols });
  useLayoutEffect(() => {
    const seen = seenColsRef.current;
    if (seen.layout === layout && seen.cols === cols) return;
    seenColsRef.current = { layout, cols };
    if (seen.layout !== layout) return;
    armRef.current = { until: Date.now() + 3000, mode: ownHeight ? 'fit' : 'grow' };
    measureRef.current?.();
  }, [layout, cols]);
  useEffect(() => {
    const el = itemRef.current;
    if (!el || !interactive) return undefined;
    const win = el.ownerDocument.defaultView;
    const RO = win?.ResizeObserver || ResizeObserver;
    const ro = new RO(() => measureRef.current?.());
    const observeChildren = () => { for (const child of el.children) ro.observe(child); };
    observeChildren();
    const mo = new (win?.MutationObserver || MutationObserver)(observeChildren);
    mo.observe(el, { childList: true });
    const fonts = el.ownerDocument.fonts;
    const onFonts = () => measureRef.current?.();
    fonts?.addEventListener?.('loadingdone', onFonts);
    return () => { ro.disconnect(); mo.disconnect(); fonts?.removeEventListener?.('loadingdone', onFonts); };
  }, [interactive]);

  // The hover name chip sits just above the block, never over its content.
  // (Sections are separate stacking contexts and the active one is raised —
  // FluidSection — so what overlaps the previous section stays on top.) Inside
  // the block where there is nothing above it: at the very top of the page, and
  // in the phone's own stacking. In a top row, while the section's controls
  // show there, it goes to the bottom-left corner, clear of them.
  const chromeInside = !interactive || (sectionIndex === 0 && fluid.rowStart <= 1);
  const labelAtBottom = !chromeInside && sectionActive && fluid.rowStart <= 1;
  const labelPos = labelAtBottom
    ? { bottom: 6, left: 6, transformOrigin: 'bottom left' }
    : chromeInside ? { top: 6, left: 6, transformOrigin: 'top left' } : { top: -24, left: 0, transformOrigin: 'bottom left' };

  // The frame around the block lies a little outside it, with its dots on the
  // line. A block at the edge of the page has no room there (the page ends):
  // then they all lie just inside it. `line`: how far outside its middle is.
  const framed = selected || isEditing || isHovered;
  const [tight, setTight] = useState(false);
  useLayoutEffect(() => {
    if (!framed) return;
    const { left, right, top } = itemRef.current.getBoundingClientRect();
    const { clientWidth, scrollTop } = itemRef.current.ownerDocument.documentElement;
    setTight(Math.min(left, clientWidth - right, top + scrollTop) < 14);
  }, [framed, pxX, pxY, pxW, layout]);
  const line = tight ? -7 : 7;
  const strip = 'calc(12px * var(--ui-scale, 1))'; // along a side, to pull it by; the corners are as wide
  const onLine = `calc(${-line}px - 6px * var(--ui-scale, 1))`;
  const corner = { width: strip, height: strip, pointerEvents: 'auto' };

  // The lower edge of a block that is a share of the screen sets that share. (A
  // slideshow with a shape is as high as its width makes it: nothing to pull.)
  const pullsShare = ownHeight && layout === 'fluid' && isShareOfScreen(block);
  const pulledBy = !interactive || !selected || isEditing ? [] : Object.keys(DOTS).filter((side) => !ownHeight || side === 'left' || side === 'right' || (side === 'bottom' && pullsShare));
  const [share, setShare] = useState(null); // the one it is pulled to
  const pullRef = useRef(null); // { el, from }: the block on the page, and how high it was
  const percent = pullsShare && selected && itemRef.current ? percentOfScreen(itemRef.current) : 0;
  const heights = percent ? SHARES.map((to) => (pullRef.current?.from ?? pxH) + (to - shareOf(block)) * percent) : null;

  // Column mode snaps horizontally to whole columns.
  const resizeGrid = [Math.round(cellW * (columnCells || 1)), heights ? 1 : Math.round(cellH)];

  // ── Drag ────────────────────────────────────────────────────────────────
  // The block itself follows the pointer (moved with a transform, straight on
  // the element — no render per mouse move) and the section marks where it
  // will land (onLanding). A press that doesn't travel is a click: react-rnd
  // reports a drag start on every mousedown.
  const spanCols = fluid.colEnd - fluid.colStart;
  const spanRows = fluid.rowEnd - fluid.rowStart;
  // Pixel position → grid placement, kept inside the grid (same width).
  const placementAt = (d) => {
    const colStart = Math.min(Math.max(1, Math.round(d.x / cellW) + 1), gridColumns + 1 - spanCols);
    const rowStart = Math.max(1, rows.nearest(d.y));
    return { colStart, colEnd: colStart + spanCols, rowStart, rowEnd: rowStart + spanRows };
  };
  // Over a different section? → { sectionIndex, colStart, rowStart } there.
  const otherSectionAt = (e) => {
    if (!onMoveToSection) return null;
    const pt = e?.touches?.[0] || e?.changedTouches?.[0] || e;
    const doc = itemRef.current?.ownerDocument;
    if (!doc || !pt || !Number.isFinite(pt.clientX)) return null;
    const target = doc.elementsFromPoint(pt.clientX, pt.clientY).find((el) => el.dataset?.sectionIndex != null);
    if (!target || Number(target.dataset.sectionIndex) === sectionIndex) return null;
    const grid = target.querySelector('[data-fluid-grid]');
    if (!grid) return null;
    const r = grid.getBoundingClientRect();
    const cols = Number(grid.dataset.gridColumns) || 24;
    const colStart = Math.min(cols + 1 - Math.min(spanCols, cols), Math.max(1, Math.floor(((pt.clientX - r.left) / r.width) * cols) + 1));
    return { sectionIndex: Number(target.dataset.sectionIndex), colStart, rowStart: Math.max(1, rowsOf(grid).at(pt.clientY - r.top)) };
  };

  const updateGuides = ({ colStart, colEnd, rowStart, rowEnd }) => {
    if (!onGuidesChange || !allPlacements) return;
    const center = Math.round((colStart + colEnd) / 2);
    const verticalGuides = new Set();
    const horizontalGuides = new Set();
    allPlacements.forEach((of, i) => {
      if (i === blockIndex || !of) return;
      if (colStart === of.colStart || colStart === of.colEnd) verticalGuides.add(colStart);
      if (colEnd === of.colStart || colEnd === of.colEnd) verticalGuides.add(colEnd);
      if (center === Math.round((of.colStart + of.colEnd) / 2)) verticalGuides.add(center);
      if (rowStart === of.rowStart || rowStart === of.rowEnd) horizontalGuides.add(rowStart);
      if (rowEnd === of.rowStart || rowEnd === of.rowEnd) horizontalGuides.add(rowEnd);
    });
    onGuidesChange({
      vertical: [...verticalGuides].map((col) => Math.round((col - 1) * cellW)),
      horizontal: [...horizontalGuides].map((row) => Math.round(rows.top(row))),
    });
  };

  const handleDrag = (e, d) => {
    if (!draggingRef.current) {
      if (Math.abs(d.x - pxX) < 4 && Math.abs(d.y - pxY) < 4) return;
      draggingRef.current = true;
      setDragging(true);
      onShowGrid();
    }
    if (itemRef.current) itemRef.current.style.transform = `translate(${d.x - pxX}px, ${d.y - pxY}px)`;
    const other = otherSectionAt(e);
    if (other) {
      onLanding?.(other);
      onGuidesChange?.({ vertical: [], horizontal: [] });
      return;
    }
    const next = placementAt(d);
    onLanding?.({ sectionIndex, ...next });
    updateGuides(next);
  };

  const endGesture = () => {
    onHideGrid();
    onLanding?.(null);
    onGuidesChange?.({ vertical: [], horizontal: [] });
  };

  // A click on a block selects it, and the next one reaches what's in it. The
  // Add photo / Add video buttons don't wait for that: this layer covers them,
  // so it passes the click on.
  const pressedRef = useRef(null);
  const addButtonAt = (e) => itemRef.current?.ownerDocument.elementsFromPoint(e.clientX, e.clientY)
    .find((el) => itemRef.current.contains(el))?.closest('[data-one-click]') ?? null;

  const handleDragStop = (e, d) => {
    const pressed = pressedRef.current;
    pressedRef.current = null;
    if (!draggingRef.current) { pressed?.click(); return; } // a click
    draggingRef.current = false;
    setDragging(false);
    if (itemRef.current) itemRef.current.style.transform = '';
    endGesture();
    // Released over a different section? Move the block there.
    const other = otherSectionAt(e);
    if (other) onMoveToSection(other);
    else commitPlacement(placementAt(d));
  };

  // ── Resize ──────────────────────────────────────────────────────────────
  const handleResizeStart = (e, dir) => {
    onSelect();
    if (ownHeight && dir === 'bottom') {
      pullRef.current = { el: itemRef.current.querySelector('.site-block'), from: pxH };
    } else onShowGrid();
  };

  const resizedPlacement = (ref, position) => {
    const colStart = Math.min(Math.max(1, Math.round(position.x / cellW) + 1), gridColumns);
    const cols = Math.min(Math.max(1, Math.round((ref.offsetWidth + gapH) / cellW)), gridColumns + 1 - colStart);
    if (ownHeight) return { colStart, colEnd: colStart + cols, rowStart: fluid.rowStart, rowEnd: fluid.rowEnd };
    const rowStart = Math.max(1, rows.nearest(position.y));
    return { colStart, colEnd: colStart + cols, rowStart, rowEnd: Math.max(rowStart + 1, rows.nearest(position.y + ref.offsetHeight + gapV)) };
  };

  const handleResize = (e, dir, ref, delta, position) => {
    const pull = pullRef.current;
    if (!pull) { onLanding?.({ sectionIndex, ...resizedPlacement(ref, position) }); return; }
    pull.share = shareFor(pull.el, pull.from + delta.height);
    drawShare(pull.el, pull.share);
    setShare(pull.share);
  };

  const handleResizeStop = (e, dir, ref, delta, position) => {
    endGesture();
    const pull = pullRef.current;
    if (!pull) { commitPlacement(resizedPlacement(ref, position)); return; }
    pullRef.current = null;
    setShare(null);
    if (pull.share && pull.share !== shareOf(block)) onUpdateContent({ height: pull.share });
    else drawShare(pull.el, shareOf(block));
  };

  // ── Toolbar ─────────────────────────────────────────────────────────────
  const [linkOpen, setLinkOpen] = useState(false);
  useEffect(() => { if (!selected) setLinkOpen(false); }, [selected]);
  // The ⋯ menu, in groups (shortcuts: also in the keyboard help, EditorDialogs).
  // The clipboard is the editor's own, never the computer's. A compact toolbar
  // has Duplicate and Delete in here too.
  const menu = [
    onSelectSection && [{ label: 'Select section', Icon: CornerLeftUp, shortcut: 'Esc', onSelect: onSelectSection }],
    clipboard && [
      { label: 'Cut', Icon: Scissors, shortcut: 'Ctrl+X', onSelect: () => clipboard.cutBlock(block.id) },
      { label: 'Copy', Icon: ClipboardCopy, shortcut: 'Ctrl+C', onSelect: () => clipboard.copyBlock(block.id) },
      { label: 'Paste below', Icon: ClipboardPaste, shortcut: 'Ctrl+V', onSelect: () => clipboard.pasteAfter(block.id), disabled: !clipboard.canPasteBlock },
    ],
    clipboard && [
      { label: 'Copy style', Icon: Paintbrush, shortcut: 'Ctrl+Alt+C', onSelect: () => clipboard.copyStyle(block.id) },
      { label: 'Paste style', Icon: PaintBucket, shortcut: 'Ctrl+Alt+V', onSelect: () => clipboard.pasteStyle(block.id), disabled: !clipboard.canPasteStyle },
    ],
    interactive && onLayer && [
      { label: 'Bring to front', Icon: ArrowUpToLine, onSelect: () => onLayer('front') },
      { label: 'Bring forward', Icon: BringToFront, onSelect: () => onLayer('forward') },
      { label: 'Send backward', Icon: SendToBack, onSelect: () => onLayer('backward') },
      { label: 'Send to back', Icon: ArrowDownToLine, onSelect: () => onLayer('back') },
    ],
    compact && [
      { label: 'Duplicate block', Icon: Copy, onSelect: onDuplicate },
      { label: 'Delete block', Icon: Trash2, onSelect: onDelete, danger: true },
    ],
  ].filter(Boolean).flatMap((group, i) => (i ? [{ separator: true }, ...group] : group));

  // Grip and toolbar are one row, just above the block. With no room there —
  // the top of the page, or a block that scrolled up under the editor's bar —
  // the row goes below a small block, and slides down inside a tall one. It
  // never runs off the right edge of the page.
  const rowRef = useRef(null);
  const rowShift = useRef({ x: 0, y: 0 });
  useFollowPage(rowRef, (row) => {
    const box = itemRef.current?.getBoundingClientRect();
    if (!box || draggingRef.current) return;
    const at = row.getBoundingClientRect();
    const left = at.left - rowShift.current.x;
    const top = at.top - rowShift.current.y;
    const room = row.ownerDocument.documentElement.clientWidth - 8;
    const highest = coveredTop(row) + 8;
    const x = Math.round(Math.min(0, Math.max(8 - left, room - left - at.width)));
    const y = top >= highest ? 0 : Math.round(Math.max(0, (box.height > 3 * at.height ? Math.min(highest, box.bottom - at.height - 8) : box.bottom + 16) - top));
    rowShift.current = { x, y };
    row.style.translate = x || y ? `${x}px ${y}px` : '';
  });

  // ── Read-only (no editor chrome) ────────────────────────────────────────
  if (readOnly) {
    return <div style={itemStyle}><SiteBlock block={block} /></div>;
  }

  // Frame: selected → solid 2px (actions), hover → thin and faint (a preview,
  // distinct from "active"), inline text editing → dashed. The line and the dots
  // on it are one drawing: as boxes of their own, each is rounded to whole
  // pixels by itself, and a dot can end up a pixel beside the line.
  const hovered = !selected && !isEditing;
  const frame = framed && (
    <svg
      className="site-editor-chrome pointer-events-none absolute z-[90] overflow-visible"
      data-block-frame={isEditing ? 'editing' : selected ? 'selected' : 'hover'}
      aria-hidden="true"
      style={{ left: -line, top: -line, width: `calc(100% + ${2 * line}px)`, height: `calc(100% + ${2 * line}px)`, fill: 'none', stroke: 'hsl(var(--editor-block))', strokeWidth: 2 }}
    >
      {/* A line of one pixel is sharp half a pixel in. */}
      <rect width="100%" height="100%" rx="1" {...(hovered ? { x: 0.5, y: 0.5, style: { strokeWidth: 1, strokeOpacity: 0.45 } } : { strokeDasharray: isEditing ? '6 4' : undefined })} />
      {pulledBy.map((side) => (
        <rect key={side} data-dot={side} x={DOTS[side][0]} y={DOTS[side][1]} width="8" height="8" rx="1" style={{ fill: '#fff', transform: 'translate(-50%, -50%) scale(var(--ui-scale, 1))', transformBox: 'fill-box', transformOrigin: 'center' }} />
      ))}
    </svg>
  );

  const typeLabel = blockTypeLabel(block.type);
  const accessibleName = `${typeLabel} block, row ${fluid.rowStart}, column ${fluid.colStart}`;
  // One look for every block: edit what is on the page (words, picture, link),
  // Settings for the rest, then copy and delete, and a menu for what is rare.
  // Words where an icon alone would be a guess.
  const linkField = { button: 'buttonLink', image: 'link' }[block.type];
  const controls = selected && !isEditing && (
    <div
      ref={rowRef}
      className="web-editor-actions site-editor-chrome site-editor-ui pointer-events-none absolute left-0 z-[100] flex w-max items-stretch gap-1.5"
      data-compact={compact ? '' : undefined}
      data-block-bar=""
      style={{ bottom: `calc(100% + ${tight ? 6 : 16}px)`, transformOrigin: 'bottom left', ...barColor('block') }}
      onMouseDown={(e) => { if (!e.target.closest('.fluid-drag-handle')) e.stopPropagation(); }}
    >
      {/* Drag handle: the only part of a selected block that moves it, as
          clicks on the block itself reach its text. */}
      {interactive && (
        <div
          className="fluid-drag-handle pointer-events-auto flex w-9 cursor-grab items-center justify-center rounded-[10px] text-white shadow-[0_4px_18px_rgba(16,20,30,0.16)] active:cursor-grabbing"
          style={{ background: 'hsl(var(--editor-block))' }}
          title="Drag to move"
          onMouseDown={(e) => e.preventDefault()} // no text selection while dragging
        >
          <GripVertical className="h-4 w-4" aria-hidden="true" />
        </div>
      )}
      {!dragging && (
        <div role="toolbar" aria-label="Block actions" className={CARD}>
          {hasText && (
            <button type="button" onClick={editText} aria-label="Edit text" title="Edit the text on the page (Enter)" className={TEXT_BUTTON}>
              <PencilLine className="h-3.5 w-3.5" aria-hidden="true" /> {compact ? 'Edit' : 'Edit text'}
            </button>
          )}
          {media && media !== 'Add image' && (
            <button type="button" onClick={() => findMedia()?.click()} aria-label={media} title="Choose another one, or remove it" className={TEXT_BUTTON}>
              <MediaIcon className="h-3.5 w-3.5" aria-hidden="true" /> {compact ? media.split(' ')[0] : media}
            </button>
          )}
          <AddToBlock
            adds={adds}
            extras={media === 'Add image' ? [{ label: 'Image', Icon: ImageIcon, onSelect: () => findMedia()?.click() }] : []}
            onAdd={addItem}
            compact={compact}
          />
          {linkField && !compact && (
            <QuickLink
              value={block.content?.[linkField]}
              onChange={(href) => onUpdateContent?.({ [linkField]: href })}
              open={linkOpen}
              onOpenChange={setLinkOpen}
            />
          )}
          {onSettings && (
            <button type="button" onClick={onSettings} aria-pressed={settingsOpen} title={settingsOpen ? 'Hide the settings' : 'Content, design and position'} aria-label="Block settings" className={TEXT_BUTTON}>
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" /> Settings
            </button>
          )}
          {!compact && (
            <>
              <span className="mx-0.5 h-5 w-px bg-border" aria-hidden="true" />
              <button type="button" onClick={onDuplicate} title="Duplicate" aria-label="Duplicate block" className={ICON_BUTTON}><Copy className="h-4 w-4" aria-hidden="true" /></button>
              <button type="button" onClick={onDelete} title="Delete" aria-label="Delete block" className={`${ICON_BUTTON} !text-danger`}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
            </>
          )}
          {menu.length > 0 && (
            <EditorMenu label="More block actions" title="Copy, paste, arrange" items={menu} className={ICON_BUTTON}>
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </EditorMenu>
          )}
        </div>
      )}
    </div>
  );

  // Hover tag: the block's type as a small solid teal chip ("TEXT"), like
  // Squarespace's block tag — unmistakably a block, never the indigo section
  // look. A preview only (pointer-events none).
  const hoverLabel = isHovered && !selected && !isEditing && (
    <span
      className="site-editor-chrome site-editor-ui absolute z-[100] px-1.5 h-[18px] inline-flex items-center rounded-[3px] text-[10px] font-bold uppercase tracking-[0.06em] text-white pointer-events-none"
      data-block-preview=""
      style={{ ...labelPos, background: 'hsl(var(--editor-block))' }}
    >
      {typeLabel}
    </span>
  );

  return (
    <>
      {/* CSS grid item — visual position matches the public renderer exactly */}
      <div
        ref={itemRef}
        data-block-index={blockIndex}
        data-block-id={block.id}
        data-dragging={dragging ? '' : undefined}
        style={{
          ...itemStyle,
          ...(selected || isEditing ? { boxShadow: 'none' } : {}), // else a ring shows where the keyboard is (index.css)
          // In the phone's own stacking: its buttons and menu over the next block.
          ...(!interactive && selected ? { zIndex: 1000 } : {}),
          ...(dragging ? { zIndex: 900, opacity: 0.85, pointerEvents: 'none', boxShadow: '0 16px 40px rgba(16,20,30,0.28)' } : {}),
        }}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onMouseDown={(e) => {
          if (selected) return; // let clicks reach contentEditable
          e.stopPropagation();
          onSelect(e.metaKey || e.ctrlKey);
          if (!interactive) focusBlock();
        }}
        onKeyDown={(e) => {
          // Only when the block itself has focus — keys typed into text inside
          // the block bubble here too, and swallowing them made it impossible
          // to type a space (or Enter) in inline text.
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            // Enter on a selected block starts editing its text (UX plan
            // 4.3 — the toolbar's pencil is gone); otherwise it selects.
            const field = e.key === 'Enter' && selected && hasText && getTextField();
            if (field) field.focus(); else onSelect(e.metaKey || e.ctrlKey);
          }
        }}
        tabIndex={0}
        role="group"
        aria-label={accessibleName}
        className="group/block focus:outline-none"
      >
        {/* Block content — the SAME component the public site renders, with
            editable fields supplied through SiteEditProvider. */}
        <SiteEditProvider
          content={block.content}
          onUpdateContent={onUpdateContent}
          onEditingStart={startEditing}
          onEditingEnd={endEditing}
          adds={adds}
          selected={selected}
          onAddNestedBlock={block.type === 'grid' && onAddNestedBlock ? (colIndex) => onAddNestedBlock(colIndex, 'text') : undefined}
        >
          <EditorErrorBoundary compact resetKey={block.content}>
            <SiteBlock block={block} />
          </EditorErrorBoundary>
        </SiteEditProvider>

        {interactive && bare && (sectionActive || selected || isHovered) && !isEditing && (
          <span className="site-editor-chrome pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden rounded border border-dashed text-[12px] font-semibold" style={{ borderColor: 'hsl(var(--editor-block) / .6)', background: 'hsl(0 0% 100% / .7)', color: 'hsl(var(--editor-block-text))' }} data-bare-block="">
            {block.type === 'spacer' || block.type === 'divider' ? typeLabel : `Empty ${typeLabel.toLowerCase()}`}
          </span>
        )}
        {/* Flow mode has no overlay layer — chrome lives on the block itself. */}
        {!interactive && frame}
        {!interactive && controls}
        {!interactive && hoverLabel}
      </div>

      {/* Transparent react-rnd overlay — drag/resize. Disabled while inline
          text editing so the contentEditable receives all mouse events. */}
      {interactive && (
        <Rnd
          position={{ x: pxX, y: pxY }}
          size={{ width: pxW, height: pxH }}
          resizeGrid={resizeGrid}
          {...(heights ? { snap: { y: heights }, maxHeight: heights[heights.length - 1] } : {})}
          // No `bounds`: react-rnd only computes them when the parent passes
          // `instanceof HTMLElement` — false for elements inside the canvas
          // iframe (different realm), which left the bounds at 0 and blocks
          // impossible to drag. Placement is clamped to the grid on drop.
          dragHandleClassName={selected ? 'fluid-drag-handle' : undefined}
          onDragStart={() => onSelect()}
          onDrag={handleDrag}
          onDragStop={handleDragStop}
          onResizeStart={handleResizeStart}
          onResize={handleResize}
          onResizeStop={handleResizeStop}
          enableResizing={Object.fromEntries(pulledBy.map((side) => [side, true]))}
          resizeHandleClasses={{
            top: 'fluid-resize-t', right: 'fluid-resize-r', bottom: 'fluid-resize-b', left: 'fluid-resize-l',
            topLeft: 'fluid-resize-tl', topRight: 'fluid-resize-tr', bottomLeft: 'fluid-resize-bl', bottomRight: 'fluid-resize-br',
          }}
          // What is seen is the frame with its dots; these are the places to
          // pull it by, below the dots. A side's is as long as the side.
          resizeHandleStyles={{
            top:    { height: strip, top: onLine, cursor: 'ns-resize', pointerEvents: 'auto' },
            bottom: { height: strip, bottom: onLine, cursor: 'ns-resize', pointerEvents: 'auto' },
            left:   { width: strip, left: onLine, cursor: 'ew-resize', pointerEvents: 'auto' },
            right:  { width: strip, right: onLine, cursor: 'ew-resize', pointerEvents: 'auto' },
            topLeft:    { ...corner, top: onLine, left: onLine, cursor: 'nwse-resize' },
            topRight:   { ...corner, top: onLine, right: onLine, cursor: 'nesw-resize' },
            bottomLeft: { ...corner, bottom: onLine, left: onLine, cursor: 'nesw-resize' },
            bottomRight:{ ...corner, bottom: onLine, right: onLine, cursor: 'nwse-resize' },
          }}
          style={{
            // The selected block's layer (toolbar, menus, link popover) sits
            // above its neighbours' — a menu opening over the next block used
            // to send the click to that block instead.
            zIndex: (fluid.zIndex ?? 0) + (selected ? 1000 : 100),
            cursor: selected ? 'default' : 'grab',
            background: 'transparent',
            border: 'none',
            borderRadius: '4px',
            boxSizing: 'border-box',
            pointerEvents: isEditing ? 'none' : (selected ? 'none' : 'auto'),
          }}
        >
          {/* Selection click catcher — fills the overlay. When selected it is
              pointer-events:none so clicks reach the editable text below. */}
          <div
            style={{ position: 'absolute', inset: 0, pointerEvents: selected ? 'none' : 'auto' }}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
            onMouseDown={(e) => {
              // Don't stopPropagation — let react-draggable also handle it for drag.
              // preventDefault: otherwise the press starts a text selection, and
              // dragging it into the block's text opened text editing mid-drag.
              // (focusBlock does the focusing.)
              e.preventDefault();
              pressedRef.current = e.button || e.metaKey || e.ctrlKey ? null : addButtonAt(e);
              onSelect(e.metaKey || e.ctrlKey);
              focusBlock();
            }}
          />
          {share && (
            <span
              className="site-editor-chrome site-editor-ui pointer-events-none absolute bottom-4 left-1/2 z-[100] inline-flex h-7 -translate-x-1/2 items-center whitespace-nowrap rounded-[4px] bg-white px-2.5 text-[12px] font-semibold tabular-nums text-text-base shadow-[0_2px_8px_rgba(16,20,30,0.18)]"
              style={{ transformOrigin: 'bottom center' }}
              data-share=""
            >
              {shareName(share)}
            </span>
          )}
          {/* The controls and the hover chip live in this overlay layer (above
              resize handles and content) so nothing covers them. */}
          {frame}
          {controls}
          {hoverLabel}
        </Rnd>
      )}
    </>
  );
}

/** Nothing to see in it: no word (or field for one), no picture, line, or color of its own. */
function isBare(el) {
  if (!el) return false;
  const inside = [...el.children].filter((n) => !n.classList.contains('site-editor-chrome'));
  if (inside.some((n) => n.textContent.trim() || n.querySelector('img, svg, video, audio, iframe, hr, input, [contenteditable], [data-demo-image], [data-demo-video]'))) return false;
  const view = el.ownerDocument.defaultView;
  return !inside.flatMap((n) => [n, ...n.querySelectorAll('*')]).some((n) => {
    const { backgroundColor, backgroundImage } = view.getComputedStyle(n);
    return backgroundImage !== 'none' || !/^rgba\(.*, 0\)$|^transparent$/.test(backgroundColor);
  });
}

/**
 * Link box on the block toolbar (Squarespace comparison P2-10): an address
 * field plus the site's pages (P1-4). Enter or Done applies; Esc closes.
 */
function QuickLink({ value, onChange, open, onOpenChange }) {
  const boxRef = useRef(null);
  const panelRef = useRef(null);
  const [draft, setDraft] = useState(value || '');
  const [typed, setTyped] = useState(false);
  useEffect(() => {
    if (!open) return;
    setDraft(value || '');
    setTyped(false);
    setTimeout(() => boxRef.current?.querySelector('input')?.select(), 0);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  usePressOutside(open, boxRef, () => onOpenChange(false));
  const side = useSide(open, panelRef, 'left');
  const apply = (href) => { onChange(String(href).trim()); onOpenChange(false); };
  return (
    <div className="relative" ref={boxRef}>
      <button type="button" onClick={() => onOpenChange(!open)} className={TEXT_BUTTON} aria-haspopup="dialog" aria-expanded={open} aria-label="Block link" title={value ? `Link: ${value}` : 'Add a link'}>
        <Link2 className="h-3.5 w-3.5" aria-hidden="true" /> Link
      </button>
      {open && (
        <div ref={panelRef} role="dialog" aria-label="Block link" className={`absolute top-full mt-1.5 w-[300px] rounded-[10px] border border-border bg-white p-2 shadow-[0_8px_24px_rgba(16,20,30,0.22)] ${side === 'left' ? 'left-0' : 'right-0'}`}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onOpenChange(false); } }}>
          <div className="flex items-center gap-1.5">
            <input
              value={draft}
              onChange={(e) => { setDraft(e.target.value); setTyped(true); }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply(draft); } }}
              placeholder="/page or https://…"
              aria-label="Link address"
              className="h-8 min-w-0 flex-1 rounded-md border border-border bg-surface px-2 text-xs text-text-base focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <button type="button" onClick={() => apply(draft)} className="h-8 rounded-md px-2.5 text-xs font-semibold text-white" style={{ background: 'hsl(var(--editor-block))' }}>Done</button>
          </div>
          <PageSuggestions query={typed ? draft : ''} onPick={apply} max={6} />
        </div>
      )}
    </div>
  );
}
