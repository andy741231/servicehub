/**
 * "Edit background": everything that lies behind a section's blocks — a photo or
 * a video, how dark it is, the colors — in one small window on the page, opened
 * with the button on the section itself (fluid/CornerChip). It is not in the
 * settings at the side as well: what starts on the page stays on the page.
 *
 * The colors are offered as this section in small, and only where they show: a
 * photo hides the background color, so all there is to choose on one is light
 * or dark text. What the section has now is the one that is marked.
 *
 * Every change shows on the page at once and is one step to undo.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ImageOff, ImagePlus, Plus, RefreshCw, Trash2, Video } from 'lucide-react';
import { SECTION_THEMES, siteColorPresets, siteThemeStyle } from '../../../site/siteTheme';
import { groundOf, photoBackground, sectionOverlayAlpha } from '../../../site/SiteSections';
import { resolveUrl } from '../../../site/siteRichText';
import { textToneFor } from '../../../site/textTone';
import AddMediaDialog from './AddMediaDialog';
import PagePopover from './PagePopover';
import { ColorField, SiteLookContext, SliderField, Tiles, useSectionLook } from './inspectorControls';

const ring = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary';
const MEDIA = {
  image: { key: 'backgroundImage', what: 'photo', Icon: ImagePlus },
  video: { key: 'backgroundVideo', what: 'video', Icon: Video },
};

/** The photo or video that is there, with Change and Remove; else a place to add one. `low`: neither is there. */
function Media({ kind, url, shade, low, first, onAsk, onRemove }) {
  const { what, Icon } = MEDIA[kind];
  const [broken, setBroken] = useState(false); // the address leads nowhere
  useEffect(() => { setBroken(false); }, [url]);
  const askProps = { type: 'button', onClick: onAsk, 'data-media': kind, 'data-first': first ? '' : undefined };
  if (!url) {
    return (
      <button {...askProps} className={`flex ${low ? 'h-[76px]' : 'h-[116px]'} flex-col items-center justify-center gap-1.5 rounded-[10px] border border-dashed border-border-strong text-[13px] font-medium text-text-base hover:border-primary hover:bg-primary-light ${ring}`}>
        <Icon className="h-5 w-5 text-muted" aria-hidden="true" /> Add {what}
      </button>
    );
  }
  const drawn = { src: resolveUrl(url), onError: () => setBroken(true), className: 'h-full w-full object-cover' };
  return (
    <div role="group" aria-label={what === 'photo' ? 'Photo' : 'Video'} className="flex h-[116px] flex-col overflow-hidden rounded-[10px] border border-border">
      <div className="relative min-h-0 flex-1 bg-[hsl(var(--text-muted)/0.1)]">
        {broken
          ? <p className="flex h-full flex-col items-center justify-center gap-1 px-2 text-center text-[11px] leading-tight text-muted"><ImageOff className="h-4 w-4" aria-hidden="true" /> Nothing at this address</p>
          : kind === 'video' ? <video {...drawn} muted playsInline preload="metadata" aria-hidden="true" /> : <img {...drawn} alt="" />}
        {!broken && shade > 0 && <span aria-hidden="true" className="absolute inset-0 bg-black" style={{ opacity: shade }} />}
      </div>
      <div className="flex h-9 shrink-0 border-t border-border">
        <button {...askProps} aria-label={`Change ${what}`} className={`flex flex-1 items-center justify-center gap-1.5 text-[13px] font-medium text-text-base hover:bg-surface-raised focus-visible:ring-inset ${ring}`}>
          <RefreshCw className="h-3.5 w-3.5 text-muted" aria-hidden="true" /> Change
        </button>
        <button type="button" onClick={onRemove} aria-label={`Remove ${what}`} title={`Remove ${what}`} className={`flex w-9 items-center justify-center border-l border-border text-muted hover:bg-danger-light hover:text-danger focus-visible:ring-inset ${ring}`}>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

const THEMES = [['', 'Default'], ...SECTION_THEMES.map((t) => [t.id, t.name])];
const hasLightText = (theme) => theme === 'dark' || theme === 'darkest';
/** The theme for light or for dark text: the one there is, if it has that. */
const themeWith = (light, theme) => (hasLightText(theme) === light ? theme : light ? 'dark' : undefined);

/** The section in small: a heading, a line of text and a button in the colors of a theme, on its background or on the photo. */
function Sample({ look, theme, cfg, className }) {
  const color = (part) => `hsl(${look[`--${theme ? `th-${theme}-` : ''}${part}`]})`;
  return (
    <span aria-hidden="true" className={`relative block w-full overflow-hidden rounded-[6px] ${className}`} style={{ background: color('background') }}>
      {cfg?.backgroundVideo ? (
        <>
          <video src={resolveUrl(cfg.backgroundVideo)} muted playsInline preload="metadata" className="absolute inset-0 h-full w-full object-cover" />
          <span className="absolute inset-0 bg-black" style={{ opacity: sectionOverlayAlpha(cfg) }} />
        </>
      ) : cfg?.backgroundImage && <span className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: photoBackground(cfg) }} />}
      <span className="absolute inset-0 flex items-end justify-between p-2">
        <span>
          <span className="block text-left text-[16px] font-bold leading-none" style={{ color: color('text-base'), fontFamily: look['--font-heading'] }}>Aa</span>
          <span className="mt-1.5 block h-[3px] w-8 rounded-full opacity-70" style={{ background: color('text-base') }} />
        </span>
        <span className="flex h-[13px] w-[26px] items-center justify-center rounded-[3px]" style={{ background: color('accent') }}>
          <span className="h-[2px] w-3 rounded-full bg-white" />
        </span>
      </span>
    </span>
  );
}

