/**
 * Page sections — layout math shared by the public renderer and the editor's
 * interactive grid (pages/web/editor/fluid/FluidSection.jsx), so a block sits
 * at the same place in both.
 */
import { useEffect, useRef } from 'react';
import { sectionTextTone } from './textTone';
import SiteBlock from './SiteBlock';
import { resolveUrl } from './siteRichText';

export const MOBILE_GRID_COLUMNS = 6;

/** Darkening layer over a section photo, so text on top stays readable. */
export const SECTION_OVERLAYS = { none: 0, light: 0.25, medium: 0.45, dark: 0.65 };

/**
 * Darkening over a background photo/video, 0–1. Stored as a percentage
 * (inspector slider) or, on older pages, as none/light/medium/dark.
 */
export function sectionOverlayAlpha(cfg = {}) {
  const v = cfg.backgroundOverlay;
  if (typeof v === 'number') return Math.max(0, Math.min(90, v)) / 100;
  return SECTION_OVERLAYS[v] ?? 0;
}

/**
 * Section width (inspector → Width): Full | Standard | Custom.
 *
 *   fluidConfig.width        'full' | 'standard' | 'custom'
 *   fluidConfig.customWidth  px (custom only)
 *
 * Standard is the site's standard width (Styles → Layout, --site-standard-width).
 * Standard and Custom keep a side gutter (--site-margin) so content never
 * touches the screen edge.
 *
 * Older sections stored `contentWidth` instead ('narrow' 760 / 'medium' 1100 /
 * unset = full). They read as Full or Custom and keep their exact old style
 * (no gutter), so published pages don't move.
 */
export const SECTION_CONTENT_WIDTHS = { narrow: 760, medium: 1100 }; // legacy contentWidth
export const SECTION_WIDTHS = ['full', 'standard', 'custom'];
export const CUSTOM_WIDTH_RANGE = { min: 480, max: 1920, fallback: 1100 };

const clampCustom = (px) => {
  const n = Math.round(Number(px));
  if (!Number.isFinite(n)) return CUSTOM_WIDTH_RANGE.fallback;
  return Math.min(CUSTOM_WIDTH_RANGE.max, Math.max(CUSTOM_WIDTH_RANGE.min, n));
};

/** { mode: 'full'|'standard'|'custom', px: number|null, legacy: boolean } */
export function sectionWidth(cfg = {}) {
  const c = cfg || {};
  if (SECTION_WIDTHS.includes(c.width)) {
    return { mode: c.width, px: c.width === 'custom' ? clampCustom(c.customWidth) : null, legacy: false };
  }
  const legacyPx = SECTION_CONTENT_WIDTHS[c.contentWidth];
  if (legacyPx) return { mode: 'custom', px: legacyPx, legacy: true };
  return { mode: 'full', px: null, legacy: !c.width };
}

/**
 * Marker for the section's grid (UX plan 3.6): Standard and Custom sections
 * (new model) carry `data-section-width`, inside which blocks fill their
 * cell instead of applying their own max-width caps (index.css). Full and
 * legacy-width sections keep the caps, so published pages don't move.
 */
export function sectionWidthAttr(cfg) {
  const { mode, legacy } = sectionWidth(cfg);
  return mode !== 'full' && !legacy ? mode : undefined;
}

export function sectionContentWidthStyle(cfg = {}) {
  const { mode, px, legacy } = sectionWidth(cfg);
  if (mode === 'full') return {};
  if (legacy) return { maxWidth: px, marginLeft: 'auto', marginRight: 'auto' };
  const cap = mode === 'standard' ? 'var(--site-standard-width, 1152px)' : `${px}px`;
  return {
    // The cap, but never closer than the site margin to either screen edge.
    maxWidth: `min(${cap}, calc(100% - 2 * var(--site-margin, 24px)))`,
    marginLeft: 'auto',
    marginRight: 'auto',
  };
}

