/**
 * Chrome blocks — block types that only make sense inside the site header
 * and footer (registered with `chromeOnly` in BLOCK_TYPES, so they appear
 * only in the Header & Footer editor's block picker):
 *
 *   nav         Site logo + navigation + CTA + mobile drawer (the whole
 *               header bar's inner row).
 *   logo        The brand mark + site name + subtitle on its own.
 *   link-list   A `.public-footer-links` list of editable links.
 *   footer-text Small footer text (blurb, contact info, copyright, tagline).
 *
 * Blocks can't see `pageData` (SiteBlock only passes `block`), so site-wide
 * chrome data — nav links, site title, the current path for active-link
 * styling — travels through `ChromeDataContext`. `SiteHeader`/`SiteFooter`
 * provide it on the public site and the editor canvas; the Header & Footer
 * editor's ChromeEditor provides it on its stage.
 *
 * `base` prefixes the editable field paths. Blocks edited through
 * FluidBlock's own SiteEditProvider (content = block.content) use the
 * default ''; the legacy header markup, still rendered under the
 * {header, footer}-shaped provider for un-migrated data, passes 'header.'.
 */
import { createContext, useContext, useState } from 'react';
import { ChevronDown, Menu, X } from 'lucide-react';
import { resolveUrl } from './siteRichText';
import { Text, Image, Link, ListAdd, useSiteEdit } from './fields';

export const ChromeDataContext = createContext({ nav: [], title: '', currentPath: '/' });

export function LogoBlock({ c, cc = '', sStyle, base = '' }) {
  const edit = useSiteEdit();
  const text      = c?.text || 'Site name';
  const imageUrl  = resolveUrl(c?.imageUrl);
  const logoStyle = {
    width:   c?.width  ? `${c.width}px`  : 'auto',
    height:  c?.height ? `${c.height}px` : '32px',
    padding: `${c?.padding?.top ?? 0}px ${c?.padding?.right ?? 0}px ${c?.padding?.bottom ?? 0}px ${c?.padding?.left ?? 0}px`,
    margin:  `${c?.margin?.top ?? 0}px ${c?.margin?.right ?? 0}px ${c?.margin?.bottom ?? 0}px ${c?.margin?.left ?? 0}px`,
  };
  return (
    <a
      href="/"
      className={`public-brand flex items-center gap-3 font-bold text-sm shrink-0 hover:opacity-75 transition-opacity ${cc}`}
      style={sStyle}
      onClick={(e) => edit && e.preventDefault()}
    >
      {imageUrl
        ? <Image path={`${base}imageUrl`} value={imageUrl} alt={text} className="object-contain" style={logoStyle} />
        : edit
          ? <Image path={`${base}imageUrl`} value="" alt={text} compact placeholder="Add logo" className="h-9 w-9 rounded-md" />
          : <span className="public-brand-mark" aria-hidden="true">{(text || 'H').charAt(0).toUpperCase()}</span>}
      <span className="leading-tight tracking-wide">
        <Text as="span" path={`${base}text`} plain value={text} />
        <small className="public-brand-subtitle"><Text as="span" path={`${base}subtitle`} plain value={c?.subtitle || 'Your City, USA'} /></small>
      </span>
    </a>
  );
}

