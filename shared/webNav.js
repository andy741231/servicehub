/** Shared page-tree navigation logic. Azure SQL stores config as JSON strings;
 * every object crossing the database boundary stays JSON-serializable. */
export const NAV_DEFAULT_SETTINGS = Object.freeze({ openOn: 'hover', panelWidth: 'container', showViewAll: true });

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
const DISPLAYS = new Set(['flyout', 'mega', 'tabs']);
const TONES = new Set(['accent', 'primary', 'neutral']);
const text = (value, max = 120) => String(value ?? '').replace(CONTROL_CHARS, '').replace(/\s+/g, ' ').trim().slice(0, max);
const longText = (value, max = 240) => String(value ?? '').replace(CONTROL_CHARS, '').trim().slice(0, max);

/** Root-relative, fragment, http(s), mailto and tel links only. */
export function isSafeMenuHref(href) {
  if (typeof href !== 'string') return false;
  const value = href.trim();
  if (!value || value.length > 500 || CONTROL_CHARS.test(value) || value.includes('\\') || value.startsWith('//')) return false;
  if (value.startsWith('/') || value.startsWith('#')) return true;
  const lower = value.toLowerCase();
  if (lower.startsWith('mailto:') || lower.startsWith('tel:')) return true;
  if (!lower.startsWith('http://') && !lower.startsWith('https://')) return false;
  try { return ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; }
}

/** Images: root-relative or absolute http(s), never protocol-relative. */
export function isSafeMenuImageUrl(url) {
  if (typeof url !== 'string') return false;
  const value = url.trim();
  if (!value || value.length > 500 || CONTROL_CHARS.test(value) || value.includes('\\') || value.startsWith('//')) return false;
  if (value.startsWith('/')) return true;
  try { return ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; }
}

export function sanitizeNavSettings(input) {
  const raw = input && typeof input === 'object' ? input : {};
  return {
    openOn: raw.openOn === 'click' ? 'click' : NAV_DEFAULT_SETTINGS.openOn,
    panelWidth: raw.panelWidth === 'full' ? 'full' : NAV_DEFAULT_SETTINGS.panelWidth,
    showViewAll: typeof raw.showViewAll === 'boolean' ? raw.showViewAll : NAV_DEFAULT_SETTINGS.showViewAll,
  };
}

function sanitizeBadge(input) {
  if (!input || typeof input !== 'object') return undefined;
  const badgeText = text(input.text, 30);
  return badgeText ? { text: badgeText, tone: TONES.has(input.tone) ? input.tone : 'neutral' } : undefined;
}

function sanitizePromo(input, errors, path) {
  if (!input || typeof input !== 'object') return undefined;
  const promo = {
    imageUrl: '', eyebrow: text(input.eyebrow, 60), title: text(input.title, 90),
    text: longText(input.text, 220), buttonText: text(input.buttonText, 50), href: '',
  };
  const imageUrl = typeof input.imageUrl === 'string' ? input.imageUrl.trim().slice(0, 500) : '';
  if (imageUrl) {
    if (isSafeMenuImageUrl(imageUrl)) promo.imageUrl = imageUrl;
    else errors?.push(`${path}: promo image URL must be root-relative or http(s)`);
  }
  const href = typeof input.href === 'string' ? input.href.trim().slice(0, 500) : '';
  if (href) {
    if (isSafeMenuHref(href)) promo.href = href;
    else errors?.push(`${path}: promo link URL uses an unsupported or unsafe scheme`);
  }
  const has = Object.entries(promo).some(([key, value]) => key !== 'imageUrl' && key !== 'href' ? value : value);
  return has ? promo : undefined;
}

/** All of it is kept at every level, so moving an item and back loses nothing.
 * buildNav uses what counts where the item is: a style and a promo card at the
 * top level, a description below it. */
function sanitizeConfig(input, errors) {
  const raw = input && typeof input === 'object' ? input : {};
  const out = {};
  if (DISPLAYS.has(raw.display)) out.display = raw.display;
  const icon = text(raw.icon, 40).toLowerCase();
  if (icon && /^[a-z0-9-]+$/.test(icon)) out.icon = icon;
  const badge = sanitizeBadge(raw.badge);
  if (badge) out.badge = badge;
  const description = longText(raw.description, 180);
  if (description) out.description = description;
  if (raw.newTab === true) out.newTab = true;
  const promo = sanitizePromo(raw.promo, errors, 'navConfig.promo');
  if (promo) out.promo = promo;
  return Object.keys(out).length ? out : null;
}

