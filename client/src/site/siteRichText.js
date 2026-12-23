/**
 * Rich-text + URL helpers used by the public site renderer (and therefore by
 * the editor canvas, which renders the same components). Behavior is copied
 * verbatim from the original pages/public/Home.jsx so published pages render
 * exactly as before.
 */
import { marked } from 'marked';
import DOMPurify from 'dompurify';

// GFM + line-break support, links open in new tab safely
marked.use({
  gfm: true,
  breaks: true,
  renderer: (() => {
    const r = new marked.Renderer();
    r.link = ({ href, title, tokens }) => {
      const text = tokens.map(t => t.raw ?? '').join('');
      const titleAttr = title ? ` title="${title}"` : '';
      return `<a href="${href}"${titleAttr} target="_blank" rel="noopener noreferrer">${text}</a>`;
    };
    return r;
  })(),
});

const SANITIZE_OPTS = {
  ALLOWED_TAGS: ['p','br','strong','em','b','i','u','s','strike','del','ins','sub','sup','small','mark','a','ul','ol','li','blockquote','code','pre','h1','h2','h3','h4','h5','h6','hr','img','span','font','div'],
  ALLOWED_ATTR: ['href','title','target','rel','src','alt','class','style','face','size','color','align'],
};

const HTML_TAG_RE = /<(?:p|span|strong|em|b|i|u|s|strike|del|h[1-6]|ul|ol|blockquote|a|font)(?:\s|>)/i;

/** Field value (HTML from inline editing, or lightweight markdown) → safe HTML. */
export const renderRichText = (value) => {
  const source = value || '';
  const html = HTML_TAG_RE.test(source) ? source : marked.parse(source);
  return DOMPurify.sanitize(html, SANITIZE_OPTS);
};

/**
 * Same as renderRichText but without a wrapping <p> for markdown input — what
 * an inline contentEditable inside a heading/span should start from.
 */
export const renderInlineRichText = (value) => {
  const source = value || '';
  const html = HTML_TAG_RE.test(source) ? source : marked.parseInline(source, { breaks: true });
  return DOMPurify.sanitize(html, SANITIZE_OPTS);
};

/** dangerouslySetInnerHTML helper; undefined for empty so React renders nothing. */
export const rt = (value) => {
  const html = renderRichText(value);
  return html ? { __html: html } : undefined;
};

export const buttonClass = (variant = 'gold') =>
  `public-slider-button public-slider-button--${['gold', 'outline', 'default'].includes(variant) ? variant : 'gold'}`;

export const resolveUrl = (url) => {
  if (!url) return '';
  url = url.replace(/['"]/g, ''); // Strip quotes
  // Convert same-origin absolute URLs to relative paths
  if (url.startsWith('http')) {
    try {
      const parsed = new URL(url);
      if (parsed.hostname === window.location.hostname) return parsed.pathname + parsed.search + parsed.hash;
    } catch { /* fall through */ }
    return url;
  }
  if (url.startsWith('/')) return url;
  return `/uploads/${url}`;
};

/**
 * Safe user-supplied URL (links and media). Returns the trimmed URL or ''.
 * Only these kinds of address may name a scheme: browsers also run spellings
 * like "java\nscript:", so everything else before a colon is refused.
 */
export const isSafeUrl = (raw) => {
  const url = String(raw || '').trim();
  if (/^(https?|mailto|tel|sms|webcal|whatsapp):/i.test(url)) return url;
  return /^[^/?#]*:/.test(url) ? '' : url;
};

/** HTML an editor typed, with its formatting but without anything that runs code. */
export const cleanHtml = (html) => DOMPurify.sanitize(html || '', { USE_PROFILES: { html: true } });

const TABLE_CELL_SANITIZE_OPTS = {
  ALLOWED_TAGS: ['table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col', 'p', 'br', 'strong', 'em', 'b', 'i', 'u', 's', 'strike', 'del', 'ins', 'sub', 'sup', 'small', 'mark', 'a', 'ul', 'ol', 'li', 'blockquote', 'code', 'pre', 'img', 'span', 'div'],
  ALLOWED_ATTR: ['href', 'title', 'target', 'rel', 'src', 'alt', 'class', 'style', 'colspan', 'rowspan', 'scope'],
};

/** A table cell's stored HTML, cleaned: what its editor starts from. */
export const cleanTableCellHtml = (html) => DOMPurify.sanitize(html || '', TABLE_CELL_SANITIZE_OPTS);

const TABLE_TAG_RE = /<\/?table\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;

/** Deepest table nesting in HTML: 0 none, 1 flat table, 2 table-in-table. */
const maxTableDepth = (html) => {
  let depth = 0;
  let max = 0;
  TABLE_TAG_RE.lastIndex = 0;
  let m;
  while ((m = TABLE_TAG_RE.exec(html || ''))) {
    if (/^<\//.test(m[0])) depth = Math.max(0, depth - 1);
    else {
      depth += 1;
      max = Math.max(max, depth);
    }
  }
  return max;
};

/** True when any table contains another table (unsupported beyond one level). */
export const hasNestedTableInTable = (html) => maxTableDepth(html) > 1;

/**
 * Sanitize structured table-cell HTML and give each top-level inner table its
 * scroll wrapper + display class. Nested tables inside those tables are not
 * wrapped (and are rejected by the cell editor before Apply).
 */
export const renderTableCellHtml = (value) => {
  const html = cleanTableCellHtml(value);
  if (!html) return '';
  const doc = document.implementation.createHTMLDocument('');
  doc.body.innerHTML = html;
  doc.body.querySelectorAll('[href], [src]').forEach((el) => {
    ['href', 'src'].forEach((attr) => {
      const raw = el.getAttribute(attr);
      if (raw == null) return;
      const safe = isSafeUrl(raw);
      if (safe) el.setAttribute(attr, safe);
      else el.removeAttribute(attr);
    });
  });
  doc.body.querySelectorAll('a[target="_blank"]').forEach((a) => a.setAttribute('rel', 'noopener noreferrer'));
  // Work outward-in so a table already inside an illegal deeper table does
  // not receive the outer-table treatment; the editor blocks that content.
  Array.from(doc.body.querySelectorAll('table')).forEach((table) => {
    if (table.parentElement?.closest('table')) return;
    const cls = table.getAttribute('class') || '';
    if (!/(^|\s)rcmi-cell-table(\s|$)/.test(cls)) table.setAttribute('class', `${cls} rcmi-cell-table`.trim());
    if (table.parentElement?.classList?.contains('rcmi-cell-table-scroll')) return;
    const wrap = doc.createElement('div');
    wrap.setAttribute('class', 'rcmi-cell-table-scroll');
    wrap.setAttribute('tabindex', '0');
    table.parentNode.insertBefore(wrap, table);
    wrap.appendChild(table);
  });
  return doc.body.innerHTML;
};
