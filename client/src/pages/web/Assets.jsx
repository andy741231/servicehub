/**
 * Assets: the website's images, videos, sound and documents. Each shows itself,
 * its name and where it is used; a click opens its window. New ones come by the
 * Upload button, or dropped anywhere on this screen.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { AlertCircle, Images, Search, Upload, X } from 'lucide-react';
import { MAX_FILE_BYTES, kindOfFile } from 'shared/webFiles.js';
import api from '../../utils/api';
import { useConfirm } from '../../components/Dialog';
import { useToast } from '../../components/Toast';
import FilePicture from './FilePicture.jsx';
import FileWindow from './FileWindow.jsx';
import { SHOW, accepted, deleteQuestion, findFiles, isUsed, sizeText, usedText, whyNot } from './files.js';
import { uploadFile } from './uploadFile.js';

const GRID = 'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 2xl:grid-cols-5';
const TILE = 'block w-full overflow-hidden rounded-card border bg-surface text-left shadow-sm';
const PICTURE = 'relative block aspect-[4/3] border-b border-border bg-surface-raised';
const WORDS = 'block px-3 py-2.5';
const LINE = 'mt-0.5 flex justify-between gap-2 text-[13px] text-muted';

function Tile({ file, onOpen }) {
  return (
    <li>
      <button type="button" data-file={file.id} onClick={onOpen} className={`${TILE} border-border transition-[border-color,box-shadow] hover:border-primary hover:shadow-md focus:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary`}>
        <span className={PICTURE}><FilePicture file={file} /></span>
        <span className={WORDS}>
          <span className="block truncate text-sm font-semibold text-text-base" title={file.originalName}>{file.originalName}</span>
          <span className={LINE}><span className="truncate">{usedText(file.usedOn)}</span><span className="shrink-0 max-sm:hidden">{sizeText(file.size)}</span></span>
        </span>
      </button>
    </li>
  );
}

/** One on its way, where it will be. `progress`: undefined while others go first. */
function Coming({ item: { file, preview, progress } }) {
  const percent = Math.round((progress || 0) * 100);
  return (
    <li className={`${TILE} border-dashed border-border-strong`}>
      <span className={PICTURE}>
        <span className="opacity-50"><FilePicture file={{ originalName: file.name, mimeType: file.type, preview }} /></span>
        <span className="absolute inset-x-0 bottom-0 h-1 bg-border" aria-hidden="true"><span className="block h-full bg-primary transition-[width]" style={{ width: `${percent}%` }} /></span>
      </span>
      <span className={WORDS}>
        <span className="block truncate text-sm font-semibold text-text-base">{file.name}</span>
        <span className={LINE}><span className="truncate">{progress === undefined ? 'Waiting' : percent < 100 ? `Uploading… ${percent}%` : 'Almost there…'}</span><span className="shrink-0">{sizeText(file.size)}</span></span>
      </span>
    </li>
  );
}

let count = 0;

