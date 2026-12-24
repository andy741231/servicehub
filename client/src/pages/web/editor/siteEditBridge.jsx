/**
 * Editable implementations of the site field components (src/site/fields.jsx).
 *
 * The editor renders blocks with the SAME components as the public site
 * (src/site/SiteBlock.jsx) and provides these through SiteEditContext, so
 * text/images/links become editable in place while the surrounding markup,
 * classes and theme stay identical to what visitors see.
 */
import { useMemo, useState, useRef, useEffect, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { PageSuggestions } from './LinkPicker';
import { Plus, Link2, Check, X, Video } from 'lucide-react';
import { SiteEditContext, isBlank, useOpened, useSiteEdit } from '../../../site/fields';
import { isSafeUrl, renderInlineRichText, renderRichText } from '../../../site/siteRichText';
import InlineTextEditor from './InlineTextEditor';
import EditableImage from './EditableImage';
import PhotoPrompt from './PhotoPrompt';
import AddMediaDialog from './AddMediaDialog';
import { SAMPLE_VIDEO } from './samplePhotos';
import { whereIs } from './pageChanges';
import { coveredTop, visibleBottom } from './fluid/pageControls.js';

// ── Path helpers ("items.2.label") ─────────────────────────────────────────
const splitPath = (path) => path.split('.').map((k) => (/^\d+$/.test(k) ? Number(k) : k));

export function getPath(obj, path) {
  return splitPath(path).reduce((acc, k) => (acc == null ? undefined : acc[k]), obj);
}

function setIn(obj, keys, value) {
  const [k, ...rest] = keys;
  const base = obj ?? (typeof k === 'number' ? [] : {});
  const copy = Array.isArray(base) ? [...base] : { ...base };
  copy[k] = rest.length ? setIn(base[k], rest, value) : value;
  return copy;
}

/** Top-level content update ({ key: newValue }) for setting `path` to `value`. */
export function contentUpdateForPath(content, path, value) {
  const keys = splitPath(path);
  const top = keys[0];
  return { [top]: keys.length === 1 ? value : setIn(content?.[top], keys.slice(1), value) };
}

/**
 * `path` was meant for the content `before`. In the content as it is now, an
 * item of a list on the way can be somewhere else: the path to it, or null when
 * it is gone.
 */
export function pathNow(before, now, path) {
  let [a, b] = [before, now];
  const keys = [];
  for (const key of splitPath(path)) {
    const at = typeof key === 'number' && Array.isArray(a) && Array.isArray(b) ? whereIs(a, b, key) : key;
    if (at === -1) return null;
    keys.push(at);
    [a, b] = [a?.[key], b?.[at]];
  }
  return keys.join('.');
}

// ── Value conversion ───────────────────────────────────────────────────────
const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** contentEditable HTML → plain text (line breaks preserved as \n). */
export function htmlToPlain(html) {
  const withBreaks = String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(div|p)>\s*<(div|p)[^>]*>/gi, '\n')
    .replace(/<(div|p)[^>]*>/gi, '\n');
  const el = document.createElement('div');
  el.innerHTML = withBreaks;
  return (el.textContent || '').replace(/^\n+/, '').replace(/\n+$/, '');
}

// Plain values render as text on the site, where a stored newline collapses to
// a space — so keep it as a literal newline (not <br>) to look identical.
const plainToHtml = (s) => escapeHtml(String(s || ''));

// ── Blank fields ───────────────────────────────────────────────────────────
// The canvas shows what visitors see: nothing where a text is blank. In the
// selected block, one that belongs there (a title) shows its placeholder; the
// optional ones are in the "+ Add" of the block's bar (blockAdds.js) and stay on
// the page from then on, until they are left blank.
//
// The header has no such bar: a button left blank there is a dashed chip, "+ Button".
export const optionalChipLabel = (placeholder, fallback) => {
  const base = String(placeholder || fallback || '').replace(/\s*\(optional\)\s*$/i, '').trim() || fallback;
  return base.charAt(0).toUpperCase() + base.slice(1);
};
function OptionalChip({ label, onOpen }) {
  return (
    <button
      type="button"
      className="site-edit-optional site-editor-chrome"
      data-optional-chip=""
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); onOpen(); }}
      title={`Add ${label.toLowerCase()} — hidden on the site while empty`}
    >
      <Plus className="w-3 h-3" aria-hidden="true" /> {label}
    </button>
  );
}

