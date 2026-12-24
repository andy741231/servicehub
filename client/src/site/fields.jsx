/**
 * Field components used by site blocks. Each one renders the published
 * markup by default; when a block is rendered inside the editor, the editor
 * supplies editable implementations through SiteEditContext. This is what
 * lets the editor canvas and the public site share one set of block
 * components (no editor code ends up in the public bundle).
 *
 * Every field takes a `path` into block.content, e.g. "title" or
 * "items.2.label". Edit implementations call update(path, value).
 */
import { createContext, useContext, useSyncExternalStore } from 'react';
import { isSafeUrl, rt, renderInlineRichText } from './siteRichText';

/**
 * null on the public site. In the editor: { Text, Image, Link, ListAdd,
 * NestedAdd, PhotoPrompt, Video } components (see pages/web/editor/siteEditBridge.jsx).
 */
export const SiteEditContext = createContext(null);
export const useSiteEdit = () => useContext(SiteEditContext);

const nothing = () => () => {};
/** Only in the editor: this text is on the page although it is blank, to be filled in. */
export const useOpened = (path) => {
  const adds = useSiteEdit()?.adds;
  return useSyncExternalStore(adds?.subscribe || nothing, () => !!adds?.isOpen(path), () => false);
};

/** Nothing to read: no text, or tags without any. */
export const isBlank = (v) => !String(v ?? '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();

/**
 * Text field. Rich (HTML/markdown, the default) or `plain` (rendered as text).
 * `prefix`/`suffix` decorate the published value (e.g. quote marks) without
 * being stored. `optional` fields render nothing when blank; in the editor the
 * block's bar offers to add them.
 *
 * Only for the editor: `toolbar="full"` offers headings/lists for long-form text
 * (other rich fields get inline formatting, plain fields none); `label` is what
 * the bar calls it, if not like its placeholder; `prompt` keeps the placeholder
 * on the page while the block isn't selected, for one that visitors see too;
 * `away` says it is out of sight (another slide), so it isn't offered.
 */
export function Text({ as: Tag = 'div', path, value, className, style, placeholder, multiline, plain, inline, optional, prefix = '', suffix = '', toolbar, label, prompt, away }) {
  const edit = useSiteEdit();
  if (edit?.Text) {
    return (
      <edit.Text
        as={Tag} path={path} value={value} className={className} style={style}
        placeholder={placeholder} multiline={multiline} plain={plain} inline={inline} prefix={prefix} suffix={suffix}
        toolbar={toolbar} optional={optional} label={label} prompt={prompt} away={away}
      />
    );
  }
  if (optional && isBlank(value)) return null;
  if (plain) return <Tag className={className} style={style}>{value}</Tag>;
  if (inline) {
    const html = value ? renderInlineRichText(`${prefix}${value}${suffix}`) : '';
    return <Tag className={className} style={style} dangerouslySetInnerHTML={html ? { __html: html } : undefined} />;
  }
  return <Tag className={className} style={style} dangerouslySetInnerHTML={rt(value && `${prefix}${value}${suffix}`)} />;
}

/**
 * Image field (`value` is the image URL). An image nobody has chosen yet renders
 * `empty`, or nothing. In the editor there is a drawn photo to click then, except
 * for an `optional` one: the block's bar offers it.
 */
export function Image({ path, value, alt, className, style, wrapperClassName, placeholder, optional, empty = null, underWords }) {
  const edit = useSiteEdit();
  if (edit?.Image) return <edit.Image path={path} value={value} alt={alt} className={className} style={style} wrapperClassName={wrapperClassName} placeholder={placeholder} optional={optional} empty={empty} underWords={underWords} />;
  if (!value) return empty;
  return <img src={value} alt={alt} className={className} style={style} />;
}

/**
 * Link/button: editable label (`textPath`) + URL (`hrefPath`). `after` is
 * decoration rendered after the label (e.g. an arrow). `optional` and `away`:
 * see Text.
 */
export function Link({ textPath, hrefPath, text, href, className, style, after = null, optional, placeholder, target, rel, away }) {
  const edit = useSiteEdit();
  if (edit?.Link) {
    return (
      <edit.Link
        textPath={textPath} hrefPath={hrefPath} text={text} href={href}
        className={className} style={style} after={after} placeholder={placeholder} target={target} rel={rel}
        optional={optional} away={away}
      />
    );
  }
  if (optional && isBlank(text)) return null;
  return <a href={isSafeUrl(href) || '#'} target={target} rel={rel} className={className} style={style}>{text}{after}</a>;
}

/** One more item in a list field: offered by the block's bar in the editor, nothing on the page. */
export function ListAdd({ path, make, label }) {
  const edit = useSiteEdit();
  if (!edit?.ListAdd) return null;
  return <edit.ListAdd path={path} make={make} label={label} />;
}