/**
 * Looping, muted background video (fluidConfig.backgroundVideo) behind the
 * section's content, with the same darkening as photos. Paused for people
 * who prefer reduced motion. Decorative: hidden from assistive tech.
 */
export function SectionVideo({ cfg }) {
  const ref = useRef(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const reduce = v.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) v.pause();
  }, [cfg?.backgroundVideo]);
  if (!cfg?.backgroundVideo) return null;
  const o = sectionOverlayAlpha(cfg);
  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden', zIndex: 0, pointerEvents: 'none' }}>
      <video
        ref={ref}
        src={resolveUrl(cfg.backgroundVideo)}
        poster={cfg.backgroundImage ? resolveUrl(cfg.backgroundImage) : undefined}
        autoPlay muted loop playsInline preload="metadata"
        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
      />
      <div data-video-shade="" style={{ position: 'absolute', inset: 0, background: `rgba(0,0,0,${o})` }} />
    </div>
  );
}

/** Section background photo (kept in the fluidConfig JSON — no schema change). */
export function photoBackground(cfg) {
  const o = sectionOverlayAlpha(cfg);
  const url = `url("${resolveUrl(cfg.backgroundImage)}")`;
  return o ? `linear-gradient(rgba(0,0,0,${o}), rgba(0,0,0,${o})), ${url}` : url;
}
function sectionBackground(section) {
  const cfg = section.fluidConfig || {};
  if (!cfg.backgroundImage) return {};
  return {
    backgroundImage: photoBackground(cfg),
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  };
}

/** Outer box (padding/margins/background) of a section. Defaults are 0. */
export function sectionBoxStyle(section) {
  return {
    ...sectionBackground(section),
    paddingTop:      section.paddingTop     ?? 0,
    paddingBottom:   section.paddingBottom  ?? 0,
    paddingLeft:     section.paddingLeft    ?? 0,
    paddingRight:    section.paddingRight   ?? 0,
    marginTop:       section.marginTop      ?? 0,
    marginBottom:    section.marginBottom   ?? 0,
    backgroundColor: section.backgroundColor || undefined,
  };
}

/**
 * Section height. Every setting is a minimum: a section always grows to fit
 * its content.
 *
 *   fluidConfig.height        unset = automatic (its content, on a grid of at
 *                             least 4 rows plus an empty one)
 *                             's' | 'm' | 'l' | 'screen' = a share of the window
 *                             'custom' = heightPx, set by dragging the section's
 *                             bottom edge or in the panel
 *   fluidConfig.heightPx      px, padding included (custom only)
 *   fluidConfig.heightMobile  px, phones only. Phones have their own height, as
 *                             in Squarespace: a custom height made for a wide
 *                             screen doesn't apply to them; the presets do.
 *
 * Older sections store `fillScreen` + `minHeight` px, on wide screens and
 * phones alike; they read as custom and keep their exact look until changed.
 *
 * --canvas-vh keeps the presets right on the editor canvas (an iframe that
 * grows to its content); 1vh on the site.
 */
export const SECTION_HEIGHTS = { s: 40, m: 60, l: 80, screen: 100 };
export const SECTION_HEIGHT_RANGE = { min: 40, max: 3000 };

const clampHeight = (px) => {
  const n = Math.round(Number(px));
  return n > 0 ? Math.min(SECTION_HEIGHT_RANGE.max, Math.max(SECTION_HEIGHT_RANGE.min, n)) : null;
};

/**
 * { mode: 'auto'|'s'|'m'|'l'|'screen'|'custom', px, minHeight, older }
 * for wide screens, or for phones (`mobile`).
 */
