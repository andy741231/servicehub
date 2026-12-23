/**
 * AddMediaDialog — "Add image", "Replace image", "Add video": upload a file,
 * pick one that is already on the site, or paste an address.
 *
 * It opens in the editor window, also for something on the canvas: a fixed
 * overlay inside the canvas iframe would centre on the whole page, not on the
 * screen.
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Upload, Loader2 } from 'lucide-react';
import api from '../../../utils/api';
import AssetLibrary from './AssetLibrary';

const KINDS = {
  image: { accept: 'image/*', an: 'an image', field: 'Image URL', example: 'https://example.com/image.jpg' },
  video: { accept: 'video/mp4,video/webm', an: 'a video', field: 'Video URL', example: 'https://example.com/video.mp4' },
};

export const UPLOAD_FAILED = 'Upload failed — check the file type and size, then try again.';

/** Stores a file in the site's library (POST /web/assets) → its permanent address. */
export async function uploadMedia(file) {
  const form = new FormData();
  form.append('file', file);
  const { data } = await api.post('/web/assets', form, { headers: { 'Content-Type': 'multipart/form-data' } });
  return data.url;
}

const btn = 'px-3 py-2 min-h-[40px] rounded-md flex items-center gap-1.5 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-primary';

export default function AddMediaDialog({ kind = 'image', title = `Add ${kind}`, current, example, error: startError = null, onPick, onClose }) {
  const { accept, an, field, example: usual } = KINDS[kind];
  const [address, setAddress] = useState(current || '');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(startError);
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
    setUploading(true);
    setError(null);
    try {
      const url = await uploadMedia(file);
      if (openRef.current) pickRef.current(url);
    } catch (err) {
      console.error('Upload failed:', err);
      setError(UPLOAD_FAILED);
      setUploading(false);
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
            {uploading ? 'Uploading…' : 'Upload from your computer'}
          </button>
          <div>
            <div className="text-xs font-medium text-muted mb-1.5">Or choose from the library</div>
            <AssetLibrary kind={kind} selected={current} onPick={(url) => onPick(url)} />
          </div>
          <div className="text-center text-xs text-subtle">or paste {an} address</div>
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
          {error && <p className="text-sm text-danger" role="alert">{error}</p>}
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={onClose} className={`${btn} text-muted hover:bg-surface-raised`}>Cancel</button>
            <button type="button" onClick={save} disabled={!address.trim() || uploading} className={`${btn} bg-primary text-primary-foreground hover:bg-primary-hover disabled:opacity-50`}>
              Save
            </button>
          </div>
        </div>
        <input ref={fileInputRef} type="file" accept={accept} onChange={upload} className="hidden" aria-hidden="true" tabIndex={-1} />
      </div>
    </div>,
    document.body,
  );
}
