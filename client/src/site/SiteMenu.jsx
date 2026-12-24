/**
 * Stored-menu renderer used by NavBlock on the public site and in every
 * editor canvas. Legacy page-derived entries (no display field) intentionally
 * keep the established link/dropdown classes; richer entries add mega panels,
 * tabbed panels, icons, badges and keyboard operation without a second markup
 * path.
 */
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { menuIcon } from './menuIcons';
import {
  columnHasContent, containsActive, displayOf, hasPanel, panelColumns, plainColumns, plainMenu,
  promoHasContent, tabHasContent, tabHasLinks,
} from './menuShape';

const OPEN_DELAY = 150; // so a pointer crossing the bar doesn't flash every menu
const CLOSE_DELAY = 150;
const keyOf = (item, index) => item.id || `menu-${index}`;
/** Links and buttons a keyboard can reach inside `root`, in order. */
const focusStops = (root) => [...(root?.querySelectorAll('a[href], button') || [])].filter((el) => el.tabIndex >= 0 && !el.closest('[hidden]'));
const focusFirst = (panel) => focusStops(panel)[0]?.focus();

function MenuIcon({ name, className = 'hf-menu-icon' }) {
  const Icon = menuIcon(name);
  if (!Icon) return null;
  return <Icon className={className} aria-hidden="true" />;
}

function Badge({ badge }) {
  if (!badge?.text) return null;
  return <span className={`hf-badge hf-badge-${badge.tone || 'neutral'}`}>{badge.text}</span>;
}

const NewTabNote = ({ item }) => (item?.newTab ? <span className="sr-only"> (opens in a new tab)</span> : null);

function MenuAnchor({ item, active, className, edit, onClick, children, sub = false, marker = {} }) {
  const content = children || (
    <>
      <MenuIcon name={item.icon} />
      <span className="min-w-0">
        {item.label}
        {item.description && <small className="hf-dd-desc">{item.description}</small>}
      </span>
      <Badge badge={item.badge} />
      <NewTabNote item={item} />
    </>
  );
  const props = {
    className,
    target: item.newTab ? '_blank' : undefined,
    rel: item.newTab ? 'noreferrer' : undefined,
    onClick: (event) => {
      if (edit) event.preventDefault();
      onClick?.(event);
    },
  };
  if (!item.href) {
    return <span className={`${className} ${sub ? 'hf-dd-sub' : ''}`} {...marker}>{content}</span>;
  }
  return <a href={item.href} {...props} {...marker} aria-current={active ? 'page' : undefined}>{content}</a>;
}

function PromoCard({ promo, edit, onNavigate, marker = {}, selectedClass = '' }) {
  if (!promo) return null;
  const body = (
    <>
      {promo.imageUrl && <img src={promo.imageUrl} alt="" className="hf-mega-promo-image" loading="lazy" />}
      <span className="hf-mega-promo-body">
        {promo.eyebrow && <span className="hf-mega-eyebrow">{promo.eyebrow}</span>}
        {promo.title && <span className="hf-mega-promo-title">{promo.title}</span>}
        {promo.text && <span className="hf-mega-promo-text">{promo.text}</span>}
        {promo.buttonText && <span className="hf-mega-promo-button">{promo.buttonText}</span>}
      </span>
    </>
  );
  if (!promo.href) return <div className={`hf-mega-promo${selectedClass}`} {...marker}>{body}</div>;
  return (
    <a
      href={promo.href}
      target={promo.newTab ? '_blank' : undefined}
      rel={promo.newTab ? 'noreferrer' : undefined}
      className={`hf-mega-promo${selectedClass}`}
      onClick={(event) => {
        if (edit) event.preventDefault();
        onNavigate?.(event);
      }}
      {...marker}
    >
      {body}
    </a>
  );
}

function ColumnHeading({ heading, active, marker = {}, selectedClass = '' }) {
  if (!heading) return null;
  const inner = (
    <>
      <MenuIcon name={heading.icon} />
      <span>{heading.label}</span>
      <Badge badge={heading.badge} />
      <NewTabNote item={heading} />
    </>
  );
  const cls = `hf-mega-heading${active ? ' hf-active' : ''}${selectedClass}`;
  return (
    <>
      {heading.href
        ? <a href={heading.href} className={cls} aria-current={active ? 'page' : undefined} target={heading.newTab ? '_blank' : undefined} rel={heading.newTab ? 'noreferrer' : undefined} {...marker}>{inner}</a>
        : <div className={cls} {...marker}>{inner}</div>}
      {heading.description && <p className="hf-mega-description">{heading.description}</p>}
    </>
  );
}

