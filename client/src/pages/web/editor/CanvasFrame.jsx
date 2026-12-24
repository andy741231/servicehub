/**
 * CanvasFrame — renders the editor canvas inside a same-origin iframe.
 *
 * Why: CSS breakpoints (Tailwind `md:` etc.) respond to the *viewport*. In a
 * plain div, the Tablet/Mobile previews were just narrower boxes inside a
 * desktop-width window, so blocks kept their desktop layouts. Inside an
 * iframe of 768px / 390px the page lays out exactly as on a real device.
 *
 * How: children are rendered into the iframe body with a React portal (React
 * attaches its event listeners to the portal's document, so handlers work as
 * usual). The app's stylesheets are mirrored into the iframe — including Vite
 * HMR updates and the light/dark class — and the iframe grows to its content
 * height so the editor's own scroll container keeps scrolling the page.
 *
 * Code running on the canvas must use the element's own document/window
 * (`el.ownerDocument`, `el.ownerDocument.defaultView`), not the globals.
 *
 * `layoutWidth` (desktop): lay the page out at this width even when side
 * panels leave less room, and scale it down to fit. Blocks follow their own
 * width (container queries), so laying out at the narrower width showed
 * different layouts than visitors get (a half-width block: 1 column in the
 * editor, 2 on the site). The scale is exposed as `data-canvas-scale` on the
 * iframe for code that maps canvas coordinates into the editor window.
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const MIN_SCALE = 0.8;
const SRC_DOC = '<!DOCTYPE html><html><head><meta charset="utf-8"></head><body></body></html>';

/*
 * `viewportHeight` (Preview): the iframe is a fixed-height viewport that
 * scrolls its own document, like a browser window — so the site's sticky
 * header sticks and parallax reads real scroll, instead of the iframe growing
 * to the page height for the editor to scroll.
 *
 * `onScale(scale)` reports the current fit-to-width scale (zoom readout).
 */
