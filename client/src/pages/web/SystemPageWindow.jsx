/**
 * The window of a system template: what visitors see when there is no page to
 * show. Saved, it is on the site at once.
 */
import { useRef, useState } from 'react';
import { ChevronDown, Ellipsis, Link2 } from 'lucide-react';
import ColorPicker from '../../components/ColorPicker';
import SystemPage, { badgeLetter } from '../../site/SystemPage';
import { contrastBetween } from '../../site/textTone';
import { LABEL } from './Choice.jsx';
import { ContrastNote, Switch } from './editor/inspectorControls.jsx';
import { LinkInput } from './editor/LinkPicker.jsx';
import { linkProblem } from './menuLinks';
import PagePicture from './PagePicture.jsx';
import PreviewWindow from './PreviewWindow.jsx';
import useSiteColorPresets from './useSiteColorPresets';

/** `which` is the template's key, `saved` what it says now. `onSave(look)` may throw: the window then stays open. */
export default function SystemPageWindow({ which, name, when, saved, onSave, onClose, confirmDiscard }) {
  const presets = useSiteColorPresets(); // the site's own colors
  const [look, setLook] = useState(saved);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isHome = which === 'homeDraft';
  // Start in the heading; on a touch screen that would open the keyboard over the window.
  const [startInHeading] = useState(() => window.matchMedia('(hover: hover)').matches);

  const change = (key) => (value) => setLook((now) => ({ ...now, [key]: value }));
  const typed = (key) => ({ value: look[key] || '', onChange: (event) => change(key)(event.target.value) });

  const asking = useRef(false);
  const close = async () => {
    if (asking.current) return;
    asking.current = true;
    const leave = JSON.stringify(look) === JSON.stringify(saved) || await confirmDiscard();
    asking.current = false;
    if (leave) onClose();
  };
  const fail = (message, id) => { setError(message); document.getElementById(id)?.focus(); };
  const save = async () => {
    setError('');
    if (!look.heading?.trim()) return fail('Give it a heading.', 'system-heading');
    if (isHome && look.showContactEmail && !/^\S+@\S+\.\S+$/.test(look.contactEmail || '')) return fail('Enter the email address, or switch it off.', 'system-email');
    if (!isHome && look.showBackLink && linkProblem(look.backLinkHref || '/')) return fail(linkProblem(look.backLinkHref), 'system-link');
    setBusy(true);
    try {
      await onSave(look);
      onClose();
    } catch {
      setBusy(false);
      fail('Couldn’t save. Please try again.');
    }
  };

  return (
    <PreviewWindow
      title={name}
      error={error}
      busy={busy}
      action={busy ? 'Saving…' : 'Save'}
      onSubmit={save}
      onClose={close}
      picture={<PagePicture ratio={0.6} pageWidth={1000}><SystemPage which={which} look={look} className="h-full" /></PagePicture>}
    >
      <p className="text-sm text-muted">{when}</p>
      <label className="block">
        <span className={LABEL}>Heading</span>
        <input id="system-heading" type="text" {...typed('heading')} data-autofocus={startInHeading || undefined} maxLength={120} className="input-field h-[46px] !text-base font-semibold" />
      </label>
      <label className="block">
        <span className={LABEL}>Text</span>
        <textarea rows={3} {...typed('message')} className="textarea-field" />
      </label>
      <div role="group" aria-label="Colors">
        <p className={LABEL} aria-hidden="true">Colors</p>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {[['bgColor', 'Background'], ['textColor', 'Text'], ['accentColor', 'Accent']].map(([key, label]) => (
            <span key={key} className="flex items-center gap-2 text-[13px] text-text-base">
              <ColorPicker value={look[key]} onChange={change(key)} label={label} allowAlpha={false} presets={presets} />{label}
            </span>
          ))}
        </div>
        <div className="mt-2"><ContrastNote ratio={contrastBetween(look.textColor, look.bgColor)} /></div>
      </div>

      {isHome ? (
        <>
          <div>
            <Switch label="Letter above the heading" checked={!!look.showLogo} onChange={change('showLogo')} />
            {look.showLogo && <input type="text" {...typed('logoText')} value={(look.logoText || '').slice(0, 1).toUpperCase()} placeholder={badgeLetter('')} aria-label="Letter" maxLength={1} className="mt-2 input-field !w-12 h-10 text-center font-semibold" />}
          </div>
          <div>
            <Switch label="Email address" checked={!!look.showContactEmail} onChange={change('showContactEmail')} />
            {look.showContactEmail && <input id="system-email" type="email" {...typed('contactEmail')} placeholder="hello@example.com" aria-label="Email address to show" className="mt-2 input-field h-10" />}
          </div>
        </>
      ) : (
        <div>
          <Switch label="Link back" checked={!!look.showBackLink} onChange={change('showBackLink')} />
          {look.showBackLink && (
            <div className="mt-2 space-y-2">
              <input type="text" {...typed('backLinkLabel')} placeholder="Go back home" aria-label="Words on the link" className="input-field h-10" />
              <div className="relative">
                <Link2 className="absolute z-10 left-3 top-3 w-4 h-4 text-muted pointer-events-none" />
                <LinkInput id="system-link" aria-label="Where the link goes" value={look.backLinkHref} onChange={change('backLinkHref')} placeholder="/" className="input-field has-icon h-10" />
              </div>
            </div>
          )}
        </div>
      )}

      <details className="group/more">
        <summary className="flex items-center gap-2 min-h-[44px] px-1 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-sm font-semibold text-text-base rounded-base hover:bg-surface-raised">
          <Ellipsis className="w-4 h-4 text-muted" />More<ChevronDown className="ml-auto w-4 h-4 text-muted transition-transform group-open/more:rotate-180" />
        </summary>
        <label className="block pt-3">
          <span className={LABEL}>Name in the browser’s tab</span>
          <input type="text" {...typed('title')} maxLength={120} className="input-field h-10" />
        </label>
      </details>
    </PreviewWindow>
  );
}
