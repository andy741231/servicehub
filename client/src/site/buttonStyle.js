/**
 * A Button block's own look (Design tab): colours, corners, border and shadow
 * for the button itself. They sit in block.style next to the older keys
 * (backgroundColor, borderRadius…), which style the area behind the button —
 * pages already using those look the same.
 */
export const BLOCK_SHADOWS = {
  soft: '0 2px 8px rgba(16, 20, 30, 0.08)',
  medium: '0 8px 24px rgba(16, 20, 30, 0.14)',
  strong: '0 18px 48px rgba(16, 20, 30, 0.24)',
};

/** The keys a button style (Gold / Outline / Navy) sets by itself. */
export const BUTTON_COLOR_KEYS = ['buttonBg', 'buttonColor', 'buttonBorderColor'];

export function buttonOwnStyle(style) {
  const s = style || {};
  const css = {
    backgroundColor: s.buttonBg,
    color: s.buttonColor,
    borderRadius: s.buttonRadius != null ? `${s.buttonRadius}px` : undefined,
    borderWidth: s.buttonBorderWidth != null ? `${s.buttonBorderWidth}px` : undefined,
    // The button's border is transparent unless it's the Outline style.
    borderColor: s.buttonBorderColor || (s.buttonBorderWidth ? 'currentColor' : undefined),
    boxShadow: BLOCK_SHADOWS[s.buttonShadow],
  };
  const set = Object.fromEntries(Object.entries(css).filter(([, v]) => v !== undefined && v !== ''));
  return Object.keys(set).length ? set : undefined;
}

/** How big a block's buttons are: height, room beside the words, size of the words (px). */
const BUTTON_SIZES = { small: [36, 14, 12], medium: [45, 20, 12], large: [56, 30, 15] };
const buttonSizeOf = (c) => BUTTON_SIZES[c?.buttonSize] || BUTTON_SIZES.medium;
/** The size of the words that comes with the size of the button. */
export const buttonTextSize = (c) => buttonSizeOf(c)[2];

/**
 * The size chosen for the buttons of a block, as CSS variables on the block:
 * .public-slider-button and the cards' buttons read them. With bigger words a
 * button grows around them. Medium is what the style sheet has: nothing to set.
 */
export function buttonSizeVars(c) {
  const [height, side, usual] = buttonSizeOf(c);
  const text = Number(c?.buttonTextSize) || usual;
  if (text === usual && buttonSizeOf(c) === BUTTON_SIZES.medium) return undefined;
  return { '--btn-h': `${height}px`, '--btn-x': `max(${side}px, 1.2em)`, '--btn-y': '.5em', '--btn-text': `${text}px` };
}

/** Picking a button style shows that style: colours chosen before are dropped. */
export function withoutButtonColors(style) {
  if (!style) return style;
  const next = { ...style };
  BUTTON_COLOR_KEYS.forEach((k) => delete next[k]);
  return next;
}