/** Draws a darkness on the page while the slider is dragged, as the site draws it (SiteSections). */
const showShade = (cfg) => (el, percent) => {
  if (cfg.backgroundImage) el.style.backgroundImage = photoBackground({ ...cfg, backgroundOverlay: percent });
  const overVideo = el.querySelector(':scope > * > [data-video-shade]'); // (not that of a video block)
  if (overVideo) overVideo.style.background = `rgba(0,0,0,${percent / 100})`;
};

/**
 *   tokens     the site's look (resolveSiteTokens)
 *   onUpdate   (patch, or a function of the section as it is then)
 *   sectionEl  () → the section on the page
 *   …          where it lies: see PagePopover
 */
export default function BackgroundPopover({ section, sectionLabel, tokens, onUpdate, sectionEl, ...place }) {
  const cfg = section.fluidConfig || {};
  const ground = () => groundOf(sectionEl());
  const setCfg = (patch) => onUpdate((now) => ({ fluidConfig: { ...now.fluidConfig, ...patch } }));
  const site = useMemo(() => ({ presets: siteColorPresets(tokens), tokens }), [tokens]);
  const look = useSectionLook(ground, `${section.id}|${section.backgroundColor}|${cfg.theme}`);
  const [asking, setAsking] = useState(null); // 'image' | 'video'
  const bodyRef = useRef(null);
  // The window with the photos is gone: back to the button that opened it, or
  // the one in its place.
  const doneAsking = () => {
    const kind = asking;
    setAsking(null);
    requestAnimationFrame(() => bodyRef.current?.querySelector(`[data-media="${kind}"]`)?.focus({ preventScroll: true }));
  };
  const colors = useMemo(() => siteThemeStyle(tokens), [tokens]);
  const own = section.backgroundColor || undefined;
  const setTheme = (theme, keepOwn) => onUpdate((now) => ({ backgroundColor: keepOwn && now.backgroundColor || null, fluidConfig: { ...now.fluidConfig, theme: theme || undefined } }));
  const shade = sectionOverlayAlpha(cfg);
  const over = cfg.backgroundVideo ? 'video' : cfg.backgroundImage ? 'photo' : null;
  const media = (kind) => (
    <Media
      kind={kind}
      url={cfg[MEDIA[kind].key]}
      shade={shade}
      low={!over}
      first={kind === 'image'}
      onAsk={() => setAsking(kind)}
      onRemove={() => {
        setCfg({ [MEDIA[kind].key]: undefined });
        requestAnimationFrame(() => bodyRef.current?.querySelector(`[data-media="${kind}"]`)?.focus({ preventScroll: true }));
      }}
    />
  );
  return (
    <SiteLookContext.Provider value={site}>
      <PagePopover {...place} label={`Background of ${sectionLabel}`} title="Background">
        <div ref={bodyRef} className="space-y-4">
          <div>
            <div className="grid grid-cols-2 gap-2">{media('image')}{media('video')}</div>
            {cfg.backgroundVideo && (
              <p className="mt-2 text-xs text-subtle">
                The video plays without sound, over and over. {cfg.backgroundImage ? 'The photo shows' : 'Add a photo too: it shows'} while it loads, and to people who switched movement off.
              </p>
            )}
          </div>
          {over && (
            <SliderField
              label="How dark"
              value={Math.round(shade * 100)}
              min={0}
              max={80}
              step={5}
              unit="%"
              resettable={false}
              target={ground}
              preview={showShade(cfg)}
              onCommit={(v) => setCfg({ backgroundOverlay: v ?? 0 })}
            />
          )}
          {over ? (
            <Tiles
              label={`Text on the ${over}`}
              value={hasLightText(cfg.theme) ? 'light' : 'dark'}
              options={[['light', 'Light text'], ['dark', 'Dark text']]}
              onChange={(v) => { if ((v === 'light') !== hasLightText(cfg.theme)) setTheme(themeWith(v === 'light', cfg.theme)); }}
            >
              {(v) => <Sample look={colors} theme={themeWith(v === 'light', cfg.theme)} cfg={cfg} className="h-[60px]" />}
            </Tiles>
          ) : (
            <div className="space-y-1.5">
              {/* A theme brings its own background: one chosen before would hide it. */}
              <Tiles label="Colors" cols={3} value={own ? null : cfg.theme || ''} options={THEMES} onChange={(theme) => setTheme(theme)}>
                {(theme) => <Sample look={colors} theme={theme} className="h-[46px]" />}
              </Tiles>
              {/* … and your own color text that reads on it. */}
              <div data-in-use={own ? '' : undefined} className={`rounded-[10px] border p-1.5 ${own ? 'border-primary bg-primary-light ring-1 ring-primary' : 'border-border'}`}>
                <ColorField
                  label="Your own color"
                  value={own}
                  inherited={null}
                  behind={look.background || look.behind}
                  mark={own
                    ? <span className="text-[13px] font-bold" style={{ color: textToneFor(own) === 'light' ? '#fffefa' : tokens.colors.text, fontFamily: colors['--font-heading'] }}>Aa</span>
                    : <span className="flex h-full w-full items-center justify-center bg-surface text-muted"><Plus className="h-4 w-4" /></span>}
                  onCommit={(v) => {
                    const tone = textToneFor(v);
                    onUpdate((now) => ({ backgroundColor: v || null, fluidConfig: { ...now.fluidConfig, theme: !v ? undefined : tone ? themeWith(tone === 'light', now.fluidConfig?.theme) : now.fluidConfig?.theme } }));
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </PagePopover>
      {asking && (
        <AddMediaDialog
          kind={asking}
          title={`${cfg[MEDIA[asking].key] ? 'Change' : 'Add'} ${MEDIA[asking].what}`}
          current={cfg[MEDIA[asking].key]}
          onPick={(url) => { setCfg({ [MEDIA[asking].key]: url, wantsMedia: undefined }); doneAsking(); }}
          onClose={doneAsking}
        />
      )}
    </SiteLookContext.Provider>
  );
}
