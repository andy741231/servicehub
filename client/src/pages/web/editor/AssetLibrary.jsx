/**
 * The files of one kind that are on the website already, to use one again
 * instead of uploading it twice. In the settings (ImageField) and in the
 * window of the canvas (AddMediaDialog).
 */
import { useCallback, useEffect, useState } from 'react';
import { Loader2, Music, Search } from 'lucide-react';
import api from '../../../utils/api';
import FilePicture from '../FilePicture.jsx';
import { KINDS, findFiles, kindOf, sizeText } from '../files.js';

const MANY = 9; // more than you see at once: then they can be searched

export default function AssetLibrary({ onPick, selected, kind = 'image' }) {
  const [files, setFiles] = useState(null); // null: loading
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState('');

  const load = useCallback(() => {
    setFailed(false);
    api.get('/web/assets')
      .then(({ data }) => setFiles(data.filter((file) => kindOf(file) === kind)))
      .catch(() => setFailed(true));
  }, [kind]);
  useEffect(() => { load(); }, [load]);

  const many = KINDS[kind].many.toLowerCase();
  if (failed) return <p className="py-2 text-xs text-danger" role="alert">Couldn’t load your {many}. <button type="button" onClick={load} className="font-semibold underline">Try again</button></p>;
  if (!files) return <p className="flex items-center gap-2 py-3 text-xs text-muted"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading your {many}…</p>;
  if (!files.length) return <p className="py-2 text-xs text-subtle">No {many} yet. What you upload is kept here.</p>;

  const found = findFiles(files, text);
  const button = 'border-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary';
  const edge = (file) => (selected === file.url ? 'border-primary' : 'border-transparent hover:border-border-strong');
  const props = (file) => ({ type: 'button', onClick: () => onPick(file.url, file), 'aria-label': `Use ${file.originalName}`, 'aria-pressed': selected === file.url, title: file.originalName });
  return (
    <div>
      {files.length > MANY && (
        <div className="relative mb-2">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Find" aria-label="Find by name" className="input-field !py-1.5 !pl-8 !text-[13px]" />
        </div>
      )}
      {!found.length && <p className="py-2 text-xs text-muted">None with that name.</p>}
      <ul className={`max-h-56 overflow-y-auto p-0.5 ${kind === 'audio' ? 'space-y-1' : 'grid grid-cols-3 gap-2'}`} aria-label={`${kind[0].toUpperCase()}${kind.slice(1)} library`}>
        {found.map((file) => (
          <li key={file.id}>
            {kind === 'audio' ? (
              <button {...props(file)} className={`${button} ${edge(file)} flex min-h-[40px] w-full items-center gap-2 rounded-md bg-surface-raised px-2.5 text-left text-[13px] text-text-base`}>
                <Music className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{file.originalName}</span>
                <span className="shrink-0 text-xs text-muted">{sizeText(file.size)}</span>
              </button>
            ) : (
              <button {...props(file)} className={`${button} ${edge(file)} relative block aspect-[4/3] w-full overflow-hidden rounded-md bg-surface-raised`}><FilePicture file={file} small /></button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
