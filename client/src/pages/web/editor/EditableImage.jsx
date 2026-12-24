/**
 * EditableImage — a picture on the editor canvas. Clicking it, or "Replace
 * image" in the block's bar, opens the window that adds, replaces or removes it
 * (AddMediaDialog). An empty one shows a drawn photo with an Add button.
 *
 * `data-editable-media` is what the button in the bar is called (FluidBlock).
 */
import { useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import AddMediaDialog from './AddMediaDialog';
import { SAMPLE_PHOTO } from './samplePhotos';

export default function EditableImage({
  field,                   // its path in the block's content
  src,
  alt,
  onChange,
  onRemove,
  onEditingStart,
  onEditingEnd,
  className = '',
  style,
  wrapperClassName = '', // replaces the default `relative` wrapper
  placeholder = 'Add image',
  empty,                   // what visitors see without a picture (the letter of a logo): click it to add one
  quiet = false,           // nothing on the page while empty: the bar has "Add image"
  underWords = false,      // words lie over it: its Add button is in a corner, above them
}) {
  const [asking, setAsking] = useState(false);
  const open = (e) => {
    e.preventDefault();
    e.stopPropagation();
    onEditingStart?.();
    setAsking(true);
  };
  const close = () => {
    setAsking(false);
    onEditingEnd?.(true);
  };
  const button = {
    onClick: open,
    onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') open(e); },
    role: 'button',
    tabIndex: 0,
  };
  const addButton = (
    <span className="site-edit-optional group-hover/demo:border-solid" style={{ background: 'hsl(0 0% 100% / .92)' }} data-one-click="">
      <ImageIcon className="w-3 h-3" aria-hidden="true" /> {placeholder}
    </span>
  );

  return (
    <div className={wrapperClassName || 'relative'} data-field={field}>
      {src ? (
        <img
          src={src}
          alt={alt || ''}
          style={style}
          className={`${className} cursor-pointer hover:opacity-90 transition-opacity`}
          {...button}
          aria-label={`Edit image${alt ? `: ${alt}` : ''}`}
          data-editable-media="Replace image"
        />
      ) : quiet ? (
        <span className="site-editor-chrome sr-only" {...button} tabIndex={-1} data-editable-media="Add image">{placeholder}</span>
      ) : (
        empty ? (
          <>
            {empty}
            <span
              className="site-editor-chrome absolute inset-0 flex cursor-pointer items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition-opacity hover:opacity-100 focus:outline-none focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-primary"
              {...button}
              aria-label={placeholder}
              title={placeholder}
            >
              <ImageIcon className="h-4 w-4" aria-hidden="true" />
            </span>
          </>
        ) : (
          // Demo content (Squarespace comparison P3-16): an empty image shows
          // the drawn photo of the section list, so the page looks like the
          // section that was picked, with the editor's "+ Add image" chip on it
          // (UX plan 2.5: editor controls never pass for site content). The
          // site shows nothing.
          <>
          <div
            className={`${className} site-editor-chrome relative flex items-center justify-center cursor-pointer group/demo`}
            style={{
              backgroundImage: `url("${SAMPLE_PHOTO}")`, backgroundSize: 'cover', backgroundPosition: 'center', minHeight: 120,
              // Where the photo will cover its slot (a slide), so does this one.
              ...(/\binset-0\b/.test(wrapperClassName) ? { display: 'flex', position: 'absolute', inset: 0, width: '100%', height: '100%', transform: 'none' } : {}),
            }}
            {...button}
            aria-label={placeholder}
            data-demo-image=""
          >
            {!underWords && addButton}
          </div>
          {underWords && <span className="site-editor-chrome site-edit-corner" onClick={open} aria-hidden="true">{addButton}</span>}
          </>
        )
      )}

      {asking && (
        <AddMediaDialog
          title={src ? 'Replace image' : 'Add image'}
          current={src}
          onPick={(url) => { onChange(url); close(); }}
          onRemove={src ? () => { onRemove(); close(); } : undefined}
          onClose={close}
        />
      )}
    </div>
  );
}
