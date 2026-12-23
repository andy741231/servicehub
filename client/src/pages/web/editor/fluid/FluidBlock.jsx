import { useRef, useCallback, useState, useEffect, useLayoutEffect } from 'react';
import { Rnd } from 'react-rnd';
import {
  Trash2, Copy, GripVertical, BringToFront, SendToBack, ArrowUpToLine, ArrowDownToLine, Scissors, ClipboardCopy, ClipboardPaste, Paintbrush, PaintBucket, CornerLeftUp, Link2, PencilLine, MoreHorizontal, SlidersHorizontal,
  Image as ImageIcon,
} from 'lucide-react';
import { useBlockClipboard } from '../blockClipboard.js';
import SiteBlock from '../../../../site/SiteBlock.jsx';
import { gridItemStyle as siteGridItemStyle } from '../../../../site/SiteSections.jsx';
import { SiteEditProvider } from '../siteEditBridge.jsx';
import EditorErrorBoundary from '../EditorErrorBoundary.jsx';
import { blockTypeLabel } from '../editorUtils.js';
import { PageSuggestions } from '../LinkPicker.jsx';
import EditorMenu, { usePressOutside, useSide } from '../EditorMenu.jsx';
import { CARD, ICON_BUTTON, TEXT_BUTTON, coveredTop, useFollowPage } from './pageControls.js';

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
  onOpenInspector,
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
  const endEditing = useCallback(() => setIsEditing(false), []);

  const fluid = { colStart: 1, colEnd: gridColumns + 1, rowStart: 1, rowEnd: 3, zIndex: 0, ...(placement || {}) };
  const itemStyle = flowStyle || siteGridItemStyle(fluid, gridColumns);

  // ── Pixel position for the react-rnd overlay ────────────────────────────
  const cellW = colWidth;
  const cellH = rowHeight + gapV;
  const pxX = (fluid.colStart - 1) * cellW;
  const pxW = (fluid.colEnd - fluid.colStart) * cellW - gapH;
  const pxY = (fluid.rowStart - 1) * cellH;
  const pxH = (fluid.rowEnd - fluid.rowStart) * cellH - gapV;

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
  // Whether the block renders inline-editable text (Image, Spacer, Divider,
  // Code… have none): Enter on the selected block edits it.
  const [hasText, setHasText] = useState(true);
  const [hasImage, setHasImage] = useState(false);
  useEffect(() => {
    if (!selected) return;
    setHasText(!!itemRef.current?.querySelector('[contenteditable]'));
    setHasImage(!!itemRef.current?.querySelector('[data-editable-image-trigger]'));
  }, [selected, block.content]);
  const getTextField = () => itemRef.current?.querySelector('[contenteditable="true"]');
  const editText = () => getTextField()?.focus({ preventScroll: true });
  const replaceImage = () => itemRef.current?.querySelector('[data-editable-image-trigger]')?.click();
  const focusBlock = () => {
    setTimeout(() => {
      if (!itemRef.current) return;
      if (itemRef.current.contains(itemRef.current.ownerDocument.activeElement)) return; // editing text inside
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
    // Natural content height: the bottom of the lowest child (the grid item
    // itself is stretched to its rows, so its own height says nothing).
    const top = el.getBoundingClientRect().top;
    let needed = 0;
    for (const child of el.children) {
      if (child.classList?.contains('site-editor-chrome')) continue;
      needed = Math.max(needed, child.getBoundingClientRect().bottom - top);
    }
    needed = Math.max(needed, mode === 'grow' ? el.scrollHeight : 0);
    if (needed <= 0) return;
    const rows = Math.max(1, Math.ceil((needed - 2 + gapV) / (rowHeight + gapV)));
    const newRowEnd = fluid.rowStart + rows;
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
      armRef.current = { until: Date.now() + 3000, mode: armRef.current.mode === 'fit' && Date.now() < armRef.current.until ? 'fit' : 'grow' };
    } else {
      return;
    }
    measureRef.current?.();
  }, [block.content]); // eslint-disable-line react-hooks/exhaustive-deps
  // Narrowing a block reflows its content (container queries: fewer cards
  // across, more lines of text), so it gets taller — grow it to fit, like an
  // edit. Grow only: a width change never shrinks a block's height. In another
  // view a block can have other columns (`layout`): looking at it there is no
  // change.
  const cols = `${fluid.colStart}-${fluid.colEnd}`;
  const seenColsRef = useRef({ layout, cols });
  useLayoutEffect(() => {
    const seen = seenColsRef.current;
    if (seen.layout === layout && seen.cols === cols) return;
    seenColsRef.current = { layout, cols };
    if (seen.layout !== layout) return;
    armRef.current = { until: Date.now() + 3000, mode: 'grow' };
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

  const atLeftEdge = fluid.colStart <= 1;
  const atRightEdge = fluid.colEnd >= gridColumns + 1;
  const corner = { width: '9px', height: '9px', background: '#fff', border: '2px solid hsl(var(--editor-block))', borderRadius: '2px', pointerEvents: 'auto', scale: 'var(--ui-scale, 1)' };
  const edge = 'calc(12px * var(--ui-scale, 1))';

  // Column mode snaps horizontally to whole columns.
  const resizeGrid = [Math.round(cellW * (columnCells || 1)), Math.round(cellH)];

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
    const rowStart = Math.max(1, Math.round(d.y / cellH) + 1);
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
    const step = Number(grid.dataset.rowStep) || cellH;
    const colStart = Math.min(cols + 1 - Math.min(spanCols, cols), Math.max(1, Math.floor(((pt.clientX - r.left) / r.width) * cols) + 1));
    return { sectionIndex: Number(target.dataset.sectionIndex), colStart, rowStart: Math.max(1, Math.floor((pt.clientY - r.top) / step) + 1) };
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
      horizontal: [...horizontalGuides].map((row) => Math.round((row - 1) * cellH)),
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
  const handleResizeStart = useCallback(() => {
    onSelect();
    onShowGrid();
  }, [onSelect, onShowGrid]);

  const resizedPlacement = (ref, position) => {
    const colStart = Math.min(Math.max(1, Math.round(position.x / cellW) + 1), gridColumns);
    const cols = Math.min(Math.max(1, Math.round((ref.offsetWidth + gapH) / cellW)), gridColumns + 1 - colStart);
    const rows = Math.max(1, Math.round((ref.offsetHeight + gapV) / cellH));
    const rowStart = Math.max(1, Math.round(position.y / cellH) + 1);
    return { colStart, colEnd: colStart + cols, rowStart, rowEnd: rowStart + rows };
  };

  const handleResizeStop = (e, dir, ref, delta, position) => {
    endGesture();
    commitPlacement(resizedPlacement(ref, position));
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
    const y = top >= highest ? 0 : Math.round(Math.max(0, (box.height > 3 * at.height ? Math.min(highest, box.bottom - at.height - 8) : box.bottom + 8) - top));
    rowShift.current = { x, y };
    row.style.translate = x || y ? `${x}px ${y}px` : '';
  });

  // ── Read-only (no editor chrome) ────────────────────────────────────────
  if (readOnly) {
    return <div style={itemStyle}><SiteBlock block={block} /></div>;
  }

  // Outline: selected → solid 2px (actions), hover → thin and faint (a
  // preview, distinct from "active"), inline text editing → dashed.
  const outlineStyle = isEditing
    ? { outline: '2px dashed hsl(var(--editor-block))', outlineOffset: '6px', borderRadius: '2px' }
    : selected
      ? { outline: '2px solid hsl(var(--editor-block))', outlineOffset: '6px', borderRadius: '2px' }
      : isHovered
        ? { outline: '1px solid hsl(var(--editor-block) / 0.45)', outlineOffset: '6px', borderRadius: '2px' }
        : { outline: '2px solid transparent', outlineOffset: '6px', borderRadius: '2px' };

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
      style={{ bottom: 'calc(100% + 6px)', transformOrigin: 'bottom left', '--tw-ring-color': 'hsl(var(--editor-block))' }}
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
          {hasImage && (
            <button type="button" onClick={replaceImage} aria-label="Replace image" title="Choose another photo" className={TEXT_BUTTON}>
              <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" /> {compact ? 'Replace' : 'Replace image'}
            </button>
          )}
          {linkField && !compact && (
            <QuickLink
              value={block.content?.[linkField]}
              onChange={(href) => onUpdateContent?.({ [linkField]: href })}
              open={linkOpen}
              onOpenChange={setLinkOpen}
            />
          )}
          {onOpenInspector && (
            <button type="button" onClick={() => onOpenInspector()} title="Content, design and position" aria-label="Block settings" className={TEXT_BUTTON}>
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
            <EditorMenu label="More block actions" title="Copy, paste, arrange" items={menu} className={`${ICON_BUTTON} aria-expanded:bg-surface-raised`}>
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
          ...outlineStyle,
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
          onAddNestedBlock={block.type === 'grid' && onAddNestedBlock ? (colIndex) => onAddNestedBlock(colIndex, 'text') : undefined}
        >
          <EditorErrorBoundary compact resetKey={block.content}>
            <SiteBlock block={block} />
          </EditorErrorBoundary>
        </SiteEditProvider>

        {/* Flow mode has no overlay layer — chrome lives on the block itself. */}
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
          // No `bounds`: react-rnd only computes them when the parent passes
          // `instanceof HTMLElement` — false for elements inside the canvas
          // iframe (different realm), which left the bounds at 0 and blocks
          // impossible to drag. Placement is clamped to the grid on drop.
          dragHandleClassName={selected ? 'fluid-drag-handle' : undefined}
          onDragStart={() => onSelect()}
          onDrag={handleDrag}
          onDragStop={handleDragStop}
          onResizeStart={handleResizeStart}
          onResize={(e, dir, ref, delta, position) => onLanding?.({ sectionIndex, ...resizedPlacement(ref, position) })}
          onResizeStop={handleResizeStop}
          enableResizing={(selected && !isEditing) && {
            top: true, right: true, bottom: true, left: true,
            topLeft: true, topRight: true, bottomLeft: true, bottomRight: true,
          }}
          resizeHandleClasses={{ right: 'fluid-resize-r', bottom: 'fluid-resize-b', bottomRight: 'fluid-resize-br' }}
          // Eight visible handles (Squarespace comparison P1-6): the edge
          // handles are full-length strips (easy to grab); a square marks the
          // middle of each, like the corners.
          resizeHandleComponent={Object.fromEntries(['top', 'right', 'bottom', 'left'].map((side) => [side, (
            <span
              aria-hidden="true"
              data-edge-handle={side}
              style={{ ...corner, position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', pointerEvents: 'none' }}
            />
          )]))}
          // Handles sit just outside the block, except at the canvas edges:
          // the canvas clips horizontal overflow (B16), which cut a full-width
          // block's side handle in half and hid its corner handles entirely.
          resizeHandleStyles={{
            top:    { height: edge, top: '-6px', cursor: 'ns-resize', pointerEvents: 'auto', background: 'transparent' },
            bottom: { height: edge, bottom: '-6px', cursor: 'ns-resize', pointerEvents: 'auto', background: 'transparent' },
            left:   { width: edge, left: atLeftEdge ? '0px' : '-6px', cursor: 'ew-resize', pointerEvents: 'auto', background: 'transparent' },
            right:  { width: edge, right: atRightEdge ? '0px' : '-6px', cursor: 'ew-resize', pointerEvents: 'auto', background: 'transparent' },
            topLeft:    { ...corner, top: '-11px', left: atLeftEdge ? '1px' : '-11px', cursor: 'nwse-resize' },
            topRight:   { ...corner, top: '-11px', right: atRightEdge ? '1px' : '-11px', cursor: 'nesw-resize' },
            bottomLeft: { ...corner, bottom: '-11px', left: atLeftEdge ? '1px' : '-11px', cursor: 'nesw-resize' },
            bottomRight:{ ...corner, bottom: '-11px', right: atRightEdge ? '1px' : '-11px', cursor: 'nwse-resize' },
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
          {/* The controls and the hover chip live in this overlay layer (above
              resize handles and content) so nothing covers them. */}
          {controls}
          {hoverLabel}
        </Rnd>
      )}
    </>
  );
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
      <button type="button" onClick={() => onOpenChange(!open)} className={`${TEXT_BUTTON} aria-expanded:bg-surface-raised`} aria-haspopup="dialog" aria-expanded={open} aria-label="Block link" title={value ? `Link: ${value}` : 'Add a link'}>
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