export function sectionHeight(cfg, { mobile = false } = {}) {
  const c = cfg || {};
  const own = clampHeight(mobile ? c.heightMobile : c.height === 'custom' ? c.heightPx : null);
  if (own) return { mode: 'custom', px: own, minHeight: own, older: false };
  const vh = SECTION_HEIGHTS[c.height];
  if (vh) return { mode: c.height, px: null, minHeight: `calc(${vh} * var(--canvas-vh, 1vh))`, older: false };
  if (c.fillScreen && c.height !== 'custom') return { mode: 'custom', px: c.minHeight || 320, minHeight: c.minHeight || 320, older: true };
  return { mode: 'auto', px: null, minHeight: undefined, older: false };
}

/** The fluidConfig change that gives a section a height of `px`. */
export const sectionHeightPatch = (px, { mobile = false } = {}) => (mobile
  ? { heightMobile: clampHeight(px) }
  : { height: 'custom', heightPx: clampHeight(px), fillScreen: false });

const ALIGN = { center: 'center', bottom: 'flex-end' };

/**
 * The section's grid ends with its content — no empty row below, no 4-row
 * floor — when it has its own height (or it couldn't be made shorter) and when
 * its content is centred or at the bottom (or it wouldn't really be).
 */
function gridFitsContent(cfg, mobile) {
  const h = sectionHeight(cfg, { mobile });
  return (h.mode === 'custom' && !h.older) || (h.mode !== 'auto' && !!ALIGN[cfg?.verticalAlignment]);
}

/**
 * Where the content sits in a section taller than it (vertical alignment):
 * `box` for the section, `grid` for its grid. Nothing for top or automatic.
 */
export function sectionAlignStyle(cfg, { mobile = false } = {}) {
  const justifyContent = ALIGN[cfg?.verticalAlignment];
  if (!justifyContent || sectionHeight(cfg, { mobile }).mode === 'auto') return { box: {}, grid: {} };
  return { box: { display: 'flex', flexDirection: 'column', justifyContent }, grid: { width: '100%', flexShrink: 0 } };
}

/**
 * The same for the published page, where one element serves wide screens and
 * phones: different heights go through CSS variables (index.css).
 */
function publicHeight(cfg) {
  const wide = sectionHeight(cfg).minHeight;
  const phone = sectionHeight(cfg, { mobile: true }).minHeight;
  if (wide === phone) return { style: { minHeight: wide } };
  const css = (v) => (typeof v === 'number' ? `${v}px` : v ?? 'auto');
  return { className: 'section-height', style: { '--section-height': css(wide), '--section-height-phone': css(phone) } };
}

/**
 * Section shapes (the "Bottom edge" setting: slant, curve, wave, zigzag). The
 * bottom edge of a section's background is cut to the shape, and the background
 * of what comes next reaches up under it: that is what the cut shows. Only
 * backgrounds meet there. The words of both sections keep clear of the shape,
 * and nothing on the page moves for it.
 *
 * Such a background is a layer of its own (SectionGround), behind the content
 * of all sections and over the backgrounds further down the page. Any other
 * section has its background on itself. The editor canvas uses the same parts.
 */
const zigzag = (() => { let d = 'M0 0H100'; for (let x = 100, up = false; x > 0; x -= 5, up = !up) d += `L${x - 2.5} ${up ? 0 : 10}`; return `${d}L0 0Z`; })();
export const SECTION_DIVIDERS = {
  slant: 'M0 0H100V0L0 10Z',
  curve: 'M0 0H100V0C70 13.33 30 13.33 0 0Z',
  wave: 'M0 0H100V5C83 10 67 0 50 5S17 10 0 5Z',
  zigzag,
};
/** The height of a section's shaped bottom edge, in px. 0: a straight one. */
export function shapeHeight(section) {
  const cfg = section?.fluidConfig;
  return SECTION_DIVIDERS[cfg?.divider] ? Math.max(16, Math.min(240, Number(cfg.dividerHeight) || 60)) : 0;
}

/** How far the background of `section` reaches up: under the shape of the one before it, unless the page shows between the two. */
export const shapeAbove = (before, section) => (before?.marginBottom || section?.marginTop ? 0 : shapeHeight(before));