/** The block's bar offers what is missing, while it is. */
function useOffer(missing, path, label) {
  const { adds } = useSiteEdit();
  useEffect(() => (adds && missing ? adds.offer({ path, label }) : undefined), [adds, missing, path, label]);
}

/**
 * Whether a text or button is a field now, or blank (`chip`: with a chip to
 * open it), and what the field needs to know.
 */
function useField({ path, value, optional, label, away, prompt }) {
  const { adds, selected, startEditing, endEditing } = useSiteEdit();
  const [writing, setWriting] = useState(false); // while somebody writes in it, it stays, also when emptied
  const [chipOpen, setChipOpen] = useState(false);
  const opened = useOpened(path);
  useOffer(optional && !away && isBlank(value), path, label);
  const shown = !isBlank(value) || writing || opened || chipOpen || prompt || (!optional && selected);
  return {
    shown,
    chip: !shown && optional && !adds && <OptionalChip label={label} onOpen={() => setChipOpen(true)} />,
    field: {
      autoFocus: chipOpen || (opened && adds.isFirst(path)),
      onStart: () => { setWriting(true); adds?.enter(path); startEditing?.(); },
      onEnd: () => { setWriting(false); setChipOpen(false); adds?.leave(path); endEditing?.(); },
    },
  };
}

// ── Field implementations ──────────────────────────────────────────────────
function EditText({ optional, prompt, away, label, ...props }) {
  const { as: Tag, path, value, className, style, placeholder } = props;
  const { shown, chip, field } = useField({ path, value, optional, away, prompt, label: label || optionalChipLabel(placeholder, 'Text') });
  if (shown) return <EditTextField {...props} {...field} className={prompt ? `${className || ''} site-edit-prompt` : className} />;
  if (optional && !chip) return null;
  return <Tag className={className} style={style}>{chip}</Tag>;
}

function EditTextField({ as: Tag, path, value, className, style, placeholder, multiline, plain, inline, prefix, suffix, toolbar, autoFocus, onStart, onEnd }) {
  const { update } = useSiteEdit();
  // Exactly the HTML the public site renders (src/site/fields.jsx), so the
  // field looks the same while editing as it does on the published page.
  // (trim: marked appends "\n" after </p>, which would become a stray text
  // node outside the paragraph where End/typing lands.)
  const wrapped = !!(prefix || suffix);
  let html = plain ? plainToHtml(value) : (inline ? renderInlineRichText(value).trim() : renderRichText(value).trim());
  // Decorated fields (quote marks) render inline on the site: `“text”` is one
  // paragraph. Editing a lone <p> inside the decoration's <span> put each mark
  // on its own line (and made the block jump in height when editing ended).
  if (wrapped && !plain) {
    const single = html.match(/^<p>([\s\S]*)<\/p>$/);
    if (single && !/<\/?p[\s>]/i.test(single[1])) html = single[1];
  }
  const onChange = (next) => update(path, plain ? htmlToPlain(next) : next);
  const editor = (
    <InlineTextEditor
      tag={wrapped ? 'span' : Tag}
      field={path}
      content={html}
      onChange={onChange}
      onEditingStart={onStart}
      onEditingEnd={onEnd}
      placeholder={placeholder}
      multiline={multiline}
      autoFocus={autoFocus}
      // plain → no formatting (it would be dropped on save); long-form text →
      // headings/lists; everything else → bold/italic/link.
      toolbar={plain ? 'none' : (toolbar || 'inline')}
      className={wrapped ? '' : (className || '')}
      style={wrapped ? undefined : style}
    />
  );
  // Decorations (quote marks, "— ") stay outside the editable text so they
  // are shown but never stored.
  if (wrapped) return <Tag className={className} style={style}>{prefix}{editor}{suffix}</Tag>;
  return editor;
}