function ParentPanelLink({ item, isActive, edit, className }) {
  // Stored-menu triggers are buttons, so a linked parent needs an explicit
  // in-panel landing link. Legacy entries have no display field and keep their
  // original markup exactly.
  if (!item.display || !item.href) return null;
  return (
    <MenuAnchor
      item={{ ...item, label: `View ${item.label}`, badge: undefined }}
      active={isActive(item.href)}
      className={className}
      edit={edit}
    />
  );
}

function MegaLink({ link, isActive, edit, onNavigate }) {
  const active = isActive(link.href);
  return (
    <a
      href={link.href || '#'}
      target={link.newTab ? '_blank' : undefined}
      rel={link.newTab ? 'noreferrer' : undefined}
      aria-current={active ? 'page' : undefined}
      className={`hf-dd-link hf-mega-link ${active ? 'hf-active' : ''}`}
      onClick={(event) => {
        if (edit || !link.href) event.preventDefault();
        onNavigate?.(event);
      }}
    >
      <MenuIcon name={link.icon} />
      <span className="hf-mega-link-copy">
        <span>{link.label}<NewTabNote item={link} /></span>
        {link.description && <small>{link.description}</small>}
      </span>
      <Badge badge={link.badge} />
    </a>
  );
}

/** Sub-items without links of their own: one list, reading down each column. */
function PlainLinks({ plain, perRow, isActive, edit, onNavigate }) {
  const { items, promo } = plain;
  const cols = plainColumns(items.length);
  return (
    <div className="hf-mega-grid" style={{ gridTemplateColumns: `repeat(${perRow}, minmax(0, 1fr))` }}>
      <div className="hf-mega-plain" style={{ gridColumn: `span ${cols}`, gridTemplateRows: `repeat(${Math.ceil(items.length / cols)}, auto)` }}>
        {items.map((link) => <MegaLink key={link.id} link={link} isActive={isActive} edit={edit} onNavigate={onNavigate} />)}
      </div>
      {promo && <PromoCard promo={promo} edit={edit} onNavigate={onNavigate} />}
    </div>
  );
}

