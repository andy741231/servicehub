/**
 * A picture, video or sound in the settings: what is there now, and three ways
 * to change it — upload a file, pick one from the library, give an address.
 *
 * `focus` ({ x, y }, in %) with `onFocus`: a click on the picture says what must
 * stay in view when it is cropped, so that needs no picture of its own.
 * `standIn`: the picture in use while this one is empty (a photo for phones).
 */
import { useEffect, useRef, useState } from 'react';
import { Images, Link2, Loader2, Trash2, Upload } from 'lucide-react';
import { KINDS, accepted } from '../files.js';
import { uploadFile } from '../uploadFile.js';
import AssetLibrary from './AssetLibrary';
import FocalPointPicker, { PictureBox } from './FocalPointPicker';
import { inputCls, labelCls } from './inspectorControls';

const button = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-md border text-[13px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60';

export default function ImageField({ label, value, onChange, kind = 'image', focus, onFocus, standIn }) {
  const { an } = KINDS[kind];
  const inputRef = useRef(null);
  const [progress, setProgress] = useState(null); // of an upload: 0 to 1
  const [error, setError] = useState('');
  const [text, setText] = useState(value || '');
  const [showLibrary, setShowLibrary] = useState(false);
  const [broken, setBroken] = useState(false); // the address leads to no picture
  useEffect(() => { setText(value || ''); }, [value]);
  useEffect(() => { setBroken(false); }, [value, standIn]);
  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProgress(0); setError('');
    try {
      onChange((await uploadFile(file, { kind, onProgress: setProgress })).url);
    } catch (problem) {
      setError(problem.message);
    } finally { setProgress(null); }
  };
  const commit = () => { if (text.trim() !== (value || '')) onChange(text.trim() || undefined); };

  const picture = kind === 'image' ? value || standIn : null;
  let shown = null;
  if (value && kind === 'audio') shown = <audio src={value} controls preload="none" className="mb-2 w-full" />;
  else if (value && kind === 'video') shown = <video src={value} muted playsInline preload="metadata" className="mb-2 h-28 w-full rounded-[10px] border border-border bg-surface-raised object-cover" aria-hidden="true" />;
  else if (picture && broken) shown = <p className="mb-2 rounded-[10px] border border-dashed border-border-strong px-3 py-5 text-center text-xs text-muted">No picture at this address.</p>;
  else if (picture) {
    shown = (
      <div className="mb-2">
        <div className="rounded-[10px] border border-border bg-[hsl(var(--text-muted)/0.1)] p-1">
          {focus && onFocus
            ? <FocalPointPicker imageUrl={picture} x={focus.x} y={focus.y} onChange={onFocus} onBroken={() => setBroken(true)} />
            : <PictureBox src={picture} onBroken={() => setBroken(true)} />}
        </div>
        {focus && onFocus && <p className="mt-1 text-[11.5px] text-subtle">Click what must stay in view.</p>}
      </div>
    );
  }

  return (
    <div role="group" aria-label={label}>
      <div className={`${labelCls} mb-1`} aria-hidden="true">{label}</div>
      {shown}
      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={progress !== null}
          aria-label={`${value ? 'Change' : 'Upload'} ${kind}`}
          className={`${button} flex-1 ${value ? 'border-border text-text-base hover:bg-surface-raised' : 'border-primary bg-primary text-primary-foreground hover:bg-primary-hover'}`}
        >
          {progress !== null
            ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Uploading… {Math.round(progress * 100)}%</>
            : <><Upload className={`h-4 w-4 ${value ? 'text-muted' : ''}`} aria-hidden="true" /> {value ? 'Change' : 'Upload'}</>}
        </button>
        <button
          type="button"
          onClick={() => setShowLibrary((v) => !v)}
          aria-expanded={showLibrary}
          title={`Choose ${an} you've already uploaded`}
          className={`${button} flex-1 ${showLibrary ? 'border-primary bg-primary-light text-primary' : 'border-border text-text-base hover:bg-surface-raised'}`}
        >
          <Images className={`h-4 w-4 ${showLibrary ? '' : 'text-muted'}`} aria-hidden="true" /> Library
        </button>
        {value && (
          <button type="button" onClick={() => onChange(undefined)} aria-label={`Remove ${kind}`} title="Remove" className={`${button} w-9 shrink-0 border-border text-muted hover:bg-danger-light hover:text-danger`}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
      {showLibrary && <div className="mt-2"><AssetLibrary kind={kind} selected={value} onPick={(url) => { onChange(url); setShowLibrary(false); }} /></div>}
      <span className="relative mt-1.5 block">
        <Link2 className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle" aria-hidden="true" />
        <input
          className={`${inputCls} !pl-8 !text-[13px]`}
          value={text}
          placeholder={`or paste ${an} address`}
          aria-label={`${label} URL`}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
        />
      </span>
      {error && <p className="mt-1 text-xs text-danger" role="alert">{error}</p>}
      <input ref={inputRef} type="file" accept={accepted(kind)} onChange={upload} className="hidden" aria-hidden="true" tabIndex={-1} />
    </div>
  );
}
