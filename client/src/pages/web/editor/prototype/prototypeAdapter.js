const harborPathUrl = new URL('./assets/harbor-path.svg', import.meta.url).href;
const goldenFieldUrl = new URL('./assets/golden-field.svg', import.meta.url).href;

const GRID = (minHeight, extra = {}) => ({
  gridColumns: 24,
  rowHeight: 80,
  gap: { horizontal: 8, vertical: 8 },
  fillScreen: true,
  minHeight,
  verticalAlignment: 'top',
  ...extra,
});
const full = (rowStart, rowEnd) => ({ colStart: 1, colEnd: 25, rowStart, rowEnd, zIndex: 0 });
const block = (id, sectionId, order, type, content, fluid, style = {}) => ({
  id,
  pageId: 'page-editor-demo',
  sectionId,
  type,
  order,
  content,
  fluid,
  fluidMobile: null,
  style,
});

const initialSections = () => [
  {
    id: 'section-welcome',
    pageId: 'page-editor-demo',
    order: 0,
    columns: 1,
    gap: 24,
    fluidConfig: GRID(440, { name: 'Welcome', width: 'standard' }),
    paddingTop: 48,
    paddingBottom: 48,
    paddingLeft: 0,
    paddingRight: 0,
    marginTop: 0,
    marginBottom: 0,
    backgroundColor: null,
    blocks: [
      block('block-hero', 'section-welcome', 0, 'hero', {
        title: 'Good things grow together.',
        subtitle: 'A neighborhood space to gather, learn and grow.',
        buttonText: '',
        buttonLink: '',
      }, full(1, 5)),
    ],
  },
  {
    id: 'section-gather',
    pageId: 'page-editor-demo',
    order: 1,
    columns: 1,
    gap: 24,
    fluidConfig: GRID(520, { name: 'Gather', width: 'standard' }),
    paddingTop: 64,
    paddingBottom: 64,
    paddingLeft: 0,
    paddingRight: 0,
    marginTop: 0,
    marginBottom: 0,
    backgroundColor: null,
    blocks: [
      block('block-harbor-image', 'section-gather', 0, 'image', {
        url: harborPathUrl,
        alt: 'Illustrated green harbor path under a muted sienna sun',
        fit: 'cover',
      }, { colStart: 1, colEnd: 12, rowStart: 1, rowEnd: 6, zIndex: 0 }),
      block('block-gather-copy', 'section-gather', 1, 'text', {
        content: '<h2>Weekly rhythms</h2><p>Garden mornings, workshop tables and open porches bring neighbors back to the same path.</p>',
      }, { colStart: 13, colEnd: 25, rowStart: 1, rowEnd: 5, zIndex: 0 }),
    ],
  },
  {
    id: 'section-grow',
    pageId: 'page-editor-demo',
    order: 2,
    columns: 1,
    gap: 24,
    fluidConfig: GRID(420, { name: 'Grow', width: 'standard', theme: 'tint' }),
    paddingTop: 72,
    paddingBottom: 72,
    paddingLeft: 0,
    paddingRight: 0,
    marginTop: 0,
    marginBottom: 0,
    backgroundColor: null,
    blocks: [
      block('block-grow-intro', 'section-grow', 0, 'intro', {
        title: 'Room for every season',
        content: 'Come as you are. Leave with a new skill, a shared meal, or someone else’s seeds in your pocket.',
        buttonText: 'See what is on',
        buttonLink: '#',
        buttonVariant: 'gold',
      }, full(1, 5)),
    ],
  },
];

const siteHeader = {
  logo: { text: 'Harbor Commons', imageUrl: '' },
  navigation: [],
  styles: {},
};
const siteFooter = {
  sections: [],
  copyright: '© Harbor Commons',
  styles: {},
};
const siteStyle = {
  tokens: {
    colors: {
      primary: '#0f766e',
      secondary: '#315f5d',
      accent: '#b7654c',
      background: '#f7f4ec',
      text: '#172d3a',
      muted: '#61757b',
    },
    fonts: {
      heading: 'DM Sans, sans-serif',
      body: 'DM Sans, sans-serif',
      serif: 'Libre Baskerville, Georgia, serif',
    },
    palette: [
      { name: 'Harbor Teal', value: '#0f766e' },
      { name: 'Sienna Sun', value: '#b7654c' },
      { name: 'Golden Field', value: '#d6a74c' },
      { name: 'Harbor Green', value: '#315f4f' },
      { name: 'Soft Sand', value: '#f4dfaf' },
    ],
  },
};