/** The sections visitors see. */
export const shownSections = (sections) => (sections || []).filter((section) => !section.fluidConfig?.hidden);

function shapeMask(section) {
  const H = shapeHeight(section);
  if (!H) return {};
  const svg = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 10' preserveAspectRatio='none'><path d='${SECTION_DIVIDERS[section.fluidConfig.divider]}' fill='black'/></svg>`)}")`;
  const mask = `linear-gradient(#000, #000) top / 100% calc(100% - ${H}px) no-repeat, ${svg} bottom / 100% ${H}px no-repeat`;
  return { WebkitMask: mask, mask }; // Safari still needs the prefix
}

/** Whether a section's background is a layer of its own. `under`: the height of the shape above it. */
export const hasGround = (section, under) => under > 0 || shapeHeight(section) > 0;

/** What that changes on the section itself (over sectionBoxStyle). */
export const onGroundStyle = (section) => ({
  backgroundImage: 'none',
  backgroundColor: 'transparent',
  paddingBottom: (section.paddingBottom ?? 0) + shapeHeight(section),
});

/**
 * A section's background: its color or theme, photo and video, reaching up
 * `under` the shape above it and cut to its own. `level`: its place on the page.
 * Goes right before the section, in a box around both (position: relative).
 */
export function SectionGround({ section, under = 0, level = 0, children }) {
  const cfg = section.fluidConfig || {};
  // A shape is cut out of something: without a color, out of the page's own.
  const color = section.backgroundColor || (shapeHeight(section) && !cfg.theme ? 'var(--color-surface)' : undefined);
  return (
    <div
      aria-hidden="true"
      data-section-ground=""
      data-section-theme={cfg.theme || undefined}
      style={{
        ...sectionBackground(section),
        backgroundColor: color,
        position: 'absolute',
        inset: `${-under}px 0 0`,
        zIndex: -1 - level,
        pointerEvents: 'none',
        ...shapeMask(section),
      }}
    >
      <SectionVideo cfg={cfg} />
      {children}
    </div>
  );
}

/** The element with a section's background: its ground, or the section itself. */
export const groundOf = (el) => (el?.previousElementSibling?.matches('[data-section-ground]') ? el.previousElementSibling : el);

/** A section, with its ground if it has one. */
const withGround = (section, under, level, box) => (hasGround(section, under)
  ? <div style={{ position: 'relative' }}><SectionGround section={section} under={under} level={level} />{box}</div>
  : box);

/**
 * Mobile placements for a section's blocks (same order as `blocks`).
 * Blocks with their own mobile layout (`fluidMobile`) keep it. Otherwise the
 * section is auto-stacked: blocks in desktop reading order (row, then
 * column), each full width, keeping its desktop height, one after another.
 * (Previously desktop columns were reused on the 6-column grid, so a block
 * right of column 7 rendered at zero width — invisible on phones.)
 */
export function mobilePlacements(blocks) {
  const list = blocks || [];
  if (list.length && list.every((b) => b.fluidMobile)) return list.map((b) => b.fluidMobile);
  const desk = list.map((b) => b.fluid || {});
  const order = list.map((_, i) => i).sort((a, b) =>
    ((desk[a].rowStart || 1) - (desk[b].rowStart || 1)) || ((desk[a].colStart || 1) - (desk[b].colStart || 1)) || (a - b));
  const out = new Array(list.length);
  // Start where the first desktop block starts, so a section's top spacing is kept.
  let cursor = Math.min(...desk.map((f) => f.rowStart || 1), Infinity);
  if (!Number.isFinite(cursor)) cursor = 1;
  for (const i of order) {
    if (list[i].fluidMobile) { out[i] = list[i].fluidMobile; continue; }
    const f = desk[i];
    const span = Math.max(1, (f.rowEnd || 3) - (f.rowStart || 1));
    out[i] = { colStart: 1, colEnd: MOBILE_GRID_COLUMNS + 1, rowStart: cursor, rowEnd: cursor + span, zIndex: f.zIndex ?? 0 };
    cursor += span;
  }
  return out;
}

