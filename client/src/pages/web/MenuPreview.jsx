/**
 * The site's own header with the menu as it will be once an `item` or the
 * "Mega menu settings" are saved, and a menu open. Everything here is read-only:
 * nothing goes to the server but the request for the header, and links don't open.
 */
import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, X } from 'lucide-react';
import api from '../../utils/api';
import { AccessibleModal } from '../../components/Dialog';
import { SiteHeader } from '../../site/SiteChrome';
import { resolveSiteTokens, siteThemeStyle, useSiteFonts } from '../../site/siteTheme';
import CanvasFrame from './editor/CanvasFrame.jsx';
import { nameOf } from './pageQuestions';
import { menuWithItem, menuWithSettings } from './unsavedMenu';

// The header can hold a copy of the menu for each screen size: the one showing counts.
const showing = (doc, selector) => [...doc.querySelectorAll(selector)].filter((el) => el.getClientRects().length > 0);
// Blocks fade in as visitors scroll; there is nothing to scroll here.
const NO_FADE = '.public-site .public-reveal { opacity: 1; transform: none; transition: none; }';

/**
 * Opens a menu the way a visitor would: in the bar, or behind the menu button.
 * With `hover` it closes again when the pointer leaves it; otherwise it stays.
 */
function openMenu(doc, id, index, hover) {
  const [button] = showing(doc, '[data-menu-toggle]');
  if (!button) {
    const trigger = showing(doc, '[data-menu-trigger]').find((el) => el.getAttribute('aria-controls').endsWith(`-panel-${id}`));
    if (trigger?.getAttribute('aria-expanded') !== 'false') return;
    if (hover) trigger.dispatchEvent(new doc.defaultView.MouseEvent('mouseover', { bubbles: true }));
    else trigger.click();
    return;
  }
  if (button.getAttribute('aria-expanded') === 'false') button.click();
  setTimeout(() => {
    const [drawer] = showing(doc, '[data-mobile-menu]');
    const row = drawer?.children[index];
    if (!row) return;
    row.querySelector('button[aria-expanded="false"]')?.click();
    drawer.scrollTop += row.getBoundingClientRect().top - drawer.getBoundingClientRect().top - 8;
  });
}