function EditImage({ path, value, alt, className, style, wrapperClassName, placeholder, optional, empty, quiet, underWords }) {
  const { adds, update, startEditing, endEditing } = useSiteEdit();
  const opened = useOpened(path);
  useOffer(optional && !value, path, 'Image');
  if (adds && optional && !value && !opened) return null;
  return (
    <EditableImage
      field={path}
      src={value}
      alt={alt}
      className={className}
      style={style}
      wrapperClassName={wrapperClassName}
      placeholder={placeholder}
      empty={empty}
      quiet={quiet}
      underWords={underWords}
      onChange={(url) => update(path, url)}
      onRemove={() => update(path, '')}
      onEditingStart={startEditing}
      onEditingEnd={endEditing}
    />
  );
}

/**
 * For a block without its photo. While it waits for one (`content.wantsMedia`, set
 * by ready-made sections) it asks on the page; after that, "Add image" is in its bar.
 */
function EditPhotoPrompt({ path }) {
  const { content, patch, startEditing, endEditing } = useSiteEdit();
  if (!content.wantsMedia) return <EditImage path={path} wrapperClassName="absolute" quiet />;
  return (
    <PhotoPrompt
      tone="block"
      onPick={(url) => patch({ [path]: url, wantsMedia: undefined })}
      onSkip={() => patch({ wantsMedia: undefined })}
      onOpen={startEditing}
      onClose={() => endEditing?.(true)}
    />
  );
}

/**
 * The video of a block, like a picture: click it to replace or remove it. While
 * nobody has chosen one (no children): a drawn one, as big as the real one will be.
 */
function EditVideo({ current, children }) {
  const { patch, startEditing, endEditing } = useSiteEdit();
  const [asking, setAsking] = useState(false);
  const open = (e) => { e.preventDefault(); e.stopPropagation(); startEditing?.(); setAsking(true); };
  const close = () => { setAsking(false); endEditing?.(true); };
  const put = (url) => {
    const link = /(^|[/.])(youtube\.com|youtu\.be|vimeo\.com)\//i.test(url);
    patch({ videoUrl: link ? url : '', videoFile: link ? '' : url });
    close();
  };
  return (
    <>
      {children ? (
        <div className="relative">
          {children}
          <button type="button" className="site-editor-chrome absolute inset-0 rounded-lg transition-colors hover:bg-white/10" onClick={open} aria-label="Edit video" data-editable-media="Replace video" />
        </div>
      ) : (
        <button
          type="button"
          className="site-editor-chrome group/demo flex aspect-video w-full items-end justify-center rounded-lg pb-[4%]"
          style={{ background: `url("${SAMPLE_VIDEO}") center / cover` }}
          onClick={open}
          aria-label="Add video"
          data-demo-video=""
        >
          <span className="site-edit-optional group-hover/demo:border-solid" style={{ background: 'hsl(0 0% 100% / .92)' }} data-one-click="">
            <Video className="w-3 h-3" aria-hidden="true" /> Add video
          </span>
        </button>
      )}
      {asking && (
        <AddMediaDialog
          kind="video"
          title={children ? 'Replace video' : 'Add video'}
          current={current}
          example="https://www.youtube.com/watch?v=…"
          onPick={put}
          onRemove={children ? () => put('') : undefined}
          onClose={close}
        />
      )}
    </>
  );
}

function isSafeHref(raw) {
  const url = raw.trim();
  if (!url) return true; // empty clears the link
  if (url.startsWith('/') || url.startsWith('#')) return true;
  if (/^(https?:|mailto:|tel:)/i.test(url)) return true;
  return !url.includes(':');
}

function EditLink({ optional, away, ...props }) {
  const { textPath, text, className, style, after, placeholder } = props;
  const { shown, chip, field } = useField({ path: textPath, value: text, optional, away, label: optionalChipLabel(placeholder, 'Button') });
  if (shown) return <EditLinkField {...props} {...field} />;
  if (optional) return chip || null;
  return <a className={className} style={style}>{after}</a>;
}

/**
 * Where the small window of a link lies on the page: under the link, or over it
 * where the window or the page ends there. It stays over it when its list gets
 * shorter.
 */