/**
 * Grid metrics for a fluid section.
 * @param mobile  use the 6-column mobile grid and mobile placements
 * @param extraRows  extra empty rows (the editor adds room while dragging)
 */
export function fluidGridMetrics(section, { mobile = false, extraRows = 0 } = {}) {
  const cfg = section.fluidConfig || {};
  const columns = mobile ? MOBILE_GRID_COLUMNS : (cfg.gridColumns || 24);
  const rowHeight = cfg.rowHeight || 80;
  const gapH = cfg.gap?.horizontal ?? 8;
  const gapV = cfg.gap?.vertical ?? 8;
  const blocks = section.blocks || [];
  const placements = mobile ? mobilePlacements(blocks) : blocks.map((b) => b.fluid || {});
  const maxRowEnd = placements.reduce((max, f) => Math.max(max, f.rowEnd ?? 3), 1);
  // Page sections keep a trailing empty row (drop room) and a 4-row floor.
  // Chrome sections (header/footer) opt into `trimTrailing` + `minRows` so
  // the bar is exactly as tall as its content — same math for the editor.
  // Sections with their own height end with their content too (gridFitsContent).
  const fits = gridFitsContent(cfg, mobile);
  const rows = Math.max(maxRowEnd - (cfg.trimTrailing || fits ? 1 : 0), fits ? 1 : cfg.minRows ?? 4) + extraRows;
  // A hero or slideshow alone in a trimmed section knows its own height (a
  // share of the window, or its picture's shape). Rows of a fixed height only
  // come near it — a band below, or it runs over the next section — so there
  // the rows follow it.
  const hugs = !!cfg.trimTrailing && !mobile && blocks.length === 1 && setsOwnHeight(blocks[0]) && sectionHeight(cfg).mode === 'auto';
  // The last row of an FAQ grows when a visitor opens an answer, which pushes
  // what follows down: the answer would lie over it. So does that of a hero or
  // slideshow, on a screen where it is taller than on the one it was made on.
  const opens = new Set(blocks.flatMap((b, i) => (b.type === 'accordion' || setsOwnHeight(b) ? [(placements[i].rowEnd ?? 3) - 1] : [])));
  const vAlign = cfg.verticalAlignment === 'center' ? 'center' : cfg.verticalAlignment === 'bottom' ? 'end' : 'start';
  return {
    columns, rowHeight, gapH, gapV, rows, maxRowEnd, placements, hugs,
    gridStyle: {
      // Own stacking context: a block with a negative layer (older data) stays
      // above the page background instead of disappearing behind it.
      isolation: 'isolate',
      display: 'grid',
      gridTemplateColumns: `repeat(${columns}, 1fr)`,
      gridTemplateRows: hugs
        ? [`repeat(${rows - extraRows}, auto)`, extraRows && `repeat(${extraRows}, ${rowHeight}px)`].filter(Boolean).join(' ')
        : opens.size ? rowTracks(rows, rowHeight, opens) : `repeat(${rows}, ${rowHeight}px)`,
      gap: `${gapV}px ${gapH}px`,
      alignContent: vAlign,
    },
  };
}

/** `count` rows, of which some (1 = the first) may grow with what is in them. */
const rowTracks = (count, rowHeight, growing) => Array.from({ length: count }, (_, i) => (growing.has(i + 1) ? `minmax(${rowHeight}px, auto)` : `${rowHeight}px`)).join(' ');

/**
 * Rows for screens narrower than the desktop the page was laid out on
 * (index.css `.fluid-grid-desktop`, 768–1199px). Rows are a fixed height on
 * desktop; narrower, text wraps and cards drop to fewer across, so a block can
 * need more than its rows. The last row of each block may then grow, which
 * pushes what follows down instead of letting the block run over it. The empty
 * row below the content is only a minimum height here: growth uses it up before
 * the section gets any taller. The same on the editor canvas.
 */