export default function CanvasFrame({ width = '100%', layoutWidth, minHeight, viewportHeight, onDocument, onScale, title = 'Page canvas', className = '', minScale = MIN_SCALE, children }) {
  const iframeRef = useRef(null);
  const boxRef = useRef(null);
  const [boxWidth, setBoxWidth] = useState(0);
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return undefined;
    const ro = new ResizeObserver(() => setBoxWidth(box.clientWidth));
    ro.observe(box);
    setBoxWidth(box.clientWidth);
    return () => ro.disconnect();
  }, []);
  // Never shrink the page below MIN_SCALE: with several panels open it became
  // unreadable (0.3 at 1280px, a 128px sliver at 1024). Below that, lay the
  // page out narrower instead (as before scaling existed).
  let scale = 1;
  let frameWidth = layoutWidth;
  if (layoutWidth && boxWidth && boxWidth < layoutWidth) {
    scale = Math.max(minScale, boxWidth / layoutWidth);
    frameWidth = Math.round(boxWidth / scale);
  }
  const [mountNode, setMountNode] = useState(null);
  const [height, setHeight] = useState(0);
  // Editor controls drawn on the canvas (.site-editor-ui) undo the scale via
  // this variable, so toolbars, labels and handles keep their real size.
  useEffect(() => {
    mountNode?.ownerDocument.documentElement.style.setProperty('--ui-scale', String(1 / scale));
    onScale?.(scale);
  }, [mountNode, scale]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const docEl = mountNode?.ownerDocument.documentElement;
    if (!docEl) return undefined;
    // A frame that grows with its content needs no scrollbar, and must not show
    // one even while it is still growing: that makes the page narrower, so text
    // wraps and the height changes, so the frame follows and the scrollbar
    // goes, and so on. The page trembled for good.
    docEl.style.scrollbarWidth = viewportHeight ? '' : 'none';
    // As a viewport, the iframe's own vh is right (1vh = 1% of its height).
    if (viewportHeight) { docEl.style.removeProperty('--canvas-vh'); return undefined; }
    const setCanvasVh = () => docEl.style.setProperty('--canvas-vh', `${window.innerHeight / 100}px`);
    setCanvasVh();
    window.addEventListener('resize', setCanvasVh);
    return () => window.removeEventListener('resize', setCanvasVh);
  }, [mountNode, viewportHeight]);

  // 1vw counts the scrollbar of a visitor's window, and this frame has none:
  // text sized by the window came out a little smaller here.
  useEffect(() => {
    const docEl = mountNode?.ownerDocument.documentElement;
    if (!docEl) return;
    if (layoutWidth && !viewportHeight) docEl.style.setProperty('--canvas-vw', `${(frameWidth + window.innerWidth - layoutWidth) / 100}px`);
    else docEl.style.removeProperty('--canvas-vw');
  }, [mountNode, viewportHeight, layoutWidth, frameWidth]);

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return undefined;
    let cleanup = () => {};

    const init = () => {
      const doc = iframe.contentDocument;
      if (!doc?.body) return;
      // A navigation that slipped the click guard (stray script, a
      // non-cancelable click) replaces the srcdoc document with a real
      // page — re-arm the canvas rather than stamping editor chrome into
      // a live app (its #root could itself contain a canvas → recursion).
      if (doc.URL !== 'about:srcdoc') {
        iframe.srcdoc = SRC_DOC;
        return;
      }
      if (doc.body.dataset.canvasReady) return;
      doc.body.dataset.canvasReady = '1';
      doc.body.style.margin = '0';

      // Contain horizontal overflow at the document level. Block resize
      // handles protrude a few px past the canvas edge; without a clip they
      // grow document.scrollWidth, a scrollbar appears, the layout reflows,
      // the scrollbar disappears — an endless ~8px jitter across the canvas.
      // `clip` (not `hidden`) doesn't create a scroll container.
      doc.documentElement.style.overflowX = 'clip';
      doc.body.style.overflowX = 'clip';

      // Mirror stylesheets from the editor document. Public site routes and
      // floating canvas chrome are always light (admin dark mode is internal
      // only — mirroring `dark` turns `text-text-base` white on `bg-white`
      // pills and light-gray on public feature cards).
      const sync = () => {
        doc.head.querySelectorAll('[data-canvas-mirror]').forEach((n) => n.remove());
        document.head.querySelectorAll('style, link[rel="stylesheet"]').forEach((node) => {
          const copy = node.cloneNode(true);
          copy.setAttribute('data-canvas-mirror', '');
          doc.head.appendChild(copy);
        });
        doc.documentElement.classList.remove('dark');
        doc.documentElement.classList.add('light');
        doc.documentElement.style.colorScheme = 'light';
      };
      sync();
      const headObserver = new MutationObserver(sync);
      headObserver.observe(document.head, { childList: true, subtree: true, characterData: true, attributes: true });

      const root = doc.createElement('div');
      root.id = 'canvas-root';
      doc.body.appendChild(root);

      // Grow the iframe to its content height.
      const RO = doc.defaultView.ResizeObserver;
      const ro = new RO(() => setHeight(root.scrollHeight));
      ro.observe(root);

      setMountNode(root);
      onDocument?.(doc);
      cleanup = () => {
        headObserver.disconnect();
        ro.disconnect();
        onDocument?.(null);
      };
    };

    // srcdoc iframes become ready on load; handle an already-loaded frame too.
    if (iframe.contentDocument?.readyState === 'complete' && iframe.contentDocument.body) init();
    iframe.addEventListener('load', init);
    return () => {
      iframe.removeEventListener('load', init);
      cleanup();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const scaled = scale < 1;
  const minHeightPx = typeof minHeight === 'number' ? minHeight : parseFloat(minHeight || '');
  const scaledContentHeight = Math.max((height || 0) * scale, Number.isFinite(minHeightPx) ? minHeightPx : 0);
  const frameHeight = viewportHeight ? (scaled ? `calc((${viewportHeight}) / ${scale})` : viewportHeight) : (height || undefined);
  return (
    // With a layoutWidth the wrapper never takes the iframe's width (clip +
    // min-width 0), or a 1440px iframe would widen it and undo the scale.
    <div ref={boxRef} style={layoutWidth ? { minWidth: 0, overflow: 'clip', height: viewportHeight || (scaled && scaledContentHeight ? scaledContentHeight : undefined) } : undefined}>
      <iframe
        ref={iframeRef}
        title={title}
        srcDoc={SRC_DOC}
        data-canvas-scale={scale}
        data-canvas-viewport={viewportHeight ? '' : undefined}
        className={`block border-0 ${scaled ? '' : 'mx-auto'} ${className}`}
        style={scaled
          ? { width: frameWidth, height: frameHeight, minHeight: !viewportHeight && minHeight ? `calc((${minHeight}) / ${scale})` : undefined, transform: `scale(${scale})`, transformOrigin: '0 0' }
          : { width, height: frameHeight, minHeight: viewportHeight ? undefined : minHeight }}
      />
      {mountNode && createPortal(children, mountNode)}
    </div>
  );
}