function usePlaceBy(open, linkRef, boxRef) {
  const [place, setPlace] = useState(null);
  useLayoutEffect(() => {
    if (!open) { setPlace(null); return undefined; }
    const [link, box] = [linkRef.current, boxRef.current];
    const { documentElement: page, body, defaultView } = box.ownerDocument;
    const put = () => {
      const at = link.getBoundingClientRect();
      const from = (box.offsetParent || body).getBoundingClientRect();
      const { width, height } = box.getBoundingClientRect();
      const under = at.bottom + height + 16 <= Math.min(visibleBottom(link), page.clientHeight);
      const over = at.top - height - 16 >= coveredTop(link);
      setPlace((now) => {
        const above = now?.above || (!under && over);
        return { above, left: Math.max(8, Math.min(at.left, page.clientWidth - width - 8)) - from.left, top: (above ? at.top - 8 : at.bottom + 8) - from.top };
      });
    };
    put();
    const ro = new defaultView.ResizeObserver(put);
    ro.observe(box);
    return () => ro.disconnect();
  }, [open, linkRef, boxRef]);
  return place ? { left: place.left, top: place.top, transform: place.above ? 'translateY(-100%)' : undefined } : { visibility: 'hidden' };
}

function EditLinkField({ textPath, hrefPath, text, href, className, style, after, placeholder, autoFocus, onStart, onEnd }) {
  const { update, selected, startEditing, endEditing } = useSiteEdit();
  const [editingHref, setEditingHref] = useState(false);
  const [draft, setDraft] = useState('');
  const [draftTyped, setDraftTyped] = useState(false); // filter pages only once typing
  const [error, setError] = useState('');
  const linkRef = useRef(null);
  const popRef = useRef(null);
  const inputRef = useRef(null);

  const openHref = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDraft(href || '');
    setDraftTyped(false);
    setError('');
    setEditingHref(true);
    startEditing?.();
  };

  // `done`: with the keyboard or one of its own buttons; the link's button gets the keyboard back.
  const closeHref = (done) => {
    setEditingHref(false);
    setError('');
    endEditing?.();
    if (done === true) linkRef.current?.querySelector('.site-edit-link-btn')?.focus({ preventScroll: true });
  };

  const saveHref = (e) => {
    e?.preventDefault();
    e?.stopPropagation();
    const trimmed = draft.trim();
    if (!isSafeHref(trimmed)) {
      setError('Use https://, /page, #section, or mailto:');
      return;
    }
    update(hrefPath, trimmed);
    closeHref(true);
  };

  useEffect(() => {
    if (!editingHref) return undefined;
    setTimeout(() => { inputRef.current?.focus(); inputRef.current?.select(); }, 0);
    const doc = popRef.current?.ownerDocument || document;
    const onDown = (e) => {
      if (popRef.current?.contains(e.target)) return;
      closeHref();
    };
    doc.addEventListener('mousedown', onDown, true);
    if (doc !== document) document.addEventListener('mousedown', onDown, true);
    return () => {
      doc.removeEventListener('mousedown', onDown, true);
      if (doc !== document) document.removeEventListener('mousedown', onDown, true);
    };
  }, [editingHref]); // eslint-disable-line react-hooks/exhaustive-deps

  // The site's own <a>, without anything around it: the page's styles go by what
  // stands where. (preventDefault: clicking into the label must not follow the link.)
  const place = usePlaceBy(editingHref, linkRef, popRef);
  return (
    <>
      <a ref={linkRef} href={isSafeUrl(href) || '#'} className={`${className || ''} site-edit-link`} style={style} onClick={(e) => e.preventDefault()}>
        <InlineTextEditor
          tag="span"
          field={textPath}
          content={plainToHtml(text)}
          onChange={(next) => update(textPath, htmlToPlain(next))}
          onEditingStart={onStart}
          onEditingEnd={onEnd}
          placeholder={placeholder}
          autoFocus={autoFocus}
          toolbar="none"
        />
        {after}
        {/* On the corner of the button, where it takes no room. */}
        {selected && (
          <button
            type="button"
            className="site-edit-link-btn site-editor-chrome site-editor-ui"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={openHref}
            title={`Link: ${href || '(none)'} — click to change`}
            aria-label="Edit link URL"
            aria-expanded={editingHref}
          >
            <Link2 className="w-3.5 h-3.5" />
          </button>
        )}
      </a>
      {/* On the page itself: a card or a slide would cut it off. */}
      {editingHref && createPortal(
        <form
          ref={popRef}
          onSubmit={saveHref}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="site-editor-chrome absolute z-[2500] bg-[#181b22] text-left text-white rounded-lg shadow-xl p-2 flex flex-col gap-1 w-[260px]"
          style={place}
          role="dialog"
          aria-label="Edit link URL"
        >
          <div className="flex items-center gap-1">
            <input
              ref={inputRef}
              type="text"
              value={draft}
              onChange={(e) => { setDraft(e.target.value); setDraftTyped(true); setError(''); }}
              onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); closeHref(true); } }}
              placeholder="https://…, /page, mailto:…"
              aria-label="Link URL"
              className="flex-1 bg-white/10 text-white placeholder-white/40 text-xs px-2 py-1.5 rounded border border-white/15 focus:outline-none focus:border-primary"
            />
            <button type="submit" title="Apply link" aria-label="Apply link" className="w-7 h-7 rounded bg-primary text-white flex items-center justify-center shrink-0">
              <Check className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => closeHref(true)} title="Cancel" aria-label="Cancel link edit" className="w-7 h-7 rounded hover:bg-white/10 text-white/70 flex items-center justify-center shrink-0">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {error && <span className="text-[11px] text-red-400 px-1">{error}</span>}
          <PageSuggestions tone="dark" query={draftTyped ? draft : ''} onPick={(next) => { update(hrefPath, next); closeHref(true); }} />
        </form>,
        linkRef.current.closest('.public-site') || linkRef.current.ownerDocument.body,
      )}
    </>
  );
}