export function growingRows({ placements, rows, rowHeight, gapV, maxRowEnd, hugs }) {
  if (hugs) return { '--grow-rows': `repeat(${rows}, auto)`, '--grow-min': '0px' };
  const ends = new Set(placements.map((f) => (f.rowEnd || 3) - 1));
  const used = Math.max(1, Math.min(rows, maxRowEnd - 1));
  return {
    '--grow-rows': rowTracks(used, rowHeight, ends),
    '--grow-min': `${rows * rowHeight + (rows - 1) * gapV}px`,
  };
}

/** CSS grid placement of a block. */
export function gridItemStyle(f, columns) {
  return {
    gridColumn: `${f.colStart || 1} / ${f.colEnd || columns + 1}`,
    gridRow: `${f.rowStart || 1} / ${f.rowEnd || 3}`,
    zIndex: f.zIndex ?? 0,
    position: 'relative',
  };
}

/** True when no block in the section has a custom mobile layout. */
export const isMobileAuto = (blocks) => !(blocks || []).some((b) => b.fluidMobile);

/**
 * Blocks whose height doesn't come from their rows: a parallax hero is a share
 * of the window; a slideshow follows its width (its picture shape) or the
 * window — unless it is set to fill the block.
 */
export const setsOwnHeight = (block) => block?.type === 'parallax-hero'
  || (block?.type === 'carousel' && (block.content?.heightMode === 'vh' || block.content?.aspect !== 'fill'));

/**
 * Auto mobile layout as a flow: blocks stacked in reading order, each at
 * least its desktop height but free to grow with its (now narrower, taller)
 * content — so stacked blocks can never overlap. Slideshows and parallax heroes
 * are shorter on a phone, so they take their own height instead
 * (setsOwnHeight): kept at their desktop height, they left a blank band below.
 * Used by the public site and the editor's mobile view.
 */
export function mobileAutoFlow(section) {
  const blocks = section.blocks || [];
  const { rowHeight, gapV, rows } = fluidGridMetrics(section, { mobile: true });
  const placements = mobilePlacements(blocks);
  const spanOf = (i) => placements[i].rowEnd - placements[i].rowStart;
  // Rows the section keeps as its minimum height: all but those of blocks with their own height.
  const kept = rows - blocks.reduce((sum, b, i) => sum + (setsOwnHeight(b) ? spanOf(i) : 0), 0);
  const order = blocks.map((_, i) => i).sort((a, b) => placements[a].rowStart - placements[b].rowStart);
  const firstRow = placements.length ? Math.min(...placements.map((p) => p.rowStart)) : 1;
  const vAlign = section.fluidConfig?.verticalAlignment === 'center' ? 'center' : section.fluidConfig?.verticalAlignment === 'bottom' ? 'end' : 'start';
  return {
    order,
    containerStyle: {
      isolation: 'isolate',
      display: 'grid',
      gridTemplateColumns: 'minmax(0, 1fr)',
      rowGap: `${gapV}px`,
      alignContent: vAlign,
      // Same overall minimum as the fixed grid (>= 4 rows, unless the section
      // has its own height)
      minHeight: kept > 0 ? kept * rowHeight + (kept - 1) * gapV : 0,
      paddingTop: (firstRow - 1) * (rowHeight + gapV),
    },
    itemStyle: (i) => {
      const span = spanOf(i);
      return { minHeight: setsOwnHeight(blocks[i]) ? undefined : span * rowHeight + (span - 1) * gapV, position: 'relative', zIndex: placements[i].zIndex ?? 0 };
    },
  };
}

