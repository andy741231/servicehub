import { ArrowRight } from 'lucide-react';
import { Text, Image, Link, ListAdd } from './fields';
import { ICON_MAP } from './iconRegistry';
import { isSafeUrl } from './siteRichText';

const stripHtml = (s) => String(s || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const cleanHex = (v) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : '');
const ratioClass = (ratio) => `rcmi-fc-grid--ratio-${['16-9', '4-3', '1-1', '3-4'].includes(ratio) ? ratio : '16-9'}`;
const headingTag = (level) => (['h2', 'h3', 'h4'].includes(level) ? level : 'h3');

function gridVars(c) {
  const out = {
    '--rcmi-card-columns': c.columns || 3,
    '--rcmi-card-gap': '24px',
  };
  if (cleanHex(c.cardBg)) out['--rcmi-fc-bg'] = c.cardBg;
  if (cleanHex(c.cardText)) out['--rcmi-fc-text'] = c.cardText;
  if (cleanHex(c.accentColor)) out['--rcmi-fc-accent'] = c.accentColor;
  if (cleanHex(c.overlayColor)) out['--rcmi-fc-overlay'] = c.overlayColor;
  if (c.overlayOpacity != null) out['--rcmi-fc-overlay-opacity'] = Math.max(0, Math.min(100, Number(c.overlayOpacity))) / 100;
  if (cleanHex(c.iconColor)) out['--rcmi-fc-icon-color'] = c.iconColor;
  if (cleanHex(c.iconBg)) out['--rcmi-fc-icon-bg'] = c.iconBg;
  if (Number(c.cardRadius) > 0) out['--rcmi-fc-radius'] = `${Number(c.cardRadius)}px`;
  if (Number(c.cardMaxWidth) > 0) out['--rcmi-card-max-width'] = `${Number(c.cardMaxWidth)}px`;
  out['--rcmi-card-justify'] = c.cardAlignment === 'center' ? 'center' : c.cardAlignment === 'right' ? 'flex-end' : 'flex-start';
  return out;
}

function itemVars(item) {
  const out = {};
  if (cleanHex(item.cardBg)) out['--rcmi-fc-bg'] = item.cardBg;
  if (cleanHex(item.cardText)) out['--rcmi-fc-text'] = item.cardText;
  if (cleanHex(item.accentColor)) out['--rcmi-fc-accent'] = item.accentColor;
  if (cleanHex(item.iconColor)) out['--rcmi-fc-icon-color'] = item.iconColor;
  if (cleanHex(item.iconBg)) out['--rcmi-fc-icon-bg'] = item.iconBg;
  return out;
}

function cardLink(item, linkNewTab) {
  const url = isSafeUrl(item.url);
  const label = String(item.buttonText || '').trim();
  return {
    url,
    label,
    ctaMode: !!(url && label),
    wholeMode: !!(url && !label),
    target: linkNewTab ? '_blank' : undefined,
    rel: linkNewTab ? 'noopener noreferrer' : undefined,
  };
}

function EditableTitle({ c, item, i, linked, linkProps, edit }) {
  const Tag = headingTag(c.headingLevel);
  const inner = (
    <Text
      as={Tag}
      className="rcmi-fc-title"
      path={`items.${i}.title`}
      value={item.title}
      placeholder="Card title"
    />
  );
  if (!linked) return inner;
  if (edit) return <span>{inner}</span>;
  return <a className="rcmi-fc-link" href={linkProps.url} target={linkProps.target} rel={linkProps.rel}>{inner}</a>;
}

function CardCta({ item, i, link, edit }) {
  if (!link.url || (!link.label && !edit)) return null;
  return (
    <Link
      optional
      textPath={`items.${i}.buttonText`}
      hrefPath={`items.${i}.url`}
      text={item.buttonText}
      href={link.url}
      target={link.target}
      rel={link.rel}
      className={`rcmi-fc-cta ${item.ctaStyle === 'button' ? 'rcmi-fc-cta--button' : ''}`}
      after={item.ctaStyle === 'button' ? null : <> <ArrowRight className="inline w-3.5 h-3.5 align-[-2px]" aria-hidden="true" /></>}
      placeholder="Link text"
    />
  );
}

function CardImage({ item, i, cover = false }) {
  return (
    <Image
      path={`items.${i}.imageUrl`}
      value={item.imageUrl}
      alt={item.imageAlt || stripHtml(item.title)}
      className="rcmi-fc-img"
      wrapperClassName={cover ? 'absolute inset-0' : undefined}
      style={{ objectPosition: `${item.positionX ?? 50}% ${item.positionY ?? 50}%` }}
      placeholder="Add card image"
    />
  );
}

function ContentCard({ c, item, i, edit }) {
  const link = cardLink(item, c.linkNewTab);
  const layout = c.layout || 'image-top';
  const media = layout !== 'text' && <div className="rcmi-fc-media"><CardImage item={item} i={i} cover /></div>;
  return (
    <article className={`rcmi-fc ${link.wholeMode ? 'rcmi-fc--linked' : ''}`} style={itemVars(item)}>
      {media}
      <div className="rcmi-fc-body">
        <Text optional className="rcmi-fc-eyebrow" path={`items.${i}.eyebrow`} value={item.eyebrow} placeholder="Eyebrow" />
        <EditableTitle c={c} item={item} i={i} linked={link.wholeMode} linkProps={link} edit={edit} />
        <Text optional as="p" className="rcmi-fc-text" path={`items.${i}.text`} value={item.text} placeholder="Card text" multiline />
        {(link.ctaMode || edit) && <CardCta item={item} i={i} link={link} edit={edit} />}
      </div>
      {link.wholeMode && !stripHtml(item.title) && !edit && <a className="rcmi-fc-link rcmi-fc-link--bare" href={link.url} target={link.target} rel={link.rel} aria-label="Open card" />}
    </article>
  );
}

