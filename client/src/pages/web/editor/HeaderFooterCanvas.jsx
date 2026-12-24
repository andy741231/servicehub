/**
 * HeaderFooterCanvas — the header and the footer of the site on the canvas, with
 * the start of the home page between them, so you see them as they are used.
 *
 * The header is drawn by the site's own code (SiteHeader). Its parts are like
 * blocks that stay where they are: point at the logo, the menu or a button and it
 * says what it is; click it for what can be chosen about it, in a window beside
 * it (HeaderFooterPopover). Its words, and the picture of the logo, are changed
 * right there. Below the bar, where they hide nothing of it: "Edit background"
 * and "Add button" (ChromeBlocks).
 *
 * The footer is a section like those of a page (FluidSection): `children`.
 */
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import SiteBlock from '../../../site/SiteBlock';
import SiteSections from '../../../site/SiteSections';
import { ChromeDataContext } from '../../../site/ChromeBlocks';
import { SiteHeader } from '../../../site/SiteChrome';
import { chromeOf, navOf } from '../chromeSections';
import { BackgroundTrigger } from './fluid/CornerChip';
import { CARD, barColor } from './fluid/pageControls';
import { SiteEditProvider } from './siteEditBridge';
import SiteFrame from './SiteFrame';

const EditingContext = createContext(null);
/** The header's one block, to be edited in place. (A draft from an earlier editor can have more: those only show.) */
function HeaderBlock({ block }) {
  const { onContent, onPicture } = useContext(EditingContext);
  if (block.type !== 'nav') return <SiteBlock block={block} />;
  return (
    <SiteEditProvider content={block.content} onUpdateContent={onContent} onEditingEnd={(picture) => { if (picture === true) onPicture(); }} selected={false}>
      <div data-block-id={block.id} className="contents"><SiteBlock block={block} /></div>
    </SiteEditProvider>
  );
}

// ── Its parts: { kind: 'logo' | 'menu' | 'button', index }: which button, or which link of the menu ──
const NAMES = { logo: 'Logo', menu: 'Menu', button: 'Button' };
const showing = (els) => [...els].find((el) => el.offsetWidth);
/** The bar is in the page twice, for computers and for phones. */
const barOf = (root) => showing(root.querySelectorAll('.hf-nav'));
const menuOf = (bar) => bar.querySelector('[data-mobile-menu]') || showing(bar.querySelectorAll(':scope > div > nav'));

/** The part `el` belongs to; null: none; 'own': it is a thing of the editor, which does what it does. */
function partAt(el) {
  if (el.closest('[role="dialog"]')) return 'own';
  const button = el.closest('.hf-cta');
  if (button) return { kind: 'button', index: Number(button.dataset.cta ?? button.querySelector('[data-field]').dataset.field.split('.')[1]) };
  if (el.closest('.public-brand')) return { kind: 'logo', index: 0 };
  const menu = el.closest('nav, [data-mobile-menu]');
  if (menu) return { kind: 'menu', index: [...menu.children].findIndex((link) => link.contains(el)) };
  return el.closest('.site-editor-chrome') ? 'own' : null;
}

/** What is framed when a part is meant. */
function partElement(root, { kind, index }) {
  const bar = root && barOf(root);
  if (!bar) return null;
  if (kind === 'logo') return bar.querySelector('.public-brand');
  if (kind === 'menu') return menuOf(bar);
  return showing([bar.querySelector(`[data-field="ctas.${index}.text"]`)?.closest('a'), bar.querySelector(`[data-cta="${index}"]`)].filter(Boolean));
}

/**
 * … and what its window goes to: { el, beside }. With a dropdown open, or the
 * menu on phones, that is beside it: its colors are what you are choosing.
 */
export function windowPlace(doc, part) {
  const root = doc?.querySelector('[data-part="header"]');
  const el = partElement(root, part);
  if (!el || part.kind !== 'menu') return el && { el };
  if (el.matches('[data-mobile-menu]')) return { el, beside: true };
  const link = el.children[part.index];
  const panel = link?.querySelector('[data-menu-open] .hf-dd-panel');
  return panel ? { el: panel, beside: true } : { el: link || el };
}

