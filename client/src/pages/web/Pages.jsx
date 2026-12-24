import { useState, useEffect, useMemo, useRef } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ChevronsDownUp, ChevronsUpDown, Globe, Plus, Search } from 'lucide-react';
import api from '../../utils/api';
import { useConfirm } from '../../components/Dialog';
import { useToast } from '../../components/Toast';
import ItemWindow from './ItemWindow.jsx';
import { useSite } from './MenuFrame.jsx';
import MenuList from './MenuList.jsx';
import MenuStrip from './MenuStrip.jsx';
import { menuRows, moveMessage, moveRows, nextOrderUnder, placeChanges, putBack, rowsBelow, rowsOnScreen, withPlaces } from './menuPlaces';
import { SHOW, findItems, withParents } from './pageList';
import { deleteQuestion, menuStyleNote, nameOf, publishQuestion } from './pageQuestions';

const STYLE_WORDS = { flyout: 'a simple list', mega: 'a mega menu', tabs: 'tabs' };

// Which items are folded, remembered on this computer.
const FOLDED_KEY = 'webPages.folded';
const readFolded = () => { try { return new Set(JSON.parse(localStorage.getItem(FOLDED_KEY)) || []); } catch { return new Set(); } };
const writeFolded = (ids) => { try { localStorage.setItem(FOLDED_KEY, JSON.stringify([...ids])); } catch { /* not remembered */ } };