export default function MenuPreview({ pages, item, settings, saveLabel, onClose, onSave }) {
  const [site, setSite] = useState(null); // the live header, theme and menu settings
  const [failed, setFailed] = useState(false);
  const [device, setDevice] = useState(() => (item && window.innerWidth < 768 ? 'phone' : 'computer'));
  const [doc, setDoc] = useState(null);

  useEffect(() => {
    if (failed) return undefined;
    let live = true;
    // What visitors get; the draft while the home page isn't published.
    api.get('/web/page/home').catch(() => api.get('/web/admin/home'))
      .then(({ data }) => { if (live) setSite(data); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [failed]);

  const menu = useMemo(() => (item ? menuWithItem(pages, item, site?.navSettings) : menuWithSettings(pages, settings)), [pages, item, settings, site]);
  const siteTokens = resolveSiteTokens(site?.siteStyle);
  useSiteFonts(siteTokens, !!site);

  const hover = settings?.openOn === 'hover';
  const { openId } = menu;
  const index = menu.nav.findIndex((entry) => entry.id === openId);
  useEffect(() => {
    if (!doc) return undefined;
    // Whether the bar or the menu button shows depends on the site's styles.
    const giveUp = Date.now() + 2000;
    let timer;
    const tryOpen = () => {
      const styled = [...doc.querySelectorAll('link[rel="stylesheet"]')].every((link) => link.sheet);
      if (styled || Date.now() > giveUp) openMenu(doc, openId, index, hover);
      else timer = setTimeout(tryOpen, 50);
    };
    timer = setTimeout(tryOpen, 50);
    // Escape works from inside the preview too. It closes an open menu first,
    // when that's where the focus is.
    const onKeyDown = (event) => {
      const inOpenMenu = event.target.closest?.('.hf-nav') && doc.querySelector('.hf-nav [aria-expanded="true"]');
      if (event.key === 'Escape' && !inOpenMenu) onClose();
    };
    doc.addEventListener('keydown', onKeyDown, true);
    return () => { clearTimeout(timer); doc.removeEventListener('keydown', onKeyDown, true); };
  }, [doc, openId, index, hover]); // eslint-disable-line react-hooks/exhaustive-deps

  const notes = settings ? [menu.note].filter(Boolean) : [
    menu.note && `Visitors won’t see this item: ${menu.note[0].toLowerCase()}${menu.note.slice(1)}`,
    menu.leftOut === 1 && `1 item under “${nameOf(item)}” is a draft or hidden, so it isn’t shown here.`,
    menu.leftOut > 1 && `${menu.leftOut} items under “${nameOf(item)}” are drafts or hidden, so they aren’t shown here.`,
  ].filter(Boolean);

  return (
    <AccessibleModal onClose={onClose} labelledById="menu-preview-title" maxWidth="max-w-[90rem]" className="flex flex-col max-h-[94vh]">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 sm:px-6 py-3 border-b border-border">
        <div className="flex-1">
          <h3 id="menu-preview-title" className="font-semibold text-text-base">Menu preview</h3>
          <p className="text-xs text-muted">
            Nothing is saved yet. Links don’t open here.
            {settings && ` ${hover ? 'Point at' : 'Click'} a menu to open it. Phones have their own menu, which these settings don’t change.`}
          </p>
        </div>
        {item && (
          <div role="group" aria-label="Preview size" className="order-last sm:order-none w-full sm:w-auto flex rounded-base border border-border overflow-hidden">
            {[['computer', 'Computer'], ['phone', 'Phone']].map(([id, text]) => (
              <button key={id} type="button" aria-pressed={device === id} onClick={() => setDevice(id)} className={`flex-1 sm:flex-none px-3 min-h-[36px] text-xs font-medium ${device === id ? 'bg-primary text-primary-foreground' : 'bg-surface text-muted hover:bg-surface-raised'}`}>{text}</button>
            ))}
          </div>
        )}
        <button type="button" onClick={onClose} className="p-3 min-w-[44px] min-h-[44px] hover:bg-surface-raised rounded" aria-label="Close"><X className="w-4 h-4" /></button>
      </div>

      {notes.length > 0 && (
        <p role="note" className="flex items-start gap-2 px-4 sm:px-6 py-2.5 text-sm bg-info-light text-info-strong border-b border-border">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />{notes.join(' ')}
        </p>
      )}

      <div className="min-h-0 overflow-y-auto bg-surface-raised">
        {failed ? (
          <div role="alert" className="p-10 text-center">
            <p className="font-semibold text-text-base">Couldn’t load your site’s header</p>
            <p className="mt-1 text-sm text-muted">Your changes are still in the settings.</p>
            <button type="button" onClick={() => setFailed(false)} className="mt-4 btn-secondary">Try again</button>
          </div>
        ) : !site ? (
          <p role="status" className="p-10 text-center text-sm text-muted">Loading your site’s header…</p>
        ) : (
          <CanvasFrame
            key={device}
            title="Menu preview"
            onDocument={setDoc}
            viewportHeight="min(62vh, 640px)"
            {...(device === 'phone' ? { width: 'min(375px, 100%)' } : { layoutWidth: 1280, minScale: 0.25 })}
          >
            <div
              className="public-site min-h-screen bg-surface text-text-base"
              style={siteThemeStyle(siteTokens)}
              onClickCapture={(event) => {
                if (!event.target.closest?.('a')) return;
                event.preventDefault();
                event.stopPropagation();
              }}
            >
              <style>{NO_FADE}</style>
              <SiteHeader pageData={{ ...site, nav: menu.nav, navSettings: settings || site.navSettings }} currentPath="/" />
            </div>
          </CanvasFrame>
        )}
      </div>

      <div className="flex flex-wrap justify-end gap-3 px-4 sm:px-6 py-4 border-t border-border">
        <button type="button" onClick={onClose} className="btn-secondary" data-autofocus>Back to settings</button>
        <button type="button" onClick={onSave} className="btn-primary"><Check className="w-4 h-4" />{saveLabel}</button>
      </div>
    </AccessibleModal>
  );
}
