import { useState, useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import {
  Plus, ExternalLink, Trash2, Pencil, Globe, Link as LinkIcon,
  X, Check, AlertCircle, ChevronRight, Eye, GripVertical, FolderPlus, Search, Settings
} from 'lucide-react';
import api from '../../utils/api';
import PageHeader from '../../components/PageHeader';
import { useConfirm, useFocusTrap } from '../../components/Dialog';
import { useToast } from '../../components/Toast';
import IconPicker from './IconPicker';
import MenuPreview from './MenuPreview.jsx';
import MenuSettings from './MenuSettings';
import { ImageField } from './editor/BlockSettingsPanel.jsx';
import { LinkInput } from './editor/LinkPicker.jsx';
import { menuIcon } from '../../site/menuIcons';
import { menuStyleNote, nextOrderUnder, parentOptions, placementHint } from './navParents';
import { linkProblem } from './menuLinks';
import { addressOf, deleteQuestion, itemsBelow, nameOf, notInMenuNote, offlineNote, offlineQuestion, publishQuestion, whyNotInMenu } from './pageQuestions';
import { SHOW, findItems, foldable, withParents } from './pageList';

// "Page settings", "Link settings", "Heading settings": the row's button and the window it opens.
const settingsNameOf = (type) => `${type[0].toUpperCase()}${type.slice(1)} settings`;
// Rows are compact for a mouse and roomier for fingers.
const ROW_BUTTON = 'flex items-center justify-center gap-1.5 px-3 text-xs font-semibold rounded-base active:scale-95 transition-all shadow-sm min-h-[36px] sm:[@media(hover:hover)]:min-h-[32px]';
const ROW_BUTTON_QUIET = 'text-muted bg-surface border border-border hover:bg-surface-raised hover:border-border-strong';
const ROW_ICON = 'rounded-base transition-colors min-w-[40px] min-h-[40px] sm:[@media(hover:hover)]:min-w-[28px] sm:[@media(hover:hover)]:min-h-[28px] flex items-center justify-center';
const CHIP = 'text-xs px-1.5 py-0.5 rounded-full font-medium';

// Which items are folded, remembered on this computer.
const FOLDED_KEY = 'webPages.folded';
const readFolded = () => { try { return new Set(JSON.parse(localStorage.getItem(FOLDED_KEY)) || []); } catch { return new Set(); } };
const writeFolded = (ids) => { try { localStorage.setItem(FOLDED_KEY, JSON.stringify([...ids])); } catch { /* not remembered */ } };

function slugify(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

/** An on/off setting: its name, and a switch that says whether it's on. */
function Switch({ label, on, onChange }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm font-medium text-text-base">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={() => onChange(!on)}
        className={`relative w-10 h-6 rounded-full transition-colors ${on ? 'bg-primary' : 'bg-muted'}`}
      >
        <span className={`absolute top-1 w-4 h-4 bg-surface rounded-full shadow transition-transform ${on ? 'left-5' : 'left-1'}`} />
      </button>
    </div>
  );
}

// ─────────────────────────────────────────────
// Add / Edit modal (shared)
// ─────────────────────────────────────────────
function ItemModal({ onClose, onSave, confirmDiscard, initial = null, parentId = null, allPages = [] }) {
  const isEdit = !!initial;
  const containerRef = useFocusTrap(true);
  // Start in the first field; on a touch screen that would open the keyboard over the window.
  const [startInField] = useState(() => window.matchMedia('(hover: hover)').matches);
  const [shownUnder, setShownUnder] = useState(parentId || initial?.parentId || null);
  const parent = allPages.find((p) => p.id === shownUnder);
  const level = !shownUnder ? 0 : parent?.parentId ? 2 : 1;
  const parents = parentOptions(allPages, initial?.id);
  const initialConfig = initial?.navConfig && typeof initial.navConfig === 'object' ? initial.navConfig : {};
  const [type,       setType]       = useState(initial?.slug?.startsWith('__heading_') ? 'heading' : initial?.href ? 'link' : 'page');
  const [title,      setTitle]      = useState(initial?.title || '');
  const [slug,       setSlug]       = useState(initial?.slug?.startsWith('__link_') ? '' : (initial?.slug || ''));
  const [slugManual, setSlugManual] = useState(isEdit);
  const [href,       setHref]       = useState(initial?.href || '');
  const [navLabel,   setNavLabel]   = useState(initial?.navLabel || initial?.title || '');
  // A new page has nothing on it yet, so it starts as a draft.
  const [isPublished, setIsPublished] = useState(initial?.isPublished ?? false);
  const [hideFromNav, setHideFromNav] = useState(initial?.hideFromNav ?? false);
  const [display, setDisplay] = useState(initialConfig.display || 'flyout');
  const initialPromo = initialConfig.promo || {};
  const [promo, setPromo] = useState({ imageUrl: initialPromo.imageUrl || '', eyebrow: initialPromo.eyebrow || '', title: initialPromo.title || '', text: initialPromo.text || '', buttonText: initialPromo.buttonText || '', href: initialPromo.href || '' });
  const [icon, setIcon] = useState(initialConfig.icon);
  const [badgeText, setBadgeText] = useState(initialConfig.badge?.text || '');
  const [badgeTone, setBadgeTone] = useState(initialConfig.badge?.tone || 'accent');
  const [description, setDescription] = useState(initialConfig.description || '');
  const [newTab, setNewTab] = useState(initialConfig.newTab === true);
  const [error,      setError]      = useState('');
  const [saving,     setSaving]     = useState(false);
  const [preview,    setPreview]    = useState(null); // the item as it was when Preview was pressed

  const isHome = initial?.slug === 'home';

  // An existing page keeps its own title; anything else is named by its label.
  const hasOwnTitle = isEdit && type === 'page';
  const handleLabelChange = (val) => {
    setNavLabel(val);
    if (!hasOwnTitle) setTitle(val);
    if (!slugManual) setSlug(slugify(val));
  };

  const handleSlugChange = (val) => {
    setSlug(slugify(val));
    setSlugManual(true);
  };

  const patchPromo = (key, value) => setPromo((current) => ({ ...current, [key]: value || '' }));
  const promoVisible = level === 0 && display !== 'flyout';
  const cleanPromo = Object.fromEntries(Object.entries(promo).map(([key, value]) => [key, String(value || '').trim()]));
  const hasPromo = Object.values(cleanPromo).some(Boolean);
  // Menu style and promo belong to top-level items, descriptions to the rest,
  // so moving an item between the two drops them: say so before saving.
  const movedDown = isEdit && !initial.parentId && level > 0;
  const lostByMove = movedDown && hasPromo
    ? 'Only top-level items can have a promo card, so saving here removes this one.'
    : movedDown && display !== 'flyout'
      ? 'Only top-level items have a menu style, so saving here turns this one off.'
      : isEdit && initial.parentId && level === 0 && description.trim()
        ? 'Top-level items don’t show a description, so saving here removes it.'
        : null;
  // Shown under a draft or hidden item (its own switches are right below).
  const outOfMenu = whyNotInMenu(allPages, { parentId: shownUnder });
  const styleNote = level === 0 ? menuStyleNote(allPages, initial?.id, display) : null;

  // Closing with changes asks first; Cancel says it already.
  const fields = JSON.stringify([type, title, slug, href, navLabel, isPublished, hideFromNav, shownUnder, display, promo, icon, badgeText, badgeTone, description, newTab]);
  const untouched = useRef(fields);
  const requestClose = async () => {
    if (saving) return;
    if (fields === untouched.current || await confirmDiscard()) onClose();
  };
  const requestCloseRef = useRef(requestClose);
  requestCloseRef.current = requestClose;
  useEffect(() => {
    // On the document, so it works wherever the focus is. A window opened on
    // top of this one (image library, the question above) handles its own.
    const onKeyDown = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if ([...document.querySelectorAll('[role="dialog"]')].at(-1) === containerRef.current) requestCloseRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [containerRef]);

  const moreCount = [icon, badgeText, level >= 1 ? description : '', newTab].filter(Boolean).length;
  const buildNavConfig = () => {
    const config = {};
    if (level === 0) config.display = display;
    if (icon) config.icon = icon;
    if (badgeText.trim()) config.badge = { text: badgeText.trim(), tone: badgeTone };
    if (level >= 1 && description.trim()) config.description = description.trim();
    if (newTab) config.newTab = true;
    // Kept while "Simple list" hides it, so switching back brings it back.
    if (level === 0 && hasPromo) config.promo = cleanPromo;
    return Object.keys(config).length ? config : null;
  };

  // Says what's wrong next to the buttons, and goes to the field to fix.
  const fail = (message, fieldId) => {
    setError(message);
    // Without a field: the window itself, as the button just used was switched off meanwhile.
    (document.getElementById(fieldId) || containerRef.current)?.focus();
  };

  // The item as it is in this window, for saving and for the preview.
  const asItem = () => ({
    type,
    title:      title.trim() || navLabel.trim(),
    slug:       type === 'page' ? slug : type === 'heading' ? (initial?.slug || `__heading_${crypto.randomUUID().slice(0, 8)}`) : (initial?.slug || `__link_${Date.now()}`),
    href:       type === 'link' ? href.trim() : null,
    navLabel:   navLabel.trim(),
    // Links and headings have no draft state.
    isPublished: isEdit || type === 'page' ? isPublished : true,
    parentId:   shownUnder,
    hideFromNav,
    navConfig: buildNavConfig(),
  });

  const openPreview = () => {
    setError('');
    if (!navLabel.trim()) return fail('Enter a navigation label.', 'item-label');
    setPreview({ ...asItem(), id: initial?.id });
  };

  const handleSubmit = async () => {
    setError('');
    if (!navLabel.trim()) return fail('Enter a navigation label.', 'item-label');
    if (type === 'page') {
      if (!slug.trim()) return fail('Enter an address for the page.', 'item-slug');
    }
    if (type === 'link') {
      if (!href.trim()) return setError('URL is required.');
      if (linkProblem(href)) return setError(linkProblem(href));
    }
    if (promoVisible && promo.href.trim() && linkProblem(promo.href)) return setError(`Promo card button link: ${linkProblem(promo.href)}`);
    setSaving(true);
    try {
      await onSave(asItem());
      onClose();
    } catch (e) {
      const details = e?.response?.data?.details;
      fail(`${e?.response?.data?.error || 'Couldn’t save. Please try again.'}${Array.isArray(details) && details.length ? ` ${details.join(' ')}` : ''}`, e?.response?.status === 409 ? 'item-slug' : null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/40 backdrop-blur-[2px] flex items-center justify-center z-[9999]"
      onMouseDown={e => { if (e.target === e.currentTarget) requestClose(); }}
    >
      <div ref={containerRef} tabIndex={-1} className="outline-none bg-surface rounded-2xl shadow-2xl w-[calc(100vw-2rem)] max-w-xl max-h-[85vh] flex flex-col animate-[fadeInScale_0.15s_ease-out]" onMouseDown={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="item-modal-title">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-border">
          <h3 id="item-modal-title" className="font-semibold text-text-base">
            {isEdit ? settingsNameOf(type) : parentId ? 'Add Sub-menu Item' : 'Add Navigation Item'}
          </h3>
          <button onClick={requestClose} className="p-3 min-w-[44px] min-h-[44px] hover:bg-surface-raised rounded" aria-label="Close"><X className="w-4 h-4" /></button>
        </div>

        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto min-h-0">
          {/* Type toggle — only on add, or if editing existing */}
          {!isEdit && (
            <div className="flex gap-2">
              {[{ id: 'page', label: 'Page', Icon: Globe }, { id: 'link', label: 'Link', Icon: LinkIcon }, { id: 'heading', label: 'Heading', Icon: FolderPlus }].map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={type === id}
                  onClick={() => setType(id)}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-base border text-sm font-medium transition-colors ${
                    type === id ? 'bg-primary-light border-primary text-primary-strong' : 'border-border text-muted hover:bg-surface-raised'
                  }`}
                >
                  <Icon className="w-4 h-4" />{label}
                </button>
              ))}
            </div>
          )}

          {/* Label */}
          <div>
            <label className="field-label" htmlFor="item-label">Navigation Label</label>
            <input
              id="item-label"
              type="text"
              value={navLabel}
              onChange={e => handleLabelChange(e.target.value)}
              className="input-field"
              placeholder="About Us"
              data-autofocus={startInField || undefined}
            />
          </div>

          {hasOwnTitle && (
            <div>
              <label className="field-label" htmlFor="item-title">Page title</label>
              <input id="item-title" type="text" value={title} onChange={e => setTitle(e.target.value)} className="input-field" placeholder={navLabel} aria-describedby="item-title-hint" />
              <p id="item-title-hint" className="text-xs text-muted mt-1">Shown in site search. The menu uses the label above.</p>
            </div>
          )}

          {type === 'page' && isHome ? (
            <div>
              <p className="field-label">URL Path</p>
              <p className="text-sm font-mono text-text-base">/</p>
              <p className="text-xs text-muted mt-1">The home page is always at your site’s main address.</p>
            </div>
          ) : type === 'page' ? (
            <div>
              <label className="field-label" htmlFor="item-slug">URL Path</label>
              <div className="flex items-center border border-border-strong rounded-base overflow-hidden focus-within:ring-2 focus-within:ring-primary">
                <span className="px-3 py-2 bg-surface-raised text-muted text-sm border-r border-border-strong select-none">/</span>
                <input
                  id="item-slug"
                  type="text"
                  value={slug}
                  onChange={e => handleSlugChange(e.target.value)}
                  className="flex-1 px-3 py-2 text-sm focus:outline-none"
                  placeholder="about-us"
                />
              </div>
              <p className="text-xs text-muted mt-1 font-mono">/{slug || '…'}</p>
              {isEdit && slug && slug !== initial.slug && (
                <p role="status" className="text-xs text-muted mt-1">Links to /{initial.slug} will still work: they’ll go to the new address.</p>
              )}
            </div>
          ) : type === 'link' ? (
            <div>
              <label className="block">
                <span className="field-label">URL</span>
                <LinkInput value={href} onChange={setHref} placeholder="https://example.com or /visit" className="input-field" />
              </label>
              {isEdit && href === initial.href && linkProblem(href) && (
                <p role="status" className="mt-2 flex items-start gap-2 rounded-base bg-warning-light p-3 text-sm text-warning-strong">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />{linkProblem(href)}
                </p>
              )}
            </div>
          ) : null}

          {/* Place in the menu */}
          <div>
            <label className="field-label" htmlFor="item-shown-under">Shown under</label>
            <select
              id="item-shown-under"
              className="input-field"
              value={shownUnder || ''}
              onChange={(e) => setShownUnder(e.target.value || null)}
              aria-describedby="item-shown-under-hint"
            >
              <option value="">Top level (menu bar)</option>
              {parents.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
            <p id="item-shown-under-hint" className="text-xs text-muted mt-1">
              {placementHint(allPages, shownUnder)}{outOfMenu ? ` For now it won’t show: ${outOfMenu}` : ''}
              {isEdit && parents.length === 0 && allPages.length > 1 ? ' It has two levels of sub-items, so it can’t go under another item.' : ''}
            </p>
            {lostByMove && (
              <p role="status" className="mt-2 flex items-start gap-2 rounded-base bg-warning-light p-3 text-sm text-warning-strong">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />{lostByMove}
              </p>
            )}
          </div>

          {/* Published toggle (pages only) */}
          {type === 'page' && (
            <div>
              <Switch label="Published" on={isPublished} onChange={setIsPublished} />
              {!isEdit && (
                <p className="text-xs text-muted mt-1">{isPublished ? 'Visitors can see it as soon as you add it.' : 'Starts as a draft. Visitors can’t see it until you publish it.'}</p>
              )}
              {isEdit && initial.isPublished && !isPublished && (
                <p role="status" className="mt-2 flex items-start gap-2 rounded-base bg-warning-light p-3 text-sm text-warning-strong">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />{offlineNote(allPages, initial)}
                </p>
              )}
            </div>
          )}

          {/* Hide from main nav toggle (pages only) */}
          {(type === 'page' || type === 'heading') && (
            <Switch label="Hide from Main Nav" on={hideFromNav} onChange={setHideFromNav} />
          )}

          {level === 0 && (
            <section className="space-y-2 border-t border-border-soft pt-4">
              <h4 className="text-sm font-semibold text-text-base">Menu style</h4>
              <div className="flex gap-2">
                {[['flyout', 'Simple list'], ['mega', 'Mega menu'], ['tabs', 'Tabs']].map(([id, text]) => (
                  <button key={id} type="button" aria-pressed={display === id} onClick={() => setDisplay(id)} className={`flex-1 min-h-[32px] rounded-base border text-xs font-medium ${display === id ? 'bg-primary-light border-primary text-primary-strong' : 'border-border text-muted hover:bg-surface-raised'}`}>{text}</button>
                ))}
              </div>
              <p className="text-xs text-muted">{display === 'mega' ? 'Each sub-item becomes a column heading; its sub-items become the links.' : display === 'tabs' ? 'Each sub-item becomes a tab; its sub-items become the links.' : 'Sub-items show in a dropdown list.'}{display === 'flyout' && hasPromo ? ' The promo card is kept, and shows again if you switch back.' : ''}</p>
              {styleNote && (
                <p role="status" className="flex items-start gap-2 rounded-base bg-info-light p-3 text-xs text-info-strong">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />{styleNote}
                </p>
              )}
            </section>
          )}

          {promoVisible && (
            <section className="space-y-3 border-t border-border-soft pt-4">
              <h4 className="text-sm font-semibold text-text-base">Promo card</h4>
              <ImageField label="Image" value={promo.imageUrl} onChange={(value) => patchPromo('imageUrl', value)} />
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block"><span className="field-label text-xs">Eyebrow</span><input className="input-field min-h-[32px] text-sm" value={promo.eyebrow} placeholder="Featured" onChange={(e) => patchPromo('eyebrow', e.target.value)} /></label>
                <label className="block"><span className="field-label text-xs">Title</span><input className="input-field min-h-[32px] text-sm" value={promo.title} placeholder="Plan your visit" onChange={(e) => patchPromo('title', e.target.value)} /></label>
              </div>
              <label className="block"><span className="field-label text-xs">Text</span><textarea className="input-field min-h-[32px] text-sm py-2" rows="2" value={promo.text} placeholder="A short description" onChange={(e) => patchPromo('text', e.target.value)} /></label>
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block"><span className="field-label text-xs">Button text</span><input className="input-field min-h-[32px] text-sm" value={promo.buttonText} placeholder="Learn more" onChange={(e) => patchPromo('buttonText', e.target.value)} /></label>
                <label className="block"><span className="field-label text-xs">Button link</span><LinkInput value={promo.href} onChange={(value) => patchPromo('href', value)} placeholder="/visit" className="input-field min-h-[32px] text-sm" /></label>
              </div>
              {!promo.href && <p className="text-xs text-muted">Without a link, the card isn't clickable.</p>}
            </section>
          )}

          <details className="border-t border-border-soft pt-4">
            <summary className="cursor-pointer text-sm font-semibold text-text-base">More options{moreCount ? ` (${moreCount} set)` : ''}</summary>
            <div className="mt-4 space-y-4">
              <IconPicker value={icon} onChange={setIcon} />
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block"><span className="field-label text-xs">Badge text (optional)</span><input className="input-field min-h-[32px] text-sm" value={badgeText} placeholder="New" onChange={(e) => setBadgeText(e.target.value)} /></label>
                <label className="block"><span className="field-label text-xs">Badge tone</span><select className="input-field min-h-[32px] text-sm" value={badgeTone} onChange={(e) => setBadgeTone(e.target.value)}><option value="accent">Accent</option><option value="primary">Primary</option><option value="neutral">Neutral</option></select></label>
              </div>
              {level >= 1 && <label className="block"><span className="field-label text-xs">Description</span><textarea className="input-field min-h-[32px] text-sm py-2" rows="2" value={description} onChange={(e) => setDescription(e.target.value)} /></label>}
              <label className="flex items-center gap-2 text-sm font-medium text-text-base"><input type="checkbox" className="w-4 h-4" checked={newTab} onChange={(e) => setNewTab(e.target.checked)} />Open in a new tab</label>
            </div>
          </details>

        </div>

        {/* Outside the scrolling part, so it can't be missed */}
        {error && (
          <div role="alert" className="flex items-start gap-2 text-danger-strong text-sm bg-danger-light px-4 sm:px-6 py-3 border-t border-border shrink-0">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />{error}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 sm:gap-3 px-4 sm:px-6 py-4 border-t border-border bg-surface rounded-b-2xl shrink-0 sticky bottom-0">
          <button type="button" onClick={openPreview} disabled={saving} className="btn-secondary mr-auto"><Eye className="hidden sm:block w-4 h-4" />Preview</button>
          <button onClick={onClose} className="btn-secondary">Cancel</button>
          <button
            onClick={handleSubmit}
            disabled={saving}
            className="btn-primary"
          >
            {saving ? <AlertCircle className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            {isEdit ? 'Save Changes' : 'Add Item'}
          </button>
        </div>
      </div>

      {preview && (
        <MenuPreview
          pages={allPages}
          item={preview}
          saveLabel={isEdit ? 'Save Changes' : 'Add Item'}
          onClose={() => setPreview(null)}
          // Closed first, so what's wrong can be shown at its field.
          onSave={() => { flushSync(() => setPreview(null)); handleSubmit(); }}
        />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// Single nav item row, at any level
// ─────────────────────────────────────────────
function NavRow({ page, pages, depth, parentDisplay, open, dragHandleProps, actions }) {
  const navConfig = page.navConfig && typeof page.navConfig === 'object' ? page.navConfig : {};
  const name = nameOf(page);
  const isLink = page.slug?.startsWith('__link_');
  const isHeading = page.slug?.startsWith('__heading_');
  const isNonPage = isLink || isHeading;
  const settingsName = settingsNameOf(isLink ? 'link' : isHeading ? 'heading' : 'page');
  const outOfMenu = notInMenuNote(pages, page);
  const below = itemsBelow(pages, page.id).length;
  const RowMenuIcon = menuIcon(navConfig.icon);
  const badLink = isLink && linkProblem(page.href);
  // Without sub-items there is no menu to have a style.
  const styleChip = depth === 0 && below
    ? { flyout: 'Dropdown', mega: 'Mega menu', tabs: 'Tabs' }[navConfig.display || 'flyout']
    : depth === 1 && parentDisplay === 'mega' ? 'Column' : depth === 1 && parentDisplay === 'tabs' ? 'Tab' : null;
  return (
    <div
      data-nav-row={page.id}
      role="group"
      aria-label={name}
      className="flex flex-col sm:flex-row sm:items-center gap-x-3 gap-y-1 group rounded-card px-2 sm:px-3 py-1.5 sm:py-1 hover:bg-surface-raised/80 transition-colors border border-transparent hover:border-border-soft"
    >
      <div className="flex items-center gap-2 flex-1 min-w-0">
        {/* Drag handle — only this element triggers drag. None while the list
            is narrowed down: the rows between two matches aren't on screen. */}
        {dragHandleProps ? (
          <div
            {...dragHandleProps}
            data-control="move"
            aria-label={`Move “${name}”`}
            className="cursor-grab flex-shrink-0 p-1 -ml-1 rounded-base sm:ml-0"
            onClick={e => e.stopPropagation()}
          >
            <GripVertical className="w-5 h-5 sm:w-4 sm:h-4 text-muted" />
          </div>
        ) : null}

        {/* Fold, or the same space, so names step in with each level */}
        {below > 0 && actions.onToggleOpen ? (
          <button
            type="button"
            data-control="fold"
            aria-expanded={open}
            aria-label={`Items under “${name}”`}
            title={open ? 'Hide the items under this' : 'Show the items under this'}
            onClick={() => actions.onToggleOpen(page.id)}
            className="flex-shrink-0 w-6 h-7 flex items-center justify-center rounded-base text-muted hover:bg-surface-tertiary"
          >
            <ChevronRight className={`w-4 h-4 transition-transform ${open ? 'rotate-90' : ''}`} />
          </button>
        ) : <span className="flex-shrink-0 w-6" />}

        {/* Icon */}
        <div className={`hidden sm:flex w-7 h-7 rounded-base items-center justify-center flex-shrink-0 shadow-sm ${isLink ? 'bg-info-light ring-1 ring-info-light' : 'bg-primary-light ring-1 ring-primary-light'}`}>
          {RowMenuIcon
            ? <RowMenuIcon className="w-3.5 h-3.5 text-primary" />
            : isLink
              ? <LinkIcon className="w-3.5 h-3.5 text-info" />
              : <Globe    className="w-3.5 h-3.5 text-primary" />}
        </div>

        {/* Label, labels about it, path */}
        <div className="flex-1 min-w-0 flex items-center gap-x-2 gap-y-0.5 flex-wrap">
          <span className="text-sm font-semibold text-text-base">{name}</span>
          {below > 0 && !open && <span className={`${CHIP} bg-surface-raised text-muted`}>{below} item{below === 1 ? '' : 's'}</span>}
          {isHeading && <span className={`${CHIP} bg-info-light text-info-strong`}>Heading</span>}
          {badLink && <span title={badLink} className={`${CHIP} bg-danger-light text-danger-strong`}>Broken link</span>}
          {styleChip && <span className={`${CHIP} bg-primary-light text-primary-strong`}>{styleChip}</span>}
          {navConfig.badge?.text && <span className={`${CHIP} ${navConfig.badge.tone === 'primary' ? 'bg-primary-light text-primary-strong' : navConfig.badge.tone === 'neutral' ? 'bg-surface-raised text-muted' : 'bg-warning-light text-warning-strong'}`}>{navConfig.badge.text}</span>}
          {!isNonPage && (
            <button
              type="button"
              data-control="status"
              onClick={() => actions.onTogglePublished(page)}
              title={page.isPublished ? 'Take offline…' : 'Publish…'}
              className={`${CHIP} min-h-[24px] transition-colors cursor-pointer hover:ring-2 hover:ring-offset-1 ${
                page.isPublished
                  ? 'bg-success-light text-success-strong hover:ring-success'
                  : 'bg-surface-raised text-muted hover:ring-border-strong'
              }`}
            >
              {page.isPublished ? 'Published' : 'Draft'}
            </button>
          )}
          {page.hasUnpublishedChanges && (
            <span title="Visitors don’t see the latest edits yet. Open the editor and press Publish." className={`${CHIP} bg-warning-light text-warning-strong`}>Unpublished edits</span>
          )}
          {outOfMenu && (
            <span title={outOfMenu} className={`${CHIP} bg-surface-raised text-muted`}>Not in menu<span className="sr-only">: {outOfMenu}</span></span>
          )}
          {!isHeading && (
            <span className="text-xs text-muted font-mono leading-tight break-all">
              {isLink ? (page.href || 'external link') : addressOf(page)}
            </span>
          )}
        </div>
      </div>

      {/* Actions (on phones a line of their own) */}
      <div className="flex items-center gap-1.5 shrink-0 ml-7 sm:ml-0">
        {/* "Edit" always opens the editor; settings always look the same */}
        {isNonPage ? (
          <button type="button" data-control="settings" onClick={() => actions.onEdit(page)} className={`${ROW_BUTTON} ${ROW_BUTTON_QUIET}`} aria-label={settingsName}>
            <Settings className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            <span className="hidden sm:inline">Settings</span>
          </button>
        ) : (
          <>
            <Link
              to={`/hub-admin/web/editor/${page.slug}`}
              data-control="edit"
              className={`${ROW_BUTTON} bg-primary text-primary-foreground hover:bg-primary-hover`}
              title="Open in page editor"
            >
              <Pencil className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">Edit</span>
            </Link>
            {/* Visitors can't open a draft, and neither could "View" */}
            {page.isPublished ? (
              <a href={addressOf(page)} target="_blank" rel="noreferrer" data-control="view" className={`${ROW_BUTTON} ${ROW_BUTTON_QUIET} sm:min-w-[92px]`} title="View live page">
                <ExternalLink className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                <span className="hidden sm:inline">View</span>
              </a>
            ) : (
              <Link to={`/hub-admin/web/editor/${page.slug}?preview=1`} data-control="view" className={`${ROW_BUTTON} ${ROW_BUTTON_QUIET} sm:min-w-[92px]`} title="Preview this draft">
                <Eye className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                <span className="hidden sm:inline">Preview</span>
              </Link>
            )}
            <button type="button" data-control="settings" onClick={() => actions.onEdit(page)} className={`${ROW_BUTTON} ${ROW_BUTTON_QUIET} sm:px-2`} aria-label={settingsName} title={settingsName}>
              <Settings className="w-4 h-4" />
            </button>
          </>
        )}

        {/* Secondary icon actions — with a mouse they wait for hover or focus;
            touch screens have no hover, so there they always show. */}
        <div className="flex items-center gap-0.5 ml-1 sm:[@media(hover:hover)]:opacity-0 sm:[@media(hover:hover)]:group-hover:opacity-100 sm:[@media(hover:hover)]:group-focus-within:opacity-100 transition-opacity">
          {depth < 2 ? (
            <button
              type="button"
              data-control="add"
              onClick={() => actions.onAddChild(page.id)}
              className={`${ROW_ICON} hover:bg-primary-light text-primary`}
              aria-label="Add sub-menu item"
              title="Add sub-menu item"
            >
              <FolderPlus className="w-5 h-5 sm:w-4 sm:h-4" />
            </button>
          ) : <span className={`${ROW_ICON} hidden sm:flex`} />}
          <button
            type="button"
            data-control="delete"
            onClick={() => actions.onDelete(page)}
            disabled={page.slug === 'home'}
            className={`${ROW_ICON} hover:bg-danger-light text-muted hover:text-danger disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-muted`}
            aria-label="Delete"
            title={page.slug === 'home' ? 'The home page can’t be deleted' : 'Delete'}
          >
            <Trash2 className="w-5 h-5 sm:w-4 sm:h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

// Each level is a list of its own to drag in, known by the item it is under.
const TOP_LIST = 'top';

/** The rows under `parent` (null: the top level), each with the rows under it. */
function NavList({ parent = null, depth = 0, pages, shown, folded, actions }) {
  const items = pages.filter((page) => (page.parentId || null) === (parent?.id || null) && (!shown || shown.has(page.id)));
  if (!items.length) return null;
  return (
    // A type of its own: the lists are inside each other, and an item dragged
    // past a neighbour's sub-items would otherwise land among those.
    <Droppable droppableId={parent?.id || TOP_LIST} type={parent?.id || TOP_LIST}>
      {(list, { isDraggingOver }) => (
        <div
          ref={list.innerRef}
          {...list.droppableProps}
          className={`transition-colors ${depth === 0
            ? `bg-surface border border-border rounded-card p-1 sm:p-2 shadow-sm ${isDraggingOver ? 'bg-primary-light/50 border-primary-light' : ''}`
            : `border-l-2 border-border ml-3 sm:ml-[34px] ${isDraggingOver ? 'border-primary-light bg-primary-light/30' : ''}`}`}
        >
          {items.map((page, index) => {
            const open = shown ? true : !folded.has(page.id);
            return (
              <Draggable key={page.id} draggableId={page.id} index={index} isDragDisabled={!!shown}>
                {(item, { isDragging }) => (
                  // Its sub-items are inside, so they come along when it is dragged
                  <div ref={item.innerRef} {...item.draggableProps} className={isDragging ? 'opacity-50' : ''}>
                    <NavRow
                      page={page}
                      pages={pages}
                      depth={depth}
                      parentDisplay={parent?.navConfig?.display || 'flyout'}
                      open={open}
                      dragHandleProps={shown ? null : item.dragHandleProps}
                      actions={actions}
                    />
                    {open && <NavList parent={page} depth={depth + 1} pages={pages} shown={shown} folded={folded} actions={actions} />}
                  </div>
                )}
              </Draggable>
            );
          })}
          {list.placeholder}
        </div>
      )}
    </Droppable>
  );
}

// ─────────────────────────────────────────────
// Main Pages component
// ─────────────────────────────────────────────
export default function Pages() {
  const [pages,    setPages]    = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [modal,    setModal]    = useState(null); // null | { mode: 'add'|'edit', page?, parentId? }
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState('');
  const [show, setShow] = useState('all');
  const [folded, setFoldedState] = useState(readFolded);
  const searchRef = useRef(null);
  const setFolded = (ids) => { setFoldedState(ids); writeFolded(ids); };
  const unfold = (id) => setFolded(new Set([...folded].filter((other) => !withParents(pages, id).includes(other))));

  const navigate = useNavigate();
  const { confirmDialog, ConfirmDialogMount } = useConfirm();
  const { toast, ToastMount } = useToast();

  // Also runs after every change. The list stays on screen meanwhile, so you
  // keep your place in it.
  const listLoaded = useRef(false);
  const load = async () => {
    try {
      const { data } = await api.get('/web/pages?changes=1');
      // On screen before load() is done, so keepPlace() finds the new rows.
      flushSync(() => { setPages(Array.isArray(data) ? data : []); setLoadError(false); });
      listLoaded.current = true;
    } catch (e) {
      console.error(e);
      if (listLoaded.current) toast('Couldn’t refresh the list. Reload this page to see the latest.', 'error');
      else setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  // A keyboard user's place in the list. When the row they were on goes away
  // (deleted, moved, filtered out), the focus goes to the nearest one left
  // instead of back to the top of the page. Call markPlace() before the change:
  // the last row marked counts, also when an earlier change is done later.
  const place = useRef([]);
  const markPlace = (id) => {
    const ids = [...document.querySelectorAll('[data-nav-row]')].map((row) => row.dataset.navRow);
    const at = ids.indexOf(id);
    place.current = [...ids.slice(at), ...ids.slice(0, at).reverse()];
  };
  const keepPlace = () => {
    if (document.activeElement && document.activeElement !== document.body) return;
    const rows = [...document.querySelectorAll('[data-nav-row]')];
    const row = place.current.map((id) => rows.find((node) => node.dataset.navRow === id)).find(Boolean);
    (row?.querySelector('[data-control="settings"]') || searchRef.current)?.focus();
  };
  const closeModal = () => {
    if (modal?.page) markPlace(modal.page.id);
    flushSync(() => setModal(null));
    if (modal?.page) keepPlace();
  };

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSave = async ({ type, title, slug, href, navLabel, isPublished, parentId, hideFromNav, navConfig }) => {
    if (modal?.mode === 'edit' && modal.page) {
      const moved = (parentId || null) !== (modal.page.parentId || null);
      await api.patch(`/web/pages/${modal.page.id}`, {
        title, navLabel, slug, isPublished, href, hideFromNav, navConfig,
        ...(moved ? { parentId: parentId || null, order: nextOrderUnder(pages, parentId) } : {}),
      });
      toast(moved ? 'Item moved.' : 'Item updated.');
      if (moved && parentId) unfold(parentId);
    } else {
      await api.post('/web/pages', {
        slug,
        title,
        navLabel: navLabel || title,
        isPublished,
        href: href || null,
        parentId: parentId || null,
        hideFromNav,
        navConfig,
      });
      if (type === 'page') {
        toast(isPublished ? 'Page added. It’s live now.' : 'Page added as a draft.', { duration: 8000, action: { label: 'Open editor', onClick: () => navigate(`/hub-admin/web/editor/${slug}`) } });
      } else {
        toast('Item added.');
      }
      // Whatever was hiding it: folded, or not what was searched for.
      if (parentId) unfold(parentId);
      setSearch('');
      setShow('all');
    }
    await load();
  };

  // The status label is easy to click by accident, and it changes the live site.
  const handleTogglePublished = async (page) => {
    const isPublished = !page.isPublished;
    if (!await confirmDialog(isPublished ? publishQuestion(page) : offlineQuestion(pages, page))) return;
    markPlace(page.id);
    setPages(prev => prev.map(p => p.id === page.id ? { ...p, isPublished } : p)); // shown at once
    try {
      await api.patch(`/web/pages/${page.id}`, { isPublished });
      toast(`“${nameOf(page)}” is ${isPublished ? 'live' : 'offline'}.`);
    } catch (e) {
      console.error(e);
      toast('Failed to update.', 'error');
    }
    await load(); // what the server has, also after an error
    keepPlace();
  };

  const handleDelete = async (page) => {
    const { blocked, ...question } = deleteQuestion(pages, page);
    if (blocked) return toast(blocked, 'info');
    if (!await confirmDialog({ ...question, variant: 'danger' })) return;
    markPlace(page.id);
    try {
      await api.delete(`/web/pages/${page.id}`);
    } catch (e) {
      console.error(e);
      toast((e?.response?.status === 400 && e.response.data?.error) || 'Couldn’t delete the item. Please try again.', 'error');
      return;
    }
    toast(`“${nameOf(page)}” deleted.`);
    await load();
    keepPlace();
  };

  const confirmDiscard = () => confirmDialog({
    title: 'Discard your changes?',
    message: 'This item has changes that aren’t saved yet.',
    confirmLabel: 'Discard',
    cancelLabel: 'Keep editing',
    variant: 'warning',
  });

  const handleDragEnd = async (result) => {
    const { source, destination, reason } = result;
    if (!destination) {
      // Dropped outside its own list (Escape is a change of mind)
      if (reason === 'DROP') toast('Dragging only changes the order. To move an item, open its settings and change “Shown under”.', 'info');
      return;
    }
    if (source.index === destination.index) return;

    const parentId = source.droppableId === TOP_LIST ? null : source.droppableId;
    const siblings = pages.filter(p => (p.parentId || null) === parentId);
    const [moved] = siblings.splice(source.index, 1);
    siblings.splice(destination.index, 0, moved);
    const reordered = siblings.map((p, i) => ({ ...p, order: i }));
    setPages(prev => [...prev.filter(p => (p.parentId || null) !== parentId), ...reordered]);

    try {
      await api.put('/web/pages/reorder', { items: reordered.map(({ id, order }) => ({ id, order })) });
      toast('Order updated.');
    } catch (e) {
      console.error(e);
      toast('Failed to update order.', 'error');
      await load();
    }
  };

  const matches = findItems(pages, search, show);
  const canFold = foldable(pages);
  const allFolded = canFold.every((id) => folded.has(id));

  // ↑ and ↓ go to the same control in the next row, so getting down a long
  // list doesn't take a Tab for every button on the way. A row without that
  // control lends its settings button, and the next one goes back to it.
  const column = useRef({});
  const moveBetweenRows = (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !/^Arrow(Up|Down)$/.test(e.key)) return;
    const from = e.target.closest('[data-control]');
    if (!from) return;
    const wanted = column.current.stoodIn === from ? column.current.wanted : from.dataset.control;
    const rows = [...e.currentTarget.querySelectorAll('[data-nav-row]')];
    const row = rows[rows.indexOf(from.closest('[data-nav-row]')) + (e.key === 'ArrowDown' ? 1 : -1)];
    if (!row) return;
    e.preventDefault();
    const same = row.querySelector(`[data-control="${wanted}"]:not(:disabled)`);
    const to = same || row.querySelector('[data-control="settings"]');
    column.current = same ? {} : { stoodIn: to, wanted };
    to.focus();
  };

  return (
    <div className="max-w-7xl mx-auto p-6 lg:p-8">
      <PageHeader>
        <p className="mr-auto text-sm text-muted">This list is your site’s menu: visitors see it in the same order, with the same sub-items.</p>
        <button
          onClick={() => setModal({ mode: 'add' })}
          className="btn-primary shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Item
        </button>
      </PageHeader>

      <MenuSettings pages={loading || loadError ? null : pages} toast={toast} confirmDialog={confirmDialog} />

      {/* List */}
      {loading ? (
        <div className="space-y-2">
          {[1,2,3].map(i => <div key={i} className="h-16 bg-surface-raised rounded-card animate-pulse" />)}
        </div>
      ) : loadError ? (
        <div className="empty-state" role="alert">
          <AlertCircle className="w-12 h-12 text-danger mx-auto mb-3" />
          <p className="text-muted font-semibold">Couldn’t load your pages</p>
          <p className="text-muted text-sm mt-1">Your pages and menu haven’t been changed. Check your connection and try again.</p>
          <button onClick={() => { setLoading(true); load(); }} className="mt-4 btn-primary">Try again</button>
        </div>
      ) : pages.length === 0 ? (
        <div className="empty-state">
          <Globe className="w-12 h-12 text-muted mx-auto mb-3" />
          <p className="text-muted font-semibold">No navigation items yet</p>
          <p className="text-muted text-sm mt-1">Add a page or link to build your nav bar.</p>
          <button
            onClick={() => setModal({ mode: 'add' })}
            className="mt-4 btn-primary"
          >
            <Plus className="w-4 h-4" /> Add your first item
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
              <input
                ref={searchRef}
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="input-field has-icon placeholder:text-muted"
                aria-label="Find by name or address"
                placeholder="Find by name or address"
              />
            </div>
            <div>
              <select value={show} onChange={(e) => setShow(e.target.value)} className="input-field" aria-label="Show">
                {SHOW.map(([value, label, test]) => (
                  <option key={value} value={value}>{label}{value === 'all' ? '' : ` (${pages.filter((page) => test(pages, page)).length})`}</option>
                ))}
              </select>
            </div>
            <p role="status" className="text-sm text-muted">{matches ? `${matches.found.size} of ${pages.length} items` : ''}</p>
            {!matches && canFold.length > 0 && (
              <button type="button" onClick={() => setFolded(new Set(allFolded ? [] : canFold))} className="btn-ghost ml-auto">
                {allFolded ? 'Expand all' : 'Collapse all'}
              </button>
            )}
          </div>

          {matches?.found.size === 0 ? (
            <div className="empty-state">
              <p className="text-muted font-semibold">No items match</p>
              <button type="button" onClick={() => { setSearch(''); setShow('all'); searchRef.current?.focus(); }} className="mt-4 btn-secondary">Show all items</button>
            </div>
          ) : (
            <DragDropContext onDragEnd={handleDragEnd}>
              <div onKeyDown={moveBetweenRows}>
                <NavList
                  pages={pages}
                  shown={matches?.shown}
                  folded={folded}
                  actions={{
                    onEdit: (page) => setModal({ mode: 'edit', page }),
                    onAddChild: (parentId) => setModal({ mode: 'add', parentId }),
                    onDelete: handleDelete,
                    onTogglePublished: handleTogglePublished,
                    onToggleOpen: matches ? null : (id) => setFolded(new Set(folded.has(id) ? [...folded].filter((other) => other !== id) : [...folded, id])),
                  }}
                />
              </div>
            </DragDropContext>
          )}
        </>
      )}

      {/* Footer hint */}
      {!loading && pages.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 sm:gap-4 text-xs text-muted px-1">
          <span className="flex items-center gap-1.5">
            <GripVertical className="w-3.5 h-3.5" /> Drag rows to reorder
          </span>
          <span className="flex items-center gap-1.5">
            <FolderPlus className="w-3.5 h-3.5" /> Folder icon adds a sub-menu
          </span>
          <span className="hidden sm:[@media(hover:hover)]:inline">↑ ↓ on the keyboard move between rows</span>
        </div>
      )}

      {/* Modal */}
      {modal && (
        <ItemModal
          onClose={closeModal}
          onSave={handleSave}
          confirmDiscard={confirmDiscard}
          initial={modal.mode === 'edit' ? modal.page : null}
          parentId={modal.parentId || null}
          allPages={pages}
        />
      )}

      {/* Shared UI primitives */}
      {ConfirmDialogMount}
      {ToastMount}
    </div>
  );
}
