/**
 * The list on the Pages screen: the header and footer, which are on every page,
 * then the menu as visitors get it, then what isn't in it. An item goes to any
 * place and level by dragging its grip, or with the arrow keys on it. What is
 * possible is worked out in menuPlaces.js.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight, Ellipsis, Eye, EyeOff, File, Files, GripVertical, House, Link2, ListPlus, Menu, Settings2, Trash2, Type } from 'lucide-react';
import { menuIcon } from '../../site/menuIcons';
import EditorMenu from './editor/EditorMenu.jsx';
import { HEADER_FOOTER_PATH } from './editorRoute';
import HeaderFooterIcon from './HeaderFooterIcon.jsx';
import { linkProblem } from './menuLinks';
import { landing, rowsBelow, step, whereIs } from './menuPlaces';
import MenuStyleChoice, { MENU_STYLES } from './menuPictures.jsx';
import { headerFooterEdited } from './pageList';
import { addressOf, isMenuOnly, menuStyleNote, nameOf, notInMenuNote } from './pageQuestions';
import { useMedia } from './useMedia';

const SIDEWAYS = 24; // pixels to the side that take a dragged item a level further in or out
// `--level` is set on each row, and on the line that shows where an item lands.
const LEVEL_PAD = 'pl-[calc(var(--level)*18px)] sm:pl-[calc(var(--level)*28px)]';
const CHIP = 'shrink-0 text-xs px-2 py-0.5 rounded-full font-medium';
const EDIT = 'shrink-0 w-14 h-10 flex items-center justify-center rounded-base text-sm font-semibold text-primary-strong transition-colors hover:bg-surface-tertiary';
const ICON_BUTTON = 'shrink-0 w-10 h-10 flex items-center justify-center rounded-base text-muted transition-colors hover:bg-surface-tertiary hover:text-text-base';
const DWELL = 600; // how long to hold an item over a folded one before it opens
const EDGE = 56; // near the top and bottom of the screen, dragging scrolls

/** What scrolls the list: something around it, or else the whole window. */
function scrollerOf(el) {
  for (let up = el; up; up = up.parentElement) {
    if (up.scrollHeight > up.clientHeight && /auto|scroll/.test(getComputedStyle(up).overflowY)) {
      return { el: up, box: () => up.getBoundingClientRect() };
    }
  }
  return { el: document.scrollingElement, box: () => ({ top: 0, bottom: window.innerHeight }) };
}

/** What an item can be, each with its sign. */
export const KINDS = [['page', 'Page', File], ['link', 'Link', Link2], ['heading', 'Heading', Type]];
const kindOf = (page) => (/^__(link|heading)_/.exec(page.slug || '')?.[1] || 'page');
const styleOf = (page) => MENU_STYLES.find(([id]) => id === page.navConfig?.display) || MENU_STYLES[0];

/** The icon chosen for the menu, in color, or a grey one that says what kind of item it is. */
export function ItemIcon({ page, className = 'w-[18px] h-[18px]' }) {
  const chosen = menuIcon(page.navConfig?.icon);
  const Icon = chosen || (page.slug === 'home' ? House : KINDS.find(([kind]) => kind === kindOf(page))[2]);
  return <Icon className={`shrink-0 ${chosen ? 'text-primary' : 'text-muted'} ${className}`} aria-hidden="true" />;
}

