import { useRef, useCallback, useState, useEffect, useLayoutEffect } from 'react';
import { Rnd } from 'react-rnd';
import {
  Trash2, Copy, GripVertical, ChevronDown, BringToFront, SendToBack, ArrowUpToLine, ArrowDownToLine, Scissors, ClipboardCopy, ClipboardPaste, Paintbrush, PaintBucket, CornerLeftUp, Link2, Check, Palette, AlignLeft, AlignCenter, AlignRight, PencilLine, MoreHorizontal,
  Image as ImageIcon,
} from 'lucide-react';
import { useBlockClipboard } from '../blockClipboard.js';
import SiteBlock from '../../../../site/SiteBlock.jsx';
import { gridItemStyle as siteGridItemStyle } from '../../../../site/SiteSections.jsx';
import { SiteEditProvider } from '../siteEditBridge.jsx';
import EditorErrorBoundary from '../EditorErrorBoundary.jsx';
import { blockTypeLabel, BUTTON_VARIANTS } from '../BlockSettingsPanel.jsx';
import { PageSuggestions } from '../LinkPicker.jsx';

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
  prototype = false,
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
  // any block that already overflowed).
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
    const changed = block.content !== seenContentRef.current;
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
  // edit. Grow only: a width change never shrinks a block's height.
  const seenColsRef = useRef(`${fluid.colStart}-${fluid.colEnd}`);
  useLayoutEffect(() => {
    const cols = `${fluid.colStart}-${fluid.colEnd}`;
    if (cols === seenColsRef.current) return;
    seenColsRef.current = cols;
    armRef.current = { until: Date.now() + 3000, mode: 'grow' };
    measureRef.current?.();
  }, [fluid.colStart, fluid.colEnd]);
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

  // Toolbar, drag handle and hover label sit just ABOVE the block so they
  // never cover its content. (Sections are separate stacking contexts and the
  // active one is raised — FluidSection — so chrome overlapping the previous
  // section stays on top and clickable.) Exceptions: blocks at the very top of
  // the page (above = under the editor toolbar) and the overlay-less mobile
  // flow — there the chrome goes inside, toolbar in the top-right corner.
  const chromeInside = !interactive || (sectionIndex === 0 && fluid.rowStart <= 1);
  // Hover name chip: above the block, or inside at the top-left (see
  // chromeInside). For a top-row block while its section's toolbars are
  // showing, those toolbars cover the block's top edge — the chip goes to
  // the bottom-left corner instead, clear of them.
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

  const handleDragStop = (e, d) => {
    if (!draggingRef.current) return; // a click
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

  // ── Layering ────────────────────────────────────────────────────────────
  const handleLayering = (action) => onLayer?.(action); // FluidSection.layerBlock
  const [openMenu, setOpenMenu] = useState(null); // 'arrange' | 'more' | null
  useEffect(() => { if (!selected) setOpenMenu(null); }, [selected]);
  // The four layer commands live in one "Arrange" menu (they were four
  // look-alike arrow buttons, easy to confuse with move up/down).
  const ARRANGE = [
    { label: 'Bring to front', Icon: ArrowUpToLine, onSelect: () => handleLayering('front') },
    { label: 'Bring forward', Icon: BringToFront, onSelect: () => handleLayering('forward') },
    { label: 'Send backward', Icon: SendToBack, onSelect: () => handleLayering('backward') },
    { label: 'Send to back', Icon: ArrowDownToLine, onSelect: () => handleLayering('back') },
  ];
  // "More": clipboard commands (WebEditor's in-app clipboard). Shortcuts
  // are listed in the keyboard help (EditorDialogs).
  const MORE = clipboard ? [
    { label: 'Cut', Icon: Scissors, shortcut: 'Ctrl+X', onSelect: () => clipboard.cutBlock(block.id) },
    { label: 'Copy', Icon: ClipboardCopy, shortcut: 'Ctrl+C', onSelect: () => clipboard.copyBlock(block.id) },
    { label: 'Paste below', Icon: ClipboardPaste, shortcut: 'Ctrl+V', onSelect: () => clipboard.pasteAfter(block.id), disabled: !clipboard.canPasteBlock },
    { separator: true },
    { label: 'Copy style', Icon: Paintbrush, shortcut: 'Ctrl+Alt+C', onSelect: () => clipboard.copyStyle(block.id) },
    { label: 'Paste style', Icon: PaintBucket, shortcut: 'Ctrl+Alt+V', onSelect: () => clipboard.pasteStyle(block.id), disabled: !clipboard.canPasteStyle },
  ] : null;
  // The block-name menu: clipboard and style, then the layer order for
  // freeform sections (Arrange used to be its own look-alike Layers button).
  // The prototype also folds the structural row actions in here — its toolbar
  // keeps only the direct edit action, Settings and this one menu.
  const arrange = interactive && onLayer ? ARRANGE : [];
  const MENU = (() => {
    const base = MORE || arrange.length
      ? [...(MORE || []), ...(MORE && arrange.length ? [{ separator: true }] : []), ...arrange]
      : [];
    if (!prototype) return base.length ? base : null;
    const structural = [
      ...(onSelectSection ? [{ label: 'Select section', Icon: CornerLeftUp, onSelect: onSelectSection }] : []),
      ...(onDuplicate ? [{ label: 'Duplicate block', Icon: Copy, onSelect: onDuplicate }] : []),
      ...(onDelete ? [{ label: 'Delete block', Icon: Trash2, onSelect: onDelete }] : []),
    ];
    const all = [...base, ...(base.length && structural.length ? [{ separator: true }] : []), ...structural];
    return all.length ? all : null;
  })();

  // Near the page's right edge the toolbar ran off the screen: slide the whole
  // row (grip + toolbar) left until it fits. Measured after every render; the
  // current shift is added back, so it settles in one step.
  const toolbarRef = useRef(null);
  const [toolbarShift, setToolbarShift] = useState(0);
  useLayoutEffect(() => {
    const el = toolbarRef.current;
    if (!el || chromeInside) { if (toolbarShift) setToolbarShift(0); return; }
    const over = el.getBoundingClientRect().right + toolbarShift - (el.ownerDocument.documentElement.clientWidth - 8);
    const next = over > 0 ? Math.ceil(over) : 0;
    if (next !== toolbarShift) setToolbarShift(next);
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
  const btn = 'w-8 h-8 flex items-center justify-center rounded-md text-text-base hover:bg-surface-raised';
  const textBtn = 'inline-flex items-center gap-1 h-8 px-2 rounded-md text-[12px] font-semibold text-text-base hover:bg-surface-raised whitespace-nowrap';

  const toolbar = selected && !isEditing && !dragging && (
    <div
      ref={toolbarRef}
      className={`site-editor-chrome site-editor-ui absolute z-[100] flex items-center gap-0.5 bg-white rounded-lg shadow-[0_2px_8px_rgba(16,20,30,0.15),0_1px_2px_rgba(16,20,30,0.08)] p-1 ${prototype ? 'prototype-block-actions' : ''}`}
      style={{ ...(chromeInside ? { top: 8, right: 8, transformOrigin: 'top right' } : { top: -46, left: 'calc(42px * var(--ui-scale, 1))', transformOrigin: 'bottom left', translate: `${-toolbarShift}px 0` }), pointerEvents: 'auto' }}
      role="toolbar"
      aria-label="Block actions"
      onMouseDown={(e) => e.stopPropagation()}
    >
      {prototype ? (
        <>
          {/* Prototype: one direct action first (edit the text / replace the
              image), then Settings, then a single ⋯ menu for everything else. */}
          {hasText && (
            <button type="button" onClick={editText} aria-label="Edit text" title="Edit text" className={textBtn}>
              <PencilLine className="w-3.5 h-3.5" aria-hidden="true" /> Edit text
            </button>
          )}
          {hasImage && (
            <button type="button" onClick={replaceImage} aria-label="Replace image" title="Replace image"
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md text-[12px] font-semibold text-white whitespace-nowrap"
              style={{ background: 'hsl(var(--editor-block))' }}>
              <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" /> Replace image
            </button>
          )}
          {onOpenInspector && (
            <button onClick={() => onOpenInspector?.()} title="Content, design and position" aria-label="Block settings" className={textBtn}>
              Settings
            </button>
          )}
          {MENU && (
            <ToolbarMenu
              label="More block actions"
              title="Section, clipboard, style and arrange actions"
              Icon={MoreHorizontal}
              items={MENU}
              btn={btn}
              wide
              open={openMenu === 'more'}
              onOpenChange={(v) => setOpenMenu(v ? 'more' : null)}
              restoreFocus={prototype}
            />
          )}
        </>
      ) : (
        <>
      {/* One pill (UX plan 1.7): the block's name opens its menu (clipboard,
          style, arrange); "Section" walks up to the parent section; Settings
          opens the inspector. Words for the rare/ambiguous actions, icons
          only for the universal ones (edit text, duplicate, delete). */}
      {MENU && (
        <ToolbarMenu
          label="More block actions"
          title="Cut, copy, paste, copy style, arrange"
          text={typeLabel}
          items={MENU}
          btn={btn}
          wide
          open={openMenu === 'more'}
          onOpenChange={(v) => setOpenMenu(v ? 'more' : null)}
        />
      )}
      {onSelectSection && (
        <button onClick={onSelectSection} title="Select this block's section (Esc)" aria-label="Select section" className={textBtn}>
          <CornerLeftUp className="w-3.5 h-3.5" aria-hidden="true" /> Section
        </button>
      )}
      {/* Per-block controls (Squarespace comparison P2-10): what you'd
          otherwise open Settings for — style, alignment and link on a Button,
          the link on an Image. */}
      {block.type === 'button' && (
        <>
          <ToolbarMenu
            label="Button style"
            title="Button style"
            text={null}
            Icon={Palette}
            items={BUTTON_VARIANTS.map(([v, name]) => ({ label: name, Icon: (block.content?.buttonVariant || 'gold') === v ? Check : Blank, onSelect: () => onUpdateContent?.({ buttonVariant: v }) }))}
            btn={btn}
            open={openMenu === 'style'}
            onOpenChange={(v) => setOpenMenu(v ? 'style' : null)}
          />
          <ToolbarMenu
            label="Button alignment"
            title="Align the button"
            text={null}
            Icon={({ className }) => { const A = { left: AlignLeft, right: AlignRight }[block.content?.align] || AlignCenter; return <A className={className} />; }}
            items={[['left', 'Left', AlignLeft], ['center', 'Center', AlignCenter], ['right', 'Right', AlignRight]].map(([v, name, I]) => ({ label: name, Icon: (block.content?.align || 'center') === v ? Check : I, onSelect: () => onUpdateContent?.({ align: v }) }))}
            btn={btn}
            open={openMenu === 'align'}
            onOpenChange={(v) => setOpenMenu(v ? 'align' : null)}
          />
        </>
      )}
      {(block.type === 'button' || block.type === 'image') && (
        <QuickLink
          value={block.type === 'button' ? block.content?.buttonLink : block.content?.link}
          onChange={(href) => onUpdateContent?.(block.type === 'button' ? { buttonLink: href } : { link: href })}
          open={openMenu === 'link'}
          onOpenChange={(v) => setOpenMenu(v ? 'link' : null)}
          textBtn={textBtn}
        />
      )}
      <button onClick={() => onOpenInspector?.()} title="Content, design and position" aria-label="Block settings" className={textBtn}>
        Settings
      </button>
      <span className="w-px h-5 bg-border mx-0.5" aria-hidden="true" />
      <button onClick={onDuplicate} title="Duplicate" aria-label="Duplicate block" className={btn}><Copy className="w-4 h-4" /></button>
      <button onClick={onDelete} title="Delete" aria-label="Delete block" className={btn} style={{ color: 'hsl(var(--danger, 0 84% 60%))' }}><Trash2 className="w-4 h-4" /></button>
        </>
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
        {!interactive && toolbar}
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
              onSelect(e.metaKey || e.ctrlKey);
              focusBlock();
            }}
          />
          {/* Toolbar + hover label live in this overlay layer (above resize
              handles and content) so nothing covers them. */}
          {toolbar}
          {hoverLabel}
          {/* Drag handle — keeps pointer events while the overlay body doesn't.
              It sits at the left end of the toolbar row (its own grip, as in the
              reference): centred above the block, it was hidden under the
              toolbar on narrow blocks (one column of three or six). */}
          {selected && !isEditing && (
            <div
              className="fluid-drag-handle site-editor-chrome site-editor-ui absolute flex items-center justify-center w-9 h-10 text-white rounded-lg shadow-lg cursor-grab active:cursor-grabbing"
              style={{ background: 'hsl(var(--editor-block))', pointerEvents: 'auto', ...(chromeInside ? { top: 56, left: 8, transformOrigin: 'top left' } : { top: -46, left: 0, transformOrigin: 'bottom left', translate: `${-toolbarShift}px 0` }) }}
              title="Drag to move"
              onMouseDown={(e) => e.preventDefault()} // no text selection while dragging
            >
              <GripVertical className="w-4 h-4" />
            </div>
          )}
        </Rnd>
      )}
    </>
  );
}