const LINE = 4; // from a part to its frame, which stays on the page
/** The frame around a part, like that of a block: faint, with its name, while it is pointed at; solid while its window is open. */
function PartFrame({ root, part, open = false }) {
  const { kind, index } = part;
  const [box, setBox] = useState(null);
  useLayoutEffect(() => {
    const view = root.ownerDocument.defaultView;
    const measure = () => {
      const at = partElement(root, { kind, index })?.getBoundingClientRect();
      const from = root.getBoundingClientRect();
      const left = at && Math.max(0, at.left - from.left - LINE);
      const next = at ? { left, top: at.top - from.top - LINE, width: Math.min(from.width, at.right - from.left + LINE) - left, height: at.height + 2 * LINE } : null;
      setBox((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
    };
    measure();
    const sizes = new view.ResizeObserver(measure);
    sizes.observe(root);
    const changes = new view.MutationObserver(measure); // you type in it, open the menu on phones, …
    changes.observe(root, { subtree: true, childList: true, characterData: true, attributes: true });
    return () => { sizes.disconnect(); changes.disconnect(); };
  }, [root, kind, index]);
  if (!box) return null;
  return (
    <span className="site-editor-chrome pointer-events-none absolute z-[2] rounded-[2px]" data-part-frame={kind} aria-hidden="true" style={{ ...box, border: open ? '2px solid hsl(var(--editor-block))' : '1px solid hsl(var(--editor-block) / 0.45)' }}>
      {!open && (
        <span
          className={`site-editor-ui absolute left-[-1px] inline-flex h-[18px] items-center rounded-[3px] px-1.5 text-[10px] font-bold uppercase tracking-[0.06em] text-white ${box.top >= 20 ? 'bottom-full' : 'top-full'}`}
          style={{ background: 'hsl(var(--editor-block))', transformOrigin: box.top >= 20 ? 'bottom left' : 'top left' }}
        >
          {NAMES[kind]}
        </span>
      )}
    </span>
  );
}

const sameFrame = (a, b) => a?.kind === b?.kind && (a?.kind !== 'button' || a.index === b.index);

function EditableHeader({ header, site, open, onOpen, onRest, onContent, colorsOpen, onColors, compact }) {
  const [root, setRoot] = useState(null);
  const [pointedAt, setPointedAt] = useState(null);
  const buttons = navOf(header).content.ctas || [];
  const count = buttons.length;
  // A new button: on to where it leads and what it looks like. One that is gone (Undo) takes its window along.
  const adding = useRef(false);
  useEffect(() => {
    if (adding.current) { adding.current = false; onOpen({ kind: 'button', index: count - 1 }); } else if (open?.kind === 'button' && open.index >= count) onRest();
  }, [count]); // eslint-disable-line react-hooks/exhaustive-deps
  const parts = [
    { kind: 'logo', index: 0, name: 'Logo' },
    ...(site.nav?.length ? [{ kind: 'menu', index: -1, name: 'Menu' }] : []),
    ...buttons.map((_, index) => ({ kind: 'button', index, name: count > 1 ? `Button ${index + 1}` : 'Button' })),
  ];
  return (
    <div
      className="relative z-20"
      data-part="header"
      data-keeps-popover=""
      onMouseOver={(e) => {
        const at = partAt(e.target);
        setPointedAt((now) => (at === 'own' ? null : sameFrame(now, at) ? now : at));
      }}
      onMouseLeave={() => setPointedAt(null)}
      onDragStart={(e) => e.preventDefault()}
      onClick={(e) => {
        const at = partAt(e.target);
        if (at === 'own') { adding.current = !!e.target.closest('[aria-label="Add header button"]'); return; }
        if (e.target.closest('a')) e.preventDefault(); // it stays a picture of a link
        if (at) onOpen(at, { typing: !!e.target.closest('[contenteditable]') }); else onRest();
      }}
    >
      {/* Under the dropdowns, which open over it. */}
      <div className="site-editor-chrome site-editor-ui absolute left-3 top-full mt-2" style={{ transformOrigin: 'top left', ...barColor('section') }}>
        <div className={CARD}><BackgroundTrigger open={colorsOpen} onOpen={onColors} compact={compact} colorsOnly /></div>
      </div>
      <div ref={setRoot} className="relative z-[1]">
        <EditingContext.Provider value={{ onContent, onPicture: () => onOpen({ kind: 'logo', index: 0 }) }}>
          <SiteHeader pageData={{ ...site, ...chromeOf([header]) }} currentPath="/" sticky={false} Block={HeaderBlock} />
        </EditingContext.Provider>
      </div>
      {root && pointedAt && !sameFrame(pointedAt, open) && <PartFrame root={root} part={pointedAt} />}
      {root && open && <PartFrame root={root} part={open} open />}
      {/* The same windows for the keyboard, which can't point at a part. */}
      <div className="site-editor-chrome absolute left-3 top-full z-[2] mt-14">
        {parts.map(({ name, ...part }) => (
          <button
            key={name}
            type="button"
            className="sr-only focus:not-sr-only focus:!rounded-full focus:!bg-white focus:!px-4 focus:!py-2 focus:text-xs focus:font-semibold focus:text-text-base focus:shadow-md focus:outline-none focus:ring-2 focus:ring-[hsl(var(--editor-block))]"
            onClick={(e) => { e.stopPropagation(); onOpen(part, { by: e.currentTarget }); }}
          >
            {name} settings
          </button>
        ))}
      </div>
    </div>
  );
}

/** The start of the home page. Nothing in it moves by itself. */
function HomeStart({ sections }) {
  const still = sections.slice(0, 2).map((section) => ({
    ...section,
    blocks: (section.blocks || []).map((block) => (block.content?.autoplay ? { ...block, content: { ...block.content, autoplay: false } } : block)),
  }));
  return still.length ? <SiteSections pageData={{ sections: still }} /> : <p className="py-24 text-center text-muted">The page</p>;
}

/**
 *   header, footer  the two sections (chromeSections.js, partsOf)
 *   site            the page they are kept with: its menu, title and look
 *   home            what the home page shows; homeLink: where it is edited
 *   open            the part of the header whose window is open
 *   onOpen          (part, { typing, by }): open that of another; onRest: a press beside all of them
 *   onContent       changes the content of the header's block
 *   minHeight       as high as the window, so the footer is at its lower end
 */
export default function HeaderFooterCanvas({ header, footer, site, home, homeLink, minHeight, children, ...editing }) {
  const { styles } = footer.chrome;
  const nav = site.nav?.length ? site.nav : header.chrome.navigation || [];
  return (
    <div className="flex flex-col" style={{ minHeight }}>
      <EditableHeader header={header} site={site} {...editing} />
      <SiteFrame to={homeLink} name="the home page" note="Shown here as an example" className="site-editor-home">
        <HomeStart sections={home} />
      </SiteFrame>
      <footer className="public-footer relative border-t" style={{ backgroundColor: styles?.backgroundColor, color: styles?.textColor }}>
        <ChromeDataContext.Provider value={{ nav, title: site.title, currentPath: '/', navSettings: site.navSettings }}>
          {children}
        </ChromeDataContext.Provider>
      </footer>
    </div>
  );
}
