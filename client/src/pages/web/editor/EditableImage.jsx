/**
 * EditableImage — image field on the editor canvas: click to replace, upload
 * or remove; empty images show a placeholder.
 *
 * Uploads go to the site's asset library (POST /web/assets) and the stored,
 * permanent URL is saved. (The previous version saved a temporary blob: URL
 * that only existed in the current browser tab — broken after a reload and
 * on the published site.)
 *
 * The dialog (AddMediaDialog) also lists images already in the library, so an
 * image can be reused without uploading it again.
 */
import { useRef, useState } from 'react';
import { Image as ImageIcon, Edit3, Trash2, Upload, Loader2 } from 'lucide-react';
import AddMediaDialog, { UPLOAD_FAILED, uploadMedia } from './AddMediaDialog';
import { SAMPLE_PHOTO } from './samplePhotos';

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
  placeholder = 'Add image',
  compact = false,         // small icon-only empty state (tight slots like the header logo)
}) {
  const [showControls, setShowControls] = useState(false);
  const [showDialog, setShowDialog] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const fileInputRef = useRef(null);
  // The newest one when an upload ends (see AddMediaDialog).
  const changeRef = useRef(onChange);
  changeRef.current = onChange;

  const open = (e) => {
    e.preventDefault();
    e.stopPropagation();
    onEditingStart?.();
    if (src) setShowControls((v) => !v);
    else setShowDialog(true);
  };
  const close = () => {
    setShowDialog(false);
    setShowControls(false);
    setError(null);
    onEditingEnd?.();
  };
  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const url = await uploadMedia(file);
      changeRef.current(url);
      close();
    } catch (err) {
      console.error('Image upload failed:', err);
      setError(UPLOAD_FAILED);
      setShowDialog(true);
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
            aria-label={placeholder}
            data-editable-image-trigger=""
          >
            {uploading ? <Loader2 className="w-8 h-8 text-subtle animate-spin" /> : <ImageIcon className="w-4 h-4 text-subtle" />}
            <span className="sr-only">{uploading ? 'Uploading…' : placeholder}</span>
          </div>
        ) : (
          // Demo content (Squarespace comparison P3-16): an empty image shows
          // the drawn photo of the section list, so the page looks like the
          // section that was picked, with the editor's "+ Add image" chip on it
          // (UX plan 2.5: editor controls never pass for site content). The
          // site shows nothing.
          <div
            className={`${className} site-editor-chrome relative flex items-center justify-center cursor-pointer group/demo`}
            style={{
              backgroundImage: `url("${SAMPLE_PHOTO}")`, backgroundSize: 'cover', backgroundPosition: 'center', minHeight: 120,
              // Where the photo will cover its slot (a slide), so does this one.
              ...(/\binset-0\b/.test(wrapperClassName) ? { display: 'flex', position: 'absolute', inset: 0, width: '100%', height: '100%', transform: 'none' } : {}),
            }}
            onClick={open}
            onKeyDown={keyOpen}
            role="button"
            tabIndex={0}
            aria-label={placeholder}
            data-demo-image=""
            data-editable-image-trigger=""
          >
            <span className="site-edit-optional group-hover/demo:border-solid" style={{ background: 'hsl(0 0% 100% / .92)' }} data-one-click="">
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
              <button type="button" onClick={() => setShowDialog(true)} className={`${btn} bg-surface text-text-base hover:bg-surface-raised`}>
                <Edit3 className="w-4 h-4" /> Choose…
              </button>
              <button type="button" onClick={() => { onRemove?.(); close(); }} className={`${btn} bg-danger text-white hover:opacity-90`}>
                <Trash2 className="w-4 h-4" /> Remove
              </button>
            </>
          )}
        </div>
      )}

      {showDialog && (
        <AddMediaDialog
          title={src ? 'Replace image' : 'Add image'}
          current={src}
          error={error}
          onPick={(url) => { onChange(url); close(); }}
          onClose={close}
        />
      )}

      <input ref={fileInputRef} type="file" accept="image/*" onChange={upload} className="hidden" aria-hidden="true" tabIndex={-1} />
    </div>
  );
}
