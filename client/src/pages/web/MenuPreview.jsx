/**
 * The site's own header, large, with the menu as it will be once an `item` or the
 * menu settings are saved, and a menu open. Nothing here is sent to the server.
 * `site` is what useSite() returns.
 */
import { useMemo, useState } from 'react';
import { AlertCircle, Check, X } from 'lucide-react';
import { AccessibleModal } from '../../components/Dialog';
import MenuFrame from './MenuFrame.jsx';
import { nameOf } from './pageQuestions';
import { menuWithItem, menuWithSettings } from './unsavedMenu';

/** What a visitor doesn't see of a menu shown with menuWithItem(), in sentences. */
export function hiddenNotes(menu, item) {
  return [
    menu.note && `Visitors won’t see this item: ${menu.note[0].toLowerCase()}${menu.note.slice(1)}`,
    menu.leftOut > 0 && `${menu.leftOut} item${menu.leftOut === 1 ? '' : 's'} under “${nameOf(item)}” ${menu.leftOut === 1 ? 'isn’t' : 'aren’t'} shown: drafts stay out of the menu.`,
  ].filter(Boolean);
}

export default function MenuPreview({ pages, site, item, settings, saveLabel, onClose, onSave }) {
  const [device, setDevice] = useState(() => (item && window.innerWidth < 768 ? 'phone' : 'computer'));
  const { data } = site; // the live header, theme and menu settings
  const menu = useMemo(() => (item ? menuWithItem(pages, item, data?.navSettings) : menuWithSettings(pages, settings)), [pages, item, settings, data]);
  const hover = settings?.openOn === 'hover';
  const notes = settings ? [menu.note].filter(Boolean) : hiddenNotes(menu, item);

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
        {site.failed ? (
          <div role="alert" className="p-10 text-center">
            <p className="font-semibold text-text-base">Couldn’t load your site’s header</p>
            <p className="mt-1 text-sm text-muted">Your changes are still in the settings.</p>
            <button type="button" onClick={site.retry} className="mt-4 btn-secondary">Try again</button>
          </div>
        ) : !data ? (
          <p role="status" className="p-10 text-center text-sm text-muted">Loading your site’s header…</p>
        ) : (
          <MenuFrame
            key={device}
            site={data}
            nav={menu.nav}
            openId={menu.openId}
            tabId={menu.tabId}
            currentPath={menu.path}
            navSettings={settings}
            hover={hover}
            onEscape={onClose}
            title="Menu preview"
            viewportHeight="min(62vh, 640px)"
            {...(device === 'phone' ? { width: 'min(375px, 100%)' } : { layoutWidth: 1280, minScale: 0.25 })}
          />
        )}
      </div>

      <div className="flex flex-wrap justify-end gap-3 px-4 sm:px-6 py-4 border-t border-border">
        <button type="button" onClick={onClose} className="btn-secondary" data-autofocus>Back to settings</button>
        <button type="button" onClick={onSave} className="btn-primary"><Check className="w-4 h-4" />{saveLabel}</button>
      </div>
    </AccessibleModal>
  );
}
