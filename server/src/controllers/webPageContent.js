// Azure SQL doesn't support Prisma's Json type — content is stored as a JSON string.
// These helpers handle serialization/deserialization at the controller boundary.
export const parseJsonField = (value) => {
  if (value == null) return null;
  return typeof value === 'string' ? JSON.parse(value) : value;
};

export const stringifyJsonField = (value) => {
  if (value == null) return null;
  return typeof value === 'string' ? value : JSON.stringify(value);
};

export const parseBlock = (block) => {
  const content = typeof block.content === 'string' ? JSON.parse(block.content) : (block.content || {});
  const { _fluid, _fluidMobile, _style, ...restContent } = content;
  // Preserve existing block.fluid/style if already extracted (e.g. when
  // parseBlock runs again on an already-parsed snapshot). Only set from the
  // underscore keys when extracting from a raw DB row.
  const existingFluid = block.fluid;
  const existingFluidMobile = block.fluidMobile;
  const style = block.style || _style;
  return {
    ...block,
    content: restContent,
    fluid: existingFluid || _fluid || null,
    fluidMobile: existingFluidMobile || _fluidMobile || null,
    ...(style ? { style } : {}),
  };
};

// Parse a full section (including its nested blocks)
export const parseSection = (section) => ({
  ...section,
  fluidConfig: section.fluidConfig ? (typeof section.fluidConfig === 'string' ? JSON.parse(section.fluidConfig) : section.fluidConfig) : null,
  blocks: (section.blocks || []).map(parseBlock),
});

export const DEFAULT_SECTION = {
  columns: 1,
  gap: 24,
  paddingTop: 48,
  paddingBottom: 48,
  paddingLeft: 0,
  paddingRight: 0,
  marginTop: 0,
  marginBottom: 0,
  backgroundColor: null,
};

// Build a serializable snapshot of the page's current live state (for publishing)
export const buildSnapshot = (page) => ({
  template: page.template,
  header: parseJsonField(page.header),
  footer: parseJsonField(page.footer),
  sections: (page.sections || []).map(parseSection),
});

/**
 * A published page without a published copy shows visitors its draft. Save this
 * along with a content change, so what is live now stays live until someone
 * publishes. {} when there is nothing to keep. `page` is the page before the
 * change, with its sections + blocks loaded.
 */
export const keepLiveContent = (page) => {
  if (!page.isPublished || page.publishedSnapshot) return {};
  // Blocks from before sections existed are shown as one default section.
  const sections = page.sections?.length ? page.sections
    : page.blocks?.length ? [{ ...DEFAULT_SECTION, order: 0, blocks: page.blocks }] : [];
  return { publishedSnapshot: JSON.stringify(buildSnapshot({ ...page, sections })) };
};

export function serializeBlockContent(block) {
  const { content, fluid, fluidMobile, style } = parseBlock(block);
  return JSON.stringify({ ...content, _fluid: fluid, _fluidMobile: fluidMobile, _style: style });
}
