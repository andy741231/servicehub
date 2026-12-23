import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bold, Italic, Underline, Strikethrough, Link2, List, ListOrdered, Indent, Outdent, Undo2, Redo2, X, Check, Table2, Trash2 } from 'lucide-react';
import { cleanTableCellHtml, hasNestedTableInTable, isSafeUrl, renderTableCellHtml } from './siteRichText';
import { innerTableHtml } from './tableHelpers';

const inputCls = 'px-2 py-1.5 text-sm border border-border rounded-md bg-surface text-text-base focus:outline-none focus:ring-2 focus:ring-primary';
const btnCls = 'w-8 h-8 inline-flex items-center justify-center rounded hover:bg-surface-raised disabled:opacity-35 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary';
const elementOf = (node) => (node?.nodeType === 1 ? node : node?.parentElement);
const closestTable = (node) => elementOf(node)?.closest?.('table') || null;
const irregularTable = (table) => {
  if (!table) return false;
  if (table.querySelector('[colspan], [rowspan]')) return true;
  const widths = Array.from(table.rows || []).map((r) => r.cells.length);
  return widths.some((w) => w !== widths[0]);
};

function rangeIn(editor) {
  const sel = editor.ownerDocument.getSelection?.();
  if (!sel || !sel.rangeCount) return null;
  const range = sel.getRangeAt(0);
  return editor.contains(range.commonAncestorContainer) ? range : null;
}

function selectionIn(editor) {
  const range = rangeIn(editor);
  return range ? { node: range.commonAncestorContainer } : null;
}