/**
 * Menus inside the canvas open rightwards; near the canvas's right edge that
 * ran past it and the iframe clipped them (X1). After opening, measure the
 * menu against its own document and open leftwards instead when it doesn't
 * fit. Returns true when the menu should be right-aligned.
 */
export function useMenuFlip(open, menuRef) {
  const [alignRight, setAlignRight] = useState(false);
  useLayoutEffect(() => {
    if (!open) { setAlignRight(false); return; }
    const el = menuRef.current;
    if (!el) return;
    const viewW = el.ownerDocument.documentElement.clientWidth;
    if (el.getBoundingClientRect().right > viewW - 8) setAlignRight(true);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return alignRight;
}

/**
 * A toolbar button with a dropdown menu (Arrange, More). Lives in the canvas
 * iframe, so it listens on its own document for outside clicks. Items:
 * { label, Icon, onSelect, disabled?, shortcut? } or { separator: true }.
 */
const Blank = ({ className }) => <span className={className} aria-hidden="true" />;

/**
 * Link popover on the block toolbar (Squarespace comparison P2-10): a URL
 * field plus the site's pages (P1-4). Enter or Done applies; Esc closes.
 */
function QuickLink({ value, onChange, open, onOpenChange, textBtn }) {
  const boxRef = useRef(null);
  const [draft, setDraft] = useState(value || '');
  const [typed, setTyped] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    setDraft(value || '');
    setTyped(false);
    const box = boxRef.current;
    setTimeout(() => box?.querySelector('input')?.select(), 0);
    const doc = box?.ownerDocument;
    const onDown = (e) => { if (!box?.contains(e.target)) onOpenChange(false); };
    doc?.addEventListener('mousedown', onDown, true);
    return () => doc?.removeEventListener('mousedown', onDown, true);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const apply = (href) => { onChange(String(href).trim()); onOpenChange(false); };
  return (
    <div className="relative" ref={boxRef}>
      <button type="button" onClick={() => onOpenChange(!open)} className={textBtn} aria-haspopup="dialog" aria-expanded={open} aria-label="Block link" title={value ? `Link: ${value}` : 'Add a link'}>
        <Link2 className="w-3.5 h-3.5" aria-hidden="true" /> Link
      </button>
      {open && (
        <div role="dialog" aria-label="Block link" className="absolute left-0 top-full mt-1 w-[300px] rounded-lg bg-white p-2 shadow-[0_4px_16px_rgba(16,20,30,0.18)]"
          onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onOpenChange(false); } }}>
          <div className="flex items-center gap-1.5">
            <input
              value={draft}
              onChange={(e) => { setDraft(e.target.value); setTyped(true); }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply(draft); } }}
              placeholder="/page or https://…"
              aria-label="Link address"
              className="flex-1 min-w-0 h-8 px-2 text-xs border border-border rounded-md bg-surface text-text-base focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <button type="button" onClick={() => apply(draft)} className="h-8 px-2.5 rounded-md text-xs font-semibold text-white" style={{ background: 'hsl(var(--editor-block))' }}>Done</button>
          </div>
          <PageSuggestions query={typed ? draft : ''} onPick={apply} max={6} />
        </div>
      )}
    </div>
  );
}

