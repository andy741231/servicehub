import { useEffect, useRef } from 'react';
import { Text, Image, Link } from './fields';
import { buildScrimGradient, layerPanStyle, parallaxLayer, parallaxPhotoStyle, parallaxScrollOffset } from './parallaxMath';
import { buttonClass, isSafeUrl } from './siteRichText';

const numOr = (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

function HeroLayer({ c, layerKey }) {
  const wide = parallaxLayer(c, layerKey);
  if (!wide.url) return null;
  const phone = parallaxLayer(c, layerKey, true);
  const [wideStyle, phoneStyle] = [wide, phone].map(parallaxPhotoStyle);
  const usesPhone = Object.keys(wide).some((k) => wide[k] !== phone[k]);
  return (
    <div
      className={`rcmi-ph-layer rcmi-ph-layer--${layerKey}`}
      data-parallax-layer="1"
      data-layer={layerKey}
      data-speed={numOr(c[`${layerKey}Speed`], 0)}
      aria-hidden="true"
    >
      <Image
        path={`${layerKey}ImageUrl`}
        value={wide.url}
        alt=""
        className={`rcmi-ph-img rcmi-ph-motion rcmi-ph-img--desktop ${usesPhone ? 'rcmi-ph-img--replaceable' : ''}`}
        wrapperClassName="rcmi-ph-img-wrap"
        style={wideStyle}
        placeholder={`Add ${layerKey} image`}
      />
      {usesPhone && (
        <Image
          path={c.bgMobileImageUrl ? 'bgMobileImageUrl' : 'bgImageUrl'}
          value={phone.url}
          alt=""
          className="rcmi-ph-img rcmi-ph-motion rcmi-ph-img--mobile"
          wrapperClassName="rcmi-ph-img-wrap rcmi-ph-img-wrap--mobile"
          style={phoneStyle}
          placeholder="Add mobile image"
        />
      )}
    </div>
  );
}

export default function ParallaxHero({ c, cc, sStyle, edit }) {
  const rootRef = useRef(null);
  const height = Math.max(30, Math.min(100, Number(c.height) || 75));
  const isParallax = (c.mode || 'parallax') === 'parallax';
  const withMouse = c.parallaxMode === 'mouse';
  const scrim = buildScrimGradient(c.scrimStops, c.scrimType || 'linear', c.scrimAngle ?? 180);
  const align = c.contentAlign || 'center';

  // Each photo moves by a share (its speed) of the room its size leaves it: from
  // one end to the other while the block passes the window, or while the mouse
  // goes from its top to its bottom. The words move by the pixel.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || edit || !isParallax) return undefined;
    const win = root.ownerDocument?.defaultView || window;
    if (win.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const layers = Array.from(root.querySelectorAll('[data-parallax-layer="1"], [data-content-layer="1"]'));
    if (!layers.length) return undefined;
    const sizes = Object.fromEntries(['bg', 'mid', 'fg'].map((key) => [key, [false, true].map((phone) => {
      const layer = parallaxLayer(c, key, phone);
      return { scale: layer.scale, pan: layerPanStyle(layer).posOffsetY };
    })]));
    let visible = false;
    let raf = 0;
    let mouse = 0; // -1 = at the top of the block, 1 = at its bottom

    const paint = () => {
      raf = 0;
      const rect = root.getBoundingClientRect();
      const H = rect.height || 1;
      const V = win.innerHeight || 1;
      const dist = withMouse ? (-mouse * (V + H)) / 2 : rect.top + H / 2 - V / 2;
      const phone = win.innerWidth <= 767;
      const travel = phone ? (Number(c.mobileIntensity) || 0) / 100 : 1;
      layers.forEach((layer) => {
        const speed = Number(layer.dataset.speed) || 0;
        const { scale, pan } = sizes[layer.dataset.layer]?.[phone ? 1 : 0] || {};
        const offset = scale == null ? -dist * speed * travel : parallaxScrollOffset(dist, H, V, scale, pan, speed, travel);
        layer.style.setProperty('--parallax-y', `${offset}px`);
      });
    };
    const schedule = () => { if (visible && !raf) raf = win.requestAnimationFrame(paint); };
    const io = new win.IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting);
      if (visible) schedule();
    }, { root: null, threshold: 0 });
    io.observe(root);

    const onMouse = (e) => {
      if (e.pointerType === 'touch') return; // a finger scrolls
      const rect = root.getBoundingClientRect();
      mouse = (e.clientY - (rect.top + rect.height / 2)) / Math.max(1, rect.height / 2);
      schedule();
    };
    const onLeave = () => { mouse = 0; schedule(); };
    if (withMouse) {
      root.addEventListener('pointermove', onMouse);
      root.addEventListener('pointerleave', onLeave);
    } else {
      win.addEventListener('scroll', schedule, { passive: true });
      win.addEventListener('resize', schedule);
    }
    visible = true;
    schedule();
    return () => {
      io.disconnect();
      if (raf) win.cancelAnimationFrame(raf);
      root.removeEventListener('pointermove', onMouse);
      root.removeEventListener('pointerleave', onLeave);
      win.removeEventListener('scroll', schedule);
      win.removeEventListener('resize', schedule);
    };
  }, [c, edit, isParallax, withMouse]);

  return (
    <section
      ref={rootRef}
      className={`rcmi-parallax-hero ${isParallax ? 'rcmi-parallax-hero--motion' : 'rcmi-parallax-hero--static'} ${withMouse ? 'rcmi-parallax-hero--mouse' : ''} rcmi-parallax-hero--align-${align} ${edit?.selected ? 'rcmi-parallax-hero--edit' : ''} ${cc}`}
      style={{ ...sStyle, height: `calc(${height} * var(--canvas-vh, 1vh))`, minHeight: `calc(${height} * var(--canvas-vh, 1vh))`, boxSizing: 'border-box' }}
    >
      <div className="rcmi-ph-bg-fallback" aria-hidden="true" />
      <HeroLayer c={c} layerKey="bg" />
      {edit?.PhotoPrompt && !c.bgImageUrl && <edit.PhotoPrompt path="bgImageUrl" />}
      {isParallax && <HeroLayer c={c} layerKey="mid" />}
      {isParallax && <HeroLayer c={c} layerKey="fg" />}
      {scrim !== 'none' && <div className="rcmi-ph-scrim" style={{ background: scrim }} aria-hidden="true" />}
      <div className="rcmi-parallax-inner">
        <div className="rcmi-ph-content" data-content-layer="1" data-speed={numOr(c.contentSpeed, 0)}>
          <Text optional className="rcmi-ph-eyebrow" path="eyebrow" value={c.eyebrow} placeholder="Line above the title" />
          <Text as="h1" className="rcmi-ph-title" path="title" value={c.title} placeholder="Hero title" />
          <Text optional as="p" className="site-text rcmi-ph-subtitle" path="subtitle" value={c.subtitle} placeholder="Hero subtitle" label="Subtitle" multiline />
          {(c.buttonText || c.button2Text || edit) && (
            <div className="rcmi-ph-actions" data-optional={edit ? '' : undefined}>
              {(c.buttonText || edit) && <Link optional textPath="buttonText" hrefPath="buttonLink" text={c.buttonText} href={isSafeUrl(c.buttonLink)} className={buttonClass(c.buttonVariant || 'gold')} placeholder="Button" />}
              {(c.button2Text || edit) && <Link optional textPath="button2Text" hrefPath="button2Link" text={c.button2Text} href={isSafeUrl(c.button2Link)} className={buttonClass(c.button2Variant || 'outline')} placeholder="Second button" />}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
