export function makeCell(content = '') {
  return { content: content || '', colSpan: 1, rowSpan: 1, hidden: false };
}

function normalizeCell(cell) {
  const c = { content: '', colSpan: 1, rowSpan: 1, hidden: false, ...(cell || {}) };
  c.colSpan = Math.max(1, parseInt(c.colSpan, 10) || 1);
  c.rowSpan = Math.max(1, parseInt(c.rowSpan, 10) || 1);
  c.hidden = !!c.hidden;
  return c;
}

export function tableRootAt(rows, r, c) {
  const cell = rows[r] && rows[r][c];
  if (cell && !cell.hidden) return [r, c];
  for (let i = 0; i < rows.length; i++) {
    for (let j = 0; j < rows[i].length; j++) {
      const x = rows[i][j];
      if (x.hidden) continue;
      if (i <= r && r < i + (x.rowSpan || 1) && j <= c && c < j + (x.colSpan || 1)) return [i, j];
    }
  }
  return [r, c];
}

export function normalizeTableRows(rows) {
  const out = (rows || []).map((row) => (row || []).map(normalizeCell));
  let cols = 0;
  out.forEach((row) => { cols = Math.max(cols, row.length); });
  out.forEach((row, r) => {
    while (row.length < cols) {
      const c = row.length;
      const root = tableRootAt(out, r, c);
      row.push(root[0] === r && root[1] === c ? makeCell() : { content: '', colSpan: 1, rowSpan: 1, hidden: true });
    }
  });
  return out;
}

export function tableRect(rows, a, b) {
  const rect = { r1: Math.min(a.r, b.r), r2: Math.max(a.r, b.r), c1: Math.min(a.c, b.c), c2: Math.max(a.c, b.c) };
  let changed = true;
  let guard = 0;
  while (changed && guard++ < 60) {
    changed = false;
    for (let r = rect.r1; r <= rect.r2; r++) {
      for (let c = rect.c1; c <= rect.c2; c++) {
        const root = tableRootAt(rows, r, c);
        const cell = rows[root[0]]?.[root[1]];
        if (!cell) continue;
        const rEnd = root[0] + (cell.rowSpan || 1) - 1;
        const cEnd = root[1] + (cell.colSpan || 1) - 1;
        if (root[0] < rect.r1) { rect.r1 = root[0]; changed = true; }
        if (root[1] < rect.c1) { rect.c1 = root[1]; changed = true; }
        if (rEnd > rect.r2) { rect.r2 = rEnd; changed = true; }
        if (cEnd > rect.c2) { rect.c2 = cEnd; changed = true; }
      }
    }
  }
  return rect;
}

export function tableMerge(rows, rect) {
  const next = normalizeTableRows(rows);
  const root = next[rect.r1][rect.c1];
  root.rowSpan = rect.r2 - rect.r1 + 1;
  root.colSpan = rect.c2 - rect.c1 + 1;
  for (let r = rect.r1; r <= rect.r2; r++) {
    for (let c = rect.c1; c <= rect.c2; c++) {
      if (r === rect.r1 && c === rect.c1) continue;
      next[r][c].hidden = true;
      next[r][c].colSpan = 1;
      next[r][c].rowSpan = 1;
    }
  }
  return next;
}

export function tableSplit(rows, r, c) {
  const next = normalizeTableRows(rows);
  const root = tableRootAt(next, r, c);
  const cell = next[root[0]]?.[root[1]];
  if (!cell) return next;
  const rs = cell.rowSpan || 1;
  const cs = cell.colSpan || 1;
  if (rs === 1 && cs === 1) return next;
  for (let i = root[0]; i < root[0] + rs; i++) {
    for (let j = root[1]; j < root[1] + cs; j++) {
      if (i === root[0] && j === root[1]) continue;
      if (next[i]?.[j]) next[i][j].hidden = false;
    }
  }
  cell.rowSpan = 1;
  cell.colSpan = 1;
  return next;
}

export function tableInsertRow(rows, at) {
  const next = normalizeTableRows(rows);
  const cols = next[0] ? next[0].length : 0;
  const extended = {};
  const newRow = [];
  for (let c = 0; c < cols; c++) {
    let covered = false;
    if (at > 0) {
      const root = tableRootAt(next, at - 1, c);
      const cell = next[root[0]][root[1]];
      const key = `${root[0]}:${root[1]}`;
      covered = root[0] + (cell.rowSpan || 1) - 1 >= at;
      if (covered && !extended[key]) {
        extended[key] = true;
        cell.rowSpan = (cell.rowSpan || 1) + 1;
      }
    }
    newRow.push(covered ? { content: '', colSpan: 1, rowSpan: 1, hidden: true } : makeCell());
  }
  next.splice(at, 0, newRow);
  return next;
}

