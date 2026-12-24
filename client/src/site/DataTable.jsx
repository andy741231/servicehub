import { useMemo, useState } from 'react';
import { Text, useSiteEdit } from './fields';
import { renderTableCellHtml } from './siteRichText';
import TableCellModal from './TableCellModal';
import {
  normalizeTableRows, tableRootAt, tableRect, tableMerge, tableSplit,
  tableInsertRow, tableInsertCol, tableDeleteRow, tableDeleteCol,
  tableHeaderSet, tableTheadCount, tableShiftHeaderIdx, isStructuredCellHtml,
} from './tableHelpers';

const stripHtml = (s) => String(s || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const cleanHex = (v) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : '');

function ToolbarButton({ children, onClick, disabled, title }) {
  return (
    <button
      type="button"
      disabled={disabled}
      title={title}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => { e.stopPropagation(); onClick?.(); }}
      className="px-2 py-1 text-[11px] font-medium rounded border border-white/15 text-white/90 hover:bg-white/10 disabled:opacity-35 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

function TableToolbar({ rows, selection, headerIdx, onRows, onHeader, onEditContent }) {
  const rect = tableRect(rows, selection.anchor, selection.head);
  const [rr, rc] = tableRootAt(rows, selection.head.r, selection.head.c);
  const root = rows[rr]?.[rc] || {};
  const multi = rect.r1 !== rect.r2 || rect.c1 !== rect.c2;
  const canSplit = (root.rowSpan || 1) > 1 || (root.colSpan || 1) > 1;
  const [r, c] = tableRootAt(rows, selection.head.r, selection.head.c);
  const update = (nextRows, nextHeader) => {
    onRows(nextRows);
    if (nextHeader) onHeader(nextHeader);
  };
  const toggleHeader = () => {
    const set = headerIdx.includes(r) ? headerIdx.filter((x) => x !== r) : [...headerIdx, r];
    onHeader(set.sort((a, b) => a - b));
  };
  return (
    <div className="site-editor-chrome rcmi-table-toolbar" role="toolbar" aria-label="Table editing">
      <ToolbarButton onClick={() => update(tableInsertRow(rows, r), tableShiftHeaderIdx(headerIdx, r, null))}>+ Row above</ToolbarButton>
      <ToolbarButton onClick={() => update(tableInsertRow(rows, r + (root.rowSpan || 1)), tableShiftHeaderIdx(headerIdx, r + (root.rowSpan || 1), null))}>+ Row below</ToolbarButton>
      <ToolbarButton disabled={rows.length <= 1} onClick={() => update(tableDeleteRow(rows, r), tableShiftHeaderIdx(headerIdx, null, r))}>Delete row</ToolbarButton>
      <ToolbarButton onClick={toggleHeader}>{headerIdx.includes(r) ? 'Unset header row' : 'Make header row'}</ToolbarButton>
      <span className="rcmi-table-toolbar-sep" />
      <ToolbarButton onClick={() => onRows(tableInsertCol(rows, c))}>+ Col left</ToolbarButton>
      <ToolbarButton onClick={() => onRows(tableInsertCol(rows, c + (root.colSpan || 1)))}>+ Col right</ToolbarButton>
      <ToolbarButton disabled={!rows[0] || rows[0].length <= 1} onClick={() => onRows(tableDeleteCol(rows, c))}>Delete col</ToolbarButton>
      <span className="rcmi-table-toolbar-sep" />
      <ToolbarButton disabled={!multi} onClick={() => onRows(tableMerge(rows, rect))}>Merge cells</ToolbarButton>
      <ToolbarButton disabled={!canSplit} onClick={() => onRows(tableSplit(rows, selection.head.r, selection.head.c))}>Split cell</ToolbarButton>
      <span className="rcmi-table-toolbar-sep" />
      <ToolbarButton onClick={onEditContent}>Edit cell content</ToolbarButton>
    </div>
  );
}

function CellContent({ cell, path, edit, onEditStructured }) {
  const html = renderTableCellHtml(cell.content || '');
  const structured = isStructuredCellHtml(cell.content || '');
  if (edit && !structured) {
    return <Text as="span" inline path={path} value={cell.content} placeholder="Cell" className="rcmi-table-cell-inline" />;
  }
  return (
    <div className="rcmi-table-cell-rendered">
      <div dangerouslySetInnerHTML={{ __html: html }} />
      {edit && structured && (
        <button
          type="button"
          className="site-editor-chrome rcmi-cell-edit-overlay"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); onEditStructured(); }}
        >
          Edit content
        </button>
      )}
    </div>
  );
}

