/**
 * HeaderFooterPopover — what can be chosen about a part of the header, in a small
 * window beside it: the logo, the menu, or one of the buttons. And the colors of
 * the whole header or footer ("Edit background"). Words and the picture of the
 * logo are changed on the page itself (HeaderFooterCanvas).
 *
 * Every change shows on the page at once. A color left alone is the site's own;
 * the field shows which one that is.
 */
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { MousePointerClick, Trash2 } from 'lucide-react';
import { siteColorPresets } from '../../../site/siteTheme';
import { dropdownColors } from '../../../site/dropdownColors';
import { hasPanel } from '../../../site/menuShape';
import { contrastBetween, textToneFor } from '../../../site/textTone';
import { barColors, navOf, picked, withBarColors } from '../chromeSections';
import { Fields, LinkField } from './BlockSettingsPanel';
import { LOGO_SETTINGS } from './blockSettingsData';
import { ColorField, ContrastNote, SiteLookContext } from './inspectorControls';
import PagePopover from './PagePopover';
import { changed, changeItem, whereIs } from './pageChanges';

const LIGHT = '#fffefa'; // the site's light ground (siteTheme.js), and the words on its buttons

const Hint = ({ children }) => (
  <p className="flex items-start gap-1.5 text-xs text-subtle"><MousePointerClick className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span>{children}</span></p>
);

/** Text that reads on `background`: the color it has, if that does, else light or the site's own. */
const textOn = (background, text, own) => ((contrastBetween(text || own, background) ?? 21) >= 4.5 ? text : textToneFor(background) === 'light' ? LIGHT : undefined);

/** Behind the whole header or footer, and its words. */
function BarColors({ section, tokens, onUpdate }) {
  const { background, text } = barColors(section);
  const own = { background: section.part === 'Header' ? LIGHT : tokens.colors.background, text: tokens.colors.text };
  const set = (patch) => onUpdate((now) => withBarColors(now, changed(patch, barColors(now))));
  return (
    <div className="space-y-2">
      <ColorField label="Background" value={background} inherited={own.background} onCommit={(v) => set((now) => ({ backgroundColor: v, textColor: textOn(v || own.background, now.text, own.text) }))} />
      <ColorField label="Text" value={text} inherited={own.text} onCommit={(v) => set({ textColor: v })} />
      <ContrastNote ratio={contrastBetween(text || own.text, background || own.background)} />
    </div>
  );
}

function Logo({ nav, onContent }) {
  const logo = nav.content.logo || {};
  return (
    <>
      <Hint>{logo.imageUrl ? 'Click the picture or the words on the page to change them.' : 'Click the letter on the page to put your logo there, or the words to change them.'}</Hint>
      <Fields
        open
        fields={LOGO_SETTINGS}
        of={logo}
        blockId={nav.id}
        update={(change) => onContent((now) => ({ logo: { ...now.logo, ...changed(change, now.logo || {}) } }))}
      />
    </>
  );
}

/** The four colors of a menu. `ground`: what its links are on. */
function MenuColors({ title, hint, colors = {}, own, ground, onPick }) {
  const row = (key, label, props) => <ColorField label={label} value={picked(colors[key])} onCommit={(v) => onPick({ [key]: v })} {...props} />;
  return (
    <section className="space-y-2" aria-label={title}>
      <h3 className="text-[13px] font-semibold text-text-base">{title}</h3>
      {row('text', 'Text', { inherited: own.text })}
      {row('active', 'Current page', { inherited: own.state })}
      {row('hover', 'When pointed at', { inherited: own.state })}
      {row('background', 'Background', own.background ? { inherited: own.background } : { inherited: null, behind: ground })}
      <ContrastNote ratio={contrastBetween(picked(colors.text) || own.text, picked(colors.background) || own.background || ground)} />
      {hint && <p className="text-xs text-subtle">{hint}</p>}
    </section>
  );
}