export function sanitizeNavConfig(input) {
  return sanitizeConfig(input);
}

export function analyzeNavConfig(input) {
  const errors = [];
  const config = sanitizeConfig(input, errors);
  if (input && typeof input === 'object' && input.href && !isSafeMenuHref(String(input.href))) errors.push('navConfig: link URL uses an unsupported or unsafe scheme');
  return { config, errors: [...new Set(errors)] };
}

const parseConfig = (page) => {
  if (!page?.navConfig) return null;
  if (typeof page.navConfig === 'object') return page.navConfig;
  try { return JSON.parse(page.navConfig); } catch { return null; }
};
const pageHref = (page) => page.href || (String(page.slug || '').startsWith('__heading_') ? undefined : page.slug === 'home' ? '/' : `/${page.slug}`);

function leaf(page, config = null) {
  const out = { id: page.id, label: page.navLabel || page.title, href: pageHref(page) };
  if (!out.href) delete out.href;
  if (config?.newTab) out.newTab = true;
  if (config?.icon) out.icon = config.icon;
  if (config?.badge) out.badge = config.badge;
  if (config?.description) out.description = config.description;
  return out;
}

const hasPromo = (promo) => !!(promo && (promo.imageUrl || promo.eyebrow || promo.title || promo.text || promo.buttonText || promo.href));
const compareOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);
const flatLinks = (nodes) => nodes.flatMap((node) => {
  const self = leaf(node.page, node.config);
  return [self, ...flatLinks(node.children)];
});
const nestedLinks = (nodes) => nodes.map((node) => {
  const self = leaf(node.page, node.config);
  if (node.children.length) self.children = nestedLinks(node.children);
  return self;
});
const chunks = (items, size) => {
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
};

/** Build the rendered navigation from visible published pages. A hidden or
 * unpublished node prunes its whole subtree; depth is top/child/grandchild. */
export function buildNav(pages, settingsInput = NAV_DEFAULT_SETTINGS) {
  const settings = sanitizeNavSettings(settingsInput);
  const visible = (pages || []).filter((page) => page.isPublished && !page.hideFromNav);
  const byParent = new Map();
  visible.forEach((page) => {
    const key = page.parentId || null;
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key).push(page);
  });
  for (const list of byParent.values()) list.sort(compareOrder);

  const nodeFor = (page, level) => {
    const config = parseConfig(page);
    const kids = level >= 2 ? [] : (byParent.get(page.id) || []).map((child) => nodeFor(child, level + 1)).filter(Boolean);
    return { page, config, children: kids };
  };

  return (byParent.get(null) || []).map((page) => nodeFor(page, 0)).map((node) => {
    const { page, config, children } = node;
    const item = leaf(page, config);
    delete item.description; // for items under another one
    const display = config?.display || (children.length ? 'flyout' : 'link');
    item.display = display;
    if (display === 'flyout') {
      item.children = nestedLinks(children);
    } else {
      item.children = flatLinks(children);
    }
    if (display === 'mega' && children.length) {
      item.mega = {
        width: settings.panelWidth,
        columns: children.map((child) => ({
          id: child.page.id, span: 1, type: 'links', heading: leaf(child.page, child.config), links: nestedLinks(child.children),
        })),
      };
      if (hasPromo(config?.promo)) item.mega.columns.push({ id: `${page.id}-promo`, span: 1, type: 'promo', promo: config.promo });
    }
    if (display === 'tabs' && children.length) {
      item.tabs = children.map((child) => {
        const columns = chunks(nestedLinks(child.children), 6).map((links, index) => ({ id: `${child.page.id}-${index + 1}`, span: 1, type: 'links', links }));
        if (hasPromo(config?.promo)) columns.push({ id: `${child.page.id}-promo`, span: 1, type: 'promo', promo: config.promo });
        const tab = leaf(child.page, child.config);
        return { id: child.page.id, label: tab.label, icon: tab.icon, badge: tab.badge, description: tab.description, href: tab.href, newTab: tab.newTab, columns };
      });
    }
    const hasContent = item.href || item.children.length || (item.mega?.columns || []).length || (item.tabs || []).length;
    return hasContent ? item : null;
  }).filter(Boolean);
}
