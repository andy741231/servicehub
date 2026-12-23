/**
 * The window of one menu item (a page, a link or a heading), or of a new one.
 * On the left the site's own menu as it will be, on a computer and on a phone;
 * on the right what to fill in and choose: a picture for a look, words or an
 * icon with a word for the rest.
 */
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { AlertCircle, Check, ChevronDown, CornerDownRight, Ellipsis, Eye, EyeOff, ImagePlus, Link2, Maximize2, Monitor, PanelTop, Pencil, Shapes, Smartphone, X } from 'lucide-react';
import { useFocusTrap } from '../../components/Dialog';
import { MENU_ICONS, MENU_ICON_NAMES } from '../../site/menuIcons';
import { resolveSiteTokens, siteThemeStyle } from '../../site/siteTheme';
import Choice, { Field, LABEL } from './Choice.jsx';
import ImageField from './editor/ImageField.jsx';
import { Switch } from './editor/inspectorControls.jsx';
import { LinkInput } from './editor/LinkPicker.jsx';
import MenuFrame from './MenuFrame.jsx';
import { ItemIcon, KINDS } from './MenuList.jsx';
import MenuPreview, { hiddenNotes } from './MenuPreview.jsx';
import { linkProblem, slugify } from './menuLinks';
import { menuRows, parentRows, rowsBelow, whereIs } from './menuPlaces';
import MenuStyleChoice from './menuPictures.jsx';
import { menuStyleNote, nameOf, offlineNote, whyNotInMenu } from './pageQuestions';
import { menuWithItem } from './unsavedMenu';
import { useMedia } from './useMedia';

const FIELD = 'input-field min-h-[44px]';
const TOO_DEEP = 'It has two levels of items under it, so it can’t go under another one: only three levels fit.';
const EMPTY_CARD = { imageUrl: '', eyebrow: '', title: '', text: '', buttonText: '', href: '' };

const noWords = (card) => !Object.values(card).some((value) => value.trim());

/** A page is live, or not: a dot in front of the word, as in the editor's top bar. */
const LiveDot = () => <span className="w-2 h-2 shrink-0 rounded-full bg-success" aria-hidden="true" />;
const DraftDot = () => <span className="w-2 h-2 shrink-0 rounded-full border-2 border-current" aria-hidden="true" />;

/** Something to know about a choice, right under it. */
function Note({ tone = 'info', children }) {
  return (
    <p role="status" className={`mt-2 flex items-start gap-2 rounded-base p-3 text-[13px] ${tone === 'warning' ? 'bg-warning-light text-warning-strong' : 'bg-info-light text-info-strong'}`}>
      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />{children}
    </p>
  );
}

