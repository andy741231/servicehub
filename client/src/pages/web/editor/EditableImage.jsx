/**
 * EditableImage — image field on the editor canvas: click to replace, upload
 * or remove; empty images show a placeholder.
 *
 * Uploads go to the site's asset library (POST /web/assets) and the stored,
 * permanent URL is saved. (The previous version saved a temporary blob: URL
 * that only existed in the current browser tab — broken after a reload and
 * on the published site.)
 *
 * The dialog also lists images already in the library (AssetLibrary), so an
 * image can be reused without uploading it again.
 */
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Image as ImageIcon, Edit3, Trash2, Upload, Loader2 } from 'lucide-react';
import api from '../../../utils/api';
import AssetLibrary from './AssetLibrary';

// A neutral sample photo for empty images (editor only — see the empty state).
const DEMO_PHOTO = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dfe6ee"/><stop offset="1" stop-color="#eef1f4"/></linearGradient></defs><rect width="400" height="260" fill="url(#s)"/><circle cx="300" cy="78" r="26" fill="#f3e6c8"/><path d="M0 200 110 118l70 56 52-36 168 122H0z" fill="#c3cdd8"/><path d="M0 260 0 226l90-48 80 44 70-30 160 68z" fill="#aab7c4"/></svg>')}")`;

export default function EditableImage({
  src,
  alt,
  onChange,
  onRemove,
  onEditingStart,
  onEditingEnd,
  className = '',
  style,
  wrapperClassName = '', // replaces the default `relative` wrapper (must position the overlay)
  placeholder = 'Click to add image',
  compact = false,         // small icon-only empty state (tight slots like the header logo)
}) {
  const [showControls, setShowControls] = useState(false);
  const [showUrlDialog, setShowUrlDialog] = useState(false);
  const [tempUrl, setTempUrl] = useState(src || '');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const fileInputRef = useRef(null);

  const open = (e) => {
    e.preventDefault();
    e.stopPropagation();
    onEditingStart?.();
    if (src) setShowControls((v) => !v);
    else { setTempUrl(''); setShowUrlDialog(true); }
  };
  const close = () => {
    setShowUrlDialog(false);
    setShowControls(false);
    setError(null);
    onEditingEnd?.();
  };
  const saveUrl = () => {
    const url = tempUrl.trim();
    if (!url) return;
    onChange(url);
    close();
  };
  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const { data } = await api.post('/web/assets', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      onChange(data.url);
      close();
    } catch (err) {
      console.error('Image upload failed:', err);
      setError('Upload failed — check the file type and size, then try again.');
      setShowUrlDialog(true);
    } finally {
      setUploading(false);
    }
  };

  const keyOpen = (e) => { if (e.key === 'Enter' || e.key === ' ') open(e); };
  const btn = 'px-3 py-2 min-h-[40px] rounded-md flex items-center gap-1.5 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-primary';

  return (
    <div className={wrapperClassName || 'relative'}>
      {src ? (
        <img
          src={src}
          alt={alt || ''}
          style={style}
          className={`${className} cursor-pointer hover:opacity-90 transition-opacity`}
          onClick={open}
          onKeyDown={keyOpen}
          role="button"
          tabIndex={0}
          aria-label={`Edit image${alt ? `: ${alt}` : ''}`}
          data-editable-image-trigger=""
        />
      ) : (
        compact ? (
          <div
            className={`${className} site-editor-chrome border-2 border-dashed border-border flex flex-col items-center justify-center cursor-pointer hover:border-primary hover:bg-primary-light transition-colors`}
            onClick={open}
            onKeyDown={keyOpen}
            role="button"
            tabIndex={0}
            aria-label={`Add image: ${placeholder}`}
            data-editable-image-trigger=""
          >
            {uploading ? <Loader2 className="w-8 h-8 text-subtle animate-spin" /> : <ImageIcon className="w-4 h-4 text-subtle" />}
            <span className="sr-only">{uploading ? 'Uploading…' : placeholder}</span>
          </div>
        ) : (
          // Demo content (Squarespace comparison P3-16): an empty image shows a
          // neutral sample photo, so the layout reads like the finished page,
          // with the editor's "+ Add image" chip on it (UX plan 2.5: editor
          // controls never pass for site content). The site shows nothing.
          <div
            className={`${className} site-editor-chrome relative flex items-center justify-center cursor-pointer group/demo`}
            style={{ backgroundImage: DEMO_PHOTO, backgroundSize: 'cover', backgroundPosition: 'center', minHeight: 120 }}
            onClick={open}
            onKeyDown={keyOpen}
            role="button"
            tabIndex={0}
            aria-label={`Add image: ${placeholder}`}
            data-demo-image=""
            data-editable-image-trigger=""
          >
            <span className="site-edit-optional group-hover/demo:border-solid" style={{ background: 'hsl(0 0% 100% / .92)' }}>
              {uploading ? <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" /> : <ImageIcon className="w-3 h-3" aria-hidden="true" />}
              {uploading ? 'Uploading…' : placeholder}
            </span>
          </div>
        )
      )}

      {src && (showControls || uploading) && (
        <div className="site-editor-chrome absolute inset-0 bg-black/50 flex items-center justify-center gap-2" onMouseDown={(e) => e.stopPropagation()}>
          {uploading ? (
            <span className="text-white text-sm flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Uploading…</span>
          ) : (
            <>
              <button type="button" onClick={() => fileInputRef.current?.click()} className={`${btn} bg-surface text-text-base hover:bg-surface-raised`}>
                <Upload className="w-4 h-4" /> Upload
              </button>
              <button type="button" onClick={() => { setTempUrl(src || ''); setShowUrlDialog(true); }} className={`${btn} bg-surface text-text-base hover:bg-surface-raised`}>
                <Edit3 className="w-4 h-4" /> Choose…
              </button>
              <button type="button" onClick={() => { onRemove?.(); close(); }} className={`${btn} bg-danger text-white hover:opacity-90`}>
                <Trash2 className="w-4 h-4" /> Remove
              </button>
            </>
          )}
        </div>
      )}

      {/* Dialog in the editor window (a fixed overlay inside the canvas iframe
          would centre on the whole page, not the screen). */}
      {showUrlDialog && createPortal(
        <div
          className="fixed inset-0 bg-black/40 flex items-center justify-center z-[9999]"
          onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}
          onKeyDown={(e) => { if (e.key === 'Escape') close(); }}
        >
          <div className="bg-surface rounded-2xl shadow-2xl p-6 max-w-md w-full mx-4" role="dialog" aria-modal="true" aria-labelledby="image-dialog-title">
            <h3 id="image-dialog-title" className="text-lg font-semibold text-text-base mb-4">{src ? 'Replace image' : 'Add image'}</h3>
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
                <AssetLibrary selected={src} onPick={(url) => { onChange(url); close(); }} />
              </div>
              <div className="text-center text-xs text-subtle">or paste an image address</div>
              <label className="block">
                <span className="sr-only">Image URL</span>
                <input
                  type="url"
                  value={tempUrl}
                  onChange={(e) => setTempUrl(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); saveUrl(); } }}
                  className="w-full px-3 py-2.5 border border-border-strong rounded-md bg-surface text-text-base focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="https://example.com/image.jpg"
                  autoFocus
                />
              </label>
              {error && <p className="text-sm text-danger" role="alert">{error}</p>}
              <div className="flex gap-2 justify-end">
                <button type="button" onClick={close} className={`${btn} text-muted hover:bg-surface-raised`}>Cancel</button>
                <button type="button" onClick={saveUrl} disabled={!tempUrl.trim() || uploading} className={`${btn} bg-primary text-primary-foreground hover:bg-primary-hover disabled:opacity-50`}>
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}

      <input ref={fileInputRef} type="file" accept="image/*" onChange={upload} className="hidden" aria-hidden="true" tabIndex={-1} />
    </div>
  );
}