export default function Pages() {
  const [pages, setPages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [modal, setModal] = useState(null); // null | { page } | { parentId } for a new item
  const [search, setSearch] = useState('');
  const [show, setShow] = useState('all');
  const [folded, setFoldedState] = useState(readFolded);
  const searchRef = useRef(null);
  const site = useSite(); // the header and colours, for the previews

  const navigate = useNavigate();
  const { confirmDialog, ConfirmDialogMount } = useConfirm();
  const { toast, ToastMount } = useToast();

  // The list as it is now, also for what is called later (Undo, a slow answer).
  const latest = useRef([]);
  const put = (list) => {
    latest.current = list;
    flushSync(() => setPages(list)); // on screen at once, so keepPlace() finds the new rows
  };
  const setFolded = (ids) => { setFoldedState(ids); writeFolded(ids); };
  const unfold = (id) => setFolded(new Set([...folded].filter((other) => !withParents(latest.current, id).includes(other))));

  // Moves are saved one after another in the background. `onServer` is how the
  // list is stored; whatever is on screen by the time a save is done goes next.
  const onServer = useRef([]);
  const saving = useRef(null); // the save going on: true when it worked
  const moves = useRef(0);
  const saveMoves = async () => {
    try {
      for (let sent = latest.current; ; sent = latest.current) {
        const items = placeChanges(onServer.current, sent);
        if (!items.length) return true;
        await api.put('/web/pages/reorder', { items });
        onServer.current = putBack(onServer.current, sent);
      }
    } catch (e) {
      console.error(e);
      put(putBack(latest.current, onServer.current));
      toast('Couldn’t save the move, so it’s back where it was. Please try again.', { type: 'error', group: 'move', duration: 8000 });
      return false;
    }
  };
  const savePlaces = () => {
    if (!saving.current) {
      saving.current = saveMoves();
      saving.current.then((saved) => { saving.current = null; if (!saved) load(); });
    }
    return saving.current;
  };
  const arrange = (list) => {
    put(list);
    moves.current += 1;
    savePlaces();
  };

  // Also runs after every change. The list stays on screen meanwhile, so you
  // keep your place in it.
  const listLoaded = useRef(false);
  const load = async () => {
    try {
      let list;
      let seen;
      do {
        await saving.current;
        seen = moves.current;
        ({ data: list } = await api.get('/web/pages?changes=1'));
      } while (seen !== moves.current); // something was moved meanwhile
      onServer.current = Array.isArray(list) ? list : [];
      // An item can be stored as hidden under another one. Here it is on its own
      // below the line, as it is drawn: whatever is said or done goes by that.
      put(withPlaces(onServer.current, menuRows(onServer.current)));
      setLoadError(false);
      listLoaded.current = true;
    } catch (e) {
      console.error(e);
      if (listLoaded.current) toast('Couldn’t refresh the list. Reload this page to see the latest.', 'error');
      else setLoadError(true);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // A keyboard user's place in the list. When the row they were on goes away
  // (deleted, moved, filtered out), the focus goes to the nearest one left
  // instead of back to the top of the page. Call markPlace() before the change:
  // the last row marked counts, also when an earlier change is done later.
  const place = useRef([]);
  const rowOf = (id) => [...document.querySelectorAll('[data-nav-row]')].find((row) => row.dataset.navRow === id);
  const markPlace = (id) => {
    const ids = [...document.querySelectorAll('[data-nav-row]')].map((row) => row.dataset.navRow);
    const at = ids.indexOf(id);
    place.current = [...ids.slice(at), ...ids.slice(0, at).reverse()];
  };
  const keepPlace = () => {
    if (document.activeElement && document.activeElement !== document.body) return;
    const row = place.current.map(rowOf).find(Boolean);
    (row?.querySelector('[data-control="settings"], [aria-haspopup="menu"]') || searchRef.current)?.focus();
  };
  const closeModal = () => {
    if (modal?.page) markPlace(modal.page.id);
    flushSync(() => setModal(null));
    if (modal?.page) keepPlace();
  };

  const rows = useMemo(() => menuRows(pages), [pages]);
  const matches = findItems(pages, search, show);
  const view = rowsOnScreen(rows, { folded, found: matches?.found });

  // One item moved with the arrow keys goes back in one Undo, however many
  // presses it took.
  const run = useRef(null);
  const moveItem = (id, spot, grip) => {
    const before = grip && run.current?.id === id && run.current.after === pages ? run.current.before : pages;
    const moved = withPlaces(pages, moveRows(rows, id, spot));
    if (spot.parentId && folded.has(spot.parentId)) unfold(spot.parentId); // so you see where it went
    arrange(moved);
    run.current = grip ? { id, before, after: moved } : null;
    rowOf(id)?.scrollIntoView({ block: 'nearest' });
    toast(moveMessage(rows, menuRows(moved), id), {
      group: 'move',
      duration: 8000,
      action: {
        label: 'Undo',
        onClick: () => {
          arrange(putBack(latest.current, before));
          rowOf(id)?.scrollIntoView({ block: 'nearest' });
          rowOf(id)?.querySelector('[data-control="move"]')?.focus({ preventScroll: true });
        },
      },
    });
  };

  // A change made in the list: on screen at once, and back when it can't be saved.
  const change = async (page, patch) => {
    const before = latest.current.find((other) => other.id === page.id) || page;
    const show = (fields) => put(latest.current.map((other) => (other.id === page.id ? { ...other, ...fields } : other)));
    show(patch);
    try {
      await api.patch(`/web/pages/${page.id}`, patch);
      return true;
    } catch (e) {
      console.error(e);
      show(Object.fromEntries(Object.keys(patch).map((key) => [key, before[key]])));
      return false;
    }
  };

  const setStyle = async (page, display, undone = false) => {
    const { navConfig } = latest.current.find((other) => other.id === page.id) || page;
    if (await change(page, { navConfig: { ...navConfig, display } })) {
      const note = menuStyleNote(latest.current, page.id, display);
      toast(`“${nameOf(page)}” now opens as ${STYLE_WORDS[display]}.${note ? ` ${note}` : ''}`, {
        group: 'style',
        duration: 8000,
        action: undone ? undefined : { label: 'Undo', onClick: () => setStyle(page, navConfig?.display || 'flyout', true) },
      });
    } else {
      toast('Couldn’t change the menu style. Please try again.', { type: 'error', group: 'style' });
    }
    await load(); // what the server has, also after an error
  };

  // From the item window. An error goes back to it, to be shown there.
  const saveItem = async ({ type, place: spot, ...fields }) => {
    // The server checks this against the menu it has, so moves go first.
    if (!await savePlaces()) throw new Error('A move could not be saved');
    if (modal.page) {
      await api.patch(`/web/pages/${modal.page.id}`, { ...fields, ...(spot && { ...spot, order: nextOrderUnder(latest.current, spot.parentId) }) });
      toast(`“${fields.navLabel}” saved.`, { group: 'item' });
    } else {
      const slug = fields.slug || `__${type}_${Date.now().toString(36)}`;
      await api.post('/web/pages', { ...fields, ...spot, slug });
      if (type === 'page') {
        toast(fields.isPublished ? 'Page added. It’s live now.' : 'Page added as a draft.', { group: 'item', duration: 8000, action: { label: 'Open editor', onClick: () => navigate(`/hub-admin/web/editor/${slug}`) } });
      } else {
        toast(`“${fields.navLabel}” added.`, { group: 'item' });
      }
      // Whatever would hide it: it may not be what was searched for.
      setSearch('');
      setShow('all');
    }
    if (spot?.parentId) unfold(spot.parentId);
    await load();
  };

  // The Draft label is easy to click by accident, and it changes the live site.
  const publish = async (page) => {
    if (!await confirmDialog(publishQuestion(page))) return;
    markPlace(page.id);
    if (await change(page, { isPublished: true })) toast(`“${nameOf(page)}” is live.`, { group: 'item' });
    else toast('Couldn’t publish the page. Please try again.', 'error');
    await load();
    keepPlace();
  };

  const remove = async (page) => {
    const { blocked, ...question } = deleteQuestion(latest.current, page);
    if (blocked) return toast(blocked, 'info');
    if (!await confirmDialog({ ...question, variant: 'danger' })) return;
    markPlace(page.id);
    try {
      // What isn't under it here may still be stored there, and would go too.
      if (!await savePlaces()) return;
      await api.delete(`/web/pages/${page.id}`);
    } catch (e) {
      console.error(e);
      toast((e?.response?.status === 400 && e.response.data?.error) || 'Couldn’t delete the item. Please try again.', 'error');
      return;
    }
    toast(`“${nameOf(page)}” deleted.`, { group: 'item' });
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

  const canFold = rows.filter((row, i) => !row.line && rowsBelow(rows, i)).map((row) => row.id);
  const allFolded = canFold.every((id) => folded.has(id));
  const ready = !loading && !loadError;

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-center gap-2 mb-5">
        {ready && pages.length > 0 && (
          <>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
              <input
                ref={searchRef}
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="input-field has-icon min-h-[42px]"
                aria-label="Find by name or address"
                placeholder="Find"
              />
            </div>
            <div>
              <select value={show} onChange={(e) => setShow(e.target.value)} className="input-field min-h-[42px]" aria-label="Show">
                {SHOW.map(([value, label]) => (
                  <option key={value} value={value}>{label}{value === 'all' ? '' : ` (${findItems(pages, '', value).count})`}</option>
                ))}
              </select>
            </div>
            {!matches && canFold.length > 0 && (
              <button type="button" onClick={() => setFolded(new Set(allFolded ? [] : canFold))} className="btn-ghost min-h-[42px]" aria-label={allFolded ? 'Expand all' : 'Collapse all'} title={allFolded ? 'Expand all' : 'Collapse all'}>
                {allFolded ? <ChevronsUpDown className="w-[18px] h-[18px]" /> : <ChevronsDownUp className="w-[18px] h-[18px]" />}
                <span className="hidden lg:inline">{allFolded ? 'Expand all' : 'Collapse all'}</span>
              </button>
            )}
            <p role="status" className="text-sm text-muted">{matches ? `${matches.count} of ${pages.length + 1} items` : ''}</p>
          </>
        )}
        <button type="button" onClick={() => setModal({})} className="btn-primary ml-auto min-h-[42px]"><Plus className="w-4 h-4" />Add</button>
      </div>

      <MenuStrip pages={ready ? pages : null} site={site} toast={toast} confirmDialog={confirmDialog} />

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => <div key={i} className="h-16 bg-surface-raised rounded-card animate-pulse" />)}
        </div>
      ) : loadError ? (
        <div className="empty-state" role="alert">
          <AlertCircle className="w-12 h-12 text-danger mx-auto mb-3" />
          <p className="text-muted font-semibold">Couldn’t load your pages</p>
          <p className="text-muted text-sm mt-1">Your pages and menu haven’t been changed. Check your connection and try again.</p>
          <button type="button" onClick={() => { setLoading(true); load(); }} className="mt-4 btn-primary">Try again</button>
        </div>
      ) : pages.length === 0 ? (
        <div className="empty-state">
          <Globe className="w-12 h-12 text-muted mx-auto mb-3" />
          <p className="text-muted font-semibold">Nothing in your menu yet</p>
          <p className="text-muted text-sm mt-1">Add a page or a link to start it.</p>
          <button type="button" onClick={() => setModal({})} className="mt-4 btn-primary"><Plus className="w-4 h-4" />Add your first item</button>
        </div>
      ) : matches?.count === 0 ? (
        <div className="empty-state">
          <p className="text-muted font-semibold">No items match</p>
          <button type="button" onClick={() => { setSearch(''); setShow('all'); searchRef.current?.focus(); }} className="mt-4 btn-secondary">Show all items</button>
        </div>
      ) : (
        <MenuList
          pages={pages}
          rows={rows}
          view={view}
          folded={folded}
          narrowed={!!matches}
          headerFooter={!matches || matches.headerFooter}
          onMove={moveItem}
          onTooDeep={() => toast('Only three levels fit.', { type: 'info', group: 'move' })}
          actions={{
            onSettings: (page) => setModal({ page }),
            onAddUnder: (parentId) => setModal({ parentId }),
            onDelete: remove,
            onPublish: publish,
            onStyle: setStyle,
            onOpen: navigate,
            onToggleOpen: (id) => setFolded(new Set(folded.has(id) ? [...folded].filter((other) => other !== id) : [...folded, id])),
          }}
        />
      )}

      {modal && (
        <ItemWindow
          item={modal.page}
          parentId={modal.parentId}
          pages={pages}
          site={site}
          onClose={closeModal}
          onSave={saveItem}
          confirmDiscard={confirmDiscard}
        />
      )}

      {ConfirmDialogMount}
      {ToastMount}
    </div>
  );
}
