/**
 * Chrome blocks — block types that only make sense inside the site header
 * and footer (BLOCK_TYPES has them as `footerOnly`: they are in no page's
 * block list):
 *
 *   nav         Site logo + navigation + CTA + mobile drawer: the header.
 *   logo        The brand mark + site name + subtitle on its own.
 *   link-list   A `.public-footer-links` list of editable links.
 *   footer-text Small footer text (blurb, contact info, copyright, tagline).
 *
 * Blocks can't see `pageData` (SiteBlock only passes `block`), so site-wide
 * chrome data — nav links, site title, the current path for active-link
 * styling — travels through `ChromeDataContext`. `SiteHeader`/`SiteFooter`
 * provide it, on the public site as in the editor; WebEditor does around the
 * footer while that is edited.
 *
 * `base` prefixes the editable field paths. Blocks edited through a
 * SiteEditProvider of their own (content = block.content) use the default '';
 * the legacy header markup, for data from before there were blocks in it,
 * passes 'header.'.
 */
import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Menu, X, Plus } from 'lucide-react';
import { isSafeUrl, resolveUrl } from './siteRichText';
import { Text, Image, Link, ListAdd, useSiteEdit } from './fields';
import { DesktopMenu, MobileMenu } from './SiteMenu';
import { dropdownColors } from './dropdownColors';
import { isActivePath, safeMenu } from './menuShape';

export const ChromeDataContext = createContext({ nav: [], title: '', currentPath: '/' });

/** Stored font keys resolve through the theme's own font tokens. */
const fontVar = (f) => (f ? `var(--font-${f})` : undefined);

export function LogoBlock({ c, cc = '', sStyle, base = '' }) {
  const edit = useSiteEdit();
  const text      = c?.text || 'Site name';
  const imageUrl  = resolveUrl(c?.imageUrl);
  const titleStyle = {
    fontFamily: fontVar(c?.titleFont),
    fontSize:   c?.titleSize ? `${c.titleSize}px` : undefined,
    color:      c?.titleColor || undefined,
  };
  const subStyle = {
    fontFamily: fontVar(c?.subtitleFont),
    fontSize:   c?.subtitleSize ? `${c.subtitleSize}px` : undefined,
    color:      c?.subtitleColor || undefined,
  };
  const showSubtitle = c?.subtitleOn !== false;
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
      <Image
        path={`${base}imageUrl`} value={imageUrl} alt={text} className="object-contain" style={logoStyle} placeholder="Add logo"
        empty={<span className="public-brand-mark" aria-hidden="true">{(text || 'H').charAt(0).toUpperCase()}</span>}
      />
      <span className="leading-tight tracking-wide">
        <Text as="span" path={`${base}text`} plain value={text} style={titleStyle} />
        {showSubtitle && (
          <small className="public-brand-subtitle"><Text as="span" path={`${base}subtitle`} plain value={c?.subtitle || 'Your City, USA'} style={subStyle} /></small>
        )}
      </span>
    </a>
  );
}

const BAR_GAP = 16; // the least room between the logo, the menu and the buttons

/**
 * Do the logo, menu and buttons fit side by side? Measured, because labels,
 * fonts and logo are the admin's choice: a crowded bar used to push the header
 * button off the screen. When they don't fit the menu items move closer
 * together ('compact'), and if that isn't enough the menu button takes over
 * ('collapsed').
 */
function useMenuFit(rowRef, enabled, ...content) {
  const [fit, setFit] = useState('full');
  useLayoutEffect(() => {
    const row = rowRef.current;
    const view = row?.ownerDocument?.defaultView;
    const nav = row?.querySelector(':scope > nav');
    if (!enabled || !nav || !view?.ResizeObserver) { setFit('full'); return undefined; }
    const measure = () => {
      if (!row.clientWidth) return; // the copy for another screen size
      const css = view.getComputedStyle(row);
      const room = row.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
      const fits = (compact) => {
        nav.toggleAttribute('data-compact', compact);
        const parts = [...row.children].filter((el) => el.offsetWidth && !el.matches('[data-menu-toggle], .site-editor-chrome'));
        return parts.reduce((sum, el) => sum + el.offsetWidth, BAR_GAP * (parts.length - 1)) <= room;
      };
      nav.style.display = 'flex'; // its natural width, also while collapsed
      const next = fits(false) ? 'full' : fits(true) ? 'compact' : 'collapsed';
      nav.style.display = '';
      nav.toggleAttribute('data-compact', next === 'compact');
      setFit(next);
    };
    measure();
    const watch = new view.ResizeObserver(measure);
    watch.observe(row);
    const logo = row.querySelector('.public-brand');
    if (logo) watch.observe(logo);
    let live = true;
    row.ownerDocument.fonts?.ready.then(() => { if (live) measure(); });
    return () => { live = false; watch.disconnect(); };
  }, [enabled, ...content]); // eslint-disable-line react-hooks/exhaustive-deps
  return fit;
}