function MegaColumns({ columns: allColumns, perRow, isActive, edit, onNavigate }) {
  const columns = (allColumns || []).filter(columnHasContent);
  return (
    <div className="hf-mega-grid" style={{ gridTemplateColumns: `repeat(${perRow}, minmax(0, 1fr))` }}>
      {columns.map((column) => (
        <div key={column.id} className={`hf-mega-column`} style={{ gridColumn: `span ${column.span === 2 ? 2 : 1} / span ${column.span === 2 ? 2 : 1}` }}>
          {column.type === 'promo' ? (
            <PromoCard promo={column.promo} edit={edit} onNavigate={onNavigate} />
          ) : (
            <>
              <ColumnHeading heading={column.heading} active={isActive(column.heading?.href)} />
              <div className="hf-mega-links">
                {(column.links || []).map((link) => <MegaLink key={link.id} link={link} isActive={isActive} edit={edit} onNavigate={onNavigate} />)}
              </div>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

function TabsPanel({ item, uid, perRow, showViewAll, isActive, edit, onNavigate }) {
  const tabs = useMemo(() => (item.tabs || []).filter(tabHasContent), [item.tabs]);
  const [activeId, setActiveId] = useState(tabs[0]?.id);
  useEffect(() => {
    if (!tabs.some((tab) => tab.id === activeId)) setActiveId(tabs[0]?.id);
  }, [tabs, activeId]);
  const active = tabs.find((tab) => tab.id === activeId) || tabs[0];
  if (!active) return null;

  const railKeyDown = (event, index) => {
    let next = null;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    if (next === null) return;
    event.preventDefault();
    const tab = tabs[next];
    setActiveId(tab.id);
    event.currentTarget.closest('.hf-mega-tabs')?.querySelectorAll('[role="tab"]')?.[next]?.focus();
  };

  return (
    <div className="hf-mega-tabs">
      <div className="hf-mega-tab-rail" role="tablist" aria-orientation="vertical">
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={tab.id === active.id}
            id={`${uid}-tab-${tab.id}`}
            aria-controls={tab.id === active.id ? `${uid}-tabpanel-${tab.id}` : undefined}
            tabIndex={tab.id === active.id ? 0 : -1}
            className={`hf-mega-tab ${tab.id === active.id ? 'hf-active' : ''}`}
            onMouseEnter={() => setActiveId(tab.id)}
            onFocus={() => setActiveId(tab.id)}
            onClick={() => setActiveId(tab.id)}
            onKeyDown={(event) => railKeyDown(event, index)}
          >
            <MenuIcon name={tab.icon} />
            <span>{tab.label}</span>
            <Badge badge={tab.badge} />
            <ChevronRight className="ml-auto h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden="true" />
          </button>
        ))}
      </div>
      <div className="hf-mega-tab-panel" role="tabpanel" id={`${uid}-tabpanel-${active.id}`} aria-labelledby={`${uid}-tab-${active.id}`}>
        {/* A tab with no links keeps this one: it is all the tab has. */}
        {active.href && (showViewAll || !tabHasLinks(active)) && (
          <MenuAnchor
            item={{ label: `View ${active.label}`, href: active.href, newTab: active.newTab }}
            active={isActive(active.href)}
            className="hf-mega-tab-overview"
            edit={edit}
            onClick={onNavigate}
          />
        )}
        {active.description && <p className="hf-mega-tab-description">{active.description}</p>}
        <MegaColumns columns={active.columns} perRow={perRow} isActive={isActive} edit={edit} onNavigate={onNavigate} />
      </div>
    </div>
  );
}

function NestedFlyoutLink({ child, isActive, edit }) {
  const [open, setOpen] = useState(false);
  const [flip, setFlip] = useState(false);
  const rowRef = useRef(null);
  const timerRef = useRef(null);
  const hasChildren = (child.children || []).length > 0;

  const measureFlip = () => {
    const view = rowRef.current?.ownerDocument?.defaultView;
    view?.requestAnimationFrame?.(() => {
      const row = rowRef.current;
      const panel = row?.querySelector('[data-nested-panel]');
      if (!row || !panel) return;
      const rowRect = row.getBoundingClientRect();
      setFlip(rowRect.right + panel.offsetWidth > (view.innerWidth || 1024) - 8);
    });
  };
  const openPanel = () => {
    clearTimeout(timerRef.current);
    setOpen(true);
    measureFlip();
  };
  const closePanel = () => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setOpen(false), 120);
  };
  useEffect(() => () => clearTimeout(timerRef.current), []);

  return (
    <div
      ref={rowRef}
      className="hf-dd-nested relative"
      onMouseEnter={openPanel}
      onMouseLeave={closePanel}
    >
      <div className="hf-dd-nested-row">
        <MenuAnchor
          item={child}
          active={isActive(child.href)}
          className={`hf-dd-link flex items-center gap-2 px-4 py-2.5 text-sm transition-colors ${isActive(child.href) ? 'hf-active' : ''}`}
          edit={edit}
        />
        {hasChildren && (
          <button
            type="button"
            className="hf-dd-nested-toggle"
            aria-expanded={open}
            aria-label={`Open ${child.label} submenu`}
            onClick={() => (open ? setOpen(false) : openPanel())}
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
      {hasChildren && (
        <div
          data-nested-panel=""
          data-menu-open={open ? '' : undefined}
          className={`hf-dd-nested-panel absolute top-0 pt-0 ${flip ? 'right-full' : 'left-full'}`}
          hidden={!open}
        >
          <div className="hf-dd-panel rounded-xl shadow-xl border border-border-soft py-1.5 w-max min-w-[180px] max-w-[320px] overflow-hidden">
            {child.children.map((grandchild, grandchildIndex) => (
              <MenuAnchor
                key={grandchild.id || grandchildIndex}
                item={grandchild}
                active={isActive(grandchild.href)}
                className={`hf-dd-link flex items-center gap-2 px-4 py-2.5 text-sm transition-colors ${isActive(grandchild.href) ? 'hf-active' : ''}`}
                edit={edit}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function FlyoutPanel({ item, open, isActive, edit, navSettings }) {
  const hasNested = (item.children || []).some((child) => (child.children || []).length > 0);
  // Side menus hang outside the list, so a list that has them can't scroll.
  const overflow = hasNested ? 'overflow-visible' : `overflow-hidden ${edit ? '' : 'hf-panel-scroll'}`;
  return (
    <div
      data-menu-panel=""
      data-menu-display="flyout"
      data-menu-open={open ? '' : undefined}
      className="absolute left-0 top-full pt-1 z-40"
      hidden={!open}
    >
      <div className={`hf-dd-panel rounded-xl shadow-xl border border-border-soft py-1.5 w-max min-w-[180px] max-w-[320px] ${overflow}`}>
        {navSettings?.showViewAll !== false && <ParentPanelLink
          item={item}
          isActive={isActive}
          edit={edit}
          className={`hf-dd-link flex items-center gap-2 px-4 py-2.5 text-sm transition-colors ${isActive(item.href) ? 'hf-active' : ''}`}
        />}
        {(item.children || []).map((child, childIndex) => (
          <NestedFlyoutLink key={child.id || childIndex} child={child} isActive={isActive} edit={edit} />
        ))}
      </div>
    </div>
  );
}

function RichPanel({ item, uid, open, isActive, edit, navSettings }) {
  const display = displayOf(item);
  const plain = plainMenu(item);
  const width = (item.mega?.width || navSettings?.panelWidth) === 'full' ? 'full' : 'container';
  const showViewAll = navSettings?.showViewAll !== false;
  const isTabs = display === 'tabs' && !plain;
  const cols = panelColumns(item);
  // Full width doesn't shrink to fit, so few columns keep a readable size.
  const perRow = width === 'full' ? Math.max(4, cols) : cols;
  return (
    <div
      data-menu-panel=""
      data-menu-display={display}
      data-menu-open={open ? '' : undefined}
      className="hf-mega-wrap absolute left-0 right-0 top-full pt-1 z-40"
      hidden={!open}
    >
      <div className="hf-menu-bridge" aria-hidden="true" />
      <div
        className={`hf-dd-panel hf-mega-panel hf-mega-${width} rounded-xl shadow-xl border border-border-soft overflow-hidden ${edit ? '' : 'hf-panel-scroll'}`}
        style={{ '--hf-panel-cols': cols, '--hf-panel-rail': isTabs ? '210px' : undefined }}
      >
        {showViewAll && <ParentPanelLink item={item} isActive={isActive} edit={edit} className="hf-mega-parent-link" />}
        {isTabs && <TabsPanel item={item} uid={uid} perRow={perRow} showViewAll={showViewAll} isActive={isActive} edit={edit} />}
        {!isTabs && (
          <div className="hf-mega-inner">
            {plain
              ? <PlainLinks plain={plain} perRow={perRow} isActive={isActive} edit={edit} />
              : <MegaColumns columns={item.mega?.columns} perRow={perRow} isActive={isActive} edit={edit} />}
          </div>
        )}
      </div>
    </div>
  );
}

export function DesktopMenu({ nav = [], isActive, edit = false, navSettings, fit = 'full' }) {
  const uid = useId();
  // `pinned` distinguishes an explicit click/keyboard-opened panel from a
  // transient hover panel. That makes the first click on an already-hover-open
  // trigger pin it, while a second click closes it.
  const [openState, setOpenState] = useState(null);
  const openId = openState?.id || null;
  const navRef = useRef(null);
  const triggerRefs = useRef(new Map());
  const hoverTimer = useRef(null); // the pending hover-open or hover-close
  const hovered = useRef(null);
  const suppressHover = useRef(null);
  const pressInside = useRef(false);
  const focusOnOpen = useRef(false);

  const panelOf = (id) => triggerRefs.current.get(id)?.closest('[data-menu-item]')?.querySelector('[data-menu-panel]');
  const clearClose = () => clearTimeout(hoverTimer.current);
  const closeMenu = (id, focus = false) => {
    clearClose();
    // Closed under the pointer: stay closed until the pointer leaves.
    suppressHover.current = hovered.current === id ? id : null;
    setOpenState(null);
    if (focus) triggerRefs.current.get(id)?.focus();
  };
  const scheduleClose = () => {
    clearClose();
    hoverTimer.current = setTimeout(() => {
      const activeElement = navRef.current?.ownerDocument?.activeElement;
      setOpenState((current) => {
        if (!current || current.pinned) return current;
        // Keyboard users may tab into a transient panel just as the pointer
        // leaves; focus inside that panel takes precedence over hover intent.
        return panelOf(current.id)?.contains(activeElement) ? current : null;
      });
    }, CLOSE_DELAY);
  };
  const openTransient = (id) => {
    if (navSettings?.openOn === 'click') return;
    clearClose();
    if (suppressHover.current === id) return;
    hoverTimer.current = setTimeout(() => {
      setOpenState((current) => (current?.id === id ? current : { id, pinned: false }));
    }, OPEN_DELAY);
  };
  const openPinned = (id) => {
    clearClose();
    suppressHover.current = null;
    setOpenState({ id, pinned: true });
  };
  const togglePinned = (id) => {
    if (openState?.id === id && openState.pinned) closeMenu(id);
    else openPinned(id);
  };

  useEffect(() => {
    const navEl = navRef.current;
    const doc = navEl?.ownerDocument;
    if (!doc) return undefined;
    const onPointerDown = (event) => {
      pressInside.current = navEl.contains(event.target);
      if (!pressInside.current) {
        suppressHover.current = null;
        setOpenState(null);
      }
    };
    const onPointerEnd = () => { pressInside.current = false; };
    doc.addEventListener('pointerdown', onPointerDown);
    doc.addEventListener('pointerup', onPointerEnd);
    doc.addEventListener('pointercancel', onPointerEnd);
    return () => {
      doc.removeEventListener('pointerdown', onPointerDown);
      doc.removeEventListener('pointerup', onPointerEnd);
      doc.removeEventListener('pointercancel', onPointerEnd);
    };
  }, []);
  // Escape also closes a panel that is only hovered (focus is elsewhere).
  useEffect(() => {
    const doc = navRef.current?.ownerDocument;
    if (!openId || !doc) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !event.defaultPrevented) closeMenu(openId);
    };
    doc.addEventListener('keydown', onKeyDown);
    return () => doc.removeEventListener('keydown', onKeyDown);
  }, [openId]);
  // Measured from the open panel, because the header's height is the admin's
  // choice: how far down the panel starts (it scrolls when taller than the
  // rest of the window) and the strip between the menu bar and a mega panel,
  // which keeps the panel open while the pointer crosses it.
  useLayoutEffect(() => {
    const wrapper = openId ? panelOf(openId) : null;
    const panel = wrapper?.querySelector('.hf-dd-panel');
    if (!panel) return undefined;
    const measure = () => {
      const bar = navRef.current.getBoundingClientRect();
      const box = wrapper.getBoundingClientRect();
      const set = (name, px) => wrapper.style.setProperty(name, `${Math.round(px)}px`);
      set('--hf-panel-top', Math.max(0, panel.getBoundingClientRect().top));
      set('--hf-bridge-height', Math.max(0, box.top - bar.bottom));
      set('--hf-bridge-left', bar.left - box.left);
      set('--hf-bridge-width', bar.width);
      // A panel narrower than the widest one sits under its own menu item.
      set('--hf-trigger-left', triggerRefs.current.get(openId).getBoundingClientRect().left - box.left);
    };
    measure();
    if (focusOnOpen.current) focusFirst(wrapper);
    focusOnOpen.current = false;
    const view = panel.ownerDocument.defaultView;
    view.addEventListener('resize', measure);
    return () => view.removeEventListener('resize', measure);
  }, [openId]);
  useEffect(() => () => clearTimeout(hoverTimer.current), []);

  // Arrow keys: along the menu bar, and up and down inside an open panel
  // (tabs handle their own).
  const onArrowKeys = (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const panel = event.target.closest('[data-menu-panel]');
    const move = (stops, step) => {
      const at = stops.indexOf(event.target);
      if (at < 0) return;
      event.preventDefault();
      if (panel && at + step < 0) triggerRefs.current.get(openId)?.focus();
      else stops[(at + step + stops.length) % stops.length].focus();
    };
    if (panel) {
      if (event.key === 'ArrowDown') move(focusStops(panel), 1);
      if (event.key === 'ArrowUp') move(focusStops(panel), -1);
      return;
    }
    const bar = focusStops(navRef.current).filter((el) => !el.closest('[data-menu-panel]'));
    if (event.key === 'ArrowRight') move(bar, 1);
    if (event.key === 'ArrowLeft') move(bar, -1);
    if (event.key === 'Home') move(bar, -bar.indexOf(event.target));
    if (event.key === 'End') move(bar, bar.length - 1 - bar.indexOf(event.target));
  };

  return (
    <nav
      ref={navRef}
      data-compact={fit === 'compact' ? '' : undefined}
      className={`${fit === 'collapsed' ? 'hidden' : 'hidden lg:flex'} ${edit ? '' : 'shrink-0'} items-center gap-1`}
      aria-label="Site navigation"
      onFocus={(event) => {
        // Moving on to another menu item closes the open one.
        if (openId && !triggerRefs.current.get(openId)?.closest('[data-menu-item]')?.contains(event.target)) setOpenState(null);
      }}
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        // A press on a panel's blank space or scrollbar isn't leaving it. In the
        // editor, nor is choosing its colors: that is in a window beside it.
        if (!event.relatedTarget && (edit || pressInside.current)) return;
        clearClose();
        setOpenState(null);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && openId) {
          event.preventDefault();
          closeMenu(openId, true);
        }
        onArrowKeys(event);
      }}
    >
      {nav.map((item, index) => {
        const id = keyOf(item, index);
        const display = displayOf(item);
        const open = openId === id;
        const rich = display === 'mega' || display === 'tabs';
        const panel = hasPanel(item);
        const active = panel ? containsActive(item, isActive) : isActive(item.href);
        const linkClass = `public-nav-link flex items-center gap-1 px-3.5 py-2 text-sm font-medium transition-colors ${edit ? '' : 'whitespace-nowrap'} ${active ? 'hf-active' : ''}`;
        if (!panel) {
          return (
            <MenuAnchor
              key={id}
              item={item}
              active={active}
              className={linkClass}
              edit={edit}
            />
          );
        }
        return (
          <div
            key={id}
            className={`${rich ? '' : 'relative '}group`}
            data-menu-item=""
            data-menu-display={display}
            onMouseEnter={() => {
              hovered.current = id;
              openTransient(id);
            }}
            onMouseLeave={() => {
              hovered.current = null;
              if (suppressHover.current === id) suppressHover.current = null;
              scheduleClose();
            }}
          >
            <button
              ref={(el) => { if (el) triggerRefs.current.set(id, el); }}
              type="button"
              className={linkClass}
              aria-expanded={open}
              aria-controls={`${uid}-panel-${id}`}
              data-menu-trigger=""
              onClick={() => togglePinned(id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  if (open) closeMenu(id);
                  else openPinned(id);
                } else if (event.key === 'ArrowDown') {
                  event.preventDefault();
                  if (open) focusFirst(panelOf(id));
                  else focusOnOpen.current = true;
                  openPinned(id);
                } else if (event.key === 'Escape') {
                  event.preventDefault();
                  closeMenu(id, true);
                }
              }}
              onKeyUp={(event) => {
                // Firefox would click on release and undo the key press above.
                if (event.key === ' ') event.preventDefault();
              }}
            >
              <MenuIcon name={item.icon} />
              {item.label}
              <Badge badge={item.badge} />
              <ChevronDown className={`w-3.5 h-3.5 opacity-60 transition-transform duration-200 ${open ? 'rotate-180' : 'group-hover:rotate-180'}`} />
            </button>
            <div id={`${uid}-panel-${id}`}>
              {display === 'flyout'
                ? <FlyoutPanel item={item} open={open} isActive={isActive} edit={edit} navSettings={navSettings} />
                : <RichPanel item={item} uid={`${uid}-${id}`} open={open} isActive={isActive} edit={edit} navSettings={navSettings} />}
            </div>
          </div>
        );
      })}
    </nav>
  );
}

function mobileSectionHasContent(section) {
  return !!section?.href
    || (section?.links || []).length > 0
    || promoHasContent(section?.promo)
    || (section?.sections || []).some(mobileSectionHasContent);
}

function mobileSections(item) {
  const display = displayOf(item);
  const plain = plainMenu(item);
  if (plain) return [...plain.items, ...(plain.promo ? [{ id: `${item.id}-promo`, promo: plain.promo }] : [])];
  if (display === 'mega') {
    return (item.mega?.columns || []).map((column) => ({
      id: column.id,
      label: column.heading?.label || (column.type === 'promo' ? column.promo?.title : 'Links'),
      href: column.heading?.href,
      newTab: column.heading?.newTab,
      icon: column.heading?.icon,
      badge: column.heading?.badge,
      description: column.heading?.description,
      links: column.links || [],
      promo: column.promo,
    })).filter(mobileSectionHasContent);
  }
  if (display === 'tabs') {
    return (item.tabs || []).map((tab) => ({
      id: tab.id,
      label: tab.label,
      href: tab.href,
      newTab: tab.newTab,
      icon: tab.icon,
      badge: tab.badge,
      description: tab.description,
      // Columns without a heading only split a long list: one list here.
      links: (tab.columns || []).filter((column) => !column.heading).flatMap((column) => column.links || []),
      promo: (tab.columns || []).find((column) => column.type === 'promo')?.promo,
      sections: (tab.columns || []).filter((column) => column.heading).map((column) => ({
        id: column.id,
        label: column.heading.label,
        href: column.heading?.href,
        newTab: column.heading?.newTab,
        icon: column.heading?.icon,
        links: column.links || [],
        promo: column.promo,
      })).filter(mobileSectionHasContent),
    })).filter(mobileSectionHasContent);
  }
  return (item.children || []).filter((child) => child.href || (child.children || []).length > 0);
}

function MobileLink({ item, active, edit, onNavigate, sub = true }) {
  return (
    <MenuAnchor
      item={item}
      active={active}
      sub={sub}
      className={`${sub ? 'hf-dd-sub' : 'hf-dd-link'} flex min-h-[44px] items-center gap-2 px-4 py-2.5 rounded-lg text-sm transition-colors ${active ? 'hf-active' : ''}`}
      edit={edit}
      onClick={onNavigate}
    />
  );
}

function MobilePromoCard({ promo, edit, onNavigate }) {
  if (!promoHasContent(promo)) return null;
  const body = (
    <>
      {promo.imageUrl && <img src={promo.imageUrl} alt="" className="mb-2 max-h-[140px] w-full rounded-lg object-cover" loading="lazy" />}
      {promo.eyebrow && <span className="hf-dd-strong block text-xs font-bold uppercase tracking-wide">{promo.eyebrow}</span>}
      {promo.title && <span className="hf-dd-title mt-0.5 block text-sm font-bold">{promo.title}</span>}
      {promo.text && <span className="mt-1 block text-xs leading-5">{promo.text}</span>}
      {promo.buttonText && <span className="hf-dd-strong mt-1.5 inline-flex text-xs font-bold">{promo.buttonText}</span>}
    </>
  );
  const className = 'hf-drawer-promo mx-2 my-1 block rounded-xl border border-border-soft p-2.5';
  if (!promo.href) return <div className={className}>{body}</div>;
  return (
    <a
      href={promo.href}
      target={promo.newTab ? '_blank' : undefined}
      rel={promo.newTab ? 'noreferrer' : undefined}
      className={className}
      onClick={(event) => {
        if (edit) event.preventDefault();
        onNavigate?.(event);
      }}
    >
      {body}
    </a>
  );
}

function MobileSection({ section, isActive, edit, onNavigate, depth = 1 }) {
  const [open, setOpen] = useState(() => containsActive(section, isActive) || (section.sections || []).some((child) => containsActive(child, isActive)));
  const links = section.links || [];
  const nested = section.sections || [];
  const hasPromo = promoHasContent(section.promo);
  const promoOnly = hasPromo && !section.href && links.length === 0 && nested.length === 0;
  const hasChildren = links.length > 0 || nested.length > 0 || hasPromo;
  if (promoOnly) {
    return (
      <div className={depth > 1 ? 'ml-3 border-l border-border-soft pl-2' : ''}>
        <MobilePromoCard promo={section.promo} edit={edit} onNavigate={onNavigate} />
      </div>
    );
  }
  if (!hasChildren) {
    return <MobileLink item={section} active={isActive(section.href)} edit={edit} onNavigate={onNavigate} />;
  }
  return (
    <div className={depth > 1 ? 'ml-3 border-l border-border-soft pl-2' : ''}>
      <button
        type="button"
        className="hf-dd-sub flex min-h-[44px] w-full items-center justify-between px-4 py-2 text-sm font-medium rounded-lg"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="flex items-center gap-2 text-left"><MenuIcon name={section.icon} />{section.label}<Badge badge={section.badge} /></span>
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div className="space-y-0.5">
          {section.href
            ? <MobileLink item={{ ...section, label: `View ${section.label}`, icon: undefined, badge: undefined }} active={isActive(section.href)} edit={edit} onNavigate={onNavigate} />
            : section.description && <p className="hf-dd-sub-note px-4 pb-1 text-xs">{section.description}</p>}
          {links.map((link) => <MobileLink key={link.id} item={link} active={isActive(link.href)} edit={edit} onNavigate={onNavigate} />)}
          {hasPromo && <MobilePromoCard promo={section.promo} edit={edit} onNavigate={onNavigate} />}
          {nested.map((child) => <MobileSection key={child.id} section={child} isActive={isActive} edit={edit} onNavigate={onNavigate} depth={depth + 1} />)}
        </div>
      )}
    </div>
  );
}

/** A drawer row that opens a list. With a link of its own the label goes there
 *  and the arrow opens the list; without one the whole row opens it. */
function DrawerBranchRow({ item, open, onToggle, toggleLabel, linkClass, active, edit, onNavigate }) {
  const chevron = <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />;
  if (!item.href) {
    return (
      <button type="button" className={`${linkClass} w-full pr-3.5 text-left`} aria-expanded={open} onClick={onToggle}>
        <MenuIcon name={item.icon} />
        <span className="min-w-0">{item.label}{item.description && <small className="hf-dd-desc">{item.description}</small>}</span>
        <Badge badge={item.badge} />
        <span className="ml-auto">{chevron}</span>
      </button>
    );
  }
  return (
    <div className="flex items-center gap-1">
      <div className="min-w-0 flex-1"><MenuAnchor item={item} active={active} className={`${linkClass} ${active ? 'hf-active' : ''}`} edit={edit} onClick={onNavigate} /></div>
      <button type="button" className="hf-drawer-toggle p-3.5 rounded-lg" aria-expanded={open} aria-label={toggleLabel} onClick={onToggle}>{chevron}</button>
    </div>
  );
}
const DRAWER_TOP = 'hf-dd-link flex min-h-[44px] items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors';
const DRAWER_SUB = 'hf-dd-sub flex min-h-[44px] items-center gap-2 px-4 py-2.5 rounded-lg text-sm transition-colors';

function MobileFlyoutChild({ child, isActive, edit, onNavigate }) {
  const [open, setOpen] = useState(() => (child.children || []).some((grandchild) => isActive(grandchild.href)));
  if (!(child.children || []).length) {
    return <MobileLink item={child} active={isActive(child.href)} edit={edit} onNavigate={onNavigate} />;
  }
  return (
    <div>
      <DrawerBranchRow
        item={child}
        open={open}
        onToggle={() => setOpen((value) => !value)}
        toggleLabel={`Toggle ${child.label} submenu`}
        linkClass={DRAWER_SUB}
        active={isActive(child.href)}
        edit={edit}
        onNavigate={onNavigate}
      />
      {open && <div className="ml-4 border-l border-border-soft pl-2">{child.children.map((grandchild, grandchildIndex) => <MobileLink key={grandchild.id || grandchildIndex} item={grandchild} active={isActive(grandchild.href)} edit={edit} onNavigate={onNavigate} />)}</div>}
    </div>
  );
}

/** `footer` closes the drawer: the header's buttons, which the bar hides on
 *  phones. `collapsed` = the bar was too crowded, so this shows at any width. */
export function MobileMenu({ nav = [], isActive, edit = false, onNavigate, collapsed = false, footer = null }) {
  const [openIds, setOpenIds] = useState(() => new Set(nav.flatMap((item, index) => (
    hasPanel(item) && containsActive({ ...item, href: undefined }, isActive) ? [keyOf(item, index)] : []))));
  const toggle = (id) => setOpenIds((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  // The header sticks to the top of the window, so the drawer gets the rest of
  // the height and scrolls by itself. The editor canvas grows instead.
  const drawerRef = useRef(null);
  useLayoutEffect(() => {
    const el = drawerRef.current;
    const header = el?.closest('header');
    if (!header) return;
    el.style.setProperty('--hf-drawer-top', `${Math.round(el.getBoundingClientRect().top - header.getBoundingClientRect().top)}px`);
  }, []);

  return (
    <div ref={drawerRef} className={`hf-drawer ${edit ? '' : 'hf-drawer-scroll'} ${collapsed ? '' : 'lg:hidden'} border-t border-border-soft px-4 pb-4 pt-2 space-y-1`} data-mobile-menu="">
      {nav.map((item, index) => {
        const id = keyOf(item, index);
        const display = displayOf(item);
        const branch = hasPanel(item);
        const sections = branch ? mobileSections(item) : [];
        const hasMobileContent = sections.length > 0;
        const open = openIds.has(id);
        if (!branch || !hasMobileContent) {
          return (
            <div key={id}>
              <MenuAnchor
                item={item}
                active={isActive(item.href)}
                className={`${DRAWER_TOP} ${isActive(item.href) ? 'hf-active' : ''}`}
                edit={edit}
                onClick={onNavigate}
              />
            </div>
          );
        }
        return (
          <div key={id} data-menu-display={display}>
            <DrawerBranchRow
              item={item}
              open={open}
              onToggle={() => toggle(id)}
              toggleLabel={`Toggle ${item.label} menu`}
              linkClass={DRAWER_TOP}
              active={isActive(item.href)}
              edit={edit}
              onNavigate={onNavigate}
            />
            {open && (
              <div className="ml-2 border-l border-border-soft pl-2 space-y-0.5">
                {display === 'flyout'
                  ? sections.map((child, childIndex) => <MobileFlyoutChild key={child.id || childIndex} child={child} isActive={isActive} edit={edit} onNavigate={onNavigate} />)
                  : sections.map((section) => <MobileSection key={section.id} section={section} isActive={isActive} edit={edit} onNavigate={onNavigate} />)}
              </div>
            )}
          </div>
        );
      })}
      {footer}
    </div>
  );
}
