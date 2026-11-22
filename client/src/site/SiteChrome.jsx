/**
 * Site header + footer, shared by the public site and the editor canvas.
 * Ported 1:1 from the original pages/public/Home.jsx.
 *
 * Text/image/link fields use the site field components (fields.jsx): on the
 * public site and on the editor canvas they render the same markup as always
 * — the canvas's `.site-editor-frame` makes the chrome read-only there. On
 * the Header & Footer page the stage supplies editable implementations
 * through SiteEditContext (paths address { header, footer }).
 */
import { Fragment, useEffect, useState } from 'react';
import { ChevronDown, Menu, X } from 'lucide-react';
import { resolveUrl } from './siteRichText';
import { Text, Image, Link, ListAdd, useSiteEdit } from './fields';

/**
 * @param currentPath  path used to highlight the active nav item
 *                     (defaults to the browser location)
 * @param sticky       false in the editor so the header doesn't stick over
 *                     the editor toolbar
 */
export function SiteHeader({ pageData, currentPath = window.location.pathname, sticky = true }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  // Editable on the Header & Footer stage; null on the public site and the
  // editor canvas (its chrome is read-only context there).
  const edit = useSiteEdit();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const header     = pageData.header || {};
  const logoText   = header?.logo?.text ?? pageData.title;
  const logoImage  = resolveUrl(header?.logo?.imageUrl);
  const logoWidth  = header?.logo?.width;
  const logoHeight = header?.logo?.height;
  const nav        = pageData.nav?.length ? pageData.nav : (header?.navigation || []);
  const cta        = header?.cta;
  const hasBg      = header?.styles?.backgroundColor;
  const hStyle     = hasBg
    ? { backgroundColor: header.styles.backgroundColor, color: header.styles.textColor }
    : {};

  const logoStyle = {
    width:  logoWidth  ? `${logoWidth}px`  : 'auto',
    height: logoHeight ? `${logoHeight}px` : '32px',
    padding: `${header?.logo?.padding?.top ?? 0}px ${header?.logo?.padding?.right ?? 0}px ${header?.logo?.padding?.bottom ?? 0}px ${header?.logo?.padding?.left ?? 0}px`,
    margin: `${header?.logo?.margin?.top ?? 0}px ${header?.logo?.margin?.right ?? 0}px ${header?.logo?.margin?.bottom ?? 0}px ${header?.logo?.margin?.left ?? 0}px`,
  };

  const isActive = (href) => {
    if (!href) return false;
    if (href === '/') return currentPath === '/';
    return currentPath.startsWith(href);
  };

  return (
    <>
      <header
        className={`${sticky ? 'sticky top-0 z-50' : 'relative'} transition-all duration-200 ${
          hasBg ? '' : scrolled
            ? 'bg-surface/90 backdrop-blur-md shadow-sm border-b border-border-soft'
            : 'bg-surface/80 backdrop-blur-sm border-b border-border-soft/60'
        }`}
        style={hStyle}
      >
        <div
          className="public-container flex items-center justify-between max-w-7xl mx-auto px-6"
          style={{ minHeight: '82px' }}
        >
          {/* Logo */}
          <a
            href="/"
            className="public-brand flex items-center gap-3 font-bold text-sm shrink-0 hover:opacity-75 transition-opacity"
            style={hasBg ? {} : { color: 'inherit' }}
          >
            {logoImage
              ? <Image path="header.logo.imageUrl" value={logoImage} alt={logoText} className="object-contain" style={logoStyle} />
              : <span className="public-brand-mark" aria-hidden="true">{(logoText || 'H').charAt(0).toUpperCase()}</span>}
            <span className="leading-tight tracking-wide"><Text as="span" path="header.logo.text" plain value={logoText} /><small className="public-brand-subtitle"><Text as="span" path="header.logo.subtitle" plain value={header?.logo?.subtitle || 'Your City, USA'} /></small></span>
          </a>

          {/* Desktop nav */}
          {nav.length > 0 && (
            <nav className="hidden md:flex items-center gap-1">
              {nav.map((item, i) => {
                const active = isActive(item.href);
                if (item.children?.length) {
                  return (
                    <div key={i} className="relative group">
                      <button
                        className={`public-nav-link flex items-center gap-1 px-3.5 py-2 text-sm font-medium transition-colors ${
                          active
                            ? 'text-primary bg-primary-light'
                            : 'text-muted hover:text-text-base hover:bg-surface-raised'
                        }`}
                      >
                        {item.label}
                        <ChevronDown className="w-3.5 h-3.5 opacity-60 group-hover:rotate-180 transition-transform duration-200" />
                      </button>
                      <div className="absolute left-0 top-full hidden group-hover:block pt-1">
                        <div className="bg-surface rounded-xl shadow-xl border border-border-soft py-1.5 min-w-[180px] overflow-hidden">
                          {item.children.map((child, ci) => (
                            <a
                              key={ci}
                              href={child.href || '#'}
                              className="flex items-center px-4 py-2.5 text-sm text-muted hover:bg-surface-raised hover:text-primary transition-colors"
                            >
                              {child.label}
                            </a>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                }
                return (
                  <a
                    key={i}
                    href={item.href || '#'}
                    className={`public-nav-link px-3.5 py-2 text-sm font-medium transition-colors ${
                      active
                        ? 'text-primary bg-primary-light'
                        : 'text-muted hover:text-text-base hover:bg-surface-raised'
                    }`}
                  >
                    {item.label}
                  </a>
                );
              })}
            </nav>
          )}

          {(cta?.text || edit) && (
            <Link
              textPath="header.cta.text"
              hrefPath="header.cta.href"
              text={cta?.text}
              href={cta?.href}
              className="public-header-cta hidden md:inline-flex"
              after={<span aria-hidden="true">→</span>}
              optional
              placeholder="Button"
            />
          )}

          {/* Mobile hamburger */}
          {nav.length > 0 && (
            <button
              className="md:hidden p-2 rounded-lg text-subtle hover:bg-surface-raised transition"
              onClick={() => setMobileOpen(o => !o)}
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          )}
        </div>

        {/* Mobile drawer */}
        {mobileOpen && nav.length > 0 && (
          <div className="md:hidden border-t border-border-soft bg-surface px-4 pb-4 pt-2 space-y-1">
            {nav.map((item, i) => (
              <div key={i}>
                <a
                  href={item.href || '#'}
                  className={`block px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive(item.href)
                      ? 'text-primary bg-primary-light'
                      : 'text-muted hover:bg-surface-raised'
                  }`}
                  onClick={() => setMobileOpen(false)}
                >
                  {item.label}
                </a>
                {item.children?.map((child, ci) => (
                  <a
                    key={ci}
                    href={child.href || '#'}
                    className="block pl-8 py-2 text-sm text-subtle hover:text-text-base hover:bg-surface-raised rounded-lg transition-colors"
                    onClick={() => setMobileOpen(false)}
                  >
                    {child.label}
                  </a>
                ))}
              </div>
            ))}
          </div>
        )}
      </header>
    </>
  );
}

export function SiteFooter({ pageData }) {
  const header    = pageData.header || {};
  const footer    = pageData.footer || {};
  const sections  = footer?.sections || [];
  const copyright = footer?.copyright || `&copy; ${new Date().getFullYear()} ${pageData.title}. All rights reserved.`;
  const fStyle    = { backgroundColor: footer?.styles?.backgroundColor, color: footer?.styles?.textColor };
  const nav       = pageData.nav?.length ? pageData.nav : (header?.navigation || []);

  const logoText = header?.logo?.text || pageData.title || '';
  // Footer sections are rendered collapsed by type: the first `text` section
  // is the blurb, the first `contact-info` is the contact column, and every
  // `links` section's links merge into one list. Editable paths therefore
  // address the real index in footer.sections (textIdx/infoIdx/sIdx below).
  const linkSections = sections.map((section, i) => ({ ...section, sIdx: i })).filter(section => section.type === 'links');
  const infoIdx = sections.findIndex(section => section.type === 'contact-info');
  const textIdx = sections.findIndex(section => section.type === 'text');
  const infoSection = infoIdx >= 0 ? sections[infoIdx] : null;
  const textSection = textIdx >= 0 ? sections[textIdx] : null;

  return (
    <footer className="public-footer border-t py-14 px-6" style={fStyle}>
      <div className="max-w-6xl mx-auto">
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
              : nav.map((item, i) => <a key={i} href={item.href || '#'}>{item.label}</a>)}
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
          {/* Copyright stays raw HTML (dangerouslySetInnerHTML) — edit it in
              the form below; an inline rich editor would rewrite the markup. */}
          <span dangerouslySetInnerHTML={{ __html: copyright }} />
          <span><Text as="span" path="footer.tagline" plain value={footer?.tagline || 'Made for belonging.'} /></span>
        </div>
      </div>
    </footer>
  );
}