/** One more of something: the block's bar offers it, or, without one, a pill on the page does. */
function AddOne({ path, label, onAdd, className = 'flex justify-center py-3', wide = false }) {
  const { adds } = useSiteEdit();
  const latest = useRef(onAdd);
  latest.current = onAdd;
  useEffect(() => adds?.offer({ path, label, add: () => latest.current() }), [adds, path, label]);
  if (adds) return null;
  return (
    <div className={`site-editor-chrome ${className}`}>
      <button type="button" onMouseDown={(e) => e.stopPropagation()} onClick={onAdd} className={`site-edit-add ${wide ? 'w-full justify-center' : ''}`}>
        <Plus className="w-3.5 h-3.5" /> {label}
      </button>
    </div>
  );
}

function EditListAdd({ path, make, label }) {
  const { update } = useSiteEdit();
  return <AddOne path={path} label={label} onAdd={() => update(path, (items) => [...(items || []), make()])} />;
}

/**
 * Provides editable fields for one block.
 * @param onUpdateContent  receives a function: the content as it is now → a
 *                         top-level update object, or null for nothing; or just
 *                         such an object
 * @param onAddNestedBlock (colIndex) => void, for legacy grid blocks
 * @param adds             where to report what the block can still get (blockAdds.js)
 * @param selected         the block is selected: it shows what helps with editing it
 */
export function SiteEditProvider({ content, onUpdateContent, onEditingStart, onEditingEnd, onAddNestedBlock, adds, selected = true, children }) {
  const value = useMemo(() => ({
    Text: EditText,
    Image: EditImage,
    Link: EditLink,
    ListAdd: EditListAdd,
    PhotoPrompt: EditPhotoPrompt,
    Video: EditVideo,
    NestedAdd: onAddNestedBlock
      ? ({ colIndex }) => <AddOne path={`items.${colIndex}.blocks`} label={`Block in column ${colIndex + 1}`} onAdd={() => onAddNestedBlock(colIndex)} className="py-2" wide />
      : null,
    content,
    update: (path, v) => onUpdateContent((now) => {
      const at = pathNow(content, now, path);
      return at && contentUpdateForPath(now, at, typeof v === 'function' ? v(getPath(now, at)) : v);
    }),
    patch: onUpdateContent, // several top-level fields in one change
    startEditing: onEditingStart,
    endEditing: onEditingEnd,
    adds,
    selected,
  }), [content, onUpdateContent, onEditingStart, onEditingEnd, onAddNestedBlock, adds, selected]);
  return <SiteEditContext.Provider value={value}>{children}</SiteEditContext.Provider>;
}
