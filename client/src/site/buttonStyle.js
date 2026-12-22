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

/** Picking a button style shows that style: colours chosen before are dropped. */
export function withoutButtonColors(style) {
  if (!style) return style;
  const next = { ...style };
  BUTTON_COLOR_KEYS.forEach((k) => delete next[k]);
  return next;
}
