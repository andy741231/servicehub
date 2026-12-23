/**
 * The site's own header with a menu that isn't saved yet, in a frame of its own
 * so it looks as it does on that screen. Read-only: links don't open.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../../utils/api';
import { SiteHeader } from '../../site/SiteChrome';
import { resolveSiteTokens, siteThemeStyle, useSiteFonts } from '../../site/siteTheme';
import CanvasFrame from './editor/CanvasFrame.jsx';

/** The live header, colours and menu settings: { data, failed, retry }. */
export function useSite() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    // What visitors get; the draft while the home page isn't published.
    return api.get('/web/page/home').catch(() => api.get('/web/admin/home'))
      .then(({ data: home }) => setData(home))
      .catch(() => setFailed(true));
  }, []);
  useEffect(() => { load(); }, [load]);
  return { data, failed, retry: load };
}

// The header can hold a copy of the menu for each screen size: the one showing counts.
const showing = (doc, selector) => [...doc.querySelectorAll(selector)].filter((el) => el.getClientRects().length > 0);
// Blocks fade in as visitors scroll, and the header blurs what goes by behind
// it. Nothing scrolls here, and a blur would show through a frame's round corners.
const STILL = `.public-site .public-reveal { opacity: 1; transform: none; transition: none; }
.public-site [class*="backdrop-blur"] { backdrop-filter: none; }`;

/**
 * Opens a menu the way a visitor would: in the bar, or behind the menu button.
 * With `hover` it closes again when the pointer leaves it; otherwise it stays.
 */
function openMenu(doc, id, index, tabId, hover) {
  const [button] = showing(doc, '[data-menu-toggle]');
  if (!button) {
    const trigger = showing(doc, '[data-menu-trigger]').find((el) => el.getAttribute('aria-controls').endsWith(`-panel-${id}`));
    if (trigger?.getAttribute('aria-expanded') === 'false') {
      if (hover) trigger.dispatchEvent(new doc.defaultView.MouseEvent('mouseover', { bubbles: true }));
      else trigger.click();
    }
    if (tabId) setTimeout(() => showing(doc, '[role="tab"]').find((el) => el.id.endsWith(`-tab-${tabId}`))?.click());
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

/**
 * `openId` is the menu to open, and `tabId` the tab in it, if it has tabs.
 * `currentPath` is the page the menu shows as the current one. The other props
 * are CanvasFrame's.
 */
export default function MenuFrame({ site, nav, openId, tabId, navSettings = site.navSettings, hover = false, currentPath = '/', onEscape, ...frame }) {
  const [doc, setDoc] = useState(null);
  const siteTokens = useMemo(() => resolveSiteTokens(site.siteStyle), [site]);
  useSiteFonts(siteTokens);

  const index = nav.findIndex((entry) => entry.id === openId);
  useEffect(() => {
    if (!doc) return undefined;
    // Whether the bar or the menu button shows depends on the site's styles.
    const giveUp = Date.now() + 2000;
    let timer;
    const tryOpen = () => {
      const styled = [...doc.querySelectorAll('link[rel="stylesheet"]')].every((link) => link.sheet);
      if (styled || Date.now() > giveUp) openMenu(doc, openId, index, tabId, hover);
      else timer = setTimeout(tryOpen, 50);
    };
    timer = setTimeout(tryOpen, 50);
    // Escape works from inside the frame too. It closes an open menu first,
    // when that's where the focus is.
    const onKeyDown = (event) => {
      const inOpenMenu = event.target.closest?.('.hf-nav') && doc.querySelector('.hf-nav [aria-expanded="true"]');
      if (event.key === 'Escape' && !inOpenMenu) onEscape?.();
    };
    doc.addEventListener('keydown', onKeyDown, true);
    return () => { clearTimeout(timer); doc.removeEventListener('keydown', onKeyDown, true); };
  }, [doc, openId, index, tabId, hover]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <CanvasFrame {...frame} onDocument={setDoc}>
      <div
        className="public-site min-h-screen bg-surface text-text-base"
        style={siteThemeStyle(siteTokens)}
        onClickCapture={(event) => {
          if (!event.target.closest?.('a')) return;
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        <style>{STILL}</style>
        <SiteHeader pageData={{ ...site, nav, navSettings }} currentPath={currentPath} />
      </div>
    </CanvasFrame>
  );
}
