import { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { Smartphone, RotateCcw, EyeOff } from 'lucide-react';
import { missingMedia, sectionLabel } from '../editorUtils.js';
import { sectionTextTone } from '../../../../site/textTone.js';

import FluidBlock from './FluidBlock.jsx';
import SectionControls from './SectionControls.jsx';
import SectionHeightHandle from './SectionHeightHandle.jsx';
import { CARD, TEXT_BUTTON } from './pageControls.js';
import PhotoPrompt, { SamplePhoto } from '../PhotoPrompt.jsx';
import { BackgroundButton } from './CornerChip.jsx';
import { gridRows, rowHeightsOf, sameHeights } from './gridRows.js';
import { layerOrder } from '../blockPanelRules.js';
import { drawShare, drawnShare, heightOf, isShareOfScreen, shareFor, shareName, shareOf } from '../shareOfScreen.js';
import { sectionColumns, restack, columnSpan, shortenBlock } from './columnLayout.js';
import {
  fluidGridMetrics, sectionBoxStyle, sectionHeight, sectionHeightPatch, sectionAlignStyle, isMobileAuto, mobileAutoFlow, setsOwnHeight,
  sectionContentWidthStyle, sectionWidth, sectionWidthAttr, sectionOverlayAlpha, SectionVideo, SectionGround, hasGround, onGroundStyle, growingRows,
} from '../../../../site/SiteSections.jsx';

const DEFAULT_CFG = {
  gridColumns: 24,
  rowHeight: 80,
  gap: { horizontal: 8, vertical: 8 },
  fillScreen: false,
  minHeight: 320,
  verticalAlignment: 'top',
};

const overlapsColumns = (a, b) => a.colStart < b.colEnd && b.colStart < a.colEnd;

/**
 * A slideshow or a parallax alone in its section, from edge to edge: nothing
 * of a background would show (its photos are the block's own). One that is set
 * all the same can still be changed.
 */
function coversSection(section) {
  const [only, ...others] = section.blocks || [];
  const cfg = section.fluidConfig || {};
  return !!only && !others.length && setsOwnHeight(only)
    && (only.fluid?.colStart ?? 1) <= 1 && (only.fluid?.colEnd ?? 25) > (cfg.gridColumns || 24)
    && sectionWidth(cfg).mode === 'full'
    && !['paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight'].some((side) => section[side])
    && !section.backgroundColor && !cfg.theme && !cfg.backgroundImage && !cfg.backgroundVideo && !cfg.divider;
}

/**
 * FluidSection — one page section on the editor canvas.
 *
 * Desktop (and customised mobile) layouts are a CSS grid: blocks sit at grid
 * coordinates and are dragged/resized on it. A mobile layout nobody has
 * customised is "auto": the same stacked flow the public site renders
 * (src/site/SiteSections.jsx), shown read-only until the user chooses to
 * customise it.
 *
 * Sizing/placement comes from the shared site layout helpers so blocks sit
 * exactly where they will on the published page. Selection state is owned by
 * WebEditor (the inspector shows the selected section/block).
 */
export default function FluidSection({
  section: savedSection,
  sectionIndex,
  selected,
  selectedBlockIds,
  onSelectSection,
  onSelectBlock,
  onClearSelection,
  onUpdateBlock,
  onUpdateSection,
  onDeleteBlock,
  onDuplicateBlock,
  hovered = false, // the pointer is over this section (tracked by WebEditor)
  controlsVisible = false, // show this section's controls (hovered, else selected — WebEditor)
  controls = null, // handlers for SectionControls
  backgroundOpen = false, // its background is being edited (BackgroundPopover)
  layoutsOpen = false, // its layouts are being looked at (LayoutsPopover)
  settingsOf = null, // what the open settings are of: 'section:2', 'block:…'
  targeted = false, // the Add Block panel is adding to this section
  onHoverChange,
  onUpdateBlockContent,
  onAddNestedBlock,
  onBlockSettings, // (blockId) → open its settings, or shut them
  onDropBlock,
  onMoveBlockToSection,
  onMovePreview, // ({ fromS, bIdx, sectionIndex, colStart, rowStart } | null) — dragging over another section
  under = 0, // the height of the shaped edge above it, which its background reaches up under
  incoming = null, // placement of a block dragged here from another section, or being placed in the settings
  isJustAdded,
  isRestored,
  isLastSection,
  viewport = 'desktop',
  readOnly,
  compact = false, // a phone: fewer, larger controls (the phone view has them too)
}) {
  const isMobile = viewport === 'mobile';
  // While its height is dragged, the section is laid out at the height being
  // tried out (saved on release: one undo step).
  const sectionRef = useRef(null);
  const [tryHeight, setTryHeight] = useState(null);
  const savedCfg = savedSection.fluidConfig || DEFAULT_CFG;
  const sectionRefId = savedSection.id ?? sectionIndex; // finds it wherever it is by then
  // Alone in its section, a parallax is what makes it as high as it is: then
  // pulling the section's edge pulls the block's (shareOfScreen.js).
  const filler = !isMobile && isShareOfScreen(savedSection.blocks?.[0]) && fluidGridMetrics({ ...savedSection, fluidConfig: savedCfg }).hugs ? savedSection.blocks[0] : null;
  const cfg = tryHeight == null || filler ? savedCfg : { ...savedCfg, ...sectionHeightPatch(tryHeight, { mobile: isMobile }) };
  const section = cfg === savedCfg ? savedSection : { ...savedSection, fluidConfig: cfg };
  const align = sectionAlignStyle(cfg, { mobile: isMobile });
  const waitingFor = missingMedia(savedSection); // 'image' | 'video' | null
  // Just answered: "Edit background" takes the place of "Add photo", and the keyboard with it.
  const [answered, setAnswered] = useState(false);
  useEffect(() => { if (answered) setAnswered(false); }, [answered]);
  const answer = (patch) => {
    setAnswered(true);
    onSelectSection(sectionIndex);
    onUpdateSection(savedSection.id ?? sectionIndex, (now) => ({ fluidConfig: { ...now.fluidConfig, wantsMedia: undefined, ...patch } }));
  };
  const blocks = section.blocks || [];
  const mobileAuto = isMobile && isMobileAuto(blocks);

  const [showGrid, setShowGrid] = useState(false);
  // Same grid metrics as the public renderer, so blocks sit exactly where they
  // will on the site. While dragging/resizing, two extra rows give room below
  // — except when the content is centred or at the bottom of a taller section:
  // more rows would move the grid under the pointer, and there is room already.
  const metrics = fluidGridMetrics({ ...section, fluidConfig: cfg }, { mobile: isMobile, extraRows: showGrid && !align.box.display ? 2 : 0 });
  const { columns: gridColumns, rowHeight, gapH, gapV, placements } = metrics;
  const layoutKey = isMobile ? 'fluidMobile' : 'fluid';
  // Column mode (fluidConfig.columns): blocks snap to columns and stack in
  // them (columnLayout.js). Desktop only — phones keep the auto-stack.
  const columns = isMobile ? null : sectionColumns(section);
  const colSpanCells = columns ? columnSpan(columns, gridColumns) : 1;

  // The block under the pointer, if any (FluidBlock reports it): a hovered
  // block owns the hover preview, so the section doesn't show its own.
  const [hoveredBlockId, setHoveredBlockId] = useState(null);
  const onBlockHover = (id, on) => setHoveredBlockId((cur) => (on ? id : cur === id ? null : cur));
  const [guides, setGuides] = useState({ vertical: [], horizontal: [] });
  // Dragging / resizing one of this section's blocks, and where it will land.
  const [moving, setMoving] = useState(false);
  const [landing, setLanding] = useState(null);
  const gridRef = useRef(null);
  const [colWidth, setColWidth] = useState(40);

  const hasSelectedBlock = blocks.some((b) => selectedBlockIds?.has(b.id));

  // Rows that have grown with what is in them (gridRows.js), or null.
  const [rowHeights, setRowHeights] = useState(null);
  const rows = gridRows(mobileAuto ? null : rowHeights, rowHeight + gapV, gapV);

  // Measure the columns and rows from the grid itself — again when a block is
  // on other rows: then it can be as high as before with its rows elsewhere.
  const layoutNow = blocks.map((b, i) => `${b.id} ${placements[i].rowStart} ${placements[i].rowEnd}`).join();
  useLayoutEffect(() => {
    const el = gridRef.current;
    if (!el || mobileAuto) return undefined;
    const measure = () => {
      const w = el.clientWidth || 960;
      setColWidth((w + gapH) / gridColumns); // each column = (totalWidth + gap) / cols
      const now = rowHeightsOf(el, rowHeight);
      setRowHeights((old) => (sameHeights(old, now) ? old : now));
    };
    measure();
    // The canvas is an iframe — use its realm's ResizeObserver.
    const RO = el.ownerDocument.defaultView?.ResizeObserver || ResizeObserver;
    const ro = new RO(measure);
    ro.observe(el);
    // A row can grow into the empty one below it: then only its blocks change size.
    el.querySelectorAll(':scope > [data-block-index]').forEach((n) => ro.observe(n));
    return () => ro.disconnect();
  }, [gridColumns, gapH, rowHeight, mobileAuto, layoutNow]);

  // "G" key toggles grid overlay
  useEffect(() => {
    if (readOnly) return undefined;
    const onKey = (e) => {
      if (e.key === 'g' || e.key === 'G') {
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable) return;
        setShowGrid((s) => !s);
      }
    };
    // Listen in the editor window and in the canvas iframe.
    const canvasWin = gridRef.current?.ownerDocument?.defaultView;
    window.addEventListener('keydown', onKey);
    if (canvasWin && canvasWin !== window) canvasWin.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (canvasWin && canvasWin !== window) canvasWin.removeEventListener('keydown', onKey);
    };
  }, [readOnly]);

  // ── Layout updates ──────────────────────────────────────────────────────
  /** Write placements for every block at once (one undo step). */
  // opts.auto: an automatic consequence (a block fitting its content), not
  // a user action — the editor folds it into the last history step.
  const writePlacements = (next, opts) => {
    const placed = new Map(blocks.map((b, i) => [b.id ?? i, next[i]]));
    onUpdateSection(sectionRefId, (now) => ({
      blocks: (now.blocks || []).map((b, i) => (placed.has(b.id ?? i) ? { ...b, [layoutKey]: placed.get(b.id ?? i) } : b)),
    }), opts);
  };

  /** Move/resize one block. On mobile this also freezes the other blocks'
   *  current positions, so customising one block doesn't reshuffle the rest. */
  const updatePlacement = (bIdx, updates) => {
    const current = placements.map((p, i) => (blocks[i][layoutKey] ? blocks[i][layoutKey] : p));
    if (columns) {
      // Locked into a column: snap, insert at the drop row, push the rest down.
      writePlacements(restack(current.map((p, i) => (i === bIdx ? { ...p, ...updates } : p)), columns, gridColumns, { movedIndex: bIdx }));
      return;
    }
    if (isMobile && blocks.some((b) => !b.fluidMobile)) {
      writePlacements(current.map((p, i) => (i === bIdx ? { ...p, ...updates } : p)));
      return;
    }
    onUpdateBlock(sectionIndex, bIdx, { [layoutKey]: { ...current[bIdx], ...updates } });
  };

  /** Show where a dragged / resized block will land — exactly what the drop
   *  writes, so column sections show the snapped, stacked slot. */
  const previewLanding = (bIdx, at) => {
    const elsewhere = at && at.sectionIndex !== sectionIndex;
    onMovePreview?.(elsewhere ? { fromS: sectionIndex, bIdx, ...at } : null);
    if (!at || elsewhere) { setLanding(null); return; }
    let next = at;
    if (columns) next = restack(placements.map((p, i) => (i === bIdx ? { ...p, ...at } : p)), columns, gridColumns, { movedIndex: bIdx })[bIdx];
    setLanding((cur) => (cur && ['colStart', 'colEnd', 'rowStart', 'rowEnd'].every((k) => cur[k] === next[k]) ? cur : next));
  };
  const landingBox = landing || incoming;

  /** Auto-grow: content outgrew the block → extend it and push blocks that
   *  sit below it (in overlapping columns) down by the same amount.
   *  Requests from one render (e.g. several blocks of a freshly inserted
   *  section fitting themselves at once) are batched into a single update —
   *  applied one by one they'd each start from the same stale layout. Each
   *  block has its own ResizeObserver, whose callbacks can each end up in a
   *  batch of their own before React renders: a later batch starts from what
   *  the earlier one wrote (`writtenRef`), or it would undo it. */
  const growQueueRef = useRef([]);
  const writtenRef = useRef({ from: savedSection, placements: null });
  if (writtenRef.current.from !== savedSection) writtenRef.current = { from: savedSection, placements: null };
  const growBlock = (bIdx, newRowEnd, { shrink = false } = {}) => {
    if (isRestored?.()) return; // after Undo everything is as tall as it was
    growQueueRef.current.push({ bIdx, newRowEnd, shrink });
    if (growQueueRef.current.length > 1) return; // flush already scheduled
    queueMicrotask(() => {
      const requests = growQueueRef.current;
      growQueueRef.current = [];
      const pending = writtenRef.current.from === savedSection ? writtenRef.current.placements : null;
      const next = placements.map((p, i) => ({ ...(pending?.[i] || blocks[i][layoutKey] || p) }));
      const write = (list) => { writtenRef.current = { from: savedSection, placements: list }; writePlacements(list, { auto: true }); };
      if (columns) {
        // Column stacks: change the heights, then re-derive the rows.
        let changedCols = false;
        for (const { bIdx: i, newRowEnd: wanted, shrink } of requests) {
          const t = next[i];
          const end = t.rowStart + (wanted - placements[i].rowStart);
          if (end > t.rowEnd || (shrink && end < t.rowEnd)) { t.rowEnd = Math.max(t.rowStart + 1, end); changedCols = true; }
        }
        if (changedCols) write(restack(next, columns, gridColumns));
        return;
      }
      // Top-most first, so pushes cascade downwards correctly.
      requests.sort((a, b) => next[a.bIdx].rowStart - next[b.bIdx].rowStart);
      let changed = false;
      for (const { bIdx: i, newRowEnd: wanted, shrink } of requests) {
        const target = next[i];
        const delta = (target.rowStart + (wanted - placements[i].rowStart)) - target.rowEnd;
        if (delta < 0 && shrink) {
          // Fit a just-inserted block to its content.
          shortenBlock(next, i, Math.max(target.rowStart + 1, target.rowEnd + delta)).forEach((p, j) => { next[j] = p; });
          changed = true;
          continue;
        }
        if (delta <= 0) continue;
        const oldEnd = target.rowEnd;
        target.rowEnd += delta;
        next.forEach((p, j) => {
          if (j !== i && p.rowStart >= oldEnd && overlapsColumns(p, target)) {
            p.rowStart += delta;
            p.rowEnd += delta;
          }
        });
        changed = true;
      }
      if (changed) write(next);
    });
  };

  /** Turn the auto-stacked mobile flow into an editable grid, sizing each
   *  block from its measured height so nothing overlaps. */
  const customizeMobile = () => {
    const flow = mobileAutoFlow(section);
    const items = gridRef.current ? [...gridRef.current.querySelectorAll(':scope > [data-block-index]')] : [];
    const heights = new Map(items.map((el) => [Number(el.dataset.blockIndex), el.getBoundingClientRect().height]));
    const next = new Array(blocks.length);
    let cursor = Math.min(...placements.map((p) => p.rowStart), Infinity);
    if (!Number.isFinite(cursor)) cursor = 1;
    for (const i of flow.order) {
      const minSpan = setsOwnHeight(blocks[i]) ? 1 : Math.max(1, placements[i].rowEnd - placements[i].rowStart);
      const h = heights.get(i) || 0;
      const span = Math.max(minSpan, Math.ceil((h + gapV) / (rowHeight + gapV)));
      next[i] = { ...placements[i], rowStart: cursor, rowEnd: cursor + span };
      cursor += span;
    }
    writePlacements(next);
  };

  /** Layering. Layers are kept as 0…n-1 within the section — never negative:
   *  a negative z-index paints the block behind the page background on the
   *  public site (invisible) and under the grid in the editor (unclickable). */
  const layerBlock = (bIdx, action) => {
    const current = placements.map((p, i) => ({ ...(blocks[i][layoutKey] ? blocks[i][layoutKey] : p) }));
    layerOrder(current.map((p) => p.zIndex ?? 0), bIdx, action).forEach((z, i) => { current[i].zIndex = z; });
    writePlacements(current);
  };

  const resetMobileToAuto = () => {
    onUpdateSection(sectionIndex, { blocks: blocks.map((b) => ({ ...b, fluidMobile: null })) });
  };

  // ── Rendering ───────────────────────────────────────────────────────────
  // At a shaped edge the background is a layer of its own, as on the site: the
  // shape cuts that, never a block being moved or a control.
  const ground = hasGround(section, under);
  const sectionStyle = { ...sectionBoxStyle(section), minHeight: sectionHeight(cfg, { mobile: isMobile }).minHeight, ...align.box, ...(ground ? onGroundStyle(section) : {}) };
  const flow = mobileAuto ? mobileAutoFlow(section) : null;
  // isolation: own stacking context, so blocks with a negative layer (older
  // data) still render above the section and stay clickable.
  const gridStyle = mobileAuto
    ? { ...flow.containerStyle, position: 'relative', isolation: 'isolate' }
    : { ...metrics.gridStyle, ...growingRows(metrics), position: 'relative', isolation: 'isolate' };

  // ── Chrome model (the Squarespace model) ───────────────────────────────
  // The section under the pointer shows its controls on itself (top-left
  // "+ Add block", top-right "Settings" card — SectionControls) and a
  // faint indigo outline; moving to another section moves them there. With
  // the pointer off the page, the selected section keeps them. Selected: a
  // solid outline; targeted by Add Block: dashed. Blocks keep their own teal
  // chrome.
  const actionsVisible = selected && !hasSelectedBlock;
  const previewVisible = hovered && !selected;
  // visibility (not just opacity): hidden controls must also leave the Tab
  // order — keyboard users tabbed through invisible buttons before a
  // section's first block.
  const chromeStyle = { opacity: actionsVisible ? 1 : 0, pointerEvents: actionsVisible ? 'auto' : 'none', visibility: actionsVisible ? 'visible' : 'hidden' };
  // Hidden on the public site (fluidConfig.hidden; SiteSections skips it).
  const hidden = !!cfg?.hidden;
  // What lies in the bottom-left corner, one above the other: the phone view's
  // own button, "Hidden on the site", "Add photo" or "Edit background".
  const phoneRow = isMobile && blocks.length > 0 ? 8 + 40 + 8 : 0;
  const cornerAt = (px) => `calc(12px + ${px}px * var(--ui-scale, 1))`;
  const corner = { bottom: cornerAt(phoneRow + (hidden ? 28 + 8 : 0)), compact: compact || isMobile, beside: controlsVisible };

  const sectionAccessibleName = sectionLabel(section, sectionIndex) + (blocks.length > 0 ? `, ${blocks.length} block${blocks.length !== 1 ? 's' : ''}` : '');

  // Hovered = the pointer is anywhere in the section, blocks included (as in
  // Squarespace: pointing at a block still shows its section's controls).
  const [pointerIn, setPointerIn] = useState(false);
  const selfHovered = pointerIn;
  const hoverRef = useRef(onHoverChange);
  hoverRef.current = onHoverChange;
  useEffect(() => { hoverRef.current?.(sectionIndex, selfHovered); }, [selfHovered, sectionIndex]);
  useEffect(() => () => hoverRef.current?.(sectionIndex, false), [sectionIndex]);

  const renderBlock = (block, bIdx) => (
    <FluidBlock
      key={block.id || bIdx}
      block={block}
      blockIndex={bIdx}
      sectionIndex={sectionIndex}
      fluid={placements[bIdx]}
      layout={layoutKey}
      flowStyle={mobileAuto ? flow.itemStyle(bIdx) : null}
      gridColumns={gridColumns}
      rowHeight={rowHeight}
      gapH={gapH}
      gapV={gapV}
      rows={rows}
      colWidth={colWidth}
      selected={selectedBlockIds?.has(block.id) ?? false}
      sectionActive={controlsVisible}
      onHoverChange={(on) => onBlockHover(block.id, on)}
      readOnly={readOnly}
      onSelect={(additive) => onSelectBlock(block.id, { additive })}
      onClearSelection={onClearSelection}
      onUpdate={(updates) => updatePlacement(bIdx, updates)}
      onLayer={columns ? undefined : (action) => layerBlock(bIdx, action)}
      columnCells={columns ? colSpanCells : null}
      onMoveToSection={!isMobile && onMoveBlockToSection ? (target) => onMoveBlockToSection(sectionIndex, bIdx, target) : undefined}
      onGrow={(newRowEnd) => growBlock(bIdx, newRowEnd)}
      onFit={(newRowEnd) => growBlock(bIdx, newRowEnd, { shrink: true })}
      onUpdateContent={(updates) => onUpdateBlockContent(sectionIndex, block.id ?? bIdx, updates)}
      onAddNestedBlock={(colIndex, type) => onAddNestedBlock?.(sectionIndex, bIdx, colIndex, type)}
      onDelete={() => onDeleteBlock(sectionIndex, bIdx)}
      onDuplicate={() => onDuplicateBlock(sectionIndex, bIdx)}
      onSettings={onBlockSettings && (() => onBlockSettings(block.id))}
      settingsOpen={settingsOf === `block:${block.id}`}
      onSelectSection={() => onSelectSection(sectionIndex)}
      onLanding={(at) => previewLanding(bIdx, at)}
      onShowGrid={() => { setShowGrid(true); setMoving(true); }}
      onHideGrid={() => { setShowGrid(false); setMoving(false); setGuides({ vertical: [], horizontal: [] }); }}
      onGuidesChange={setGuides}
      allBlocks={blocks}
      allPlacements={placements}
      viewport={viewport}
      autoFit={isJustAdded ? isJustAdded(block.id) : false}
      compact={compact || isMobile}
    />
  );

  // ── Drag a block in from the block picker ──────────────────────────────
  // Drop preview: a full-width bar at the row under the cursor. The whole
  // section takes the drop, so the empty part of a tall one does too; how far
  // down it lands is limited to the space the section has.
  const [dropRow, setDropRow] = useState(null);
  const DRAG_TYPE = 'application/x-site-block';
  const isBlockDrag = (e) => Array.from(e.dataTransfer?.types || []).includes(DRAG_TYPE);
  const rowFromEvent = (e) => {
    const top = gridRef.current.getBoundingClientRect().top;
    const room = sectionRef.current.getBoundingClientRect().bottom - (Number(sectionStyle.paddingBottom) || 0) - top;
    const lastRow = Math.max(metrics.rows, rows.at(room + gapV) - 1);
    return Math.min(lastRow, Math.max(1, rows.at(e.clientY - top)));
  };
  // Column mode: which column (0-based) the pointer is over.
  const [dropCol, setDropCol] = useState(null);
  // Column mode: the column index (0…columns-1). Freeform: the grid column
  // under the pointer (0…gridColumns-1), where a natural-size block centres.
  const colFromEvent = (e) => {
    const n = columns || gridColumns;
    const rect = gridRef.current.getBoundingClientRect();
    return Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - rect.left) / rect.width) * n)));
  };
  const dropHandlers = onDropBlock && !readOnly ? {
    onDragOver: (e) => {
      if (!isBlockDrag(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      const r = mobileAuto ? null : rowFromEvent(e);
      if (r !== dropRow) setDropRow(r ?? 0);
      const c = colFromEvent(e);
      if (c !== dropCol) setDropCol(c);
    },
    onDragLeave: (e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) setDropRow(null);
    },
    onDrop: (e) => {
      if (!isBlockDrag(e)) return;
      e.preventDefault();
      const type = e.dataTransfer.getData(DRAG_TYPE);
      const r = mobileAuto ? null : rowFromEvent(e);
      const c = colFromEvent(e);
      setDropRow(null);
      setDropCol(null);
      // Phone view auto-stacks, so a drop there just appends.
      onDropBlock(sectionIndex, type, r, c);
    },
  } : {};

  const fillerEl = () => sectionRef.current.querySelector('[data-block-id] .site-block');
  // The footer is as high as what is in it.
  const canResize = !readOnly && !section.part && dropRow == null && !moving
    && (tryHeight != null || ((controlsVisible || hovered) && !hasSelectedBlock));

  // The box around the two is always there: a section must not start anew when
  // it gets a shaped edge, or the one above it does.
  return (
    <div className="relative">
    {ground && (
      <SectionGround section={section} under={under} level={sectionIndex}>
        {waitingFor && <SamplePhoto dark={sectionOverlayAlpha(cfg)} />}
      </SectionGround>
    )}
    <div
      ref={sectionRef}
      {...dropHandlers}
      className="relative group"
      style={{
        ...sectionStyle,
        // Section colour (indigo), never the block teal. Selected: solid 2px.
        // Targeted by the Add Block panel: dashed. Hover: a thin, faint line.
        outline: actionsVisible
          ? '2px solid hsl(var(--editor-section))'
          : targeted ? '2px dashed hsl(var(--editor-section))'
            : previewVisible ? '1px solid hsl(var(--editor-section) / 0.5)' : '2px solid transparent',
        outlineOffset: (actionsVisible || targeted) ? -2 : -1,
        transition: 'outline-color .08s ease',
        // Each section is its own stacking context (z-index 0+), so its blocks'
        // transparent drag overlays (z 100+) can't cover toolbars/panels that
        // overflow from a neighbouring section. The active section is raised
        // so its overflowing chrome stays on top.
        zIndex: moving ? 8 : controlsVisible ? 7 : (selected || hasSelectedBlock) ? 6 : hovered ? 5 : 0,
      }}
      onMouseEnter={() => setPointerIn(true)}
      onMouseLeave={() => { setPointerIn(false); setHoveredBlockId(null); }}
      onMouseDown={(e) => {
        // Click on the section's own background (not a block or chrome) selects it.
        if (e.target === e.currentTarget) onSelectSection(sectionIndex);
      }}
      onKeyDown={(e) => {
        if (hasSelectedBlock) return; // a block owns the selection — don't steal it
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onSelectSection(sectionIndex);
        }
      }}
      tabIndex={0}
      role="group"
      data-section-index={sectionIndex}
      data-section-theme={cfg.theme || undefined}
      data-text-tone={sectionTextTone(section)}
      aria-label={sectionAccessibleName}
      aria-current={selected ? 'true' : undefined}
    >
      {/* "Add Section" pills are not here: WebEditor renders one per gap
          between sections (SectionGap), so two neighbours never stack two. */}

      {/* Its controls, on the section (SectionControls). An empty one always
          has "Add block": a finger can't point at it first. */}
      {!readOnly && (controlsVisible || blocks.length === 0) && controls && !incoming && (
        <SectionControls
          section={section}
          index={sectionIndex}
          isLast={isLastSection}
          addOnly={!controlsVisible}
          settingsOpen={settingsOf === `section:${sectionIndex}`}
          layoutsOpen={layoutsOpen}
          stepAside={dropRow != null}
          compact={compact || isMobile}
          {...controls}
        />
      )}

      {/* Drag the bottom edge to change the height. */}
      {canResize && (
        <SectionHeightHandle
          sectionRef={sectionRef}
          value={tryHeight}
          onPreview={(px) => {
            if (filler) drawShare(fillerEl(), px == null ? shareOf(filler) : shareFor(fillerEl(), px - (sectionRef.current.offsetHeight - heightOf(fillerEl()))));
            setTryHeight(px);
          }}
          onCommit={(px) => {
            if (filler) onUpdateBlockContent(sectionIndex, filler.id ?? 0, { height: drawnShare(fillerEl()) });
            else onUpdateSection(sectionIndex, { fluidConfig: { ...savedCfg, ...sectionHeightPatch(px, { mobile: isMobile }) } });
          }}
          says={filler ? () => shareName(drawnShare(fillerEl())) : undefined}
          onGrab={() => { if (!selected) onSelectSection(sectionIndex); }}
        />
      )}

      {/* ── Mobile layout mode (mobile view only) ──────────────────────── */}
      {!readOnly && isMobile && blocks.length > 0 && (
        <div className="site-editor-chrome site-editor-ui absolute bottom-5 left-1/2 -translate-x-1/2 z-[2000] transition-opacity duration-100" style={{ transformOrigin: 'bottom center', ...chromeStyle }}>
          <div className={CARD}>
            {mobileAuto ? (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); customizeMobile(); }}
                className={TEXT_BUTTON}
                title="Blocks stack by themselves on phones. Arrange them yourself to drag and resize them."
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" /> Auto layout · Customize
              </button>
            ) : (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); resetMobileToAuto(); }}
                className={TEXT_BUTTON}
                title="Drop your own arrangement for phones and let the blocks stack by themselves"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Reset to auto layout
              </button>
            )}
          </div>
        </div>
      )}

      {!ground && <SectionVideo cfg={cfg} />}

      {/* A ready-made section whose photo or video isn't chosen yet asks for it;
          from then on the button in the same corner changes the background. */}
      {waitingFor && (
        <PhotoPrompt
          kind={waitingFor}
          dark={sectionOverlayAlpha(cfg)}
          drawn={!ground}
          quiet={readOnly}
          {...corner}
          onPick={(url) => answer({ [waitingFor === 'video' ? 'backgroundVideo' : 'backgroundImage']: url })}
          onSkip={() => answer({})}
        />
      )}
      {!waitingFor && !readOnly && controls && (controlsVisible || backgroundOpen) && !incoming && !moving && dropRow == null && !coversSection(section) && (
        <BackgroundButton {...corner} open={backgroundOpen} onOpen={(el) => controls.onBackground(sectionIndex, el)} takeFocus={answered} colorsOnly={!!section.part} />
      )}

      {hidden && !readOnly && (
        <div className="site-editor-chrome site-editor-ui absolute left-3 z-[1999] inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-white text-[11px] font-semibold text-warning shadow pointer-events-none" style={{ bottom: cornerAt(phoneRow), transformOrigin: 'bottom left' }}>
          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> Hidden on the site
        </div>
      )}

      {/* The layout container: grid, or the auto mobile flow */}
      <div
        ref={gridRef}
        data-fluid-grid=""
        data-row-step={rowHeight + gapV}
        data-grid-columns={gridColumns}
        data-columns={columns || ''}
        data-section-width={sectionWidthAttr(cfg)}
        // Content width, the video layer and the hidden look apply only when set.
        style={{ ...gridStyle, ...align.grid, ...sectionContentWidthStyle(cfg), ...(cfg.backgroundVideo || waitingFor ? { zIndex: 1 } : {}), ...(hidden ? { opacity: 0.45 } : {}) }}
        className={`relative ${isMobile ? '' : 'fluid-grid-canvas'}`}
        onMouseDown={(e) => {
          // Clicking the empty grid selects the section
          if (e.target === e.currentTarget) onSelectSection(sectionIndex);
        }}
      >
        {/* Grid overlay — visible during drag/resize or when toggled with G */}
        {showGrid && !mobileAuto && (
          <div
            className="absolute inset-0 pointer-events-none z-0"
            style={{
              backgroundImage: columns
                ? `linear-gradient(to right, rgba(99, 102, 241, 0.10) 0, rgba(99, 102, 241, 0.10) calc(100% - ${gapH}px), transparent calc(100% - ${gapH}px))`
                : 'linear-gradient(to right, rgba(99, 102, 241, 0.12) 1px, transparent 1px)',
              backgroundSize: `${columns ? colWidth * colSpanCells : colWidth}px 100%`,
            }}
          >
            {Array.from({ length: metrics.rows }, (_, i) => (
              <div key={i} className="absolute inset-x-0 h-px" style={{ top: rows.top(i + 1), background: `rgba(99, 102, 241, ${columns ? 0.10 : 0.12})` }} />
            ))}
          </div>
        )}

        {mobileAuto
          ? flow.order.map((bIdx) => renderBlock(blocks[bIdx], bIdx))
          : blocks.map((block, bIdx) => renderBlock(block, bIdx))}

        {/* Drop preview while dragging a block in from the picker */}
        {dropRow !== null && (
          <div
            className="site-editor-chrome absolute pointer-events-none z-[150] rounded-md border-2 border-dashed flex items-center justify-center text-xs font-semibold"
            // Drawn over the grid, not in it: a row more would move the content.
            style={{
              ...(dropRow > 0
                ? {
                  ...(columns && dropCol != null ? { left: dropCol * colSpanCells * colWidth, width: colSpanCells * colWidth - gapH } : { left: 0, right: 0 }),
                  top: rows.top(dropRow), height: 2 * (rowHeight + gapV) - gapV,
                }
                : { left: 0, right: 0, bottom: 0, height: 64 }),
              borderColor: 'hsl(var(--admin-primary))', background: 'hsl(var(--admin-primary) / .08)', color: 'hsl(var(--admin-primary))',
            }}
          >
            Drop to add block here
          </div>
        )}

        {/* Landing spot of the block being dragged or resized */}
        {landingBox && (
          <div
            className="site-editor-chrome absolute pointer-events-none z-[150] rounded-md border-2 border-dashed"
            data-landing-spot=""
            style={{
              left: (landingBox.colStart - 1) * colWidth,
              width: (landingBox.colEnd - landingBox.colStart) * colWidth - gapH,
              top: rows.top(landingBox.rowStart),
              height: rows.top(landingBox.rowEnd) - rows.top(landingBox.rowStart) - gapV,
              borderColor: 'hsl(var(--editor-block))',
              background: 'hsl(var(--editor-block) / 0.14)',
            }}
          />
        )}

        {/* Alignment guide lines — shown during drag/resize */}
        {guides.vertical.map((x, i) => (
          <div key={`v-${i}`} className="absolute top-0 bottom-0 pointer-events-none z-[200]" style={{ left: `${x}px`, width: '1px', background: '#ec4899', boxShadow: '0 0 2px rgba(236,72,153,0.5)' }} />
        ))}
        {guides.horizontal.map((y, i) => (
          <div key={`h-${i}`} className="absolute left-0 right-0 pointer-events-none z-[200]" style={{ top: `${y}px`, height: '1px', background: '#ec4899', boxShadow: '0 0 2px rgba(236,72,153,0.5)' }} />
        ))}

        {/* Empty state. A click on it selects the section, whose own controls
            have "Add block". */}
        {blocks.length === 0 && !readOnly && (
          // As large as the grid, which is one row high when the section has its
          // own height. (The phone's stack has a least height instead of rows.)
          <div
            className={`site-editor-chrome pointer-events-none col-span-full row-span-full flex items-center justify-center gap-3 border-2 border-dashed border-border rounded-lg px-4 ${metrics.rows < 4 ? 'flex-wrap' : 'flex-col'}`}
            style={{ minHeight: 'inherit' }}
          >
            <p className="text-muted text-sm">{section.part ? `Nothing in the ${section.part.toLowerCase()} yet` : 'Empty section'} — add a block to begin</p>
          </div>
        )}
      </div>
    </div>
    </div>
  );
}