export function NavBlock({ c, cc = '', sStyle, base = '', containerClass = 'public-container flex items-center justify-between max-w-7xl mx-auto px-6' }) {
  const edit = useSiteEdit();
  const { nav = [], currentPath = '/' } = useContext(ChromeDataContext);
  const [mobileOpen, setMobileOpen] = useState(false);
  const cta = c?.cta;

  const isActive = (href) => {
    if (!href) return false;
    if (href === '/') return currentPath === '/';
    return currentPath.startsWith(href);
  };

  const drawerLink = (item, active, className, key, sub) => (
    <a key={key} href={item.href || '#'} className={`${sub ? 'hf-dd-sub' : 'hf-dd-link'} ${active ? 'hf-active' : ''} ${className}`} onClick={(e) => { if (edit) e.preventDefault(); setMobileOpen(false); }}>
      {item.label}
    </a>
  );

  // Menu/dropdown/CTA colors live on content and arrive as --hf-* CSS vars
  // (see index.css .hf-nav rules — unset vars fall back to the theme look).
  const m = c?.menu || {};
  const dd = c?.dropdown || {};
  // Free-text colors: an invalid value makes the var() declaration
  // invalid-at-computed-time (and silently kills the theme fallback), so
  // only emit a var the CSS parser accepts as a <color>.
  const ok = (v) => !!v && (typeof CSS === 'undefined' || CSS.supports('color', v));
  const vars = {};
  if (ok(m.text)) vars['--hf-m-text'] = m.text;
  if (ok(m.background)) vars['--hf-m-bg'] = m.background;
  if (ok(m.active)) vars['--hf-m-active'] = m.active;
  if (ok(m.hover)) vars['--hf-m-hover'] = m.hover;
  if (ok(dd.text)) vars['--hf-dd-text'] = dd.text;
  if (ok(dd.background)) vars['--hf-dd-bg'] = dd.background;
  if (ok(dd.active)) vars['--hf-dd-active'] = dd.active;
  if (ok(dd.hover)) vars['--hf-dd-hover'] = dd.hover;
  if (ok(cta?.textColor)) vars['--hf-cta-text'] = cta.textColor;
  if (ok(cta?.backgroundColor)) vars['--hf-cta-bg'] = cta.backgroundColor;

  return (
    <div className={`hf-nav ${cc}`} style={{ ...vars, ...sStyle }}>
      <div className={containerClass} style={{ minHeight: '82px' }}>
        <LogoBlock c={c?.logo} base={`${base}logo.`} />

        {/* Desktop nav */}
        {nav.length > 0 && (
          <nav className="hidden md:flex items-center gap-1">
            {nav.map((item, i) => {
              const active = isActive(item.href);
              if (item.children?.length) {
                return (
                  <div key={i} className="relative group">
                    <button
                      className={`public-nav-link flex items-center gap-1 px-3.5 py-2 text-sm font-medium transition-colors ${active ? 'hf-active' : ''}`}
                    >
                      {item.label}
                      <ChevronDown className="w-3.5 h-3.5 opacity-60 group-hover:rotate-180 transition-transform duration-200" />
                    </button>
                    <div className="absolute left-0 top-full hidden group-hover:block pt-1">
                      <div className="hf-dd-panel rounded-xl shadow-xl border border-border-soft py-1.5 min-w-[180px] overflow-hidden">
                        {item.children.map((child, ci) => (
                          <a key={ci} href={child.href || '#'} className={`hf-dd-link flex items-center px-4 py-2.5 text-sm transition-colors ${dd.active && isActive(child.href) ? 'hf-active' : ''}`} onClick={(e) => edit && e.preventDefault()}>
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
                  className={`public-nav-link px-3.5 py-2 text-sm font-medium transition-colors ${active ? 'hf-active' : ''}`}
                  onClick={(e) => edit && e.preventDefault()}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>
        )}

        {(cta?.text || edit) && (
          <Link
            textPath={`${base}cta.text`}
            hrefPath={`${base}cta.href`}
            text={cta?.text}
            href={cta?.href}
            className="public-header-cta hf-cta hidden md:inline-flex"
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
            aria-expanded={mobileOpen}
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
              {drawerLink(item, isActive(item.href), 'block px-4 py-2.5 rounded-lg text-sm font-medium transition-colors', `nav-${i}`)}
              {item.children?.map((child, ci) => drawerLink(
                child,
                !!dd.active && isActive(child.href),
                'block pl-8 py-2 text-sm rounded-lg transition-colors',
                `nav-${i}-${ci}`,
                true,
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function LinkListBlock({ c, cc = '', sStyle }) {
  const links = c?.links || [];
  return (
    <div className={`public-footer-links ${cc}`} style={sStyle}>
      {links.map((link, i) => (
        <Link key={i} textPath={`links.${i}.label`} hrefPath={`links.${i}.href`} text={link.label} href={link.href} />
      ))}
      <ListAdd path="links" make={() => ({ label: 'New link', href: '/' })} label="Add link" />
    </div>
  );
}

/** Small footer text: blurb, contact info, copyright, tagline.
 *  content = { content: rich text, size: 'sm'|'xs', align: 'left'|'right'|... } */
export function ChromeTextBlock({ c, cc = '', sStyle }) {
  const size = c?.size === 'xs' ? 'text-xs opacity-70' : 'text-sm opacity-80';
  return (
    <Text
      as="div"
      path="content"
      value={c?.content}
      multiline
      className={`${size} ${cc}`}
      style={{ textAlign: c?.align || undefined, ...sStyle }}
      placeholder="Text…"
    />
  );
}
