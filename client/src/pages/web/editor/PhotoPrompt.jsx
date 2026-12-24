/**
 * PhotoPrompt — for a section (or a Parallax block) that is still waiting
 * for its photo or video: a drawn photo behind the content, so the page looks
 * like the picture it was chosen by, and a chip that asks for the real one.
 *
 * Only while editing: Preview and the site show the plain colour until a photo
 * is there. ✕ keeps the plain colour and takes the drawing away.
 */
import { useRef, useState } from 'react';
import { ImagePlus, Video, X } from 'lucide-react';
import { samplePhotoBackground } from './samplePhotos';
import AddMediaDialog from './AddMediaDialog';
import CornerChip from './fluid/CornerChip';
import { ICON_BUTTON, TEXT_BUTTON } from './fluid/pageControls';

/** The drawn photo. `dark`: how much the real one will be darkened, 0–1. */
export const SamplePhoto = ({ dark = 0 }) => (
  <div data-sample-photo="" aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ zIndex: 0, background: samplePhotoBackground(dark) }} />
);

export default function PhotoPrompt({
  kind = 'image',
  dark = 0,
  drawn = true,  // false: the drawn photo is somewhere else (behind a section with a shaped edge)
  quiet = false, // the photo only, no chip (read-only canvas)
  tone = 'section',
  onPick, onSkip, onOpen, onClose,
  ...chip
}) {
  const [asking, setAsking] = useState(false);
  const addRef = useRef(null);
  const what = kind === 'video' ? 'video' : 'photo';
  const Icon = kind === 'video' ? Video : ImagePlus;
  const close = () => { setAsking(false); onClose?.(); };
  return (
    <>
      {drawn && <SamplePhoto dark={dark} />}
      {!quiet && (
        <CornerChip tone={tone} {...chip}>
          <button ref={addRef} type="button" className={TEXT_BUTTON} style={{ color: `hsl(var(--editor-${tone}-text))` }} onClick={() => { onOpen?.(); setAsking(true); }} data-one-click="">
            <Icon className="h-4 w-4" aria-hidden="true" /> Add {what}
          </button>
          <button type="button" className={`${ICON_BUTTON} !text-muted`} onClick={onSkip} aria-label={`Leave out the ${what}`} title={`Leave out the ${what}`} data-one-click="">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </CornerChip>
      )}
      {asking && <AddMediaDialog kind={kind} title={`Add ${what}`} onPick={(url) => { onPick(url); close(); }} onClose={() => { close(); addRef.current?.focus({ preventScroll: true }); }} />}
    </>
  );
}