export function tableInsertCol(rows, at) {
  const next = normalizeTableRows(rows);
  const extended = {};
  next.forEach((row, r) => {
    let covered = false;
    if (at > 0) {
      const root = tableRootAt(next, r, at - 1);
      const cell = next[root[0]][root[1]];
      const key = `${root[0]}:${root[1]}`;
      covered = root[1] + (cell.colSpan || 1) - 1 >= at;
      if (covered && !extended[key]) {
        extended[key] = true;
        cell.colSpan = (cell.colSpan || 1) + 1;
      }
    }
    row.splice(at, 0, covered ? { content: '', colSpan: 1, rowSpan: 1, hidden: true } : makeCell());
  });
  return next;
}

export function tableDeleteRow(rows, at) {
  const next = normalizeTableRows(rows);
  if (next.length <= 1) return next;
  const cols = next[0].length;
  const seen = {};
  for (let c = 0; c < cols; c++) {
    const root = tableRootAt(next, at, c);
    const key = `${root[0]}:${root[1]}`;
    if (seen[key]) continue;
    seen[key] = true;
    const cell = next[root[0]]?.[root[1]];
    if (!cell) continue;
    const rs = cell.rowSpan || 1;
    if (root[0] === at) {
      if (rs > 1 && at + 1 < next.length) {
        const below = next[at + 1][root[1]];
        below.hidden = false;
        below.colSpan = cell.colSpan || 1;
        below.rowSpan = rs - 1;
        below.content = cell.content || below.content || '';
      }
    } else {
      cell.rowSpan = Math.max(1, rs - 1);
    }
  }
  next.splice(at, 1);
  return next;
}

export function tableDeleteCol(rows, at) {
  const next = normalizeTableRows(rows);
  if (!next[0] || next[0].length <= 1) return next;
  const seen = {};
  for (let r = 0; r < next.length; r++) {
    const root = tableRootAt(next, r, at);
    const key = `${root[0]}:${root[1]}`;
    const cell = next[root[0]]?.[root[1]];
    if (!cell) continue;
    if (!seen[key]) {
      seen[key] = true;
      const cs = cell.colSpan || 1;
      if (root[1] === at && cs > 1 && at + 1 < next[r].length) {
        const right = next[r][at + 1];
        right.hidden = false;
        right.colSpan = cs - 1;
        right.rowSpan = cell.rowSpan || 1;
        right.content = cell.content || right.content || '';
      } else if (root[1] !== at) {
        cell.colSpan = Math.max(1, cs - 1);
      }
    }
    next[r].splice(at, 1);
  }
  return next;
}

export function tableHeaderSet(attrs, rowCount) {
  if (Array.isArray(attrs.headerRowIdx)) {
    return attrs.headerRowIdx.filter((i) => typeof i === 'number' && i >= 0 && i < rowCount).sort((a, b) => a - b);
  }
  const n = attrs.hasHeader ? Math.min(Math.max(1, attrs.headerRows || 1), rowCount) : 0;
  return Array.from({ length: n }, (_, i) => i);
}

export function tableTheadCount(headerSet) {
  let n = 0;
  while (headerSet.indexOf(n) !== -1) n++;
  return n;
}

export function tableShiftHeaderIdx(set, insIdx = null, delIdx = null) {
  const out = [];
  set.forEach((i) => {
    if (delIdx !== null) {
      if (i === delIdx) return;
      if (i > delIdx) i--;
    }
    if (insIdx !== null && i >= insIdx) i++;
    out.push(i);
  });
  return out.sort((a, b) => a - b);
}

const BLOCK_TAG_RE = /<\s*\/?\s*(table|ul|ol|p|blockquote|img|pre|div)\b/i;
export function isStructuredCellHtml(html) {
  return !!html && BLOCK_TAG_RE.test(html);
}

const escapeHtml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** rowCount is the TOTAL row count — the header row counts as one. */
export function innerTableHtml({ rows = 3, cols = 2, hasHeader = true, caption = '' } = {}) {
  rows = Math.max(1, Math.min(10, parseInt(rows, 10) || 1));
  cols = Math.max(1, Math.min(10, parseInt(cols, 10) || 1));
  let h = '<table class="rcmi-cell-table">';
  if (caption) h += `<caption>${escapeHtml(caption)}</caption>`;
  const bodyRows = hasHeader ? Math.max(0, rows - 1) : rows;
  if (hasHeader) {
    h += '<thead><tr>';
    for (let c = 0; c < cols; c++) h += '<th scope="col"><p><br></p></th>';
    h += '</tr></thead>';
  }
  if (bodyRows > 0) {
    h += '<tbody>';
    for (let r = 0; r < bodyRows; r++) {
      h += '<tr>';
      for (let c = 0; c < cols; c++) h += '<td><p><br></p></td>';
      h += '</tr>';
    }
    h += '</tbody>';
  }
  return `${h}</table><p><br></p>`;
}
