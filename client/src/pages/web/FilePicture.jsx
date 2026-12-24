/**
 * A file as you know it: the whole picture, the start of a video, or an icon
 * with its kind. It fills the box it is in, which has to be `relative`.
 */
import { useState } from 'react';
import { ImageOff, Play } from 'lucide-react';
import { KINDS, formatOf, kindOf } from './files.js';

export default function FilePicture({ file, small = false }) {
  const [broken, setBroken] = useState(false);
  const kind = kindOf(file);
  const fit = 'max-h-full max-w-full rounded-[3px]';
  let shown;
  // What can be seen through lies on a pattern of squares: a white logo shows, too.
  if (kind === 'image' && !broken) shown = <img src={file.preview || file.url} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setBroken(true)} className={`${fit} ${file.mimeType === 'image/jpeg' ? '' : 'see-through'}`} />;
  else if (kind === 'video' && !broken) {
    shown = (
      <>
        <video src={`${file.preview || file.url}#t=0.1`} muted playsInline preload="metadata" tabIndex={-1} onError={() => setBroken(true)} className={fit} />
        <span className={`absolute inset-0 m-auto flex items-center justify-center rounded-full bg-black/60 text-white ${small ? 'h-7 w-7' : 'h-11 w-11'}`}><Play className={small ? 'h-3.5 w-3.5' : 'h-5 w-5'} fill="currentColor" /></span>
      </>
    );
  } else {
    const Icon = broken ? ImageOff : KINDS[kind].Icon;
    shown = (
      <span className="flex flex-col items-center gap-1.5 text-muted">
        <Icon className={small ? 'h-6 w-6' : 'h-10 w-10'} strokeWidth={1.4} />
        <span className={`font-bold tracking-wide ${small ? 'text-[10px]' : 'text-xs'}`}>{broken ? 'Can’t be shown' : formatOf(file)}</span>
      </span>
    );
  }
  return <span aria-hidden="true" className={`absolute flex items-center justify-center ${small ? 'inset-1' : 'inset-3'}`}>{shown}</span>;
}
