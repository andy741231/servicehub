/**
 * Position tab of a block, the same in every section: how much of the section's
 * width it takes and on which side (a picture of that to pull, and a button for
 * each usual place), a step up or down, and in front of or behind what it
 * overlaps. The grid's own numbers are under Advanced.
 *
 * In a section with columns a block takes whole columns, and up and down changes
 * places with its neighbour (columnLayout.js); elsewhere it goes by grid cells.
 */
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, AlignStartVertical, AlignCenterVertical, AlignEndVertical, MoveHorizontal, BringToFront, SendToBack } from 'lucide-react';
import { sectionColumns, columnOf, columnSpan, placeInColumns } from './fluid/columnLayout';
import { mobilePlacements, setsOwnHeight } from '../../../site/SiteSections';
import { alignPlacement, placementAlign, widthPlacement, pulledPlacement, besideBlock, overlapOrder } from './blockPanelRules';
import { CommitInput, FieldLabel, Group, Segmented, labelCls } from './inspectorControls';
import { BlockGlyph } from './blockGlyphs';

const btn = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-medium text-text-base hover:bg-surface-raised disabled:opacity-40 disabled:hover:bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-primary';
const same = (a, b) => a.colStart === b.colStart && a.colEnd === b.colEnd;

/**
 * The section from side to side with this block in it, and in gray what stands
 * beside it. Pull the block or one of its sides, or use the arrow keys. A pull
 * is saved when you let go, as one step to undo; until then the page shows where
 * the block will be (`onPreview`). Esc leaves it as it was.
 */