/** Modal rich-text editor for structured table-cell content. */
export default function TableCellModal({ initialHtml, row, col, onApply, onCancel }) {
  const editorRef = useRef(null);
  const linkInputRef = useRef(null);
  const savedRangeRef = useRef(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [error, setError] = useState('');
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(2);
  const [hasHeader, setHasHeader] = useState(true);
  const [caption, setCaption] = useState('');
  const [, forceTick] = useState(0);

  useEffect(() => {
    if (editorRef.current) editorRef.current.innerHTML = cleanTableCellHtml(initialHtml);
    setTimeout(() => editorRef.current?.focus(), 0);
  }, [initialHtml]);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onCancel(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const tick = () => forceTick((v) => v + 1);
  const saveSelection = () => {
    const range = editorRef.current ? rangeIn(editorRef.current) : null;
    if (range) savedRangeRef.current = range.cloneRange();
  };
  const restoreSelection = () => {
    const editor = editorRef.current;
    const saved = savedRangeRef.current;
    if (!editor || !saved) return;
    const sel = editor.ownerDocument.getSelection?.();
    try {
      sel?.removeAllRanges();
      sel?.addRange(saved);
    } catch {
      savedRangeRef.current = null;
    }
  };
  const exec = (command, value = null) => {
    editorRef.current?.focus();
    if (editorRef.current && !rangeIn(editorRef.current)) restoreSelection();
    editorRef.current?.ownerDocument.execCommand(command, false, value);
    saveSelection();
    tick();
  };
  const currentTable = () => {
    const s = editorRef.current ? selectionIn(editorRef.current) : null;
    return s ? closestTable(s.node) : null;
  };
  const table = currentTable();
  const irregular = irregularTable(table);

  const insertLink = () => {
    const url = linkUrl.trim();
    if (!url) return;
    const safe = isSafeUrl(url);
    if (!safe) {
      setError('Use https://, /page, #section, mailto:, or tel:');
      return;
    }
    exec('createLink', safe);
    setLinkOpen(false);
    setLinkUrl('');
  };
  const insertTable = () => exec('insertHTML', innerTableHtml({ rows, cols, hasHeader, caption }));

  const mutateTable = (action) => {
    const t = currentTable();
    if (!t) return;
    if (action === 'remove') {
      (t.closest('.rcmi-cell-table-scroll') || t).remove();
      savedRangeRef.current = null;
      tick();
      return;
    }
    if (irregularTable(t)) return;
    const s = selectionIn(editorRef.current);
    const cell = elementOf(s?.node)?.closest?.('td,th');
    if (!cell) return;
    const row = cell.parentElement;
    const rowIndex = Array.from(t.rows).indexOf(row);
    const cellIndex = Array.from(row.cells).indexOf(cell);
    const blankLike = (source) => {
      const next = source.cloneNode(false);
      next.innerHTML = '<p><br></p>';
      return next;
    };
    if (action === 'row-before' || action === 'row-after') {
      const copy = row.cloneNode(false);
      Array.from(row.cells).forEach((source) => copy.appendChild(blankLike(source)));
      row.parentElement.insertBefore(copy, action === 'row-before' ? row : row.nextSibling);
    } else if (action === 'row-delete' && t.rows.length > 1) {
      row.remove();
    } else if (action === 'col-before' || action === 'col-after') {
      Array.from(t.rows).forEach((r) => {
        const source = r.cells[Math.min(cellIndex, r.cells.length - 1)];
        if (source) r.insertBefore(blankLike(source), r.cells[cellIndex + (action === 'col-after' ? 1 : 0)] || null);
      });
    } else if (action === 'col-delete' && row.cells.length > 1) {
      Array.from(t.rows).forEach((r) => r.cells[cellIndex]?.remove());
    }
    tick();
  };

  const apply = () => {
    const html = editorRef.current?.innerHTML || '';
    if (hasNestedTableInTable(html)) {
      setError('A table inside another table is not supported. Remove the deeper table before applying.');
      return;
    }
    onApply(renderTableCellHtml(html));
  };
  const ToolButton = ({ title, onClick, children, disabled }) => (
    <button type="button" className={btnCls} title={title} aria-label={title} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={onClick}>{children}</button>
  );

  return createPortal(
    <div className="fixed inset-0 z-[10000] bg-black/50 flex items-center justify-center p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-xl bg-surface text-text-base shadow-modal border border-border" role="dialog" aria-modal="true" aria-labelledby="cell-editor-title">
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 h-14 border-b border-border bg-surface rounded-t-xl">
          <h2 id="cell-editor-title" className="text-base font-semibold">Edit cell content <span className="text-muted font-normal">row {row + 1}, column {col + 1}</span></h2>
          <button type="button" className={btnCls} onClick={onCancel} aria-label="Close"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-5 space-y-4">
          {error && <div className="rounded-md border border-danger bg-danger-light text-danger px-3 py-2 text-sm" role="alert">{error}</div>}
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border p-1 bg-surface-raised">
            <ToolButton title="Bold" onClick={() => exec('bold')}><Bold className="w-4 h-4" /></ToolButton>
            <ToolButton title="Italic" onClick={() => exec('italic')}><Italic className="w-4 h-4" /></ToolButton>
            <ToolButton title="Underline" onClick={() => exec('underline')}><Underline className="w-4 h-4" /></ToolButton>
            <ToolButton title="Strikethrough" onClick={() => exec('strikeThrough')}><Strikethrough className="w-4 h-4" /></ToolButton>
            <span className="w-px h-6 bg-border mx-1" />
            <ToolButton title="Link" onClick={() => { setLinkOpen((v) => !v); setTimeout(() => linkInputRef.current?.focus(), 0); }}><Link2 className="w-4 h-4" /></ToolButton>
            <ToolButton title="Bulleted list" onClick={() => exec('insertUnorderedList')}><List className="w-4 h-4" /></ToolButton>
            <ToolButton title="Numbered list" onClick={() => exec('insertOrderedList')}><ListOrdered className="w-4 h-4" /></ToolButton>
            <ToolButton title="Indent" onClick={() => exec('indent')}><Indent className="w-4 h-4" /></ToolButton>
            <ToolButton title="Outdent" onClick={() => exec('outdent')}><Outdent className="w-4 h-4" /></ToolButton>
            <span className="w-px h-6 bg-border mx-1" />
            <ToolButton title="Undo" onClick={() => exec('undo')}><Undo2 className="w-4 h-4" /></ToolButton>
            <ToolButton title="Redo" onClick={() => exec('redo')}><Redo2 className="w-4 h-4" /></ToolButton>
          </div>
          {linkOpen && (
            <div className="flex gap-2 items-center">
              <input ref={linkInputRef} className={`${inputCls} flex-1`} value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://…, /page, mailto:…" aria-label="Link URL" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); insertLink(); } }} />
              <button type="button" className="px-3 py-2 text-sm rounded-md bg-primary text-primary-foreground" onMouseDown={(e) => e.preventDefault()} onClick={insertLink}>Insert link</button>
            </div>
          )}
          <div
            ref={editorRef}
            className="rcmi-cell-draft min-h-[260px] max-h-[46vh] overflow-y-auto rounded-lg border border-border bg-surface px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary"
            contentEditable
            suppressContentEditableWarning
            onInput={() => { setError(''); saveSelection(); tick(); }}
            onKeyUp={() => { saveSelection(); tick(); }}
            onMouseUp={() => { saveSelection(); tick(); }}
            aria-label="Cell content editor"
          />
          <div className="rounded-lg border border-border p-4 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-2"><Table2 className="w-4 h-4" /> Nested table</h3>
            {table ? (
              <div className="space-y-2">
                <p className="text-xs text-muted">Caret is inside an inner table. Structure controls act only on that table.</p>
                {irregular && <p className="text-xs text-warning">This table uses merged or irregular cells, so row/column structure buttons are disabled. You can still edit text or remove the table.</p>}
                <div className="flex flex-wrap gap-1">
                  {[['row-before', 'Row before'], ['row-after', 'Row after'], ['col-before', 'Col before'], ['col-after', 'Col after'], ['row-delete', 'Delete row'], ['col-delete', 'Delete col']].map(([action, label]) => (
                    <button key={action} type="button" className="px-2.5 py-1.5 text-xs rounded-md border border-border hover:bg-surface-raised disabled:opacity-35" disabled={irregular || (action === 'row-delete' && table.rows.length <= 1) || (action === 'col-delete' && table.rows[0]?.cells.length <= 1)} onMouseDown={(e) => e.preventDefault()} onClick={() => mutateTable(action)}>{label}</button>
                  ))}
                  <button type="button" className="px-2.5 py-1.5 text-xs rounded-md border border-danger text-danger hover:bg-danger-light inline-flex items-center gap-1" onMouseDown={(e) => e.preventDefault()} onClick={() => mutateTable('remove')}><Trash2 className="w-3.5 h-3.5" /> Remove table</button>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <label className="text-xs font-medium text-muted">Rows<input className={`${inputCls} mt-1 w-full`} type="number" min="1" max="10" value={rows} onChange={(e) => setRows(e.target.value)} /></label>
                  <label className="text-xs font-medium text-muted">Columns<input className={`${inputCls} mt-1 w-full`} type="number" min="1" max="10" value={cols} onChange={(e) => setCols(e.target.value)} /></label>
                  <label className="col-span-2 text-xs font-medium text-muted">Caption (optional)<input className={`${inputCls} mt-1 w-full`} value={caption} onChange={(e) => setCaption(e.target.value)} /></label>
                </div>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={hasHeader} onChange={(e) => setHasHeader(e.target.checked)} /> First row is a header</label>
                <button type="button" className="px-3 py-2 text-sm rounded-md bg-primary text-primary-foreground hover:bg-primary-hover" onMouseDown={(e) => e.preventDefault()} onClick={insertTable}>Insert table at caret</button>
              </>
            )}
          </div>
        </div>
        <div className="sticky bottom-0 flex justify-end gap-2 px-5 py-4 border-t border-border bg-surface rounded-b-xl">
          <button type="button" className="px-4 py-2 text-sm rounded-md border border-border hover:bg-surface-raised" onClick={onCancel}>Cancel</button>
          <button type="button" className="px-4 py-2 text-sm rounded-md bg-primary text-primary-foreground hover:bg-primary-hover inline-flex items-center gap-2" onClick={apply}><Check className="w-4 h-4" /> Apply</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
