/**
 * Position tab of a block. In a freeform section: where it sits across the
 * section, how wide it is and what it overlaps, with the raw grid numbers
 * under Advanced. In a column section: its column, width and place in the
 * column (changes are re-stacked by WebEditor.placeInColumns).
 */
import { ArrowDown, ArrowUp, AlignStartVertical, AlignCenterVertical, AlignEndVertical, MoveHorizontal, BringToFront, SendToBack } from 'lucide-react';
import { sectionColumns, columnOf } from './fluid/columnLayout';
import { mobilePlacements } from '../../../site/SiteSections';
import { alignPlacement, placementAlign, widthPlacement, layerOrder } from './blockPanelRules';
import { CommitInput, Group, Segmented, SliderField, inputCls, labelCls } from './inspectorControls';

const btn = 'inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-md border border-border text-xs font-medium text-text-base hover:bg-surface-raised disabled:opacity-40 disabled:hover:bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-primary';

export function ColumnPosition({ section, bIdx, onPlace }) {
  const n = sectionColumns(section);
  const grid = section.fluidConfig?.gridColumns || 24;
  const blocks = section.blocks || [];
  const f = blocks[bIdx]?.fluid;
  if (!f) return null;
  const { col, span } = columnOf(f, n, grid);
  const shares = (g) => g && g.colStart < f.colEnd && g.colEnd > f.colStart;
  const stack = blocks.map((b, i) => ({ g: b.fluid, i })).filter(({ g }) => shares(g)).sort((a, b) => a.g.rowStart - b.g.rowStart);
  const pos = stack.findIndex(({ i }) => i === bIdx) + 1;
  return (
    <div className="space-y-4">
      <p className="text-xs text-subtle">This section has {n} column{n > 1 ? 's' : ''}. Blocks stack inside their columns — drag a block to another column or section, or set it here.</p>
      <div className="grid grid-cols-2 gap-3">
        <label className={labelCls}>Column
          <select className={`${inputCls} mt-1`} value={col} onChange={(e) => onPlace({ col: Number(e.target.value) })}>
            {Array.from({ length: n }, (_, c) => <option key={c} value={c}>{c + 1} of {n}</option>)}
          </select>
        </label>
        <label className={labelCls}>Width
          <select className={`${inputCls} mt-1`} value={span} onChange={(e) => onPlace({ span: Number(e.target.value) })}>
            {Array.from({ length: n - col }, (_, k) => <option key={k} value={k + 1}>{k + 1} column{k ? 's' : ''}</option>)}
          </select>
        </label>
      </div>
      <div>
        <span className={labelCls}>Position in the column</span>
        <div className="mt-1 flex items-center gap-2">
          <span className="text-sm text-text-base flex-1">{pos} of {stack.length}</span>
          <button type="button" className={btn} disabled={pos <= 1} onClick={() => onPlace({ move: -1 })}><ArrowUp className="w-3.5 h-3.5" /> Move up</button>
          <button type="button" className={btn} disabled={pos >= stack.length} onClick={() => onPlace({ move: 1 })}><ArrowDown className="w-3.5 h-3.5" /> Move down</button>
        </div>
      </div>
      <Group remember title="Advanced" defaultOpen={false}>
        <label className={labelCls}>Height (rows)
          <CommitInput type="number" min={1} max={60} value={f.rowEnd - f.rowStart} onCommit={(v) => v && onPlace({ rows: v })} />
        </label>
      </Group>
    </div>
  );
}

export function FreePosition({ block, blocks, bIdx, placement: p, columns, mobileAuto, isMobile, onPlace, onLayer }) {
  if (mobileAuto) {
    return (
      <div className="space-y-2 text-sm text-muted">
        <p><strong className="text-text-base">Auto layout on phones.</strong> Blocks in this section stack in reading order, full width, and grow with their content.</p>
        <p>To position blocks yourself, choose <em>Auto layout · Customize</em> on the section.</p>
      </div>
    );
  }
  const width = p.colEnd - p.colStart;
  const height = p.rowEnd - p.rowStart;
  const layers = (isMobile ? mobilePlacements(blocks) : blocks.map((b) => b.fluid || {})).map((g) => g.zIndex ?? 0);
  const layer = layerOrder(layers, bIdx)[bIdx]; // 0 = behind every other block
  return (
    <div className="space-y-4">
      <p className="text-xs text-subtle">{isMobile ? 'Phone layout. ' : ''}Drag the block on the page to move it, or set it here.</p>
      <Segmented
        label="Across the section"
        value={placementAlign(p, columns)}
        options={[['left', 'Left', AlignStartVertical], ['center', 'Center', AlignCenterVertical], ['right', 'Right', AlignEndVertical], ['full', 'Full width', MoveHorizontal]]}
        onChange={(where) => onPlace(alignPlacement(p, columns, where))}
      />
      <SliderField
        label="Width"
        value={Math.round((width / columns) * 100)}
        min={Math.round(100 / columns)}
        max={100}
        unit="%"
        blockId={block.id}
        onCommit={(v) => { if (v) onPlace(widthPlacement(p, columns, Math.round((v / 100) * columns))); }}
        resettable={false}
      />
      <div>
        <span className={labelCls}>Overlapping blocks</span>
        <div className="mt-1 grid grid-cols-2 gap-2">
          <button type="button" className={btn} disabled={layer >= blocks.length - 1} onClick={() => onLayer?.('forward')}><BringToFront className="w-3.5 h-3.5" aria-hidden="true" /> Bring forward</button>
          <button type="button" className={btn} disabled={layer <= 0} onClick={() => onLayer?.('backward')}><SendToBack className="w-3.5 h-3.5" aria-hidden="true" /> Send back</button>
        </div>
      </div>
      <Group remember title="Advanced" defaultOpen={false}>
        <p className="text-xs text-subtle">Exact place on the section's {columns}-column grid.</p>
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>Column
            <CommitInput type="number" min={1} max={columns} value={p.colStart}
              onCommit={(v) => { const s = Math.min(v ?? 1, columns); onPlace({ colStart: s, colEnd: Math.min(columns + 1, s + width) }); }} />
          </label>
          <label className={labelCls}>Width (columns)
            <CommitInput type="number" min={1} max={columns} value={width}
              onCommit={(v) => onPlace({ colEnd: Math.min(columns + 1, p.colStart + (v ?? width)) })} />
          </label>
          <label className={labelCls}>Row
            <CommitInput type="number" min={1} max={200} value={p.rowStart}
              onCommit={(v) => { const s = v ?? 1; onPlace({ rowStart: s, rowEnd: s + height }); }} />
          </label>
          <label className={labelCls}>Height (rows)
            <CommitInput type="number" min={1} max={200} value={height}
              onCommit={(v) => onPlace({ rowEnd: p.rowStart + (v ?? height) })} />
          </label>
        </div>
        <label className={labelCls}>Layer (higher = in front)
          <CommitInput type="number" min={0} max={1000} value={Math.max(0, p.zIndex ?? 0)} onCommit={(v) => onPlace({ zIndex: Math.max(0, v ?? 0) })} />
        </label>
      </Group>
    </div>
  );
}
