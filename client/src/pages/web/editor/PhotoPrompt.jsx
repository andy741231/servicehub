/**
 * PhotoPrompt — for a section (or a Moving layers hero) that is still waiting
 * for its photo or video: a drawn photo behind the content, so the page looks
 * like the picture it was chosen by, and a chip that asks for the real one.
 *
 * Only while editing: Preview and the site show the plain colour until a photo
 * is there. ✕ keeps the plain colour and takes the drawing away.
 */
import { useState } from 'react';
import { ImagePlus, Video, X } from 'lucide-react';
import { samplePhotoBackground } from './samplePhotos';
import AddMediaDialog from './AddMediaDialog';

const TONES = { section: 'var(--editor-section-text)', block: 'var(--editor-block-text)' };

export default function PhotoPrompt({
  kind = 'image',
  dark = 0,          // how much the real one will be darkened, 0–1
  tone = 'section',  // indigo on a section, teal on a block
  bottom = 12,
  zIndex = 1999,
  quiet = false,     // the photo only, no chip (read-only canvas)
  onPick, onSkip, onOpen, onClose,
}) {
  const [asking, setAsking] = useState(false);
  const what = kind === 'video' ? 'video' : 'photo';
  const Icon = kind === 'video' ? Video : ImagePlus;
  const close = () => { setAsking(false); onClose?.(); };
  const part = 'inline-flex h-9 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-current';
  return (
    <>
      <div data-sample-photo="" aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ zIndex: 0, background: samplePhotoBackground(dark) }} />
      {!quiet && (
        <div
          className="site-editor-chrome site-editor-ui absolute left-4 flex items-center rounded-full bg-white p-0.5 shadow-[0_2px_8px_rgba(16,20,30,0.25)]"
          style={{ bottom, zIndex, transformOrigin: 'bottom left', color: `hsl(${TONES[tone]})` }}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <button type="button" className={`${part} gap-2 pl-3.5 pr-2.5 text-[13px] font-semibold hover:bg-surface-raised`} onClick={() => { onOpen?.(); setAsking(true); }} data-one-click="">
            <Icon className="h-4 w-4" aria-hidden="true" /> Add {what}
          </button>
          <button type="button" className={`${part} w-9 text-muted hover:bg-surface-raised`} onClick={onSkip} aria-label={`Leave out the ${what}`} title={`Leave out the ${what}`} data-one-click="">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
      {asking && <AddMediaDialog kind={kind} title={`Add ${what}`} onPick={(url) => { onPick(url); close(); }} onClose={close} />}
    </>
  );
}