const initialPage = () => ({
  id: 'page-editor-demo',
  slug: 'editor-demo',
  title: 'Harbor Commons',
  template: 'modern',
  isPublished: false,
  hideFromNav: true,
  header: structuredClone(siteHeader),
  footer: structuredClone(siteFooter),
  siteHeader: structuredClone(siteHeader),
  siteFooter: structuredClone(siteFooter),
  headerFooterLive: true,
  sections: initialSections(),
  blocks: [],
  hasPublishedSnapshot: false,
  hasUnpublishedChanges: false,
  siteStyle,
  nav: [{ id: 'demo-nav', title: 'Harbor Commons', slug: 'editor-demo' }],
  navSettings: { openOn: 'hover', panelWidth: 'container', showViewAll: false },
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const demoAssets = () => [
  {
    id: 'asset-harbor-path',
    url: harborPathUrl,
    filename: 'harbor-path.svg',
    originalName: 'Harbor path illustration',
    mimeType: 'image/svg+xml',
    size: 2418,
  },
  {
    id: 'asset-golden-field',
    url: goldenFieldUrl,
    filename: 'golden-field.svg',
    originalName: 'Golden field illustration',
    mimeType: 'image/svg+xml',
    size: 2145,
  },
];

const parseData = (value) => {
  if (!value) return {};
  if (typeof value === 'string') {
    try { return JSON.parse(value); } catch { return {}; }
  }
  return value;
};
const clone = (value) => structuredClone(value);
const response = (config, data, status = 200) => ({
  data: clone(data),
  status,
  statusText: status === 200 ? 'OK' : 'Error',
  headers: {},
  config,
});
const apiError = (config, status, message) => {
  const error = new Error(message);
  error.config = config;
  error.code = 'ERR_BAD_REQUEST';
  error.isAxiosError = true;
  error.response = {
    data: { error: message },
    status,
    statusText: 'Prototype route unavailable',
    headers: {},
    config,
  };
  return Promise.reject(error);
};

/**
 * Axios adapter for the standalone editor prototype. State lives only in this
 * module instance: a reload resets it and no route can reach the real API.
 */
export function createPrototypeAdapter() {
  const draft = initialPage();
  let publishedSnapshot = null;
  const assets = demoAssets();

  return async function prototypeAdapter(config) {
    const method = String(config.method || 'get').toUpperCase();
    const path = config.url || '';
    const body = parseData(config.data);

    if (method === 'GET' && path === '/web/admin/editor-demo') return response(config, draft);
    if (method === 'GET' && path === '/web/pages') {
      return response(config, [{ id: draft.id, title: draft.title, slug: draft.slug, isPublished: draft.isPublished }]);
    }
    if (method === 'GET' && path === '/web/styles') return response(config, siteStyle);
    if (method === 'GET' && path === '/web/assets') return response(config, assets);
    if (method === 'GET' && path === '/web/page-templates') return response(config, { templates: [] });
    if (method === 'GET' && path === '/forms') return response(config, []);

    if (method === 'PUT' && path === '/web/editor-demo') {
      draft.header = clone(body.header ?? draft.header);
      draft.footer = clone(body.footer ?? draft.footer);
      draft.sections = clone(body.sections ?? draft.sections);
      draft.updatedAt = new Date().toISOString();
      draft.hasUnpublishedChanges = !!publishedSnapshot;
      return response(config, draft);
    }
    if (method === 'PATCH' && path === `/web/pages/${draft.id}`) {
      if (typeof body.title === 'string' && body.title.trim()) draft.title = body.title.trim();
      if (typeof body.isPublished === 'boolean') draft.isPublished = body.isPublished;
      draft.updatedAt = new Date().toISOString();
      return response(config, draft);
    }
    if (method === 'POST' && path === '/web/editor-demo/publish') {
      publishedSnapshot = clone(draft);
      draft.isPublished = true;
      draft.hasPublishedSnapshot = true;
      draft.hasUnpublishedChanges = false;
      draft.updatedAt = new Date().toISOString();
      return response(config, { success: true, page: draft });
    }
    if (method === 'POST' && path === '/web/assets') {
      const file = config.data instanceof FormData ? config.data.get('file') : null;
      if (!(file instanceof Blob)) return apiError(config, 400, 'Choose an image file for the demo library.');
      if (assets.length >= 24) return apiError(config, 400, 'The demo library is full (24 assets).');
      if (file.type && !file.type.startsWith('image/')) return apiError(config, 400, 'Only image files can be added to the demo library.');
      if (file.size > 10 * 1024 * 1024) return apiError(config, 400, 'Demo images must be 10 MB or smaller.');
      const asset = {
        id: `asset-local-${Date.now()}`,
        url: URL.createObjectURL(file),
        filename: file.name || 'local-image',
        originalName: file.name || 'Local image',
        mimeType: file.type || 'image/*',
        size: file.size || 0,
      };
      assets.push(asset);
      return response(config, asset);
    }

    return apiError(config, 418, `The editor prototype does not support ${method} ${path}.`);
  };
}
