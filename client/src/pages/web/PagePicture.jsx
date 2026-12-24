/**
 * A page drawn small, as wide as the box it is in, from the site's real
 * components: they are switched off, and there only to be looked at.
 *  ratio      how much of the page shows: height / width. Without it, all of it.
 *  pageWidth  the width the page is laid out at. The site's breakpoints go by the
 *             window, so unless told otherwise a phone draws the page of a phone.
 */
import { siteThemeStyle } from '../../site/siteTheme';
import SiteSections from '../../site/SiteSections';
import { useMedia } from './useMedia';
import { useSize } from './useSize';

export default function PagePicture({ ratio, pageWidth, children }) {
  const roomy = useMedia('(min-width: 768px)');
  const page = pageWidth || (roomy ? 1200 : 390);
  const [boxRef, { width }] = useSize();
  const [pageRef, { height }] = useSize();
  const scale = width / page;
  return (
    <div ref={boxRef} className="w-full overflow-hidden text-left" style={ratio ? { aspectRatio: 1 / ratio } : { height: height * scale }} aria-hidden="true" inert="">
      {width > 0 && (
        <div ref={pageRef} style={{ width: page, height: ratio && page * ratio, transform: `scale(${scale})`, transformOrigin: 'top left', '--canvas-vh': `${(page * (ratio || 0.6)) / 100}px`, '--canvas-vw': `${page / 100}px` }}>
          {children}
        </div>
      )}
    </div>
  );
}

/** A page template: its sections in the site's colors and fonts. */
export function TemplatePicture({ template, siteTokens, ratio }) {
  // The top of the page is all that shows in a picture of a certain shape.
  const sections = ratio ? template.snapshot.sections.slice(0, 5) : template.snapshot.sections;
  return (
    <PagePicture ratio={ratio}>
      <div className="public-site site-editor min-h-full bg-surface text-text-base" style={siteThemeStyle(siteTokens)}>
        <SiteSections pageData={{ sections }} />
      </div>
    </PagePicture>
  );
}
