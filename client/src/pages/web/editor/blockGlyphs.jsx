/**
 * Block glyphs (UX plan 4.1) — one small schematic per block: a drawing of
 * what the block makes, not a metaphor. 20×20 grid, 1.5 stroke, round
 * joins, currentColor, monochrome. In the block list they are the picture on
 * the tile, always with the block's name under it.
 *
 * Stored as data so a unit test can check every block has its own glyph.
 * Parts: { d } path · { rect: [x, y, w, h, r] } · { circle: [cx, cy, r] };
 * `soft: true` draws a part at reduced opacity (context, e.g. text around a
 * divider), `bold: true` at a heavier stroke (a headline).
 */
export const BLOCK_GLYPHS = {
  text: [{ d: 'M3 5h14M3 8.5h14M3 12h14M3 15.5h9' }],
  button: [{ rect: [2.5, 6.5, 15, 7, 3.5] }, { d: 'M7 10h6' }],
  quote: [{ d: 'M4 13.5V11a3.5 3.5 0 0 1 3.5-3.5M4 11h3.5v2.5H4M11 13.5V11a3.5 3.5 0 0 1 3.5-3.5M11 11h3.5v2.5H11' }, { d: 'M4 17h12', soft: true }],
  divider: [{ d: 'M2.5 10h15' }, { d: 'M4.5 5h11M4.5 15h11', soft: true }],
  shape: [{ circle: [7.5, 8, 4.5] }, { rect: [8.5, 9, 9, 8.5, 2] }],
  marquee: [{ d: 'M2.5 10h11' }, { d: 'M13.5 7.5l3 2.5-3 2.5' }, { d: 'M2.5 5.5h15M2.5 14.5h15', soft: true }],
  spacer: [{ d: 'M10 5.5v9M8 7.5l2-2 2 2M8 12.5l2 2 2-2' }, { d: 'M3.5 3h13M3.5 17h13', soft: true }],
  hero: [{ rect: [2.5, 3, 15, 14, 1.5] }, { d: 'M6 8.5h8', bold: true }, { d: 'M7.5 12h5' }],
  'parallax-hero': [{ rect: [2.5, 3.5, 15, 13, 1.5] }, { d: 'M2.5 12.5l4-3.5 3 2.5 3.5-4 4.5 4' }, { d: 'M2.5 16l5-3 4 2 6-3', soft: true }],
  intro: [{ rect: [2.5, 4.5, 15, 11, 1.5] }, { d: 'M6 8.5h8' }, { rect: [7.5, 11, 5, 2.5, 1.25] }],
  'split-banner': [{ rect: [2.5, 4, 15, 12, 1.5] }, { d: 'M10 4v12' }, { d: 'M4.5 8h3.5M4.5 10.5h2.5M12 8h3.5M12 11h3.5M12 14h3.5' }],
  image: [{ rect: [2.5, 3.5, 15, 13, 1.5] }, { d: 'M2.5 14l4.5-4.5 3.5 3.5 2-2 5 5' }, { circle: [13, 7.5, 1.5] }],
  gallery: [{ rect: [2.5, 2.5, 6.5, 6.5, 1] }, { rect: [11, 2.5, 6.5, 6.5, 1] }, { rect: [2.5, 11, 6.5, 6.5, 1] }, { rect: [11, 11, 6.5, 6.5, 1] }],
  carousel: [{ rect: [5, 4, 10, 10.5, 1] }, { d: 'M2.5 6v6.5M17.5 6v6.5' }, { d: 'M8.5 17h.01M10 17h.01M11.5 17h.01' }],
  video: [{ rect: [2.5, 4, 15, 12, 2] }, { d: 'M8.5 7.5v5l4-2.5z' }],
  audio: [{ d: 'M3 9.5v1M5.5 8v4M8 5.5v9M10.5 7v6M13 4.5v11M15.5 8v4M17.5 9.5v1' }],
  features: [{ circle: [4.5, 6, 1.5] }, { circle: [10, 6, 1.5] }, { circle: [15.5, 6, 1.5] }, { d: 'M3 10.5h3M8.5 10.5h3M14 10.5h3' }, { d: 'M3 13h3M8.5 13h3M14 13h3', soft: true }],
  'feature-cards': [{ rect: [2.5, 4, 4, 12, 1] }, { rect: [8, 4, 4, 12, 1] }, { rect: [13.5, 4, 4, 12, 1] }, { d: 'M3.75 13h1.5M9.25 13h1.5M14.75 13h1.5' }],
  highlights: [{ rect: [2.5, 3, 6.5, 6.5, 1] }, { rect: [11, 3, 6.5, 6.5, 1] }, { d: 'M2.5 12.5h6.5M11 12.5h6.5' }, { rect: [2.5, 15, 4, 2.5, 1.25] }, { rect: [11, 15, 4, 2.5, 1.25] }],
  testimonials: [{ d: 'M4 4h12a1.5 1.5 0 0 1 1.5 1.5v6.5A1.5 1.5 0 0 1 16 13.5H9l-3.5 3v-3H4A1.5 1.5 0 0 1 2.5 12V5.5A1.5 1.5 0 0 1 4 4z' }, { d: 'M6 7.5h8M6 10h5' }],
  'trust-bar': [{ d: 'M3.5 8h3M8.5 8h3M13.5 8h3', bold: true }, { d: 'M3.5 11h3M8.5 11h3M13.5 11h3' }, { d: 'M2.5 15h15', soft: true }],
  accordion: [{ rect: [2.5, 3, 15, 3.5, 1] }, { rect: [2.5, 8.25, 15, 3.5, 1] }, { rect: [2.5, 13.5, 15, 3.5, 1] }, { d: 'M14 4.25l1 1 1-1M14 9.5l1 1 1-1M14 14.75l1 1 1-1' }],
  events: [{ rect: [2.5, 4, 15, 13.5, 1.5] }, { d: 'M2.5 8h15M6.5 2.5v3M13.5 2.5v3' }, { d: 'M5.5 11h2M9 11h2M12.5 11h2M5.5 14h2M9 14h2' }],
  table: [{ rect: [2.5, 3.5, 15, 13, 1.5] }, { d: 'M2.5 7.5h15M2.5 12h15M8 3.5v13M13 3.5v13' }],
  form: [{ rect: [2.5, 3, 15, 3.5, 1] }, { rect: [2.5, 8.5, 15, 3.5, 1] }, { rect: [2.5, 14, 6, 3, 1.5] }],
  contact: [{ rect: [2.5, 4.5, 15, 11, 1.5] }, { d: 'M2.5 6l7.5 5 7.5-5' }],
  newsletter: [{ rect: [2.5, 8, 10, 4.5, 1.5] }, { rect: [13.5, 8, 4, 4.5, 1.5] }, { d: 'M2.5 4.5h9', bold: true }, { d: 'M2.5 15.5h7', soft: true }],
  search: [{ circle: [8.5, 8.5, 5] }, { d: 'M12.2 12.2l5 5' }],
  map: [{ d: 'M10 17.5s5-4.6 5-8.5a5 5 0 0 0-10 0c0 3.9 5 8.5 5 8.5z' }, { circle: [10, 9, 1.75] }],
  embed: [{ d: 'M7 6l-4 4 4 4M13 6l4 4-4 4M11 4.5l-2 11' }],
  'embed-url': [{ rect: [2.5, 3.5, 15, 13, 1.5] }, { d: 'M8 11.5a2 2 0 0 1 0-3l1.5-1.5a2 2 0 0 1 3 3l-.5.5M12 8.5a2 2 0 0 1 0 3L10.5 13a2 2 0 0 1-3-3l.5-.5' }],
  social: [{ circle: [5, 10, 2] }, { circle: [15, 5, 2] }, { circle: [15, 15, 2] }, { d: 'M6.8 9.1l6.4-3.2M6.8 10.9l6.4 3.2' }],
  // The header, and what is only offered for the footer
  nav: [{ rect: [2.5, 6, 15, 8, 1.5] }, { circle: [5.5, 10, 1] }, { d: 'M9 10h2M12.5 10h2' }],
  logo: [{ circle: [6.5, 10, 3] }, { d: 'M11.5 9h6M11.5 11.5h4' }],
  'link-list': [{ d: 'M3 5h1M7 5h10M3 10h1M7 10h10M3 15h1M7 15h10' }],
  'footer-text': [{ d: 'M2.5 7h15', soft: true }, { d: 'M5 11.5h10M7 14.5h6' }],
};