function ToolbarMenu({ label, title, Icon, text, items, btn, open, onOpenChange, wide = false, restoreFocus = false }) {
  const boxRef = useRef(null);
  const menuRef = useRef(null);
  const alignRight = useMenuFlip(open, menuRef);
  useEffect(() => {
    if (!open) return undefined;
    const box = boxRef.current;
    const doc = box?.ownerDocument;
    box?.querySelector('[role="menuitem"]:not([disabled])')?.focus();
    const onDown = (e) => { if (!box?.contains(e.target)) onOpenChange(false); };
    doc?.addEventListener('mousedown', onDown, true);
    return () => doc?.removeEventListener('mousedown', onDown, true);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const onKeyDown = (e) => {
    // Closed: let keys through (Esc then walks the selection up as usual).
    if (!open) return;
    const list = [...(boxRef.current?.querySelectorAll('[role="menuitem"]:not([disabled])') || [])];
    const i = list.indexOf(e.target.ownerDocument.activeElement);
    if (e.key === 'Escape') { e.stopPropagation(); onOpenChange(false); boxRef.current?.querySelector('[aria-haspopup]')?.focus(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); list[(i + 1) % list.length]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); list[(i - 1 + list.length) % list.length]?.focus(); }
  };
  return (
    <div className="relative" ref={boxRef} onKeyDown={onKeyDown}>
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        title={title}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        className={text
          ? `inline-flex items-center gap-1 h-8 pl-2 pr-1.5 rounded-md text-[12px] font-semibold text-white whitespace-nowrap ${open ? 'opacity-90' : ''}`
          : `${btn} ${open ? 'bg-surface-raised' : ''}`}
        style={text ? { background: 'hsl(var(--editor-block))' } : undefined}
      >
        {text ? <>{text}<ChevronDown className="w-3.5 h-3.5 opacity-80" aria-hidden="true" /></> : <Icon className="w-4 h-4" />}
      </button>
      {open && (
        <div ref={menuRef} role="menu" aria-label={label} className={`absolute ${alignRight ? 'right-0' : 'left-0'} top-full mt-1 ${wide ? 'min-w-[220px]' : 'min-w-[170px]'} rounded-lg bg-white p-1 shadow-[0_4px_16px_rgba(16,20,30,0.18)]`}>
          {items.map((item, idx) => (item.separator ? (
            <div key={`sep-${idx}`} role="separator" className="my-1 h-px bg-border" />
          ) : (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => { onOpenChange(false); if (restoreFocus) boxRef.current?.querySelector('[aria-haspopup]')?.focus({ preventScroll: true }); item.onSelect(); }}
              className="w-full flex items-center gap-2 px-2.5 min-h-[32px] rounded-md text-xs font-medium text-text-base text-left hover:bg-surface-raised focus:bg-surface-raised focus:outline-none disabled:opacity-40 disabled:hover:bg-transparent"
            >
              <item.Icon className="w-4 h-4 text-muted" aria-hidden="true" />
              <span className="flex-1">{item.label}</span>
              {item.shortcut && <kbd className="text-[10px] font-sans text-muted">{item.shortcut}</kbd>}
            </button>
          )))}
        </div>
      )}
    </div>
  );
}