/** The item's icon: a button with it, and all of them to choose from when pressed. */
function IconButton({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const buttonRef = useRef(null);
  const Chosen = MENU_ICONS[value];
  useEffect(() => {
    if (!open) return undefined;
    const away = (event) => { if (!boxRef.current.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const pick = (name) => { onChange(name); setOpen(false); buttonRef.current.focus(); };
  return (
    <div
      ref={boxRef}
      className="relative shrink-0"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return;
        event.stopPropagation(); // the icons, not the window
        setOpen(false);
        buttonRef.current.focus();
      }}
      onBlur={(event) => { if (event.relatedTarget && !boxRef.current.contains(event.relatedTarget)) setOpen(false); }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-label={`Icon: ${value || 'none'}`}
        title="Choose an icon"
        onClick={() => setOpen(!open)}
        className={`w-[46px] h-[46px] flex items-center justify-center rounded-base border transition-colors hover:border-primary ${Chosen ? 'border-primary/40 bg-surface-tertiary text-primary' : 'border-dashed border-border-strong text-muted'}`}
      >
        {Chosen ? <Chosen className="w-5 h-5" /> : <Shapes className="w-5 h-5" />}
      </button>
      {open && (
        <div role="group" aria-label="Icons" className="absolute z-30 left-0 top-full mt-1.5 w-[min(364px,calc(100vw-4rem))] max-h-[264px] overflow-y-auto grid grid-cols-7 sm:grid-cols-8 gap-1 p-2 rounded-card border border-border bg-surface shadow-xl">
          {[undefined, ...MENU_ICON_NAMES].map((name) => {
            const Icon = MENU_ICONS[name] || X;
            return (
              <button
                key={name || 'none'}
                type="button"
                title={name || 'No icon'}
                aria-label={name ? `Use ${name} icon` : 'No icon'}
                aria-pressed={value === name}
                onClick={() => pick(name)}
                className={`h-10 flex items-center justify-center rounded-md transition-colors ${value === name ? 'bg-primary text-primary-foreground' : 'text-muted hover:bg-surface-tertiary hover:text-primary'}`}
              >
                <Icon className="w-[18px] h-[18px]" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** The badge next to the name, each as it looks on the site. */
function BadgeChoice({ text, tone, onChange, site }) {
  const shown = text.trim() || 'New';
  const look = useMemo(() => siteThemeStyle(resolveSiteTokens(site?.siteStyle)), [site]);
  return (
    <Choice label="Badge" value={tone} onChange={onChange} options={[[null, 'No badge'], ['accent', 'Badge in the accent colour'], ['primary', 'Badge in the main colour'], ['neutral', 'Grey badge']]}>
      {(id) => (id
        ? <span className="public-site max-w-full overflow-hidden" style={{ ...look, background: 'none' }}><span className="hf-nav block"><span className={`hf-badge hf-badge-${id}`}>{shown.slice(0, 8)}</span></span></span>
        : 'None')}
    </Choice>
  );
}

/** The promo card, with every word typed where it will be read. */
function CardEditor({ card, onChange, site }) {
  const [picking, setPicking] = useState(false);
  const pictureId = useId();
  const look = useMemo(() => siteThemeStyle(resolveSiteTokens(site?.siteStyle)), [site]);
  const words = 'w-full bg-transparent border border-dashed border-border-strong rounded-md px-2 text-text-base placeholder:text-muted hover:border-primary focus:border-solid focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30';
  const type = (key) => ({ value: card[key], onChange: (event) => onChange({ [key]: event.target.value }) });
  return (
    <div className="mt-3 flex flex-col sm:flex-row gap-4 items-start">
      <div className="public-site w-full max-w-[264px] sm:w-[232px] shrink-0 rounded-xl overflow-hidden border border-border" style={{ ...look, background: 'hsl(var(--surface-raised))' }}>
        <button type="button" aria-expanded={picking} aria-controls={pictureId} aria-label={card.imageUrl ? 'Change the picture' : 'Add a picture'} title={card.imageUrl ? 'Change the picture' : 'Add a picture'} onClick={() => setPicking(!picking)} className="group/picture relative block w-full h-[104px] bg-surface-tertiary text-muted">
          {card.imageUrl
            ? <img src={card.imageUrl} alt="" className="w-full h-full object-cover" />
            : <span className="flex w-full h-full items-center justify-center"><ImagePlus className="w-7 h-7" /></span>}
          {card.imageUrl && <span className="absolute right-2 top-2 w-8 h-8 flex items-center justify-center rounded-full bg-black/55 text-white"><Pencil className="w-4 h-4" /></span>}
        </button>
        <div className="p-3 space-y-1.5">
          <input {...type('eyebrow')} aria-label="Small line above the title" placeholder="Small line" maxLength={60} className={`${words} h-8 text-xs font-bold uppercase tracking-wide`} />
          <input {...type('title')} id="item-card-title" aria-label="Title" placeholder="Title" maxLength={90} className={`${words} h-10 text-base font-bold`} />
          <textarea {...type('text')} aria-label="Text" placeholder="A few words" rows={2} maxLength={220} className={`${words} py-1.5 text-sm resize-none`} />
          <input {...type('buttonText')} aria-label="Button" placeholder="Button" maxLength={50} className={`${words} h-9 text-sm font-bold`} />
        </div>
      </div>
      <div className="flex-1 w-full min-w-0 space-y-3">
        <div className="relative">
          <Link2 className="absolute z-10 left-3 top-[14px] w-4 h-4 text-muted pointer-events-none" />
          <LinkInput id="item-card-href" aria-label="Where the card goes" value={card.href} onChange={(href) => onChange({ href })} placeholder="Where the card goes" className={`${FIELD} has-icon`} />
        </div>
        <div id={pictureId}>{picking && <ImageField label="Picture" value={card.imageUrl} onChange={(imageUrl) => onChange({ imageUrl: imageUrl || '' })} />}</div>
      </div>
    </div>
  );
}

/** Every item this one can go under, stepped in like the list on the screen. */
function ParentList({ rows, value, onChange }) {
  const listRef = useRef(null);
  useEffect(() => { listRef.current.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' }); }, []);
  return (
    <div ref={listRef} id="item-under" tabIndex={-1} role="group" aria-label="Under which item" className="mt-2 max-h-[188px] overflow-y-auto rounded-base border border-border p-1 bg-surface">
      {rows.map(({ id, line, depth, page }) => (line ? (
        <p key={id} className="flex items-center gap-2 px-2 pt-2 pb-1 text-xs font-semibold text-muted"><EyeOff className="w-3.5 h-3.5" />Not in your menu</p>
      ) : (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          style={{ paddingLeft: 8 + depth * 22 }}
          className={`w-full min-h-[38px] pr-2 flex items-center gap-2 rounded-md text-sm text-left transition-colors ${value === id ? 'bg-surface-tertiary font-semibold text-primary-strong' : 'text-text-base hover:bg-surface-raised'}`}
        >
          <ItemIcon page={page} className="w-4 h-4" />
          <span className="flex-1 min-w-0 truncate">{nameOf(page)}</span>
          {!page.isPublished && <span className="text-xs px-1.5 py-0.5 rounded-full bg-border text-text-base font-medium">Draft</span>}
          {value === id && <Check className="w-4 h-4 shrink-0" />}
        </button>
      )))}
    </div>
  );
}

/** The menu with the item as it is in the window, on both kinds of screen. */
function LivePreview({ pages, item, site, onEnlarge }) {
  const { data } = site;
  const shown = useDeferredValue(item); // typing comes first
  const menu = useMemo(() => menuWithItem(pages, shown, data?.navSettings), [pages, shown, data]);
  const notes = hiddenNotes(menu, shown);
  const frame = { site: data, nav: menu.nav, openId: menu.openId, tabId: menu.tabId, currentPath: menu.path, minScale: 0.25 };
  const caption = 'flex items-center gap-2 mb-2 text-[13px] font-semibold text-muted';
  return (
    <div className="h-full p-5 [container-type:size]">
      <div className="h-full flex flex-col">
        {site.failed ? (
          <div role="alert" className="m-auto text-center">
            <p className="font-semibold text-text-base">Couldn’t load your site’s header</p>
            <button type="button" onClick={site.retry} className="mt-3 btn-secondary">Try again</button>
          </div>
        ) : !data ? <p role="status" className="m-auto text-sm text-muted">Loading your site’s menu…</p> : (
          <>
            <div className={caption}>
              <Monitor className="w-4 h-4" />On a computer
              <button type="button" onClick={onEnlarge} className="ml-auto -my-2 w-9 h-9 flex items-center justify-center rounded-base text-muted hover:bg-surface hover:text-text-base" aria-label="Look closer" title="Look closer"><Maximize2 className="w-4 h-4" /></button>
            </div>
            <div inert="" className="rounded-xl overflow-hidden shadow-lg">
              <MenuFrame key={`computer-${menu.openId}`} {...frame} title="On a computer" layoutWidth={1200} viewportHeight="max(150px, 45cqh - 58px)" />
            </div>
            <div className={`${caption} mt-4`}><Smartphone className="w-4 h-4" />On a phone</div>
            <div inert="" className="mx-auto w-[232px] rounded-[26px] border-[7px] border-[#1c2430] dark:border-[#566076] overflow-hidden shadow-lg">
              <MenuFrame key={`phone-${menu.openId}`} {...frame} title="On a phone" layoutWidth={375} viewportHeight="max(180px, 55cqh - 74px)" />
            </div>
          </>
        )}
        {data && notes.length > 0 && <p className="mt-auto pt-3 flex items-start gap-2 text-[13px] text-muted"><EyeOff className="w-4 h-4 shrink-0 mt-0.5" />{notes.join(' ')}</p>}
      </div>
    </div>
  );
}

/**
 * `item` is an existing one, or null for a new one, which starts under `parentId`.
 * `onSave(fields)` gets what to save; `place` in it is null when the item stays
 * where it is. It may throw: the window then says what is wrong and stays open.
 */
export default function ItemWindow({ item = null, parentId = null, pages, site, onClose, onSave, confirmDiscard }) {
  const isEdit = !!item;
  const wide = useMedia('(min-width: 1024px)'); // room for the previews next to the choices
  const windowRef = useFocusTrap(true);
  // Start in the name; on a touch screen that would open the keyboard over the window.
  const [startInName] = useState(() => window.matchMedia('(hover: hover)').matches);
  const rows = useMemo(() => menuRows(pages), [pages]);
  const [start] = useState(() => {
    if (!isEdit) return { where: parentId ? 'under' : 'bar', under: parentId };
    const { parent, hidden } = whereIs(rows, item.id);
    return { where: parent ? 'under' : hidden ? 'none' : 'bar', under: parent?.id || null };
  });
  const config = item?.navConfig || {};

  const [type, setType] = useState(/^__(link|heading)_/.exec(item?.slug)?.[1] || (item?.href ? 'link' : 'page'));
  const [name, setName] = useState(item ? nameOf(item) : '');
  const [title, setTitle] = useState(item?.title || '');
  const [slug, setSlug] = useState(item?.slug?.startsWith('__') ? '' : item?.slug || '');
  const [ownSlug, setOwnSlug] = useState(isEdit); // no longer follows the name
  const [href, setHref] = useState(item?.href || '');
  const [live, setLive] = useState(item?.isPublished ?? false); // a new page has nothing on it yet
  const [where, setWhere] = useState(start.where);
  const [under, setUnder] = useState(start.under);
  const [display, setDisplay] = useState(config.display);
  const [icon, setIcon] = useState(config.icon);
  const [badgeText, setBadgeText] = useState(config.badge?.text || '');
  const [badgeTone, setBadgeTone] = useState(config.badge?.text ? config.badge.tone || 'neutral' : null);
  const [description, setDescription] = useState(config.description || '');
  const [newTab, setNewTab] = useState(config.newTab === true);
  const [card, setCard] = useState({ ...EMPTY_CARD, ...config.promo });
  const [withCard, setWithCard] = useState(!noWords({ ...EMPTY_CARD, ...config.promo }));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(false);

  const isHome = item?.slug === 'home';
  const at = rows.findIndex((row) => row.id === item?.id);
  const hasItems = isEdit && rowsBelow(rows, at) > 0;
  const parents = useMemo(() => parentRows(rows, item?.id), [rows, item]);
  const parent = where === 'under' ? pages.find((page) => page.id === under) : null;
  const topLevel = where !== 'under';
  const style = display || 'flyout';
  const cardFits = topLevel && hasItems && style !== 'flyout';
  const styleNote = topLevel && hasItems ? menuStyleNote(pages, item.id, style) : null;
  // The item it goes under is a draft, or not in the menu itself.
  const parentNote = parent ? whyNotInMenu(pages, { parentId: parent.id }) : null;
  const moved = where !== start.where || (where === 'under' && under !== start.under);
  const askWhich = where === 'under' && !parent;

  const rename = (text) => {
    setName(text);
    // An existing page keeps its own title; anything else is known by its name.
    if (!isEdit || type !== 'page') setTitle(text);
    if (!ownSlug) setSlug(slugify(text));
  };
  const chooseBadge = (tone) => {
    setBadgeTone(tone);
    if (tone && !badgeText.trim()) setBadgeText('New');
  };

  // The item as it is in this window, to save it and to show it.
  const fields = useMemo(() => {
    const words = Object.fromEntries(Object.entries(card).map(([key, value]) => [key, String(value || '').trim()]));
    // A style or a card that doesn't count where the item is now is kept for when it does.
    const navConfig = Object.fromEntries(Object.entries({
      display,
      icon,
      badge: badgeTone && badgeText.trim() ? { text: badgeText.trim(), tone: badgeTone } : null,
      description: description.trim(),
      newTab,
      promo: withCard && !noWords(words) ? words : null,
    }).filter(([, value]) => value));
    return {
      type,
      title: title.trim() || name.trim(),
      navLabel: name.trim(),
      slug: type === 'page' ? slug : item?.slug || null, // a new link or heading gets one when it's saved
      href: type === 'link' ? href.trim() : null,
      isPublished: isEdit || type === 'page' ? live : true, // links and headings have no draft state
      navConfig: Object.keys(navConfig).length ? navConfig : null,
      place: moved || !isEdit ? { parentId: where === 'under' ? under : null, hideFromNav: where === 'none' } : null,
    };
  }, [badgeText, badgeTone, card, description, display, href, icon, isEdit, item, live, moved, name, newTab, slug, title, type, under, where, withCard]);
  const shown = useMemo(() => ({
    ...fields,
    id: item?.id,
    navLabel: fields.navLabel || 'New item',
    slug: fields.slug || (type === 'page' ? 'new' : `__${type}_new`),
    // Until an item to go under is chosen, it is shown where it was.
    ...(askWhich ? { parentId: start.under, hideFromNav: start.where === 'none' } : { parentId: where === 'under' ? under : null, hideFromNav: where === 'none' }),
  }), [askWhich, fields, item, start, type, under, where]);

  // Closing with changes asks first; Cancel says it already.
  const now = JSON.stringify([fields, askWhich]);
  const untouched = useRef(now);
  const requestClose = async () => {
    if (!saving && (now === untouched.current || await confirmDiscard())) onClose();
  };
  const requestCloseRef = useRef(requestClose);
  requestCloseRef.current = requestClose;
  useEffect(() => {
    // On the document, so it works wherever the focus is. A window opened on
    // top of this one (a question, the big preview) handles its own.
    const onKeyDown = (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if ([...document.querySelectorAll('[role="dialog"]')].at(-1) === windowRef.current) requestCloseRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [windowRef]);

  // Says what's wrong next to the buttons, and goes to the field to fix.
  const fail = (message, fieldId) => {
    setError(message);
    // Without a field: the window itself, as the button just used was switched off meanwhile.
    (document.getElementById(fieldId) || windowRef.current)?.focus();
  };
  const submit = async () => {
    setError('');
    if (!fields.navLabel) return fail('Give it a name.', 'item-name');
    if (askWhich) return fail('Choose the item it goes under.', 'item-under');
    if (type === 'page' && !slug) return fail('Enter an address for the page.', 'item-slug');
    if (type === 'link' && !fields.href) return fail('Enter where the link goes.', 'item-href');
    if (type === 'link' && linkProblem(href)) return fail(linkProblem(href), 'item-href');
    if (cardFits && withCard && card.href.trim() && linkProblem(card.href)) return fail(`The card’s link: ${linkProblem(card.href)}`, 'item-card-href');
    setSaving(true);
    try {
      await onSave(fields);
      onClose();
    } catch (e) {
      const { status, data } = e?.response || {};
      setSaving(false);
      fail([data?.error || 'Couldn’t save. Please try again.', ...(Array.isArray(data?.details) ? data.details : [])].join(' '), status === 409 ? 'item-slug' : null);
    }
  };

  const saveLabel = isEdit ? 'Save' : 'Add';
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 backdrop-blur-[2px]" onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose(); }}>
      <div ref={windowRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="item-window-title" className="outline-none flex flex-col w-[calc(100vw-1.5rem)] max-w-[600px] lg:max-w-[1360px] max-h-[94vh] lg:h-[min(880px,94vh)] bg-surface rounded-2xl shadow-2xl overflow-hidden animate-[fadeInScale_0.15s_ease-out]">
        <div className="shrink-0 flex items-center justify-between gap-3 pl-4 sm:pl-6 pr-2 py-2 border-b border-border">
          <h3 id="item-window-title" className="min-w-0 truncate text-lg font-bold text-text-base">{isEdit ? name.trim() || nameOf(item) : 'New item'}</h3>
          <button type="button" onClick={requestClose} className="shrink-0 w-11 h-11 flex items-center justify-center rounded-base text-muted hover:bg-surface-raised" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>

        <div className="flex-1 min-h-0 flex">
          {wide && (
            <div className="flex-1 min-w-0 overflow-y-auto bg-[hsl(var(--editor-desk))]">
              <LivePreview pages={pages} item={shown} site={site} onEnlarge={() => setPreview(true)} />
            </div>
          )}

          <div className="w-full lg:w-[580px] lg:shrink-0 lg:border-l border-border overflow-y-auto p-4 sm:p-6 space-y-5">
            {!isEdit && <Choice label="What is it?" options={KINDS} value={type} onChange={setType} />}

            <div className="space-y-2.5">
              <div className="flex gap-2">
                <IconButton value={icon} onChange={setIcon} />
                <input id="item-name" type="text" value={name} onChange={(event) => rename(event.target.value)} aria-label="Name" placeholder="Name" data-autofocus={startInName || undefined} className="input-field flex-1 min-w-0 h-[46px] !text-base font-semibold" />
              </div>
              {type === 'page' && (
                <div>
                  <div className={`flex items-center rounded-base border border-border-strong overflow-hidden ${isHome ? 'bg-surface-raised' : 'focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20'}`}>
                    <span className="flex items-center gap-2 pl-3 text-sm text-muted whitespace-nowrap select-none"><Link2 className="w-4 h-4" />{window.location.host} /</span>
                    {isHome
                      ? <span className="h-11" />
                      : <input id="item-slug" type="text" value={slug} onChange={(event) => { setSlug(slugify(event.target.value)); setOwnSlug(true); }} aria-label="Address" placeholder="address" className="flex-1 min-w-0 h-11 pl-1.5 pr-3 bg-transparent text-sm font-semibold text-text-base focus:outline-none" />}
                  </div>
                  {isHome && <p className="mt-1.5 text-xs text-muted">The home page is always at your site’s main address.</p>}
                  {isEdit && !isHome && slug && slug !== item.slug && <p role="status" className="mt-1.5 text-xs text-muted">Links to /{item.slug} will still work: they’ll go to the new address.</p>}
                </div>
              )}
              {type === 'link' && (
                <div>
                  <div className="relative">
                    <Link2 className="absolute z-10 left-3 top-[14px] w-4 h-4 text-muted pointer-events-none" />
                    <LinkInput id="item-href" aria-label="Where the link goes" value={href} onChange={setHref} placeholder="https://example.com or /visit" className={`${FIELD} has-icon`} />
                  </div>
                  {isEdit && href === item.href && linkProblem(href) && <Note tone="warning">{linkProblem(href)}</Note>}
                </div>
              )}
            </div>

            <div>
              <p className={LABEL} aria-hidden="true">Where it shows</p>
              <Choice
                label="Where it shows"
                options={[
                  ['bar', 'In the menu bar', PanelTop],
                  ['under', 'Under another item', CornerDownRight, parents.length ? null : hasItems ? TOO_DEEP : 'There is no other item yet.'],
                  ['none', 'Not in the menu', EyeOff],
                ]}
                value={where}
                onChange={setWhere}
              />
              {where === 'under' && <ParentList rows={parents} value={under} onChange={setUnder} />}
              {parentNote && <Note>For now visitors won’t see it: {parentNote}</Note>}
              {!parents.length && hasItems && <p className="mt-1.5 text-xs text-muted">{TOO_DEEP}</p>}
            </div>

            <div className="grid sm:grid-cols-2 gap-x-6 gap-y-5">
              {type === 'page' && (
                <Field label="Page"><Choice label="Page" options={[[true, 'Live', LiveDot], [false, 'Draft', DraftDot]]} value={live} onChange={setLive} /></Field>
              )}
              <Field label="Badge">
                <BadgeChoice text={badgeText} tone={badgeTone} onChange={chooseBadge} site={site.data} />
                {badgeTone && <input type="text" value={badgeText} onChange={(event) => setBadgeText(event.target.value)} aria-label="Words on the badge" placeholder="Words on the badge" maxLength={30} className="mt-2 input-field h-10" />}
              </Field>
              {type === 'page' && isEdit && item.isPublished && !live && <div className="sm:col-span-2 -mt-3"><Note tone="warning">{offlineNote(pages, item)}</Note></div>}
            </div>

            {topLevel && hasItems && (
              <div>
                <p className={LABEL} aria-hidden="true">Menu style</p>
                <MenuStyleChoice label="Menu style" value={style} onChange={setDisplay} />
                {styleNote && <Note>{styleNote}</Note>}
                {cardFits && (
                  <div role="group" aria-label="Promo card" className="mt-3">
                    <Switch label="Promo card" checked={withCard} onChange={setWithCard} />
                    {withCard && <CardEditor card={card} onChange={(patch) => setCard((current) => ({ ...current, ...patch }))} site={site.data} />}
                  </div>
                )}
              </div>
            )}

            {/* There is nothing more to a heading in the menu bar */}
            <details className="group/more" hidden={type === 'heading' && topLevel}>
              <summary className="flex items-center gap-2 min-h-[44px] px-1 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-sm font-semibold text-text-base rounded-base hover:bg-surface-raised">
                <Ellipsis className="w-4 h-4 text-muted" />More<ChevronDown className="ml-auto w-4 h-4 text-muted transition-transform group-open/more:rotate-180" />
              </summary>
              <div className="pt-3 space-y-5">
                {type === 'page' && isEdit && (
                  <label className="block"><span className={LABEL}>Title of the page, for site search</span><input type="text" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={name} className={FIELD} /></label>
                )}
                {!topLevel && (
                  <label className="block"><span className={LABEL}>Small line under the name</span><input type="text" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={180} className={FIELD} /></label>
                )}
                {type !== 'heading' && <Switch label="Open in a new tab" checked={newTab} onChange={setNewTab} />}
              </div>
            </details>
          </div>
        </div>

        {/* Outside the scrolling part, so it can't be missed */}
        {error && (
          <p role="alert" className="shrink-0 flex items-start gap-2 px-4 sm:px-6 py-3 border-t border-border bg-danger-light text-sm text-danger-strong">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />{error}
          </p>
        )}
        <div className="shrink-0 flex items-center justify-end gap-2 sm:gap-3 px-4 sm:px-6 py-3 border-t border-border">
          {!wide && <button type="button" onClick={() => setPreview(true)} disabled={saving} className="btn-secondary mr-auto"><Eye className="w-4 h-4" />Preview</button>}
          <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
          <button type="button" onClick={submit} disabled={saving} className="btn-primary min-w-[96px] min-h-[42px]">{saving ? 'Saving…' : saveLabel}</button>
        </div>
      </div>

      {preview && (
        <MenuPreview
          pages={pages}
          site={site}
          item={shown}
          saveLabel={saveLabel}
          onClose={() => setPreview(false)}
          // Closed first, so what's wrong can be shown at its field.
          onSave={() => { flushSync(() => setPreview(false)); submit(); }}
        />
      )}
    </div>
  );
}
