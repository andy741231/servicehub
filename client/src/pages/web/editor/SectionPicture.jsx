/**
 * SectionPicture — a ready-made (or saved) section, drawn small, as wide as
 * the box it is in.
 *
 * It is the real thing: the site's own components in the site's colours and
 * fonts, scaled down, so the picture is what gets added. All pictures of a list
 * have the same `shape`, whatever the section's height: the section fills the
 * picture and its content sits in the middle.
 *
 * It holds real buttons and links (all switched off), so the button that adds
 * the section goes over it, never around it: PICTURE_BUTTON.
 */
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import SiteSections, { sectionOverlayAlpha } from '../../../site/SiteSections';
import { samplePhotoBackground } from './samplePhotos';
import { missingMedia } from './editorUtils';
import { pictureSection } from './sectionTemplates';
import { useSize } from '../useSize';

export const PICTURE_SHAPE = 145 / 274; // height / width

/** For the button over a card with a picture in it (the card is `relative`). */
export const PICTURE_BUTTON = 'absolute inset-0 h-full w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--editor-section))]';

/** What a still picture can't show: a video that plays, layers that move. */
const MARKS = {
  video: <path d="M250 13.5v15l12.5-7.5z" strokeLinejoin="round" />,
  layers: <><path d="M24 107V54M16 62l8-8 8 8" /><path d="M251 102V78M244 85l7-7 7 7" /></>,
};

/** `widest`: the page width (px) up to which content that is too high is drawn smaller. */
export default function SectionPicture({ template, themeStyle, shape = PICTURE_SHAPE, widest = 1600 }) {
  const [boxRef, { width }] = useSize();

  // The width of the page it is drawn on. Content that doesn't fit the shape
  // gets a wider page, so it comes out smaller.
  const [page, setPage] = useState(template.pictureWidth || 900);
  const tall = Math.round(page * shape);
  const pageRef = useRef(null);
  useLayoutEffect(() => {
    const el = pageRef.current;
    if (!el) return undefined;
    const fit = () => setPage((w) => (el.scrollHeight > Math.round(w * shape) + 4 && w < widest ? Math.min(widest, Math.round(w * 1.14)) : w));
    fit();
    // The site's fonts can arrive after the first look.
    const fonts = el.ownerDocument.fonts;
    fonts?.addEventListener?.('loadingdone', fit);
    return () => fonts?.removeEventListener?.('loadingdone', fit);
  }, [page, width > 0, shape, widest]); // eslint-disable-line react-hooks/exhaustive-deps

  const section = useMemo(() => pictureSection(template), [template]);
  const waiting = missingMedia(section);
  return (
    <div ref={boxRef} className="section-picture relative w-full overflow-hidden text-left font-normal" style={{ aspectRatio: 1 / shape }} data-page-width={page} aria-hidden="true" inert="">
      {width > 0 && <div ref={pageRef} style={{ width: page, height: tall, transform: `scale(${width / page})`, transformOrigin: 'top left', pointerEvents: 'none', '--canvas-vh': `${tall / 100}px`, '--canvas-vw': `${page / 100}px` }}>
        <div className="public-site site-editor bg-surface text-text-base" style={themeStyle}>
          {waiting && (
            <div className="absolute inset-0" style={{ background: samplePhotoBackground(sectionOverlayAlpha(section.fluidConfig)) }} />
          )}
          <div className="relative">
            <SiteSections pageData={{ sections: [waiting ? { ...section, backgroundColor: 'transparent' } : section] }} />
          </div>
        </div>
      </div>}
      {MARKS[template.mark] && (
        <svg viewBox="0 0 274 145" className="absolute inset-0 h-full w-full" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">{MARKS[template.mark]}</svg>
      )}
    </div>
  );
}