export function NavBlock({ c, cc = '', sStyle, base = '', containerClass = 'public-container flex items-center justify-between max-w-7xl mx-auto px-6' }) {
  const edit = useSiteEdit();
  const { nav: givenNav, currentPath = '/', navSettings } = useContext(ChromeDataContext);
  const nav = useMemo(() => safeMenu(givenNav || []), [givenNav]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const toggleRef = useRef(null);
  const rowRef = useRef(null);
  // Up to 3 header buttons; `cta` reads the pre-multi-button shape.
  const ctas = (c?.ctas || (c?.cta ? [c.cta] : [])).slice(0, 3);


  const isActive = (href) => isActivePath(href, currentPath);
  const fits = useMenuFit(rowRef, nav.length > 0, nav, ctas.map((b) => b.text).join('\n'));
  // The editor says so instead of hiding the menu, which couldn't be clicked to style it then.
  const fit = edit && fits === 'collapsed' ? 'compact' : fits;
  const collapsed = fit === 'collapsed';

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
  // Everything else in the panels follows the chosen colors, so a dark
  // dropdown never keeps the theme's dark headings or pale cards.
  const derived = dropdownColors(dd, ok);
  if (derived.text) {
    vars['--hf-dd-text'] = derived.text;
    vars['--hf-dd-heading'] = derived.text;
    vars['--hf-dd-tint'] = `color-mix(in srgb, ${derived.text} 10%, transparent)`;
  }
  if (derived.state) {
    vars['--hf-dd-active'] ??= derived.state;
    vars['--hf-dd-hover'] ??= derived.state;
  }

  return (
    <div
      className={`hf-nav ${cc}`}
      style={{ ...vars, ...sStyle }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !mobileOpen) return;
        setMobileOpen(false);
        toggleRef.current?.focus();
      }}
    >
      <div ref={rowRef} className={`${containerClass} relative`} style={{ minHeight: '82px' }}>
        <LogoBlock c={c?.logo} base={`${base}logo.`} />

        {/* Desktop nav — collapses to the drawer below lg so the buttons
            (up to 3) and logo still fit at tablet widths, and at any width
            where they don't. */}
        {nav.length > 0 && <DesktopMenu nav={nav} isActive={isActive} edit={edit} navSettings={navSettings} fit={fit} />}

        {ctas.length > 0 && (
          <div className={`hidden md:flex items-center gap-2 shrink-0 ${collapsed ? 'ml-auto mr-3' : 'max-lg:ml-auto max-lg:mr-3'}`}>
            {ctas.map((b, i) => (
              <Link
                key={i}
                textPath={`${base}ctas.${i}.text`}
                hrefPath={`${base}ctas.${i}.href`}
                text={b.text}
                href={b.href}
                className="public-header-cta hf-cta"
                /* Per-button colors ride as --hf-cta-* vars on this anchor —
                   .hf-cta resolves them element-locally (index.css). */
                style={{
                  '--hf-cta-text': ok(b.textColor) ? b.textColor : undefined,
                  '--hf-cta-bg': ok(b.backgroundColor) ? b.backgroundColor : undefined,
                }}
                after={i === 0 ? <span aria-hidden="true">→</span> : null}
                optional
                placeholder="Button"
              />
            ))}
          </div>
        )}
        {/* In the editor: under the bar, where it takes no room from the menu. */}
        {edit && fits === 'collapsed' && (
          <p className="site-editor-chrome absolute left-1/2 top-full mt-3.5 hidden -translate-x-1/2 text-xs font-medium text-warning lg:block" data-menu-too-wide="">
            The links don’t fit beside the buttons: visitors get a menu button instead.
          </p>
        )}
        {edit && ctas.length < 3 && (
          <div className="site-editor-chrome absolute right-6 top-full mt-1.5 hidden md:block">
            <button
              type="button"
              className="site-edit-add"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => edit.update(`${base}ctas`, [...ctas, { text: 'Button', href: '/' }])}
              aria-label="Add header button"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add button
            </button>
          </div>
        )}

        {/* Mobile hamburger */}
        {nav.length > 0 && (
          <button
            ref={toggleRef}
            data-menu-toggle=""
            className={`${collapsed ? '' : 'lg:hidden'} p-3 rounded-lg text-subtle hover:bg-surface-raised transition`}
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
        <MobileMenu
          nav={nav}
          isActive={isActive}
          edit={edit}
          collapsed={collapsed}
          onNavigate={edit ? undefined : () => setMobileOpen(false)}
          footer={ctas.some((b) => b.text) && (
            <div className="flex flex-col gap-2 pt-3 md:hidden">
              {ctas.map((b, i) => b.text && (
                <a
                  key={i}
                  data-cta={edit ? i : undefined}
                  href={isSafeUrl(b.href) || '#'}
                  className="public-header-cta hf-cta min-h-[44px] w-full justify-center"
                  style={{
                    '--hf-cta-text': ok(b.textColor) ? b.textColor : undefined,
                    '--hf-cta-bg': ok(b.backgroundColor) ? b.backgroundColor : undefined,
                  }}
                  onClick={edit ? undefined : () => setMobileOpen(false)}
                >
                  {b.text}
                </a>
              ))}
            </div>
          )}
        />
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
 *  content = { content: rich text, size: 'sm'|'xs' }; aligned by its style, like any block. */
export function ChromeTextBlock({ c, cc = '', sStyle }) {
  const size = c?.size === 'xs' ? 'text-xs opacity-70' : 'text-sm opacity-80';
  return (
    <Text
      as="div"
      path="content"
      value={c?.content}
      multiline
      className={`${size} break-words ${cc}`}
      style={sStyle}
      placeholder="Text…"
    />
  );
}
