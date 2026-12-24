/**
 * What the editor and the server have to agree on about a page's content.
 */

/** The most one save may hold. Text rarely gets near it; pasted pictures do. */
export const MAX_PAGE_BYTES = 5 * 1024 * 1024;

// What the server fills in where a section leaves something out.
const SECTION = { columns: 1, gap: 24, paddingTop: 48, paddingBottom: 48, paddingLeft: 0, paddingRight: 0, marginTop: 0, marginBottom: 0, backgroundColor: null };

/** A section as text, without its rows' ids: every save makes new rows. */
export const sectionText = (section) => JSON.stringify([
  ...Object.entries(SECTION).map(([key, standard]) => section[key] ?? standard),
  section.fluidConfig || null,
  (section.blocks || []).map((b) => [b.type, b.content ?? {}, b.fluid ?? null, b.fluidMobile ?? null, b.style ?? null]),
]);

/** The same text = the same page. */
export const pageText = (sections) => (sections || []).map(sectionText).join('\n');

/**
 * No words, links or pictures anywhere: old versions have such a header and
 * footer, from before the home page had real ones.
 */
export const isBlank = (value) => value == null || value === ''
  || (typeof value === 'object' && Object.values(value).every(isBlank));
