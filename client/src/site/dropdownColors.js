import { textToneFor } from './textTone.js';

const LIGHT_TEXT = '#fffefa';

/**
 * Colours the menu panels fall back to once Header → Dropdown colours are set.
 * Headings, "View…" links, promo cards and tabs used to keep the theme's dark
 * colours, which vanish on a dark dropdown.
 *
 *   text   what panel text uses: the chosen colour, or light text when only a
 *          dark background was chosen; null = keep the theme look
 *   state  the hover/active default when the theme's own would not read
 *
 * @param dropdown  stored { text, background, active, hover }
 * @param valid     tells a usable CSS colour from free text
 */
export function dropdownColors(dropdown, valid = Boolean) {
  const { text, background } = dropdown || {};
  // A stored hsl(var(--x)) reference is the theme default, not a choice.
  const chosen = (v) => !!v && !/var\(/.test(v) && valid(v);
  const tone = chosen(background) ? textToneFor(background) : undefined;
  const panelText = chosen(text) ? text : tone === 'light' ? LIGHT_TEXT : null;
  return { text: panelText, state: panelText && chosen(background) && tone !== 'dark' ? panelText : null };
}
