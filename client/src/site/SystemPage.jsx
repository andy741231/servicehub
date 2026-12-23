/**
 * What visitors see when there is no page to show, filled in by the site's two
 * system templates: `homeDraft` while the home page isn't published, `pageDraft`
 * for an address without a page. The Templates screen draws the same component,
 * so what is set up there is what visitors get.
 */
import { FileX } from 'lucide-react';
import { isSafeUrl } from './siteRichText';

/** The letter over the heading: the first one of what was typed. */
export const badgeLetter = (text) => (text || 'S').charAt(0).toUpperCase();

export default function SystemPage({ which, look, className = 'min-h-screen' }) {
  const accent = { color: look.accentColor };
  return (
    <div className={`${className} flex flex-col items-center justify-center text-center px-8 py-16`} style={{ backgroundColor: look.bgColor, color: look.textColor }}>
      {which === 'homeDraft' ? (
        <>
          {look.showLogo && (
            <div className="w-14 h-14 rounded-xl flex items-center justify-center text-white font-bold text-xl mb-6" style={{ backgroundColor: look.accentColor }}>
              {badgeLetter(look.logoText)}
            </div>
          )}
          <div className="w-12 h-0.5 mx-auto mb-8" style={{ backgroundColor: look.accentColor }} />
        </>
      ) : (
        <div className="w-20 h-20 rounded-full flex items-center justify-center mb-6" style={{ backgroundColor: `${look.accentColor}18` }}>
          <FileX className="w-10 h-10" style={accent} aria-hidden="true" />
        </div>
      )}
      <h1 className="text-4xl font-bold mb-4" style={{ color: look.textColor }}>{look.heading}</h1>
      <p className="text-lg max-w-xl mx-auto opacity-70" style={{ color: look.textColor }}>{look.message}</p>
      {which === 'homeDraft' && look.showContactEmail && look.contactEmail && (
        <a href={`mailto:${look.contactEmail}`} className="mt-6 text-sm underline underline-offset-4" style={{ color: look.textColor, textDecorationColor: look.accentColor }}>{look.contactEmail}</a>
      )}
      {which === 'pageDraft' && look.showBackLink && (
        <a href={isSafeUrl(look.backLinkHref) || '/'} className="mt-8 text-sm font-medium underline" style={accent}>{look.backLinkLabel || 'Go back home'}</a>
      )}
    </div>
  );
}