function HoverCard({ c, item, i, edit }) {
  const link = cardLink(item, c.linkNewTab);
  return (
    <figure className={`rcmi-fc rcmi-fc--effect-${c.effect || 'lily'} ${link.wholeMode ? 'rcmi-fc--linked' : ''}`} style={itemVars(item)}>
      <CardImage item={item} i={i} cover />
      <figcaption>
        <div className="rcmi-fc-cap">
          <Text optional className="rcmi-fc-eyebrow" path={`items.${i}.eyebrow`} value={item.eyebrow} placeholder="Eyebrow" />
          <EditableTitle c={c} item={item} i={i} linked={link.wholeMode} linkProps={link} edit={edit} />
          <Text optional as="p" className="rcmi-fc-text" path={`items.${i}.text`} value={item.text} placeholder="Hover text" multiline />
        </div>
        {(link.ctaMode || edit) && (
          <div className="rcmi-fc-cta-strip">
            <CardCta item={item} i={i} link={link} edit={edit} />
          </div>
        )}
      </figcaption>
      {link.wholeMode && !stripHtml(item.title) && !edit && <a className="rcmi-fc-link rcmi-fc-link--bare" href={link.url} target={link.target} rel={link.rel} aria-label="Open card" />}
    </figure>
  );
}

/** An icon or a number over the words. Numbers count up unless one is typed. */
function MarkCard({ c, item, i, edit }) {
  const link = cardLink(item, c.linkNewTab);
  const Icon = ICON_MAP[item.icon] || ICON_MAP.star;
  return (
    <article className={`rcmi-fc ${link.wholeMode ? 'rcmi-fc--linked' : ''}`} style={itemVars(item)}>
      {c.cardType === 'number'
        ? <Text as="span" plain className="rcmi-fc-icon rcmi-fc-number" path={`items.${i}.number`} value={item.number || String(i + 1)} placeholder={String(i + 1)} />
        : <span className={`rcmi-fc-icon ${item.icon ? '' : 'rcmi-fc-icon--empty'}`} aria-hidden="true"><Icon /></span>}
      <div className="rcmi-fc-body">
        <Text optional className="rcmi-fc-eyebrow" path={`items.${i}.eyebrow`} value={item.eyebrow} placeholder="Eyebrow" />
        <EditableTitle c={c} item={item} i={i} linked={link.wholeMode} linkProps={link} edit={edit} />
        <Text optional as="p" className="rcmi-fc-text" path={`items.${i}.text`} value={item.text} placeholder="Card text" multiline />
        {(link.ctaMode || edit) && <CardCta item={item} i={i} link={link} edit={edit} />}
      </div>
      {link.wholeMode && !stripHtml(item.title) && !edit && <a className="rcmi-fc-link rcmi-fc-link--bare" href={link.url} target={link.target} rel={link.rel} aria-label="Open card" />}
    </article>
  );
}

export default function FeatureCards({ c, cc, sStyle, edit }) {
  const type = c.cardType || 'content';
  // Number cards are icon cards with a number for the icon: same styles.
  const marked = type === 'icon' || type === 'number';
  const layout = marked ? 'text' : (c.layout || 'image-top');
  const columns = Math.max(1, Math.min(4, Number(c.columns) || 3));
  const classes = [
    'rcmi-fc-grid',
    `rcmi-fc-grid--cols-${columns}`,
    `rcmi-fc-grid--${marked ? 'icon' : type}`,
    type === 'content' ? `rcmi-fc-grid--layout-${layout}` : '',
    marked ? 'rcmi-fc-grid--layout-text' : '',
    ratioClass(c.imageRatio),
    Number(c.cardRadius) > 0 ? 'rcmi-fc-grid--rounded' : '',
    Number(c.cardMaxWidth) > 0 ? `rcmi-card-layout rcmi-card-layout--${c.cardAlignment || 'left'}` : '',
    marked ? `rcmi-fc-grid--icon-${c.iconStyle === 'rounded' ? 'square' : (c.iconStyle || 'circle')}` : '',
    marked ? `rcmi-fc-grid--icon-size-${c.iconSize || 'md'}` : '',
    marked ? `rcmi-fc-grid--icon-align-${c.iconAlign || 'center'}` : '',
    marked ? `rcmi-fc-grid--text-align-${c.textAlign || 'center'}` : '',
    marked && c.iconHover && c.iconHover !== 'none' ? `rcmi-fc-grid--icon-hover-${c.iconHover}` : '',
  ].filter(Boolean).join(' ');

  return (
    <section className={`rcmi-feature-cards-block ${cc}`} style={sStyle}>
      <div className={classes} style={gridVars(c)}>
        {(c.items || []).map((item, i) => {
          const key = item.id || i;
          if (type === 'hover') return <HoverCard key={key} c={c} item={item} i={i} edit={edit} />;
          if (marked) return <MarkCard key={key} c={c} item={item} i={i} edit={edit} />;
          return <ContentCard key={key} c={c} item={item} i={i} edit={edit} />;
        })}
      </div>
      <ListAdd path="items" label="Add card" make={() => ({ eyebrow: 'NEW', title: 'New card', text: 'Describe this card.', imageUrl: '', imageAlt: '', positionX: 50, positionY: 50, icon: 'star', url: '', buttonText: '', ctaStyle: 'text', cardBg: '', cardText: '', accentColor: '', iconColor: '', iconBg: '' })} />
    </section>
  );
}
