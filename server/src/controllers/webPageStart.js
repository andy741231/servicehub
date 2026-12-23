/**
 * What a new page starts with: a Hero section with the page's title in it. The
 * same as the "Words only" hero in the editor's section list
 * (client/src/pages/web/editor/sectionTemplates.js), without words nobody
 * wrote. The title is an ordinary Text block, so a line, a button or a photo
 * goes with it like anywhere else on the page.
 */
import { DEFAULT_SECTION, serializeBlockContent } from './webPageContent.js';

const escapeHtml = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// The grid has rows of 80px. One line of the title fills one, and about 22
// letters fit on a line.
const LETTERS_PER_ROW = 22;

/** Data for prisma.webSection.create. */
export function startSection(pageId, title) {
  const text = String(title).trim();
  const rows = Math.max(1, Math.ceil(text.length / LETTERS_PER_ROW));
  return {
    pageId,
    order: 0,
    ...DEFAULT_SECTION,
    paddingTop: 96,
    paddingBottom: 96,
    fluidConfig: JSON.stringify({
      gridColumns: 24, rowHeight: 80, gap: { horizontal: 8, vertical: 8 }, fillScreen: false, minHeight: 320, verticalAlignment: 'top',
      width: 'standard', columns: 1, trimTrailing: true, minRows: 1, name: 'Hero',
    }),
    blocks: {
      create: [{
        pageId,
        type: 'text',
        order: 0,
        content: serializeBlockContent({
          content: { content: `<h1>${escapeHtml(text)}</h1>` },
          fluid: { colStart: 1, colEnd: 25, rowStart: 1, rowEnd: rows + 1, zIndex: 0 },
          style: { textAlign: 'center', headingFontSize: 60, paddingTop: 6, paddingBottom: 6 },
        }),
      }],
    },
  };
}
