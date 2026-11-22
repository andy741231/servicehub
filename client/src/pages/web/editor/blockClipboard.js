/**
 * In-app block clipboard (cut / copy / paste blocks, copy / paste style).
 *
 * Lives in WebEditor state, never on the OS clipboard: no permission prompt,
 * and the user's own clipboard (text they copied elsewhere) is left alone.
 * Everything stored is a deep clone, so later edits to the source block
 * don't change what gets pasted.
 */
import { createContext, useContext } from 'react';
import { generateClientId, autoStackFluid } from './editorUtils';
import { sectionColumns, columnSpan, restack, snapToColumns, shortestColumn } from './fluid/columnLayout';

const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
const DEFAULT_FLUID = (grid) => ({ colStart: 1, colEnd: grid + 1, rowStart: 1, rowEnd: 3 });

/**
 * Clipboard entries for blocks: type, content and style, plus the size the
 * block had (width in grid columns, height in rows) so a paste keeps it.
 * Ids and positions are not kept — a paste is a new block in a new place.
 */
export function copyBlocks(blocks) {
  return blocks.map((b) => {
    const f = b.fluid || {};
    return {
      type: b.type,
      content: clone(b.content || {}),
      ...(b.style ? { style: clone(b.style) } : {}),
      cols: Math.max(1, (f.colEnd ?? 25) - (f.colStart ?? 1)),
      rows: Math.max(1, (f.rowEnd ?? 3) - (f.rowStart ?? 1)),
    };
  });
}

/** Deep copy of a block's style (the inspector's Design tab), {} when it has none. */
export const copyStyle = (block) => clone(block?.style || {});

/**
 * Insert clipboard entries into a section. Returns { blocks, ids }.
 *
 * - `afterIndex` set: each block goes directly below that block (same
 *   column / left edge); the next pasted block goes below the previous one.
 * - otherwise the normal add-block placement: column-mode sections get the
 *   shortest column (one column wide), freeform sections the bottom of the
 *   section (the block's own width).
 *
 * Freeform inserts open a row band (everything at or below the insert row
 * moves down), like dropping a block from the picker, so nothing overlaps.
 * Column-mode sections are re-stacked with the new block placed first at
 * its row, which pushes the rest of its column down.
 */
export function pasteBlocks(section, items, { afterIndex = null } = {}) {
  const grid = section.fluidConfig?.gridColumns || 24;
  const n = sectionColumns(section);
  let blocks = [...(section.blocks || [])];
  const ids = [];
  let anchor = afterIndex != null ? (blocks[afterIndex]?.fluid || DEFAULT_FLUID(grid)) : null;

  for (const item of items) {
    const span = Math.min(grid, Math.max(1, item.cols || grid));
    const rows = Math.max(1, item.rows || 2);
    const block = {
      id: generateClientId('block'),
      type: item.type,
      content: clone(item.content || {}),
      ...(item.style ? { style: clone(item.style) } : {}),
      order: 0,
    };
    const placed = blocks.map((b) => b.fluid || DEFAULT_FLUID(grid));

    if (n) {
      const w = columnSpan(n, grid);
      const colStart = anchor ? snapToColumns(anchor, n, grid).colStart : shortestColumn(placed, n, grid).col * w + 1;
      const firstCol = (colStart - 1) / w;
      // Below a block: its width in whole columns (clamped to fit). Into the
      // section: one column, like adding a block — the next free slot.
      const spanCols = anchor ? Math.max(1, Math.min(n - firstCol, Math.round(span / w))) : 1;
      const at = anchor ? anchor.rowEnd : 100000; // bottom of the column
      const fluid = { colStart, colEnd: colStart + spanCols * w, rowStart: at, rowEnd: at + rows, zIndex: 0 };
      const next = restack([...placed, fluid], n, grid, { movedIndex: placed.length });
      blocks = [...blocks.map((b, i) => ({ ...b, fluid: next[i] })), { ...block, fluid: next[placed.length] }];
    } else if (anchor) {
      const colStart = Math.min(Math.max(1, anchor.colStart ?? 1), grid + 1 - span);
      // Don't split a block: if the row is inside one, insert below it.
      const at = placed.reduce((r, f) => ((f.rowStart < r && f.rowEnd > r) ? Math.max(r, f.rowEnd) : r), anchor.rowEnd ?? 3);
      blocks = [
        ...blocks.map((b) => {
          const f = b.fluid || DEFAULT_FLUID(grid);
          return f.rowStart >= at ? { ...b, fluid: { ...f, rowStart: f.rowStart + rows, rowEnd: f.rowEnd + rows } } : b;
        }),
        { ...block, fluid: { colStart, colEnd: colStart + span, rowStart: at, rowEnd: at + rows, zIndex: 0 } },
      ];
    } else {
      const base = autoStackFluid(blocks, grid, rows);
      blocks = [...blocks, { ...block, fluid: { ...base, colStart: 1, colEnd: 1 + span } }];
    }
    anchor = blocks[blocks.length - 1].fluid;
    ids.push(block.id);
  }
  return { blocks, ids };
}

/**
 * Clipboard actions for the canvas (block toolbar "More" menu, section
 * menu). Provided by WebEditor; null outside the editor.
 */
export const BlockClipboardContext = createContext(null);
export const useBlockClipboard = () => useContext(BlockClipboardContext);