function PlaceStrip({ block, p, beside, columns, step, onPlace, onPreview }) {
  const track = useRef(null);
  const pull = useRef(null); // { part, from, next } while pulling
  const [draft, setDraft] = useState(null);
  const now = draft || p;
  const steps = columns / step;
  const percent = (cells) => Math.round((cells / columns) * 100);
  const share = (cells) => `${(cells / columns) * 100}%`;

  const preview = useRef(onPreview);
  preview.current = onPreview;
  useEffect(() => () => { if (pull.current) preview.current(null); }, []);
  const end = (save) => {
    const was = pull.current;
    if (!was) return;
    pull.current = null;
    setDraft(null);
    onPreview(null);
    if (save && !same(was.next, p)) onPlace(was.next);
  };
  const partProps = (part) => ({
    type: 'button',
    role: 'slider',
    onPointerDown: (e) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.focus({ preventScroll: true });
      pull.current = { part, from: e.clientX, next: p };
    },
    onPointerMove: (e) => {
      const was = pull.current;
      if (!was) return;
      const by = Math.round((e.clientX - was.from) / (track.current.clientWidth / steps));
      const next = pulledPlacement(p, columns, was.part, by, step);
      if (same(next, was.next)) return;
      was.next = next;
      setDraft(next);
      onPreview(next);
    },
    onPointerUp: () => end(true),
    onPointerCancel: () => end(false),
    onKeyDown: (e) => {
      if (e.key === 'Escape' && pull.current) { e.stopPropagation(); end(false); return; }
      const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, Home: -steps, End: steps }[e.key];
      if (!by) return;
      e.preventDefault();
      e.stopPropagation(); // the page's own arrow keys would move it again
      onPlace(pulledPlacement(p, columns, part, by, step));
    },
  });
  const from = (now.colStart - 1) / step;
  const to = (now.colEnd - 1) / step;
  const rows = Math.max(1, p.rowEnd - p.rowStart);
  // On a narrow block the grips stand outside, or there would be nothing left to hold it by.
  const narrow = (to - from) / steps < 0.17;

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <FieldLabel label="Across the section" />
        <span className="text-xs tabular-nums text-muted" aria-hidden="true">{percent(now.colEnd - now.colStart)}% wide</span>
      </div>
      <div className="mt-1 h-16 overflow-hidden rounded-[10px] bg-[hsl(var(--text-muted)/0.1)] px-3 py-1.5">
        <div ref={track} className="relative h-full">
          {/* The columns, or the middle where there are none */}
          {step > 1
            ? Array.from({ length: steps }, (_, i) => <span key={i} aria-hidden="true" className="absolute inset-y-0 rounded-[4px] bg-surface" style={{ left: `calc(${share(i * step)} + 1px)`, width: `calc(${share(step)} - 2px)` }} />)
            : <><span aria-hidden="true" className="absolute inset-0 rounded-[4px] bg-surface" /><span aria-hidden="true" className="absolute inset-y-0 left-1/2 border-l border-dashed border-border-strong" /></>}
          {beside.map(({ id, type, at }) => {
            const top = Math.max(0, (at.rowStart - p.rowStart) / rows);
            const bottom = Math.min(1, (at.rowEnd - p.rowStart) / rows);
            const middle = (at.colStart + at.colEnd) / 2;
            const clear = (at.colEnd - at.colStart) / columns > 0.12 && bottom - top > 0.45 && (middle <= now.colStart || middle >= now.colEnd);
            return (
              <span
                key={id}
                aria-hidden="true"
                className="absolute flex items-center justify-center overflow-hidden rounded-[4px] bg-[hsl(var(--text-muted)/0.22)] text-muted"
                style={{ left: `calc(${share(at.colStart - 1)} + 1px)`, width: `calc(${share(at.colEnd - at.colStart)} - 2px)`, top: `calc(${top * 100}% + 1px)`, height: `calc(${(bottom - top) * 100}% - 2px)` }}
              >
                {clear && <BlockGlyph type={type} className="h-4 w-4 shrink-0" />}
              </span>
            );
          })}
          <button
            {...partProps('place')}
            aria-label="Place across the section"
            aria-valuemin={0}
            aria-valuemax={steps - (to - from)}
            aria-valuenow={from}
            aria-valuetext={`From ${percent(now.colStart - 1)}% to ${percent(now.colEnd - 1)}%`}
            className="absolute inset-y-0 flex cursor-grab touch-none items-center justify-center rounded-[6px] active:cursor-grabbing focus:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--editor-block))] focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            style={{ left: share(now.colStart - 1), width: share(now.colEnd - now.colStart), background: 'hsl(var(--editor-block) / .2)', boxShadow: 'inset 0 0 0 2px hsl(var(--editor-block))', color: 'hsl(var(--editor-block-text))' }}
          >
            {!narrow && <BlockGlyph type={block.type} className="h-[18px] w-[18px]" />}
          </button>
          {['left', 'right'].map((side) => (
            <button
              key={side}
              {...partProps(side)}
              aria-label={side === 'left' ? 'Left side' : 'Right side'}
              aria-valuemin={side === 'left' ? 0 : from + 1}
              aria-valuemax={side === 'left' ? to - 1 : steps}
              aria-valuenow={side === 'left' ? from : to}
              aria-valuetext={`At ${percent(side === 'left' ? now.colStart - 1 : now.colEnd - 1)}%`}
              className="group/grip absolute inset-y-0 flex w-4 cursor-ew-resize touch-none items-center justify-center focus:outline-none"
              style={{ left: share(side === 'left' ? now.colStart - 1 : now.colEnd - 1), transform: `translateX(${narrow ? (side === 'left' ? -80 : -20) : -50}%)` }}
            >
              <span className="h-6 w-[7px] rounded-full border-2 bg-white group-hover/grip:h-8 group-focus-visible/grip:ring-2 group-focus-visible/grip:ring-[hsl(var(--editor-block))] group-focus-visible/grip:ring-offset-2" style={{ borderColor: 'hsl(var(--editor-block))' }} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function BlockPosition({ section, block, bIdx, placement: p, columns, isMobile, mobileAuto, onPlace, onPlaceInColumns, onLayer, onPreview, onSelectSection }) {
  if (mobileAuto) {
    return (
      <div className="space-y-2 text-sm text-muted">
        <p><strong className="text-text-base">On phones, blocks stack by themselves,</strong> one under the other and as wide as the screen.</p>
        <p>To place them yourself, choose <em>Auto layout · Customize</em> on the section.</p>
      </div>
    );
  }
  const n = isMobile ? null : sectionColumns(section);
  const step = n ? columnSpan(n, columns) : 1;
  const blocks = section.blocks || [];
  const places = (isMobile ? mobilePlacements(blocks) : blocks.map((b) => b.fluid)).map((f) => ({ colStart: 1, colEnd: columns + 1, rowStart: 1, rowEnd: 3, zIndex: 0, ...f }));
  const height = p.rowEnd - p.rowStart;
  const inColumns = (to, change) => placeInColumns(places, bIdx, change || columnOf({ ...p, ...to }, n, columns), n, columns);

  const place = (to) => {
    if (same({ ...p, ...to }, p)) return;
    if (n) onPlaceInColumns(columnOf({ ...p, ...to }, n, columns)); else onPlace(to);
  };
  const goBy = (dir) => (n ? onPlaceInColumns({ move: dir }) : onPlace({ rowStart: p.rowStart + dir, rowEnd: p.rowEnd + dir }));
  const canGo = (dir) => (n ? !!inColumns(null, { move: dir }) : dir > 0 || p.rowStart > 1);
  const [up, down] = [canGo(-1), canGo(1)];
  const over = n ? null : overlapOrder(places, bIdx);

  return (
    <div className="space-y-4">
      {isMobile && <p className="text-xs text-subtle">For phones only. The desktop layout stays as it is.</p>}
      {n === 1 ? (
        <p className="text-xs text-subtle">
          This section has one column, so its blocks are as wide as it is.
          {' '}<button type="button" onClick={onSelectSection} className="rounded font-medium text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">Change its columns</button>
        </p>
      ) : (
        <div className="space-y-2">
          <PlaceStrip
            block={block}
            p={p}
            beside={besideBlock(places, bIdx).map((i) => ({ id: blocks[i].id ?? i, type: blocks[i].type, at: places[i] }))}
            columns={columns}
            step={step}
            onPlace={place}
            onPreview={(to) => onPreview(to && (n ? inColumns(to)[bIdx] : { ...p, ...to }))}
          />
          <Segmented
            named
            hideLabel
            label="Across the section"
            value={placementAlign(p, columns)}
            options={[['left', 'Left', AlignStartVertical], ...(n === 2 ? [] : [['center', 'Center', AlignCenterVertical]]), ['right', 'Right', AlignEndVertical], ['full', 'Full width', MoveHorizontal]]}
            onChange={(where) => place(alignPlacement(p, columns, where, step))}
          />
        </div>
      )}
      {(up || down) && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={btn} disabled={!up} onClick={() => goBy(-1)}><ArrowUp className="h-3.5 w-3.5" aria-hidden="true" /> Move up</button>
          <button type="button" className={btn} disabled={!down} onClick={() => goBy(1)}><ArrowDown className="h-3.5 w-3.5" aria-hidden="true" /> Move down</button>
        </div>
      )}
      {over && (
        <Segmented
          named
          label="Where it overlaps"
          value={over}
          options={[['front', 'In front', BringToFront], ['back', 'Behind', SendToBack]]}
          onChange={onLayer}
        />
      )}
      {!(n && setsOwnHeight(block)) && <Group remember title="Advanced" defaultOpen={false}>
        {n ? (
          <label className={labelCls}>Height (rows)
            <CommitInput type="number" min={1} max={60} value={height} onCommit={(v) => v && onPlaceInColumns({ rows: v })} />
          </label>
        ) : (
          <>
            <p className="text-xs text-subtle">Exact place on the section’s {columns}-column grid.</p>
            <div className="grid grid-cols-2 gap-3">
              <label className={labelCls}>Column
                <CommitInput type="number" min={1} max={columns} value={p.colStart} onCommit={(v) => place(pulledPlacement(p, columns, 'place', (v ?? 1) - p.colStart))} />
              </label>
              <label className={labelCls}>Width (columns)
                <CommitInput type="number" min={1} max={columns} value={p.colEnd - p.colStart} onCommit={(v) => v && place(widthPlacement(p, columns, v))} />
              </label>
              <label className={labelCls}>Row
                <CommitInput type="number" min={1} max={200} value={p.rowStart} onCommit={(v) => onPlace({ rowStart: v ?? 1, rowEnd: (v ?? 1) + height })} />
              </label>
              {!setsOwnHeight(block) && (
                <label className={labelCls}>Height (rows)
                  <CommitInput type="number" min={1} max={200} value={height} onCommit={(v) => v && onPlace({ rowEnd: p.rowStart + v })} />
                </label>
              )}
            </div>
          </>
        )}
      </Group>}
    </div>
  );
}