/** How the menu of a top-level item looks, in words; press it to choose from pictures. */
function StyleButton({ page, pages, onStyle }) {
  const [open, setOpen] = useState(null); // null, or the side it opens to
  const boxRef = useRef(null);
  const buttonRef = useRef(null);
  const [style, styleName] = styleOf(page);
  const note = menuStyleNote(pages, page.id, style);
  const label = `Menu style of ${nameOf(page)}`;

  useEffect(() => {
    if (!open) return undefined;
    boxRef.current.querySelector('[aria-pressed="true"]').focus();
    const away = (event) => { if (!boxRef.current.contains(event.target)) setOpen(null); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const toggle = () => {
    const room = window.innerHeight - buttonRef.current.getBoundingClientRect().bottom;
    setOpen(open ? null : room < 230 ? 'bottom-full mb-1.5' : 'top-full mt-1.5');
  };
  const close = () => { setOpen(null); buttonRef.current.focus(); };

  return (
    <div
      ref={boxRef}
      className="relative"
      onKeyDown={(event) => { if (event.key === 'Escape' && open) { event.preventDefault(); close(); } }}
      onBlur={(event) => { if (event.relatedTarget && !boxRef.current.contains(event.relatedTarget)) setOpen(null); }}
    >
      <button
        ref={buttonRef}
        type="button"
        data-control="style"
        aria-expanded={!!open}
        aria-label={`${label}: ${styleName}`}
        title={`Menu style: ${styleName}`}
        onClick={toggle}
        className="h-9 pl-2.5 pr-2 flex items-center gap-1 rounded-base text-[13px] text-muted whitespace-nowrap transition-colors hover:bg-surface-tertiary hover:text-text-base aria-expanded:bg-surface-tertiary aria-expanded:text-text-base"
      >
        {styleName}
        <ChevronDown className="w-3.5 h-3.5" />
      </button>
      {open && (
        <div className={`absolute z-30 right-0 ${open} w-[380px] p-3 rounded-card border border-border bg-surface shadow-xl`}>
          <MenuStyleChoice label={label} value={style} onChange={(display) => { close(); if (display !== style) onStyle(page, display); }} />
          {note && <p className="mt-2.5 text-xs text-muted">{note}</p>}
        </div>
      )}
    </div>
  );
}

const EditedChip = () => <span title="Visitors don’t see the latest edits yet. Open the editor and press Publish." className={`${CHIP} bg-warning-light text-warning-strong`}>Unpublished edits</span>;

/** Like the items below it: its name and "Edit" are in line with theirs. */
function HeaderFooterRow({ edited, narrowed }) {
  return (
    <div role="group" aria-label="Header & footer" className="flex items-center gap-x-3 min-h-[44px] pr-1 rounded-base hover:bg-surface-raised">
      <div className="flex-1 min-w-0 flex items-center gap-1.5">
        <span className={`shrink-0 ${narrowed ? 'w-2' : 'w-7'}`} />
        <span className="shrink-0 w-6 -ml-1" />
        <HeaderFooterIcon className="shrink-0 w-[18px] h-[18px] text-muted" aria-hidden="true" />
        <div className="flex-1 min-w-0 ml-1.5 flex items-center gap-x-2 gap-y-0.5 flex-wrap">
          <span className="text-[15px] font-semibold text-text-base">Header &amp; footer</span>
          {edited && <EditedChip />}
        </div>
      </div>
      <div className="shrink-0 -ml-2 mr-10 sm:ml-0 sm:mr-20">
        <Link to={HEADER_FOOTER_PATH} className={EDIT} title="Edit the header and footer">Edit</Link>
      </div>
    </div>
  );
}

const MenuRow = memo(function MenuRow({ page, pages, depth, parentName, below, open, note, narrowed, roomy, faded, lit, grabbed, actions, onGrab, onGripKey }) {
  const name = nameOf(page);
  const kind = kindOf(page);
  const badge = page.navConfig?.badge;
  const badLink = kind === 'link' && linkProblem(page.href);
  const address = kind === 'heading' ? null : kind === 'link' ? page.href : addressOf(page);
  // Visitors can't open a draft, and neither could "View".
  const [look, lookHref] = page.isPublished ? ['View', addressOf(page)] : ['Preview', `/hub-admin/web/editor/${page.slug}?preview=1`];
  const edit = isMenuOnly(page)
    ? <span className="hidden sm:block w-24" />
    : <Link to={`/hub-admin/web/editor/${page.slug}`} data-control="edit" className={EDIT} title="Edit this page">Edit</Link>;
  return (
    <div
      data-nav-row={page.id}
      role="group"
      aria-label={parentName ? `${name}, under ${parentName}` : name}
      style={{ '--level': depth }}
      className={`group flex items-center gap-x-3 min-h-[44px] px-1 rounded-base ${LEVEL_PAD} ${lit ? 'bg-surface-tertiary' : faded ? '' : 'hover:bg-surface-raised'} ${faded ? 'opacity-40' : ''}`}
    >
      <div className="flex-1 min-w-0 flex items-center gap-1.5">
        {/* No grips while the list is narrowed down: the rows between two matches aren't on screen */}
        {narrowed ? <span className="w-2" /> : (
          <button
            type="button"
            data-control="move"
            aria-label={`Move ${name}`}
            aria-describedby="menu-move-help"
            title="Drag to move"
            onPointerDown={(event) => onGrab(event, page.id)}
            onKeyDown={(event) => onGripKey(event, page.id)}
            onContextMenu={(event) => event.preventDefault()}
            className={`shrink-0 w-7 h-10 flex items-center justify-center rounded-base text-subtle hover:text-text-base touch-none ${grabbed ? 'cursor-grabbing' : 'cursor-grab'}`}
          >
            <GripVertical className="w-4 h-4" />
          </button>
        )}
        {below > 0 && !narrowed ? (
          <button
            type="button"
            data-control="fold"
            aria-expanded={open}
            aria-label={`Items under ${name}`}
            title={open ? 'Hide the items under this' : 'Show the items under this'}
            onClick={() => actions.onToggleOpen(page.id)}
            className="shrink-0 w-6 h-8 -ml-1 flex items-center justify-center rounded-base text-muted hover:bg-surface-tertiary"
          >
            <ChevronRight className={`w-4 h-4 transition-transform ${open ? 'rotate-90' : ''}`} />
          </button>
        ) : <span className="shrink-0 w-6 -ml-1" />}
        <span title={kind[0].toUpperCase() + kind.slice(1)}><ItemIcon page={page} /></span>

        <div className="flex-1 min-w-0 ml-1.5 flex items-center gap-x-2 gap-y-0.5 flex-wrap">
          <span className="text-[15px] font-semibold text-text-base break-words min-w-0">{name}{kind !== 'page' && <span className="sr-only"> ({kind})</span>}</span>
          {badge?.text && <span className={`${CHIP} ${badge.tone === 'primary' ? 'bg-primary-light text-primary-strong' : badge.tone === 'accent' ? 'bg-warning-light text-warning-strong' : 'bg-surface-raised text-muted'}`}>{badge.text}</span>}
          {below > 0 && !open && <span className={`${CHIP} bg-surface-raised text-muted`}><span aria-hidden="true">+{below}</span><span className="sr-only">{below} item{below === 1 ? '' : 's'} under it</span></span>}
          {kind === 'page' && !page.isPublished && (
            <button type="button" data-control="status" onClick={() => actions.onPublish(page)} title="Publish…" className={`${CHIP} bg-border text-text-base transition-colors hover:ring-2 hover:ring-border-strong`}>Draft</button>
          )}
          {page.hasUnpublishedChanges && <EditedChip />}
          {badLink && <span title={badLink} className={`${CHIP} bg-danger-light text-danger-strong`}>Broken link</span>}
          {note && <span title={note} className="shrink-0 text-muted"><EyeOff className="w-4 h-4" aria-hidden="true" /><span className="sr-only">Not in the menu: {note}</span></span>}
          {address && <span className={`min-w-0 truncate text-xs text-muted font-mono ${narrowed ? '' : 'hidden sm:group-hover:inline sm:group-focus-within:inline'}`}>{address}</span>}
        </div>
      </div>

      {roomy ? (
        <div className="flex items-center shrink-0">
          {/* With a mouse these wait for hover or focus; a touch screen has no hover */}
          <div className="flex items-center transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100">
            {depth < 2 && (
              <button type="button" data-control="add" onClick={() => actions.onAddUnder(page.id)} className={ICON_BUTTON} aria-label="Add an item under this" title="Add an item under this">
                <ListPlus className="w-[18px] h-[18px]" />
              </button>
            )}
            <button
              type="button"
              data-control="delete"
              onClick={() => actions.onDelete(page)}
              disabled={page.slug === 'home'}
              className={`${ICON_BUTTON} enabled:hover:bg-danger-light enabled:hover:text-danger disabled:opacity-30 disabled:cursor-not-allowed`}
              aria-label="Delete"
              title={page.slug === 'home' ? 'The home page can’t be deleted' : 'Delete'}
            >
              <Trash2 className="w-[17px] h-[17px]" />
            </button>
          </div>
          <div className="w-[118px] flex justify-end">
            {depth === 0 && below > 0 && <StyleButton page={page} pages={pages} onStyle={actions.onStyle} />}
          </div>
          {edit}
          {!isMenuOnly(page) && (
            <Link to={lookHref} target={page.isPublished ? '_blank' : undefined} rel="noreferrer" data-control="view" className={ICON_BUTTON} aria-label={look} title={page.isPublished ? 'View the live page' : 'Preview this draft'}>
              <Eye className="w-[18px] h-[18px]" />
            </Link>
          )}
          <button type="button" data-control="settings" onClick={() => actions.onSettings(page)} className={ICON_BUTTON} aria-label="Settings" title="Settings">
            <Settings2 className="w-[18px] h-[18px]" />
          </button>
        </div>
      ) : (
        <div className="flex items-center shrink-0 -ml-2">
          {edit}
          <EditorMenu
            label={`More for ${name}`}
            className={ICON_BUTTON}
            items={[
              ...(isMenuOnly(page) ? [] : [{ label: look, Icon: Eye, onSelect: () => (page.isPublished ? window.open(lookHref, '_blank', 'noreferrer') : actions.onOpen(lookHref)) }]),
              { label: 'Settings', Icon: Settings2, onSelect: () => actions.onSettings(page) },
              ...(depth < 2 ? [{ label: 'Add an item under this', Icon: ListPlus, onSelect: () => actions.onAddUnder(page.id) }] : []),
              ...(page.slug === 'home' ? [] : [{ separator: true }, { label: 'Delete', Icon: Trash2, onSelect: () => actions.onDelete(page), danger: true }]),
            ]}
          >
            <Ellipsis className="w-[18px] h-[18px]" aria-hidden="true" />
          </EditorMenu>
        </div>
      )}
    </div>
  );
});

function PartHeading({ Icon, title, empty, ...props }) {
  return (
    <div {...props} className="px-2 pt-2 pb-1.5">
      <h2 className="flex items-center gap-2 text-[13px] font-semibold text-muted"><Icon className="w-4 h-4" aria-hidden="true" />{title}</h2>
      {empty && <p className="mt-2 mb-1 px-3 py-3 rounded-base border-2 border-dashed border-border text-sm text-muted">{empty}</p>}
    </div>
  );
}

/**
 * `rows` is everything (menuRows), `view` what is on screen (rowsOnScreen);
 * `narrowed` when only what was looked for is; `headerFooter`: are those on
 * screen? `onMove(id, spot)` gets a place from landing(). `onTooDeep` is called
 * when a key would make a fourth level.
 */
export default function MenuList({ pages, rows, view, folded, narrowed, headerFooter, actions, onMove, onTooDeep }) {
  const roomy = useMedia('(min-width: 640px)'); // on a phone a row has one button and a menu
  const listRef = useRef(null);
  const labelRef = useRef(null);
  const pointer = useRef(null);
  const letGo = useRef(null); // ends the drag that is going on
  const [drag, setDrag] = useState(null); // { id, spot, top }: spot is null away from the list
  const live = useRef({});
  live.current = { rows, view, folded, actions, onMove, onTooDeep };
  useEffect(() => () => letGo.current?.(), []);

  // Below the pointer, or above a finger, and always on the screen.
  const placeLabel = () => {
    if (!labelRef.current) return;
    const { x, y, touch } = pointer.current;
    const { offsetWidth: width, offsetHeight: height } = labelRef.current;
    const left = Math.max(8, Math.min(x + 14, window.innerWidth - width - 8));
    const top = Math.max(8, Math.min(touch ? y - height - 28 : y + 12, window.innerHeight - height - 8));
    labelRef.current.style.transform = `translate(${left}px, ${top}px)`;
  };
  useLayoutEffect(placeLabel, [drag]);

  const onGrab = useCallback((event, id) => {
    if (event.button !== 0 || letGo.current) return;
    const grip = event.currentTarget;
    const placeOf = (e) => ({ x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' });
    const from = placeOf(event);
    const scroller = scrollerOf(listRef.current);
    let spot = null;
    let frame = 0; // 0 until the pointer has really moved
    let over = {}; // the row it is held over, and since when

    const look = () => {
      const { x, y } = pointer.current;
      const now = live.current;
      const nodes = [...listRef.current.querySelectorAll('[data-nav-row], [data-nav-line]')];
      const i = now.view.findIndex((row) => row.id === id);
      if (i < 0 || nodes.length !== now.view.length) return; // being redrawn
      const branch = 1 + rowsBelow(now.view, i);
      const others = now.view.map((row, k) => ({ row, box: nodes[k].getBoundingClientRect() })).filter((_, k) => k < i || k >= i + branch);
      const list = listRef.current.getBoundingClientRect();
      const at = others.filter(({ box }) => y > (box.top + box.bottom) / 2).length;
      const by = Math.trunc((x - from.x) / SIDEWAYS); // not rounded: a hand drifts on the way down
      spot = x < list.left - 80 || x > list.right + 80 ? null : landing(now.rows, now.view, id, at, by);
      const above = spot && others[spot.at - 1];
      const top = spot && Math.round((above ? above.box.bottom : others[0].box.top) - list.top);
      setDrag((was) => (was && was.top === top && JSON.stringify(was.spot) === JSON.stringify(spot) ? was : { id, spot, top }));
      placeLabel();

      const held = others.find(({ box }) => y >= box.top && y < box.bottom)?.row;
      if (over.id !== held?.id) over = { id: held?.id, since: Date.now() };
      else if (held && now.folded.has(held.id) && Date.now() - over.since > DWELL) {
        over.since = Infinity;
        now.actions.onToggleOpen(held.id);
      }
    };
    const tick = () => {
      // Near the top or bottom the list scrolls along.
      const { top, bottom } = scroller.box();
      const { y } = pointer.current;
      const beyond = Math.max(0, y - (bottom - EDGE)) - Math.max(0, top + EDGE - y);
      if (beyond) scroller.el.scrollTop += Math.max(-14, Math.min(14, beyond / 4));
      look();
      frame = requestAnimationFrame(tick);
    };
    const onPointerMove = (e) => {
      pointer.current = placeOf(e);
      if (!frame && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 4) tick();
    };
    const end = (drop) => {
      if (drop && frame) look();
      cancelAnimationFrame(frame);
      grip.removeEventListener('pointermove', onPointerMove);
      grip.removeEventListener('pointerup', onPointerUp);
      grip.removeEventListener('lostpointercapture', onCancel);
      window.removeEventListener('keydown', onKeyDown, true);
      letGo.current = null;
      setDrag(null);
      if (drop && frame && spot?.ok && !spot.same) live.current.onMove(id, spot);
    };
    const onPointerUp = (e) => { pointer.current = placeOf(e); end(true); };
    const onCancel = () => end(false);
    const onKeyDown = (e) => {
      if (e.key !== 'Escape' || !frame) return;
      e.preventDefault();
      e.stopPropagation();
      end(false);
    };
    pointer.current = from;
    letGo.current = onCancel;
    grip.setPointerCapture(event.pointerId);
    grip.addEventListener('pointermove', onPointerMove);
    grip.addEventListener('pointerup', onPointerUp);
    grip.addEventListener('lostpointercapture', onCancel); // also when it is cancelled
    window.addEventListener('keydown', onKeyDown, true);
  }, []);

  const onGripKey = useCallback((event, id) => {
    if (!/^Arrow(Up|Down|Left|Right)$/.test(event.key) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const now = live.current;
    if (letGo.current) return;
    const spot = step(now.rows, now.view, id, event.key);
    if (spot?.ok && !spot.same) now.onMove(id, spot, event.currentTarget);
    else if (spot?.tight || spot?.ok === false) now.onTooDeep();
  }, []);

  // ↑ and ↓ go to the same control in the next row, so getting down a long
  // list doesn't take a Tab for every button on the way. A row without that
  // control lends its settings button, and the next one goes back to it.
  const column = useRef({});
  const moveBetweenRows = (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !/^Arrow(Up|Down)$/.test(event.key)) return;
    const from = event.target.closest('[data-control]');
    if (!from) return;
    const wanted = column.current.stoodIn === from ? column.current.wanted : from.dataset.control;
    const all = [...event.currentTarget.querySelectorAll('[data-nav-row]')];
    const row = all[all.indexOf(from.closest('[data-nav-row]')) + (event.key === 'ArrowDown' ? 1 : -1)];
    if (!row) return;
    event.preventDefault();
    const same = row.querySelector(`[data-control="${wanted}"]:not(:disabled)`);
    const to = same || row.querySelector('[data-control="settings"]');
    column.current = same ? {} : { stoodIn: to, wanted };
    to.focus();
  };

  // What each row says, worked out once for the list.
  const about = useMemo(() => {
    const line = rows.findIndex((row) => row.line);
    return new Map(rows.map((row, i) => (row.line ? [row.id] : [row.id, {
      below: rowsBelow(rows, i),
      parentName: row.depth ? nameOf(whereIs(rows, row.id).parent) : null,
      note: i < line ? notInMenuNote(pages, row.page) : null, // below the line, the heading says it
    }])));
  }, [rows, pages]);

  const line = view.findIndex((row) => row.line);
  const dragged = drag ? view.findIndex((row) => row.id === drag.id) : -1;
  const branch = dragged < 0 ? [] : view.slice(dragged, dragged + 1 + rowsBelow(view, dragged)).map((row) => row.id);
  const { spot } = drag || {};
  const refused = spot && (!spot.ok || (spot.same && spot.tight));
  const parent = spot?.parentId && !spot.same && spot.ok ? rows.find((row) => row.id === spot.parentId).page : null;
  const where = refused ? 'Only three levels fit' : !spot || spot.same ? null : parent ? `Under “${nameOf(parent)}”` : spot.hidden ? 'Not in your menu' : 'In the menu bar';

  return (
    <div ref={listRef} onKeyDown={moveBetweenRows} className={`relative p-2 sm:px-3 bg-surface border border-border rounded-card shadow-sm ${drag ? 'select-none' : ''}`}>
      <p id="menu-move-help" className="sr-only">Up and down change the order, left and right the level.</p>
      {headerFooter && (
        <>
          <PartHeading Icon={Files} title="On every page" />
          <HeaderFooterRow edited={headerFooterEdited(pages)} narrowed={narrowed} />
        </>
      )}
      {(!narrowed || line > 0) && <PartHeading Icon={Menu} title="In your menu" empty={!narrowed && line === 0 && 'Nothing yet. Drag an item here, or add one.'} />}
      {view.map((row, i) => (row.line ? (
        (!narrowed || i < view.length - 1) && <PartHeading key={row.id} data-nav-line="" Icon={EyeOff} title="Not in your menu" empty={!narrowed && i === view.length - 1 && 'Drag an item here to take it out of the menu. The page itself stays.'} />
      ) : (
        <MenuRow
          key={row.id}
          page={row.page}
          pages={pages}
          depth={row.depth}
          {...about.get(row.id)}
          open={narrowed || !folded.has(row.id)}
          narrowed={narrowed}
          roomy={roomy}
          faded={branch.includes(row.id)}
          grabbed={drag?.id === row.id}
          lit={parent?.id === row.id}
          actions={actions}
          onGrab={onGrab}
          onGripKey={onGripKey}
        />
      )))}
      {spot && (refused || !spot.same) && (
        <div aria-hidden="true" className={`absolute z-10 left-3 sm:left-4 right-3 -mt-0.5 pointer-events-none ${LEVEL_PAD}`} style={{ top: drag.top, '--level': spot.depth }}>
          <div className={`h-1 rounded-full ${refused ? 'bg-danger' : 'bg-primary'}`} />
        </div>
      )}
      {dragged >= 0 && (
        <div ref={labelRef} aria-hidden="true" className={`fixed left-0 top-0 z-50 flex items-center gap-2 h-10 px-2.5 rounded-base border-[1.5px] bg-surface shadow-xl pointer-events-none whitespace-nowrap text-sm font-semibold text-text-base ${refused ? 'border-danger' : 'border-primary'}`}>
          <ItemIcon page={view[dragged].page} />
          <span className="max-w-[40vw] truncate">{nameOf(view[dragged].page)}</span>
          {about.get(drag.id).below > 0 && <span className="text-xs text-muted">+{about.get(drag.id).below}</span>}
          {where && <span className={`max-w-[50vw] truncate px-2.5 py-1 rounded-md text-xs text-surface ${refused ? 'bg-danger-strong' : 'bg-primary-strong'}`}>{where}</span>}
        </div>
      )}
    </div>
  );
}