function Menu({ section, nav, links, tokens, phone, onContent }) {
  const { menu, dropdown } = nav.content;
  const { muted, primary, text } = tokens.colors;
  const bar = barColors(section);
  const inPanel = dropdownColors(dropdown);
  const pick = (part) => (patch) => onContent((now) => ({ [part]: { ...now[part], ...patch } }));
  const dropdowns = links.some(hasPanel);
  return (
    <>
      {!phone && <MenuColors title="Links in the bar" colors={menu} own={{ text: bar.text || muted, state: bar.text || text }} ground={bar.background || LIGHT} onPick={pick('menu')} />}
      <MenuColors
        title={phone || !dropdowns ? 'Menu on phones' : 'Dropdowns, and the menu on phones'}
        hint={phone && dropdowns && 'The dropdowns on computers have the same colors.'}
        colors={dropdown}
        own={{ text: inPanel.text || muted, state: inPanel.state || primary, background: LIGHT }}
        onPick={pick('dropdown')}
      />
      <p className="text-xs text-subtle">Add, rename or sort the links in your <Link to="/hub-admin/web/pages" className="text-primary hover:underline">Pages list</Link>.</p>
    </>
  );
}

function Button({ nav, index, tokens, onContent, onClose }) {
  const { ctas } = nav.content;
  const button = ctas[index];
  const set = (patch) => onContent((now) => ({ ctas: changeItem(ctas, index, patch)(now.ctas) }));
  const [ground, words] = [picked(button.backgroundColor), picked(button.textColor)];
  return (
    <>
      <LinkField label="Link" value={button.href || ''} placeholder="/about or https://…" onChange={(href) => set({ href })} />
      <div className="space-y-2">
        <ColorField label="Button color" value={ground} inherited={tokens.colors.primary} onCommit={(v) => set({ backgroundColor: v })} />
        <ColorField label="Label color" value={words} inherited={LIGHT} onCommit={(v) => set({ textColor: v })} />
        <ContrastNote ratio={contrastBetween(words || LIGHT, ground || tokens.colors.primary)} />
      </div>
      <div className="flex items-center justify-between gap-2">
        <Hint>Click its words on the page to change them.</Hint>
        <button
          type="button"
          onClick={() => { onContent((now) => { const at = whereIs(ctas, now.ctas, index); return { ctas: now.ctas.filter((_, i) => i !== at) }; }); onClose(); }}
          className="-mr-2 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium text-danger hover:bg-danger-light focus:outline-none focus-visible:ring-2 focus-visible:ring-danger"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove
        </button>
      </div>
    </>
  );
}

const WINDOWS = { background: [BarColors, 'Colors'], logo: [Logo, 'Logo'], menu: [Menu, 'Menu'], button: [Button, 'Button'] };

/**
 *   kind       'background' (of `section`, the header or the footer), or a part of the header
 *   index      which of its buttons
 *   links      the site's menu
 *   tokens     the site's look (resolveSiteTokens)
 *   phone      the phone view: there the menu is the one on phones
 *   onUpdate   changes the section, onContent the content of the header's block
 *   …          where it lies: see PagePopover
 */
export default function HeaderFooterPopover({ kind, index, section, links, tokens, phone, onUpdate, onContent, ...place }) {
  const site = useMemo(() => ({ presets: siteColorPresets(tokens), tokens }), [tokens]);
  const nav = navOf(section);
  const buttons = nav?.content.ctas || [];
  if (kind === 'button' && !buttons[index]) return null; // it is gone (Undo)
  const [Body, name] = WINDOWS[kind];
  const title = kind === 'button' && buttons.length > 1 ? `${name} ${index + 1}` : name;
  return (
    <SiteLookContext.Provider value={site}>
      <PagePopover {...place} title={title} label={kind === 'background' ? `Colors of the ${section.part.toLowerCase()}` : `${title} settings`}>
        <div className="space-y-4">
          <Body {...{ section, nav, index, links, tokens, phone, onUpdate, onContent }} onClose={place.onClose} />
        </div>
      </PagePopover>
    </SiteLookContext.Provider>
  );
}