/** The groups of the section list, in the same style. */
export const SECTION_GLYPHS = {
  hero: BLOCK_GLYPHS.hero,
  story: [{ rect: [2.5, 4, 6, 12, 1] }, { d: 'M11.5 6h6M11.5 10h6M11.5 14h4' }],
  cards: BLOCK_GLYPHS['feature-cards'],
  photos: BLOCK_GLYPHS.image,
  visit: BLOCK_GLYPHS.map,
  saved: [{ d: 'M10 16.75C6 13.6 3 11.1 3 7.9a3.65 3.65 0 0 1 7-1.55 3.65 3.65 0 0 1 7 1.55c0 3.2-3 5.7-7 8.85z' }],
  blank: [{ d: 'M3 6V4.5A1.5 1.5 0 0 1 4.5 3H6M9 3h2M14 3h1.5A1.5 1.5 0 0 1 17 4.5V6M17 9v2M17 14v1.5a1.5 1.5 0 0 1-1.5 1.5H14M11 17H9M6 17H4.5A1.5 1.5 0 0 1 3 15.5V14M3 11V9' }, { d: 'M10 7.5v5M7.5 10h5' }],
};

export const BlockGlyph = ({ type, className }) => <Glyph parts={BLOCK_GLYPHS[type]} className={className} />;
export const SectionGlyph = ({ group, className }) => <Glyph parts={SECTION_GLYPHS[group]} className={className} />;

export function Glyph({ parts, className = 'w-5 h-5' }) {
  if (!parts) return null;
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true" focusable="false">
      {parts.map((p, i) => {
        const extra = { ...(p.soft ? { opacity: 0.45 } : {}), ...(p.bold ? { strokeWidth: 2.5 } : {}) };
        if (p.rect) { const [x, y, w, h, r = 0] = p.rect; return <rect key={i} x={x} y={y} width={w} height={h} rx={r} {...extra} />; }
        if (p.circle) { const [cx, cy, r] = p.circle; return <circle key={i} cx={cx} cy={cy} r={r} {...extra} />; }
        return <path key={i} d={p.d} {...extra} />;
      })}
    </svg>
  );
}