function FluidSectionView({ section, under, level, Block }) {
  const cfg = section.fluidConfig;
  const blocks = section.blocks || [];
  const desktop = fluidGridMetrics(section);
  const mobile = fluidGridMetrics(section, { mobile: true });
  const hasVideo = !!cfg?.backgroundVideo;
  const height = publicHeight(cfg);
  // Set on either screen: with no height to fill, it changes nothing.
  const wideAlign = sectionAlignStyle(cfg);
  const align = wideAlign.box.display ? wideAlign : sectionAlignStyle(cfg, { mobile: true });
  // Only sections that use these settings get extra styles.
  const layer = { ...align.grid, ...sectionContentWidthStyle(cfg), ...(hasVideo ? { position: 'relative', zIndex: 1 } : {}) };
  const widthAttr = sectionWidthAttr(cfg);
  const ground = hasGround(section, under);
  return withGround(section, under, level, (
    <div className={height.className} data-section-theme={cfg?.theme || undefined} data-text-tone={sectionTextTone(section)} data-section-divider={cfg?.divider || undefined} style={{ ...sectionBoxStyle(section), ...height.style, ...align.box, ...(ground ? onGroundStyle(section) : hasVideo ? { position: 'relative' } : {}) }}>
      {!ground && <SectionVideo cfg={cfg} />}
      {/* Desktop / tablet layout (>= 768px) */}
      <div className="fluid-grid-desktop" data-section-width={widthAttr} style={{ ...desktop.gridStyle, ...growingRows(desktop), ...layer }}>
        {blocks.map((block, bIdx) => (
          <div key={block.id || bIdx} style={gridItemStyle(block.fluid || {}, desktop.columns)}>
            <Block block={block} />
          </div>
        ))}
      </div>
      {/* Mobile layout (< 768px): custom grid if any block has a mobile
          layout, otherwise the auto-stacked flow. */}
      {isMobileAuto(blocks) ? (() => {
        const flow = mobileAutoFlow(section);
        return (
          <div className="fluid-grid-mobile" data-section-width={widthAttr} style={{ ...flow.containerStyle, ...layer }}>
            {flow.order.map((bIdx) => (
              <div key={blocks[bIdx].id || bIdx} style={flow.itemStyle(bIdx)}>
                <Block block={blocks[bIdx]} />
              </div>
            ))}
          </div>
        );
      })() : (
        <div className="fluid-grid-mobile" data-section-width={widthAttr} style={{ ...mobile.gridStyle, ...layer }}>
          {blocks.map((block, bIdx) => (
            <div key={block.id || bIdx} style={gridItemStyle(mobile.placements[bIdx], mobile.columns)}>
              <Block block={block} />
            </div>
          ))}
        </div>
      )}
    </div>
  ));
}

const renderBlockList = (blocks, Block) => (blocks || []).map((block) => <Block key={block.id} block={block} />);

/** An older section: plain columns, or its blocks one below the other. */
function ColumnSectionView({ section, under, level, Block }) {
  return withGround(section, under, level, (
    <div data-text-tone={sectionTextTone(section)} style={{ ...sectionBoxStyle(section), ...(hasGround(section, under) ? onGroundStyle(section) : {}) }}>
      {section.columns > 1 ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${section.columns}, 1fr)`,
            gap: `${section.gap ?? 24}px`,
          }}
        >
          {renderBlockList(section.blocks, Block)}
        </div>
      ) : (
        renderBlockList(section.blocks, Block)
      )}
    </div>
  ));
}

/**
 * All page content: sections (fluid or legacy columns) or legacy flat blocks.
 *   under   the height of a shape right above it
 *   Block   what draws a block; the editor has one that can be edited (HeaderOnPage)
 */
export default function SiteSections({ pageData, under = 0, Block = SiteBlock }) {
  if (pageData.sections && pageData.sections.length > 0) {
    return shownSections(pageData.sections).map((section, i, shown) => {
      const View = section.fluidConfig ? FluidSectionView : ColumnSectionView;
      return <View key={section.id || i} section={section} under={i ? shapeAbove(shown[i - 1], section) : under} level={i} Block={Block} />;
    });
  }
  // Legacy: flat blocks directly on the page
  return renderBlockList(pageData.blocks, Block);
}
