/**
 * The pictures and icons of the settings panel, by the name an option gives in
 * blockSettingsData: [value, 'Name', 'art'].
 *
 *  PICTURES  a drawing with its name under it, for a look a word doesn't show
 *            (a shape, how a card is laid out)
 *  ICONS     a small icon over a short name, for a direction, a side, a symbol
 *            or the shape of a photo
 *  no art    words or numbers (a speed, a size, how many)
 */
import {
  ArrowLeft, ArrowRight, ArrowRightToLine, Ban, Baseline,
  AlignLeft, ChevronDown, Circle, Columns3, Droplet, Ellipsis, Hash, Heading, Image, Layers, Layers2, Maximize, Monitor, Mouse,
  MousePointer2, MoveHorizontal, PaintBucket, Play, Plus, RectangleHorizontal, RectangleVertical, Rows3, SlidersHorizontal, Smartphone,
  Square, SquareDashed, SquareRoundCorner, Star, Type, UnfoldVertical,
} from 'lucide-react';
import { Glyph } from './blockGlyphs';
import { box, circle } from '../Drawing';

const FRAME = box(8, 6, 80, 52, 5);
const CARD = box(28, 4, 40, 56, 4);
const PHOTO_ON_TOP = 'M32 4h32a4 4 0 0 1 4 4v23H28V8a4 4 0 0 1 4-4z';

export const PICTURES = {
  // An image in its block
  'fit-fill': { solid: FRAME, cut: 'M16 48l16-20 12 13 10-9 22 17' },
  'fit-whole': { page: FRAME, solid: box(28, 10, 40, 44, 3), cut: 'M34 45l9-13 7 8 5-5 8 9' },
  // Shape
  'shape-rounded': { solid: box(14, 11, 68, 42, 12) },
  'shape-rectangle': { solid: box(14, 11, 68, 42) },
  'shape-circle': { solid: circle(48, 32, 25) },
  'shape-pill': { solid: box(10, 16, 76, 32, 16) },
  'shape-triangle': { solid: 'M48 8l30 48H18z' },
  'shape-diamond': { solid: 'M48 5l29 27-29 27-29-27z' },
  'shape-blob': { solid: 'M17 27.5A26 20.5 0 0 1 43 7A36 22 0 0 1 79 29A39 28 0 0 1 40 57A23 29.5 0 0 1 17 27.5z' },
  // Divider
  'divider-line': { lines: 'M22 12h52M30 52h36', marks: 'M8 32h80' },
  'divider-dots': { lines: 'M22 12h52M30 52h36', solid: circle(34, 32, 4) + circle(48, 32, 4) + circle(62, 32, 4) },
  'divider-space': { lines: 'M22 12h52M30 52h36', marks: 'M48 23v18M43 28l5-5 5 5M43 36l5 5 5-5' },
  // Gallery
  'gallery-photos': { solid: [10, 37, 64].flatMap((x) => [box(x, 8, 22, 22, 2), box(x, 34, 22, 22, 2)]).join('') },
  'gallery-logos': { marks: `${circle(20, 32, 8)}${box(40, 24, 16, 16, 3)}M76 23l10 17H66z` },
  // Cards: what is on them…
  'card-photo': { panel: CARD, solid: PHOTO_ON_TOP, lines: 'M36 41h24M36 50h16' },
  'card-icon': { panel: CARD, solid: circle(48, 20, 8), lines: 'M36 40h24M41 49h14' },
  'card-number': { panel: CARD, marks: 'M44 15l5-4v18', lines: 'M36 40h24M41 49h14' },
  'card-words': { panel: CARD, marks: 'M36 17h18', lines: 'M36 29h24M36 38h24M36 47h14' },
  // …and where the photo is
  'photo-top': { panel: CARD, solid: PHOTO_ON_TOP, lines: 'M36 41h24M36 50h16' },
  'photo-behind': { solid: CARD, cut: 'M36 41h24M36 50h16' },
  'photo-beside': { panel: box(9, 12, 78, 40, 4), solid: 'M13 12h23v40H13a4 4 0 0 1-4-4V16a4 4 0 0 1 4-4z', lines: 'M46 25h31M46 34h31M46 43h19' },
  'photo-hover': { solid: CARD, cut: 'M36 14h24M36 23h16', pointer: 'M46 31l0 21 5.6-5.1 3.7 8.3 4-1.8-3.6-8.2 7.5-.6z' },
  // The bottom edge of a section, over the next one
  'edge-straight': { page: box(8, 8, 80, 48), solid: box(8, 8, 80, 26) },
  'edge-slant': { page: box(8, 8, 80, 48), solid: 'M8 8h80v17L8 47z' },
  'edge-curve': { page: box(8, 8, 80, 48), solid: 'M8 8h80v18C68 52 28 52 8 26z' },
  'edge-wave': { page: box(8, 8, 80, 48), solid: 'M8 8h80v26C74 48 62 22 48 33S22 48 8 34z' },
  'edge-zigzag': { page: box(8, 8, 80, 48), solid: 'M8 8h80v20l-8 12-8-12-8 12-8-12-8 12-8-12-8 12-8-12-8 12-8-12z' },
};

/** The outline of a photo of this shape, on a 20 × 20 grid. */
const photo = (w, h) => [{ rect: [(20 - w) / 2, (20 - h) / 2, w, h, 1.5] }];
const drawn = (parts) => ({ className }) => <Glyph parts={parts} className={className} />;

export const ICONS = {
  'ratio-wide': drawn(photo(17, 9.6)),
  'ratio-normal': drawn(photo(15, 11.25)),
  'ratio-square': drawn(photo(12.5, 12.5)),
  'ratio-tall': drawn(photo(11.25, 15)),
  'ratio-any': drawn([{ rect: [1.5, 6, 5, 8, 1.25] }, { rect: [8.5, 6, 10, 8, 1.25] }]), // different widths, one height
  'ratio-block': Maximize,
  'ratio-screen': Monitor,
  left: ArrowLeft,
  right: ArrowRight,
  chevron: ChevronDown,
  plus: Plus,
  arrow: ArrowRight,
  none: Ban,
  circle: Circle,
  square: Square,
  wheel: Mouse,
  pointer: MousePointer2,
  sideways: MoveHorizontal,
  stacked: Rows3,
};

/** The icon in front of a group's name. */
export const GROUP_ICONS = {
  Background: PaintBucket,
  'Text color': Baseline,
  'Text alignment': AlignLeft,
  Title: Type,
  Heading,
  Spacing: UnfoldVertical,
  Animation: ArrowRightToLine,
  'Corners, border and shadow': SquareRoundCorner,
  'Area behind the block': SquareDashed,
  'Area behind the button': SquareDashed,
  'Card size and corners': RectangleVertical,
  'Card colors': Droplet,
  'Table colors': Droplet,
  Colors: Droplet,
  'Table size and alignment': Columns3,
  Icons: Star,
  Numbers: Hash,
  Buttons: RectangleHorizontal,
  Playback: Play,
  'Background photo': Image,
  'Middle photo': Layers2,
  'Front photo': Layers,
  'On phones': Smartphone,
  Columns: Columns3,
  Advanced: SlidersHorizontal,
  More: Ellipsis,
};
