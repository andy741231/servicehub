/**
 * Slideshow (carousel) block — backward-compatible with the original
 * { aspect, autoplay, interval, slides: [{ image, title, text, alt }] } shape,
 * with optional vh height, slide transitions, bounded focal-point image pan,
 * mobile crops, per-slide CTAs, and configurable scrims.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Text, Image, Link, ListAdd } from './fields';
import { buildScrimGradient, layerPanStyle } from './parallaxMath';
import { buttonClass, isSafeUrl } from './siteRichText';

const ASPECT = { wide: 'aspect-video', landscape: 'aspect-[4/3]', tall: 'aspect-[3/4]' };
const stripHtml = (s) => String(s || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const clampIndex = (v, n) => Math.max(0, Math.min(n - 1, v));
const numOr = (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

function slidePan(slide, mobile = false) {
  const scale = mobile ? numOr(slide.mobileScale, 100) : numOr(slide.scale, 100);
  const posX = mobile ? numOr(slide.mobilePositionX, 50) : numOr(slide.positionX, 50);
  const posY = mobile ? numOr(slide.mobilePositionY, 50) : numOr(slide.positionY, 50);
  const pan = layerPanStyle({ scale, posX, posY });
  return {
    objectFit: pan.objectFit,
    objectPosition: pan.objectPosition,
    width: pan.width,
    height: pan.height,
    transform: `translate(calc(-50% + ${pan.posOffsetX}%), calc(-50% + ${pan.posOffsetY}%))`,
  };
}

function SlideImage({ slide, k }) {
  const usesMobile = !!(slide.mobileImage || numOr(slide.mobileScale, 100) !== 100 || numOr(slide.mobilePositionX, 50) !== 50 || numOr(slide.mobilePositionY, 50) !== 50);
  const alt = slide.alt || stripHtml(slide.title);
  return (
    <>
      <Image
        path={`slides.${k}.image`}
        value={slide.image}
        alt={alt}
        className={`rcmi-slide-img rcmi-slide-img--desktop ${usesMobile ? 'rcmi-slide-img--replaceable' : ''}`}
        wrapperClassName="absolute inset-0"
        style={slidePan(slide, false)}
        placeholder="Add slide image"
      />
      {usesMobile && (
        <Image
          path={slide.mobileImage ? `slides.${k}.mobileImage` : `slides.${k}.image`}
          value={slide.mobileImage || slide.image}
          alt=""
          className="rcmi-slide-img rcmi-slide-img--mobile"
          wrapperClassName="absolute inset-0 rcmi-slide-img-wrap--mobile"
          style={slidePan(slide, true)}
          placeholder="Add mobile image"
        />
      )}
    </>
  );
}

export default function Carousel({ c, cc, sStyle, edit }) {
  const slides = c.slides || [];
  const n = slides.length;
  const loop = c.loop !== false;
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const start = useMemo(() => {
    if (edit || !c.randomStart || n < 2) return 0;
    return Math.floor(Math.random() * n);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [index, setIndex] = useState(start);
  const [paused, setPaused] = useState(false);
  const current = n ? clampIndex(Math.min(index, n - 1), n) : 0;
  // In the editor, a slide that was just added is the one to see.
  const slideCount = useRef(n);
  useEffect(() => {
    if (edit && n === slideCount.current + 1) setIndex(n - 1);
    slideCount.current = n;
  }, [edit, n]);
  const go = (d) => setIndex((v) => {
    if (!n) return 0;
    if (loop) return (clampIndex(v, n) + d + n) % n;
    return clampIndex(clampIndex(v, n) + d, n);
  });

  useEffect(() => {
    if (!c.autoplay || edit || n < 2 || paused || reduced) return undefined;
    const t = setInterval(() => go(1), (Number(c.interval) || 6) * 1000);
    return () => clearInterval(t);
  }, [c.autoplay, c.interval, edit, n, paused, reduced, loop]); // eslint-disable-line react-hooks/exhaustive-deps

  const fill = c.heightMode === 'vh' || c.aspect === 'fill';
  const frame = c.heightMode === 'vh'
    ? 'rcmi-carousel-frame--vh'
    : fill
      ? 'h-full min-h-[240px]'
      : (ASPECT[c.aspect] || ASPECT.wide);
  const vh = Math.max(30, Math.min(100, Number(c.height) || 75));
  const frameStyle = c.heightMode === 'vh' ? { height: `calc(${vh} * var(--canvas-vh, 1vh))`, minHeight: `calc(${vh} * var(--canvas-vh, 1vh))` } : undefined;
  const transition = c.transition === 'slide' ? 'slide' : 'fade';
  const globalScrim = c.globalScrim ? buildScrimGradient(c.globalScrimStops || [
    { color: '#000000', opacity: 0, position: 0 },
    { color: '#000000', opacity: 65, position: 100 },
  ], c.globalScrimType || 'linear', c.globalScrimAngle ?? 180) : 'none';
  const arrow = 'absolute top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-surface/90 text-primary shadow hidden @min-[520px]:flex items-center justify-center hover:bg-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-white';
  const smallArrow = 'w-9 h-9 rounded-full flex @min-[520px]:hidden items-center justify-center text-text-base hover:bg-surface-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-primary';

  const slideBody = (s, k) => {
    const scrim = s.scrimStops ? buildScrimGradient(s.scrimStops, 'linear', 180) : globalScrim;
    const align = s.contentAlign || 'center';
    return (
      <>
        <SlideImage slide={s} k={k} />
        {scrim !== 'none' && <div className="absolute inset-0 pointer-events-none z-[1]" style={{ background: scrim }} aria-hidden="true" />}
        {(s.eyebrow || s.title || s.text || s.buttonText || edit) && (
          <div className={`rcmi-slide-copy rcmi-slide-copy--${align} ${scrim === 'none' ? 'bg-gradient-to-t from-black/70 to-transparent' : ''}`} style={{ color: sStyle?.color || 'hsl(var(--text-inverse))' }} data-optional={edit ? '' : undefined}>
            <Text optional className="rcmi-slide-eyebrow" path={`slides.${k}.eyebrow`} value={s.eyebrow} placeholder="Line above the title" away={k !== current} />
            <Text optional as="h3" className="site-heading text-2xl sm:text-3xl font-bold mb-1" style={{ color: 'inherit' }} path={`slides.${k}.title`} value={s.title} placeholder="Slide title" away={k !== current} />
            <Text optional as="p" className="site-text max-w-2xl opacity-90" style={{ color: 'inherit' }} path={`slides.${k}.text`} value={s.text} placeholder="Slide text" multiline away={k !== current} />
            {(s.buttonText || edit) && (
              <div className="mt-4" data-optional={edit ? '' : undefined}>
                <Link optional textPath={`slides.${k}.buttonText`} hrefPath={`slides.${k}.buttonLink`} text={s.buttonText} href={isSafeUrl(s.buttonLink)} className={buttonClass(s.buttonVariant || 'gold')} placeholder="Button" away={k !== current} />
              </div>
            )}
          </div>
        )}
      </>
    );
  };

  return (
    <section
      className={`relative rcmi-carousel ${fill ? 'h-full' : ''} ${cc}`}
      style={sStyle}
      aria-roledescription="carousel"
      aria-label={stripHtml(c.label) || 'Slideshow'}
      onMouseEnter={() => { if (c.pauseOnHover !== false) setPaused(true); }}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => { if (c.pauseOnHover !== false) setPaused(true); }}
      onBlur={() => setPaused(false)}
      onKeyDown={(e) => {
        if (edit || n < 2 || e.target.isContentEditable) return;
        if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
      }}
    >
      <div className={`relative w-full overflow-hidden bg-surface-tertiary ${frame}`} style={frameStyle}>
        {transition === 'slide' ? (
          <div
            className="flex h-full w-full transition-transform duration-500 ease-out"
            style={{ transform: `translateX(-${current * 100}%)`, transitionDuration: reduced ? '0ms' : undefined }}
          >
            {slides.map((s, k) => (
              <div key={k} className="relative min-w-full h-full overflow-hidden" role="group" aria-roledescription="slide" aria-label={`${k + 1} of ${n}`} aria-hidden={k !== current}>
                {slideBody(s, k)}
              </div>
            ))}
          </div>
        ) : slides.map((s, k) => {
          const on = k === current;
          return (
            <div
              key={k}
              className={`absolute inset-0 ${reduced ? '' : 'transition-opacity duration-500'}`}
              style={{ opacity: on ? 1 : 0, visibility: on ? 'visible' : 'hidden' }}
              role="group"
              aria-roledescription="slide"
              aria-label={`${k + 1} of ${n}`}
              aria-hidden={!on}
            >
              {slideBody(s, k)}
            </div>
          );
        })}
        {n > 1 && c.showArrows !== false && (
          <>
            <button type="button" className={`${arrow} left-3`} onClick={() => go(-1)} disabled={!loop && current === 0} aria-label="Previous slide"><ChevronLeft className="w-5 h-5" /></button>
            <button type="button" className={`${arrow} right-3`} onClick={() => go(1)} disabled={!loop && current === n - 1} aria-label="Next slide"><ChevronRight className="w-5 h-5" /></button>
          </>
        )}
      </div>
      {/* Without dots and arrows the editor still has to get to every slide: over the photo, where it takes no room. */}
      {edit?.selected && n > 1 && c.showDots === false && c.showArrows === false && (
        <div className="site-editor-chrome pointer-events-none absolute inset-x-0 bottom-1 z-20 flex justify-center">
          <span className="pointer-events-auto inline-flex items-center rounded-full bg-white text-xs font-semibold text-text-base shadow">
            <button type="button" className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-surface-raised" onClick={() => go(-1)} aria-label="Previous slide"><ChevronLeft className="w-4 h-4" /></button>
            Slide {current + 1} / {n}
            <button type="button" className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-surface-raised" onClick={() => go(1)} aria-label="Next slide"><ChevronRight className="w-4 h-4" /></button>
          </span>
        </div>
      )}
      {n > 1 && c.showDots !== false && (
        <div className="flex items-center justify-center gap-1 py-3">
          <button type="button" className={smallArrow} onClick={() => go(-1)} aria-label="Previous slide"><ChevronLeft className="w-5 h-5" /></button>
          {slides.map((_, k) => (
            <button
              key={k}
              type="button"
              onClick={() => setIndex(k)}
              aria-label={`Show slide ${k + 1}`}
              aria-current={k === current ? 'true' : undefined}
              className="w-8 h-8 flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-full"
            >
              <span className={`block rounded-full transition-all ${k === current ? 'w-6 h-2 bg-primary' : 'w-2 h-2 bg-border-strong'}`} />
            </button>
          ))}
          <button type="button" className={smallArrow} onClick={() => go(1)} aria-label="Next slide"><ChevronRight className="w-5 h-5" /></button>
        </div>
      )}
      <ListAdd path="slides" label="Add slide" make={() => ({ image: '', title: 'New slide', text: '', positionX: 50, positionY: 50, scale: 100, mobileScale: 100, mobilePositionX: 50, mobilePositionY: 50, contentAlign: 'center' })} />
    </section>
  );
}