export default function DataTable({ c, cc, sStyle, edit }) {
  const siteEdit = useSiteEdit();
  const rows = useMemo(() => normalizeTableRows(c.rows || []), [c.rows]);
  const [selection, setSelection] = useState(null);
  const [modalCell, setModalCell] = useState(null);
  const headerIdx = tableHeaderSet(c, rows.length);
  const theadCount = tableTheadCount(headerIdx);
  const selRect = selection ? tableRect(rows, selection.anchor, selection.head) : null;
  const labelRow = theadCount ? rows[theadCount - 1] : null;
  const labels = labelRow ? labelRow.map((cell) => stripHtml(cell.content)) : [];

  if (!rows.length) return <section className={cc} style={sStyle} />;

  const selectCell = (r, col, shift) => {
    if (!edit) return;
    const root = tableRootAt(rows, r, col);
    const pos = { r: root[0], c: root[1] };
    setSelection((cur) => (shift && cur ? { ...cur, head: pos } : { anchor: pos, head: pos }));
  };
  const updateRows = (next) => siteEdit?.update?.('rows', next);
  const updateHeader = (next) => siteEdit?.update?.('headerRowIdx', next);
  const rootForModal = modalCell ? tableRootAt(rows, modalCell.r, modalCell.c) : null;
  const modalRoot = rootForModal ? rows[rootForModal[0]]?.[rootForModal[1]] : null;

  const style = {
    ...sStyle,
    '--rcmi-tbl-min': Number(c.minWidth) > 0 ? `${Number(c.minWidth)}px` : '0',
    '--rcmi-tbl-align': c.textAlign || 'left',
    ...(c.headerAlign ? { '--rcmi-tbl-head-align': c.headerAlign } : {}),
    ...(cleanHex(c.headerBg) ? { '--rcmi-tbl-head-bg': c.headerBg } : {}),
    ...(cleanHex(c.headerText) ? { '--rcmi-tbl-head-text': c.headerText } : {}),
    ...(cleanHex(c.bodyBg) ? { '--rcmi-tbl-body-bg': c.bodyBg } : {}),
    ...(cleanHex(c.bodyText) ? { '--rcmi-tbl-body-text': c.bodyText } : {}),
  };
  const classes = [
    'rcmi-table-block',
    `rcmi-table--${c.theme || 'minimal'}`,
    c.striped !== false ? 'rcmi-table--striped' : '',
    c.bordered ? 'rcmi-table--bordered' : '',
    c.mobileMode === 'stack' ? 'rcmi-table--stack' : '',
    cc,
  ].filter(Boolean).join(' ');

  const renderRow = (row, r, inHead) => (
    <tr key={r} className={!inHead && headerIdx.includes(r) ? 'rcmi-head-row' : undefined}>
      {row.map((cell, col) => {
        if (cell.hidden) return null;
        const isHeader = inHead || headerIdx.includes(r) || (c.colHeader && col === 0);
        const Tag = isHeader ? 'th' : 'td';
        const [rr, rc] = tableRootAt(rows, r, col);
        const selected = !!(selRect && rr >= selRect.r1 && rr <= selRect.r2 && rc >= selRect.c1 && rc <= selRect.c2);
        const scope = inHead || headerIdx.includes(r) ? 'col' : (c.colHeader && col === 0 ? 'row' : undefined);
        return (
          <Tag
            key={col}
            scope={scope}
            colSpan={cell.colSpan > 1 ? cell.colSpan : undefined}
            rowSpan={cell.rowSpan > 1 ? cell.rowSpan : undefined}
            data-label={!isHeader && labels[col] ? labels[col] : undefined}
            className={edit && selected ? 'rcmi-table-cell--selected' : undefined}
            onClick={(e) => { if (edit) { e.stopPropagation(); selectCell(r, col, e.shiftKey); } }}
          >
            <CellContent
              cell={cell}
              path={`rows.${r}.${col}.content`}
              edit={edit}
              onEditStructured={() => setModalCell({ r, c: col })}
            />
          </Tag>
        );
      })}
    </tr>
  );

  const theadRows = rows.slice(0, theadCount);
  const bodyRows = rows.slice(theadCount).map((row, i) => [row, i + theadCount]);

  return (
    <figure className={classes} style={style}>
      {edit && selection && (
        <TableToolbar
          rows={rows}
          selection={selection}
          headerIdx={headerIdx}
          onRows={updateRows}
          onHeader={updateHeader}
          onEditContent={() => setModalCell(selection.head)}
        />
      )}
      <div className="rcmi-table-scroll">
        <table className="site-text">
          {theadCount > 0 && <thead>{theadRows.map((row, r) => renderRow(row, r, true))}</thead>}
          <tbody>{bodyRows.map(([row, r]) => renderRow(row, r, false))}</tbody>
        </table>
      </div>
      {c.caption && <figcaption className="rcmi-table-caption">{c.caption}</figcaption>}
      {modalCell && modalRoot && (
        <TableCellModal
          initialHtml={modalRoot.content || ''}
          row={rootForModal[0]}
          col={rootForModal[1]}
          onCancel={() => setModalCell(null)}
          onApply={(html) => {
            siteEdit?.update?.(`rows.${rootForModal[0]}.${rootForModal[1]}.content`, html);
            setModalCell(null);
          }}
        />
      )}
    </figure>
  );
}
