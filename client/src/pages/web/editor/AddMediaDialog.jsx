/**
 * AddMediaDialog — "Add image", "Replace image", "Add video": upload a file,
 * pick one that is already on the site, paste an address, or remove what is
 * there (`onRemove`).
 *
 * It opens in the editor window, also for something on the canvas: a fixed
 * overlay inside the canvas iframe would centre on the whole page, not on the
 * screen.
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Upload, Loader2, Trash2 } from 'lucide-react';
import { KINDS, accepted } from '../files.js';
import { uploadFile } from '../uploadFile.js';
import AssetLibrary from './AssetLibrary';

const ADDRESS = {
  image: { field: 'Image URL', usual: 'https://example.com/image.jpg' },
  video: { field: 'Video URL', usual: 'https://example.com/video.mp4' },
};

const btn = 'px-3 py-2 min-h-[40px] rounded-md flex items-center gap-1.5 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-primary';

export default function AddMediaDialog({ kind = 'image', title = `Add ${kind}`, current, example, onPick, onRemove, onClose }) {
  const { field, usual } = ADDRESS[kind];
  const [address, setAddress] = useState(current || '');
  const [progress, setProgress] = useState(null); // of an upload: 0 to 1
  const uploading = progress !== null;
  const [error, setError] = useState(null);
  const fileInputRef = useRef(null);
  // An upload takes a while: hand the address to the newest onPick, not to the
  // one from when it began, which would put back what has changed since.
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  // Cancelled while uploading: the file stays in the library, nothing changes.
  const openRef = useRef(false);
  useEffect(() => { openRef.current = true; return () => { openRef.current = false; }; }, []);

  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProgress(0);
    setError(null);
    try {
      const { url } = await uploadFile(file, { kind, onProgress: setProgress });
      if (openRef.current) pickRef.current(url);
    } catch (problem) {
      setError(problem.message);
      setProgress(null);
    }
  };
  const save = () => { if (address.trim()) onPick(address.trim()); };

  return createPortal(
    <div
      className="fixed inset-0 bg-black/40 flex items-center justify-center z-[9999]"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}
    >
      <div className="bg-surface rounded-2xl shadow-2xl p-6 max-w-md w-full mx-4" role="dialog" aria-modal="true" aria-labelledby="media-dialog-title">
        <h3 id="media-dialog-title" className="text-lg font-semibold text-text-base mb-4">{title}</h3>
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className={`${btn} w-full justify-center bg-primary text-primary-foreground hover:bg-primary-hover disabled:opacity-60`}
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            {uploading ? `Uploading… ${Math.round(progress * 100)}%` : 'Upload from your computer'}
          </button>
          {error && <p className="text-sm text-danger" role="alert">{error}</p>}
          <div>
            <div className="text-xs font-medium text-muted mb-1.5">Or choose from the library</div>
            <AssetLibrary kind={kind} selected={current} onPick={(url) => onPick(url)} />
          </div>
          <div className="text-center text-xs text-subtle">or paste {KINDS[kind].an} address</div>
          <label className="block">
            <span className="sr-only">{field}</span>
            <input
              type="url"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } }}
              className="w-full px-3 py-2.5 border border-border-strong rounded-md bg-surface text-text-base focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder={example || usual}
              autoFocus
            />
          </label>
          <div className="flex gap-2 justify-end">
            {onRemove && (
              <button type="button" onClick={onRemove} disabled={uploading} className={`${btn} -ml-3 mr-auto text-danger hover:bg-surface-raised disabled:opacity-50`}>
                <Trash2 className="w-4 h-4" aria-hidden="true" /> Remove
              </button>
            )}
            <button type="button" onClick={onClose} className={`${btn} text-muted hover:bg-surface-raised`}>Cancel</button>
            <button type="button" onClick={save} disabled={!address.trim() || uploading} className={`${btn} bg-primary text-primary-foreground hover:bg-primary-hover disabled:opacity-50`}>
              Save
            </button>
          </div>
        </div>
        <input ref={fileInputRef} type="file" accept={accepted(kind)} onChange={upload} className="hidden" aria-hidden="true" tabIndex={-1} />
      </div>
    </div>,
    document.body,
  );
}