export default function Assets() {
  const [files, setFiles] = useState(null); // null: not here yet
  const [failed, setFailed] = useState(false);
  const [coming, setComing] = useState([]); // { key, file, preview, progress, problem, again }
  const [search, setSearch] = useState('');
  const [show, setShow] = useState('all');
  const [openId, setOpenId] = useState(null);
  const [dropping, setDropping] = useState(false);
  const [added, setAdded] = useState(0);
  const inputRef = useRef(null);
  const searchRef = useRef(null);
  const uploadRef = useRef(null);
  const { confirmDialog, ConfirmDialogMount } = useConfirm();
  const { toast, ToastMount } = useToast();

  const load = useCallback(() => {
    setFailed(false);
    return api.get('/web/assets?use=1')
      .then(({ data }) => setFiles((list) => [...(list || []).filter((mine) => !data.some((file) => file.id === mine.id)), ...data])) // one may have been added meanwhile
      .catch(() => setFailed(true));
  }, []);
  useEffect(() => { load(); }, [load]);

  const onItsWay = coming.filter((item) => !item.problem);
  const refused = coming.filter((item) => item.problem);
  const uploading = onItsWay.length > 0;

  // ── New ones, one after the other ────────────────────────────────────────
  const queue = useRef(Promise.resolve());
  const previews = useRef([]);
  useEffect(() => () => previews.current.forEach((url) => URL.revokeObjectURL(url)), []);
  const change = (key, patch) => setComing((list) => list.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  const forget = (key) => setComing((list) => list.filter((item) => item.key !== key));
  const send = ({ key, file, preview }) => {
    change(key, { problem: '', progress: undefined });
    queue.current = queue.current.then(async () => {
      change(key, { progress: 0 });
      try {
        const stored = await uploadFile(file, { onProgress: (progress) => change(key, { progress }) });
        setFiles((list) => [{ ...stored, usedOn: [], preview }, ...(list || [])]);
        setAdded((n) => n + 1);
        forget(key);
      } catch (error) { change(key, { problem: error.message, again: error.again }); }
    });
  };
  const add = (picked) => {
    const seen = (file) => /image|video/.test(kindOfFile(file.type)) && !whyNot(file);
    const items = [...picked].map((file) => ({ key: (count += 1), file, preview: seen(file) ? URL.createObjectURL(file) : undefined }));
    if (!items.length) return;
    previews.current.push(...items.map((item) => item.preview).filter(Boolean));
    if (!uploading) setAdded(0);
    setSearch('');
    setShow('all'); // so you see them come
    setComing((list) => [...list, ...items]);
    items.forEach(send);
  };
  useEffect(() => {
    if (!uploading) return undefined;
    const stay = (event) => event.preventDefault();
    window.addEventListener('beforeunload', stay);
    return () => window.removeEventListener('beforeunload', stay);
  }, [uploading]);

  // Dropped anywhere on the screen, unless a file's window is over it.
  const addRef = useRef(add);
  addRef.current = openId || failed ? null : add;
  useEffect(() => {
    let timer = 0;
    const isFiles = (event) => event.dataTransfer?.types.includes('Files');
    const over = (event) => {
      if (!isFiles(event)) return;
      event.preventDefault();
      if (!addRef.current) { event.dataTransfer.dropEffect = 'none'; return; }
      setDropping(true);
      clearTimeout(timer);
      timer = setTimeout(() => setDropping(false), 600); // it keeps coming while they are over the window
    };
    const drop = (event) => {
      if (!isFiles(event)) return;
      event.preventDefault();
      clearTimeout(timer);
      setDropping(false);
      addRef.current?.(event.dataTransfer.files);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => { clearTimeout(timer); window.removeEventListener('dragover', over); window.removeEventListener('drop', drop); };
  }, []);

  // ── The ones that are here ───────────────────────────────────────────────
  const rename = async (file, name) => {
    try {
      await api.patch(`/web/assets/${file.id}`, { name });
      setFiles((list) => list.map((other) => (other.id === file.id ? { ...other, originalName: name } : other)));
      return true;
    } catch {
      toast(`Couldn’t rename “${file.originalName}”. Please try again.`, 'error');
      return false;
    }
  };

  const remove = async (file, known) => {
    for (let use = known; ;) {
      const sure = await confirmDialog({ title: `Delete “${file.originalName}”?`, message: deleteQuestion(use), confirmLabel: 'Delete', variant: 'danger' });
      if (!sure) return;
      try {
        await api.delete(`/web/assets/${file.id}${isUsed(use) ? '?used=ok' : ''}`);
        break;
      } catch (error) {
        const { status, data } = error.response || {};
        if (status === 404) break; // it is gone already
        if (data?.code !== 'IN_USE') { toast(`Couldn’t delete “${file.originalName}”. Please try again.`, 'error'); return; }
        use = data; // used since you looked
      }
    }
    const at = found.indexOf(file);
    const next = found[at + 1] || found[at - 1];
    flushSync(() => { setOpenId(null); setAdded(0); setFiles((list) => list.filter((other) => other.id !== file.id)); });
    // The keyboard goes to the next one instead of back to the top of the screen.
    (next ? document.querySelector(`[data-file="${next.id}"]`) : searchRef.current || uploadRef.current)?.focus();
    toast(`“${file.originalName}” is deleted.`);
  };

  const narrow = (text, kind = show) => { setSearch(text); setShow(kind); setAdded(0); };
  const found = findFiles(files || [], search, show);
  const narrowed = search.trim() || show !== 'all';
  const open = files?.find((file) => file.id === openId);
  const empty = files?.length === 0 && !coming.length;
  const status = uploading ? `Uploading ${onItsWay.length === 1 ? '1 file' : `${onItsWay.length} files`}…`
    : narrowed ? `${found.length} of ${files.length} files`
      : added ? `${added === 1 ? '1 file' : `${added} files`} added` : '';
  const uploadButton = <button ref={uploadRef} type="button" onClick={() => inputRef.current.click()} className="btn-primary min-h-[42px]"><Upload className="h-4 w-4" />Upload</button>;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      <input ref={inputRef} type="file" multiple accept={accepted()} className="hidden" aria-label="Files to upload" tabIndex={-1} onChange={(event) => { add(event.target.files); event.target.value = ''; }} />
      {!empty && !failed && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          {files?.length > 0 && (
            <>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input ref={searchRef} type="search" value={search} onChange={(event) => narrow(event.target.value)} className="input-field has-icon min-h-[42px]" aria-label="Find by name" placeholder="Find" />
              </div>
              <div>
                <select value={show} onChange={(event) => narrow(search, event.target.value)} className="input-field min-h-[42px]" aria-label="Show">
                  {SHOW.map(([value, label]) => <option key={value} value={value}>{label}{value === 'all' ? '' : ` (${findFiles(files, '', value).length})`}</option>)}
                </select>
              </div>
            </>
          )}
          <p role="status" className="text-sm text-muted">{status}</p>
          <div className="ml-auto">{uploadButton}</div>
        </div>
      )}

      {refused.length > 0 && (
        <div role="alert" className="mb-5 space-y-2">
          {refused.map((item) => (
            <div key={item.key} className="flex items-center gap-3 rounded-base bg-danger-light py-1.5 pl-4 pr-1.5 text-sm text-danger-strong">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1 py-1.5 [overflow-wrap:anywhere]">{item.problem}</span>
              {item.again && <button type="button" onClick={() => send(item)} className="btn-secondary shrink-0">Try again</button>}
              <button type="button" onClick={() => forget(item.key)} aria-label="Dismiss" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-base hover:bg-danger/10"><X className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
      )}

      {failed ? (
        <div className="empty-state" role="alert">
          <AlertCircle className="mx-auto mb-3 h-12 w-12 text-danger" />
          <p className="font-semibold text-muted">Couldn’t load your files</p>
          <p className="mt-1 text-sm text-muted">They are still there. Check your connection and try again.</p>
          <button type="button" onClick={load} className="btn-primary mt-4">Try again</button>
        </div>
      ) : !files && !coming.length ? (
        <ul className={`${GRID} animate-pulse`} aria-label="Loading">{[1, 2, 3, 4].map((i) => <li key={i} className="aspect-[4/3.9] rounded-card bg-surface-raised" />)}</ul>
      ) : empty ? (
        <div className="empty-state">
          <Images className="mx-auto mb-3 h-12 w-12 text-muted" />
          <p className="font-semibold text-muted">No files yet</p>
          <p className="mb-4 mt-1 text-sm text-muted">Images, videos, audio and documents for your website.<span className="max-sm:hidden"> Drop them here, or pick them from your computer.</span></p>
          {uploadButton}
        </div>
      ) : narrowed && !found.length ? (
        <div className="empty-state">
          <p className="font-semibold text-muted">No files match</p>
          <button type="button" onClick={() => { narrow('', 'all'); searchRef.current.focus(); }} className="btn-secondary mt-4">Show all files</button>
        </div>
      ) : (
        <>
          <ul className={GRID} aria-label="Files">
            {onItsWay.map((item) => <Coming key={item.key} item={item} />)}
            {found.map((file) => <Tile key={file.id} file={file} onOpen={() => setOpenId(file.id)} />)}
          </ul>
          <p className="mt-6 text-[13px] text-muted"><span className="max-sm:hidden">You can also drop files anywhere on this screen. </span>Images, videos, audio, PDF, Word, Excel and PowerPoint, up to {sizeText(MAX_FILE_BYTES)} each.</p>
        </>
      )}

      {dropping && (
        <div className="pointer-events-none fixed inset-3 z-[60] flex items-center justify-center rounded-2xl border-2 border-dashed border-primary bg-surface/90">
          <p className="flex items-center gap-3 text-lg font-semibold text-text-base"><Upload className="h-6 w-6 text-primary" />Drop to upload</p>
        </div>
      )}
      {open && <FileWindow key={open.id} file={open} onRename={(name) => rename(open, name)} onDelete={(use) => remove(open, use)} onClose={() => setOpenId(null)} />}
      {ConfirmDialogMount}
      {ToastMount}
    </div>
  );
}
