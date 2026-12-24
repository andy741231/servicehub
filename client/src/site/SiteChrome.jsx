/**
 * Site header + footer, shared by the public site and the editor canvas.
 * Ported 1:1 from the original pages/public/Home.jsx.
 *
 * Two data shapes are supported:
 *
 * - `header.sections` / `footer.sections` (new): the chrome is a list of
 *   fluid sections rendered by SiteSections — the same pipeline as page
 *   content — containing chrome blocks (`nav`, `logo`, `link-list`,
 *   `footer-text`) plus any catalog block. Site-wide data the blocks need
 *   (nav links, site title, current path) is provided through
 *   ChromeDataContext since blocks never see `pageData`.
 *
 * - Legacy shape (`header.logo`/`header.cta`, `footer.sections[]` typed
 *   sections): rendered for data saved before the chrome editor existed.
 *   The header's inner row is the same NavBlock the `nav` block uses, with
 *   `base="header."` so editable paths address the legacy object.
 *
 * Editable fields (fields.jsx) render static markup on the public site and
 * around a page in the editor. Where the header and footer themselves are
 * edited (HeaderOnPage, and the footer as a section of the canvas) they get
 * their editable implementations through SiteEditContext.
 */
import { Fragment, useEffect, useRef, useState } from 'react';
import { cleanHtml, isSafeUrl } from './siteRichText';
import { Text, Link, ListAdd } from './fields';
import { ChromeDataContext, NavBlock } from './ChromeBlocks';
import SiteSections from './SiteSections';

/**
 * @param currentPath  path used to highlight the active nav item
 *                     (defaults to the browser location)
 * @param sticky       false in the editor so the header doesn't stick over
 *                     the editor toolbar
 * @param Block        see SiteSections
 */
export function SiteHeader({ pageData, currentPath = window.location.pathname, sticky = true, Block }) {
  const [scrolled, setScrolled] = useState(false);
  const headerRef = useRef(null);

  // The header's own window: in the editor's Preview it lives in an iframe.
  useEffect(() => {
    const win = headerRef.current?.ownerDocument?.defaultView || window;
    const onScroll = () => setScrolled(win.scrollY > 8);
    win.addEventListener('scroll', onScroll, { passive: true });
    return () => win.removeEventListener('scroll', onScroll);
  }, []);

  const header      = pageData.header || {};
  const nav         = pageData.nav?.length ? pageData.nav : (header?.navigation || []);
  const hasBg       = header?.styles?.backgroundColor;
  const hStyle      = hasBg
    ? { backgroundColor: header.styles.backgroundColor, color: header.styles.textColor }
    : {};
  const barText = header?.styles?.textColor;
  if (barText && !barText.includes('var(') && (typeof CSS === 'undefined' || CSS.supports('color', barText))) {
    hStyle['--hf-bar-text'] = barText;
  }
  const hasSections = header?.fluid === true && Array.isArray(header.sections);

  return (
    <header
      ref={headerRef}
      className={`${sticky ? 'sticky top-0 z-50' : 'relative'} transition-all duration-200 ${
        hasBg ? '' : scrolled
          ? 'bg-surface/90 backdrop-blur-md shadow-sm border-b border-border-soft'
          : 'bg-surface/80 backdrop-blur-sm border-b border-border-soft/60'
      }`}
      style={hStyle}
    >
      <ChromeDataContext.Provider value={{ nav, title: pageData.title, currentPath, navSettings: pageData.navSettings }}>
        {hasSections ? (
          <SiteSections pageData={{ ...pageData, sections: header.sections }} Block={Block} />
        ) : (
          <NavBlock c={{ logo: header.logo, cta: header.cta }} base="header." />
        )}
      </ChromeDataContext.Provider>
    </header>
  );
}

