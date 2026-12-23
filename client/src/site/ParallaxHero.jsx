import { useEffect, useRef } from 'react';
import { Text, Image, Link } from './fields';
import { buildScrimGradient, clampParallaxOffset, layerPanStyle, parallaxScrollOffset } from './parallaxMath';
import { buttonClass, isSafeUrl } from './siteRichText';

const numOr = (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

const layerConfig = (c, key) => ({
  url: c[`${key}ImageUrl`],
  scale: numOr(c[`${key}Scale`], 100),
  x: numOr(c[`${key}PositionX`], 50),
  y: numOr(c[`${key}PositionY`], 50),
  speed: numOr(c[`${key}Speed`], 0),
});

function HeroLayer({ c, layerKey, edit }) {
  const cfg = layerConfig(c, layerKey);
  const path = `${layerKey}ImageUrl`;
  const alt = `${layerKey} layer image`;
  const styleFor = ({ url, scale, x, y }) => {
    const pan = layerPanStyle({ scale, posX: x, posY: y, invertY: true });
    return {
      pan,
      style: {
        objectFit: pan.objectFit,
        objectPosition: pan.objectPosition,
        width: pan.width,
        height: pan.height,
        transform: `translate(calc(-50% + ${pan.posOffsetX}%), calc(-50% + ${pan.posOffsetY}%)) translateY(var(--parallax-y, 0px))`,
      },
    };
  };
  const desktop = styleFor(cfg);
  const mobileUrl = layerKey === 'bg' ? (c.bgMobileImageUrl || '') : '';
  const mobileScale = layerKey === 'bg' ? numOr(c.bgMobileScale, cfg.scale) : cfg.scale;
  const mobileX = layerKey === 'bg' ? numOr(c.bgMobilePositionX, cfg.x) : cfg.x;
  const mobileY = layerKey === 'bg' ? numOr(c.bgMobilePositionY, cfg.y) : cfg.y;
  const usesMobile = layerKey === 'bg' && !!(mobileUrl || mobileScale !== cfg.scale || mobileX !== cfg.x || mobileY !== cfg.y);
  const mobile = layerKey === 'bg' ? styleFor({
    url: mobileUrl || cfg.url,
    scale: mobileScale,
    x: mobileX,
    y: mobileY,
  }) : null;

  if (!cfg.url) return null;
  return (
    <div
      className={`rcmi-ph-layer rcmi-ph-layer--${layerKey}`}
      data-parallax-layer="1"
      data-speed={cfg.speed}
      data-scale={cfg.scale}
      data-pan={desktop.pan.posOffsetY}
      data-mobile-scale={mobileScale}
      data-mobile-pan={mobile ? mobile.pan.posOffsetY : desktop.pan.posOffsetY}
      aria-hidden="true"
    >
      <Image
        path={path}
        value={cfg.url}
        alt={alt}
        className={`rcmi-ph-img rcmi-ph-motion rcmi-ph-img--desktop ${usesMobile ? 'rcmi-ph-img--replaceable' : ''}`}
        wrapperClassName="rcmi-ph-img-wrap"
        style={desktop.style}
        placeholder={`Add ${layerKey} image`}
      />
      {layerKey === 'bg' && usesMobile && (
        <Image
          path="bgMobileImageUrl"
          value={mobileUrl || cfg.url}
          alt=""
          className="rcmi-ph-img rcmi-ph-motion rcmi-ph-img--mobile"
          wrapperClassName="rcmi-ph-img-wrap rcmi-ph-img-wrap--mobile"
          style={mobile.style}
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
  const scrim = buildScrimGradient(c.scrimStops, c.scrimType || 'linear', c.scrimAngle ?? 180);
  const align = c.contentAlign || 'center';

  useEffect(() => {
    const root = rootRef.current;
    if (!root || edit || !isParallax) return undefined;
    const win = root.ownerDocument?.defaultView || window;
    if (win.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const layers = Array.from(root.querySelectorAll('[data-parallax-layer="1"], [data-content-layer="1"]'));
    if (!layers.length) return undefined;
    let visible = false;
    let raf = 0;
    let mouseTarget = null;

    const paintScroll = () => {
      raf = 0;
      const rect = root.getBoundingClientRect();
      const H = rect.height || 1;
      const V = win.innerHeight || 1;
      const dist = rect.top + H / 2 - V / 2;
      const travel = (win.innerWidth <= 767 ? (Number(c.mobileIntensity) || 0) / 100 : 1);
      layers.forEach((layer) => {
        const mobileView = win.innerWidth <= 767;
        const scale = mobileView ? numOr(layer.dataset.mobileScale, numOr(layer.dataset.scale, 100)) : numOr(layer.dataset.scale, 100);
        const pan = mobileView ? numOr(layer.dataset.mobilePan, 0) : numOr(layer.dataset.pan, 0);
        const speed = Number(layer.dataset.speed) || 0;
        const isContent = layer.dataset.contentLayer === '1';
        let offset = 0;
        if ((c.parallaxMode || 'scroll') === 'mouse') {
          if (mouseTarget) {
            const desired = mouseTarget.y * H * speed * 0.16 * travel;
            offset = isContent ? desired : clampParallaxOffset(desired, H, scale, pan);
          }
        } else {
          offset = isContent ? -dist * speed * travel : parallaxScrollOffset(dist, H, V, scale, pan, speed, travel);
        }
        layer.style.setProperty('--parallax-y', `${offset}px`);
      });
      if ((c.parallaxMode || 'scroll') === 'mouse' && mouseTarget) {
        // Re-run while the cursor is over the hero; the next mousemove schedules it.
      }
    };
    const schedule = () => { if (visible && !raf) raf = win.requestAnimationFrame(paintScroll); };
    const io = new win.IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting);
      if (visible) schedule();
    }, { root: null, threshold: 0 });
    io.observe(root);

    const onMouse = (e) => {
      const rect = root.getBoundingClientRect();
      mouseTarget = { x: (e.clientX - (rect.left + rect.width / 2)) / Math.max(1, rect.width / 2), y: (e.clientY - (rect.top + rect.height / 2)) / Math.max(1, rect.height / 2) };
      schedule();
    };
    const onLeave = () => { mouseTarget = null; layers.forEach((l) => l.style.setProperty('--parallax-y', '0px')); };
    if ((c.parallaxMode || 'scroll') === 'mouse') {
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
  }, [c, edit, isParallax]);

  return (
    <section
      ref={rootRef}
      className={`rcmi-parallax-hero ${isParallax ? 'rcmi-parallax-hero--motion' : 'rcmi-parallax-hero--static'} rcmi-parallax-hero--align-${align} ${edit ? 'rcmi-parallax-hero--edit' : ''} ${cc}`}
      style={{ ...sStyle, height: `calc(${height} * var(--canvas-vh, 1vh))`, minHeight: `calc(${height} * var(--canvas-vh, 1vh))`, boxSizing: 'border-box' }}
    >
      <div className="rcmi-ph-bg-fallback" aria-hidden="true" />
      <HeroLayer c={c} layerKey="bg" edit={edit} />
      {edit?.PhotoPrompt && c.wantsMedia && !c.bgImageUrl && <edit.PhotoPrompt path="bgImageUrl" />}
      {isParallax && <HeroLayer c={c} layerKey="mid" edit={edit} />}
      {isParallax && <HeroLayer c={c} layerKey="fg" edit={edit} />}
      {scrim !== 'none' && <div className="rcmi-ph-scrim" style={{ background: scrim }} aria-hidden="true" />}
      <div className="rcmi-parallax-inner">
        <div className="rcmi-ph-content" data-content-layer="1" data-speed={numOr(c.contentSpeed, 0)}>
          <Text optional className="rcmi-ph-eyebrow" path="eyebrow" value={c.eyebrow} placeholder="Eyebrow" />
          <Text as="h1" className="rcmi-ph-title" path="title" value={c.title} placeholder="Hero title" />
          <Text optional as="p" className="rcmi-ph-subtitle" path="subtitle" value={c.subtitle} placeholder="Hero subtitle" multiline />
          {(c.buttonText || c.button2Text || edit) && (
            <div className="rcmi-ph-actions">
              {(c.buttonText || edit) && <Link optional textPath="buttonText" hrefPath="buttonLink" text={c.buttonText} href={isSafeUrl(c.buttonLink)} className={buttonClass(c.buttonVariant || 'gold')} placeholder="Button" />}
              {(c.button2Text || edit) && <Link optional textPath="button2Text" hrefPath="button2Link" text={c.button2Text} href={isSafeUrl(c.button2Link)} className={buttonClass(c.button2Variant || 'outline')} placeholder="Second button" />}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