/** `under`: the height of the shaped edge right above it (SiteSections), which its background reaches up under. */
export function SiteFooter({ pageData, under = 0 }) {
  const header    = pageData.header || {};
  const footer    = pageData.footer || {};
  const sections  = footer?.sections || [];
  const copyright = footer?.copyright || `&copy; ${new Date().getFullYear()} ${pageData.title}. All rights reserved.`;
  const fStyle    = { backgroundColor: footer?.styles?.backgroundColor, color: footer?.styles?.textColor };
  const nav       = pageData.nav?.length ? pageData.nav : (header?.navigation || []);
  const hasFluidSections = footer?.fluid === true && Array.isArray(sections);

  const logoText = header?.logo?.text || pageData.title || '';
  // Legacy footer sections are rendered collapsed by type: the first `text`
  // section is the blurb, the first `contact-info` is the contact column,
  // and every `links` section's links merge into one list. Editable paths
  // therefore address the real index in footer.sections (sIdx below).
  const isLegacy    = !hasFluidSections;
  const linkSections = isLegacy
    ? sections.map((section, i) => ({ ...section, sIdx: i })).filter(section => section.type === 'links')
    : [];
  const infoIdx = isLegacy ? sections.findIndex(section => section.type === 'contact-info') : -1;
  const textIdx = isLegacy ? sections.findIndex(section => section.type === 'text') : -1;
  const infoSection = infoIdx >= 0 ? sections[infoIdx] : null;
  const textSection = textIdx >= 0 ? sections[textIdx] : null;

  // Behind the backgrounds of the page's sections, and without its line on top: that would run across the shape.
  const behind = under ? { position: 'relative', zIndex: -1000, borderTopColor: 'transparent' } : {};

  return (
    <footer className={`public-footer relative border-t ${hasFluidSections ? '' : 'py-14 px-6'}`} style={{ ...fStyle, ...behind }}>
      {under > 0 && <div aria-hidden="true" data-section-ground="" style={{ position: 'absolute', inset: `${-under}px 0 100%`, background: 'inherit' }} />}
      {hasFluidSections ? (
        <ChromeDataContext.Provider value={{ nav, title: pageData.title, currentPath: '/', navSettings: pageData.navSettings }}>
          <SiteSections pageData={{ ...pageData, sections }} under={under} />
        </ChromeDataContext.Provider>
      ) : (
        <div className="public-container mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10 pb-10">
            <div>
              <a href="/" className="public-brand flex items-center gap-3 font-bold text-sm">
                <span className="public-brand-mark" aria-hidden="true">{logoText.charAt(0).toUpperCase()}</span>
                <span className="leading-tight tracking-wide"><Text as="span" path="header.logo.text" plain value={logoText} /><small className="public-brand-subtitle"><Text as="span" path="header.logo.subtitle" plain value={header?.logo?.subtitle || 'Your City, USA'} /></small></span>
              </a>
              {textIdx >= 0 ? (
                <Text as="p" path={`footer.sections.${textIdx}.content`} plain multiline className="mt-5 max-w-xs text-sm opacity-75" value={textSection?.content || 'A local church for a changing city.'} />
              ) : (
                <p className="mt-5 max-w-xs text-sm opacity-75">A local church for a changing city.</p>
              )}
            </div>
            <div className="public-footer-links">
              {linkSections.length
                ? linkSections.map((section) => (
                  <Fragment key={section.sIdx}>
                    {(section.links || []).map((link, i) => (
                      <Link key={i} textPath={`footer.sections.${section.sIdx}.links.${i}.label`} hrefPath={`footer.sections.${section.sIdx}.links.${i}.href`} text={link.label} href={link.href} />
                    ))}
                    <ListAdd path={`footer.sections.${section.sIdx}.links`} make={() => ({ label: 'New link', href: '/' })} label="Add link" />
                  </Fragment>
                ))
                : nav.map((item, i) => <a key={i} href={isSafeUrl(item.href) || '#'}>{item.label}</a>)}
            </div>
            <div className="text-sm opacity-80">
              {infoSection?.title && <strong className="block mb-3"><Text as="span" path={`footer.sections.${infoIdx}.title`} plain value={infoSection.title} /></strong>}
              {infoSection?.address && <Text as="p" path={`footer.sections.${infoIdx}.address`} plain value={infoSection.address} />}
              {infoSection?.phone && <Text as="p" path={`footer.sections.${infoIdx}.phone`} plain value={infoSection.phone} />}
              {infoSection?.email && <Text as="p" path={`footer.sections.${infoIdx}.email`} plain value={infoSection.email} />}
              {!infoSection && <p>Sunday gatherings<br />9:00 AM · 11:00 AM</p>}
            </div>
          </div>
          <div className="public-footer-bottom border-t pt-5 flex flex-wrap justify-between gap-3 text-xs opacity-70">
            {/* Copyright keeps its own HTML — edit it in the form below; an
                inline rich editor would rewrite the markup. */}
            <span dangerouslySetInnerHTML={{ __html: cleanHtml(copyright) }} />
            <span><Text as="span" path="footer.tagline" plain value={footer?.tagline || 'Made for belonging.'} /></span>
          </div>
        </div>
      )}
    </footer>
  );
}
