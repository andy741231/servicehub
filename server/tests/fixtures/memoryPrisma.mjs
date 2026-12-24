const state = {
  ids: { page: 0, section: 0, block: 0, version: 0 },
  webPages: new Map(),
  webSections: new Map(),
  webBlocks: new Map(),
  webPageVersions: new Map(),
  webPageTemplates: new Map(),
  webSiteStyles: new Map(),
  webAssets: new Map(),
  emailCampaigns: new Map(),
  emailTemplates: new Map(),
  forms: new Map(),
  users: new Map(),
};

const clone = (value) => structuredClone(value);
const nextId = (kind, prefix) => `${prefix}-${++state.ids[kind]}`;

// Like Prisma: a field set to undefined is left alone.
const given = (data) => clone(Object.fromEntries(Object.entries(data || {}).filter(([, value]) => value !== undefined)));

function matches(row, where = {}) {
  return Object.entries(where).every(([key, expected]) => {
    if (key === 'OR') return expected.some((one) => matches(row, one));
    if (expected && typeof expected === 'object' && !Array.isArray(expected) && !(expected instanceof Date)) {
      if ('in' in expected) return expected.in.includes(row[key]);
      if ('not' in expected) return row[key] !== expected.not;
      if ('contains' in expected) return String(row[key]).includes(expected.contains);
    }
    return row[key] === expected;
  });
}

function ordered(rows, orderBy) {
  if (!orderBy) return rows;
  const clauses = Array.isArray(orderBy) ? orderBy : [orderBy];
  return [...rows].sort((a, b) => {
    for (const clause of clauses) {
      const [key, direction] = Object.entries(clause)[0];
      const left = a[key] instanceof Date ? a[key].getTime() : a[key];
      const right = b[key] instanceof Date ? b[key].getTime() : b[key];
      if (left === right) continue;
      return (left > right ? 1 : -1) * (direction === 'desc' ? -1 : 1);
    }
    return 0;
  });
}

function picked(row, select) {
  if (!select || !row) return row;
  return Object.fromEntries(Object.keys(select).filter((key) => select[key]).map((key) => [key, row[key]]));
}

function sectionRows(pageId, include) {
  return ordered([...state.webSections.values()].filter((section) => section.pageId === pageId), { order: 'asc' })
    .map((section) => {
      const row = clone(section);
      if (include?.blocks) row.blocks = blockRows({ sectionId: section.id });
      return row;
    });
}

function blockRows(where = {}) {
  return ordered([...state.webBlocks.values()].filter((block) => matches(block, where)), { order: 'asc' }).map(clone);
}

function pageRow(where, include) {
  const page = [...state.webPages.values()].find((row) => matches(row, where));
  if (!page) return null;
  const row = clone(page);
  if (include?.sections) row.sections = sectionRows(page.id, include.sections.include);
  if (include?.blocks) row.blocks = blockRows({ pageId: page.id });
  return row;
}

function findOne(map, where) {
  return [...map.values()].find((row) => matches(row, where)) || null;
}

export function resetMemoryDb(seed = {}) {
  state.ids = { page: 0, section: 0, block: 0, version: 0 };
  for (const key of ['webPages', 'webSections', 'webBlocks', 'webPageVersions', 'webPageTemplates', 'webSiteStyles', 'webAssets', 'emailCampaigns', 'emailTemplates', 'forms', 'users']) state[key].clear();
  for (const page of seed.webPages || []) state.webPages.set(page.id, clone(page));
  for (const section of seed.webSections || []) state.webSections.set(section.id, clone(section));
  for (const block of seed.webBlocks || []) state.webBlocks.set(block.id, clone(block));
  for (const version of seed.webPageVersions || []) state.webPageVersions.set(version.id, { createdAt: new Date('2026-01-01T00:00:00Z'), ...clone(version) });
  for (const template of seed.webPageTemplates || []) state.webPageTemplates.set(template.id, clone(template));
  for (const style of seed.webSiteStyles || []) state.webSiteStyles.set(style.id, clone(style));
  for (const user of seed.users || []) state.users.set(user.id, clone(user));
  for (const key of ['webAssets', 'emailCampaigns', 'emailTemplates', 'forms']) for (const row of seed[key] || []) state[key].set(row.id, { deletedAt: null, ...clone(row) });
  const maxNumeric = (rows, prefix) => rows.reduce((max, row) => {
    const match = String(row.id || '').match(new RegExp(`^${prefix}-(\\d+)$`));
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  state.ids.page = maxNumeric([...state.webPages.values()], 'page');
  state.ids.section = maxNumeric([...state.webSections.values()], 'section');
  state.ids.block = maxNumeric([...state.webBlocks.values()], 'block');
  state.ids.version = maxNumeric([...state.webPageVersions.values()], 'version');
}

// Like the database: a page changed inside a transaction is locked until that
// transaction ends, and whoever wants to change it meanwhile waits.
const locks = new Map(); // page id → the transaction that has it (a promise)

async function waitFor(where, mine) {
  for (;;) {
    const row = findOne(state.webPages, where);
    const holder = row && locks.get(row.id);
    if (!holder || holder === mine) {
      if (row && mine) locks.set(row.id, mine);
      return;
    }
    await holder;
  }
}

function changePage({ where, data, include } = {}) {
  const row = findOne(state.webPages, where);
  if (!row) throw new Error('webPage not found');
  Object.assign(row, { updatedAt: new Date() }, given(data));
  return pageRow({ id: row.id }, include);
}

function changePages({ where, data } = {}) {
  const rows = [...state.webPages.values()].filter((row) => matches(row, where));
  rows.forEach((row) => Object.assign(row, { updatedAt: new Date() }, given(data)));
  return { count: rows.length };
}

async function transaction(work) {
  let end;
  const mine = new Promise((resolve) => { end = resolve; });
  const locking = (change) => async (args) => {
    await waitFor(args.where, mine);
    return change(args);
  };
  const webPage = { ...prisma.webPage, update: locking(changePage), updateMany: locking(changePages) };
  try {
    return await work({ ...prisma, webPage });
  } finally {
    for (const [id, holder] of locks) if (holder === mine) locks.delete(id);
    end();
  }
}

const prisma = {
  $transaction: async (work) => (Array.isArray(work) ? Promise.all(work) : transaction(work)),

  user: {
    findUnique: async ({ where, select } = {}) => picked(clone(findOne(state.users, where)), select),
  },

  webPage: {
    findUnique: async ({ where, select, include } = {}) => picked(pageRow(where, include), select),
    update: async (args) => { await waitFor(args.where); return changePage(args); },
    updateMany: async (args) => { await waitFor(args.where); return changePages(args); },
    findMany: async ({ where, select, include, orderBy } = {}) => ordered([...state.webPages.values()].filter((row) => matches(row, where)).map((row) => pageRow({ id: row.id }, include)), orderBy).map((row) => picked(row, select)),
    findFirst: async ({ where, select, orderBy } = {}) => picked(ordered([...state.webPages.values()].filter((row) => matches(row, where)).map(clone), orderBy)[0] || null, select),
    create: async ({ data, include } = {}) => {
      const { blocks, ...pageData } = data || {};
      const row = { id: nextId('page', 'page'), publishedSnapshot: null, header: null, footer: null, createdAt: new Date(), updatedAt: new Date(), ...clone(pageData) };
      state.webPages.set(row.id, row);
      for (const [index, block] of (blocks?.create || []).entries()) {
        const blockRow = { id: nextId('block', 'block'), sectionId: null, order: index, ...clone(block), pageId: row.id };
        state.webBlocks.set(blockRow.id, blockRow);
      }
      return pageRow({ id: row.id }, include);
    },
    deleteMany: async ({ where } = {}) => {
      const rows = [...state.webPages.values()].filter((row) => matches(row, where));
      rows.forEach((row) => state.webPages.delete(row.id));
      return { count: rows.length };
    },
  },

  webSiteStyle: {
    findFirst: async () => clone([...state.webSiteStyles.values()][0] || null),
    update: async ({ where, data } = {}) => clone(Object.assign(findOne(state.webSiteStyles, where), clone(data))),
    create: async ({ data } = {}) => {
      const row = { id: 'style-1', ...clone(data) };
      state.webSiteStyles.set(row.id, row);
      return clone(row);
    },
  },

  webSection: {
    findMany: async ({ where, select, orderBy } = {}) => ordered([...state.webSections.values()].filter((row) => matches(row, where)).map(clone), orderBy).map((row) => picked(row, select)),
    create: async ({ data, include } = {}) => {
      const { blocks, ...sectionData } = data || {};
      const row = { id: nextId('section', 'section'), createdAt: new Date(), updatedAt: new Date(), ...clone(sectionData) };
      state.webSections.set(row.id, row);
      for (const [index, block] of (blocks?.create || []).entries()) {
        const blockRow = { id: nextId('block', 'block'), createdAt: new Date(), updatedAt: new Date(), order: index, ...clone(block), sectionId: row.id };
        state.webBlocks.set(blockRow.id, blockRow);
      }
      const result = clone(row);
      if (include?.blocks) result.blocks = blockRows({ sectionId: row.id });
      return result;
    },
    deleteMany: async ({ where } = {}) => {
      const rows = [...state.webSections.values()].filter((row) => matches(row, where));
      rows.forEach((row) => state.webSections.delete(row.id));
      return { count: rows.length };
    },
  },

  webBlock: {
    update: async ({ where, data } = {}) => clone(Object.assign(findOne(state.webBlocks, where), given(data))),
    createMany: async ({ data = [] } = {}) => {
      for (const item of data) {
        const row = { id: nextId('block', 'block'), createdAt: new Date(), updatedAt: new Date(), ...clone(item) };
        state.webBlocks.set(row.id, row);
      }
      return { count: data.length };
    },
    deleteMany: async ({ where } = {}) => {
      const rows = [...state.webBlocks.values()].filter((row) => matches(row, where));
      rows.forEach((row) => state.webBlocks.delete(row.id));
      return { count: rows.length };
    },
  },

  webPageVersion: {
    findFirst: async ({ where, select, orderBy } = {}) => picked(ordered([...state.webPageVersions.values()].filter((row) => matches(row, where)).map(clone), orderBy)[0] || null, select),
    findMany: async ({ where, select, orderBy, take } = {}) => ordered([...state.webPageVersions.values()].filter((row) => matches(row, where)).map(clone), orderBy).slice(0, take).map((row) => picked(row, select)),
    deleteMany: async ({ where } = {}) => {
      const rows = [...state.webPageVersions.values()].filter((row) => matches(row, where));
      rows.forEach((row) => state.webPageVersions.delete(row.id));
      return { count: rows.length };
    },
    count: async ({ where } = {}) => [...state.webPageVersions.values()].filter((row) => matches(row, where)).length,
    create: async ({ data } = {}) => {
      const row = { id: nextId('version', 'version'), createdAt: new Date(), ...clone(data) };
      state.webPageVersions.set(row.id, row);
      return clone(row);
    },
    findUnique: async ({ where, select } = {}) => picked(clone(findOne(state.webPageVersions, where)), select),
  },

  // Everybody who is signed in may edit the website.
  userRole: { findMany: async () => [{ role: { name: 'admin' } }] },

  webPageTemplate: {
    findUnique: async ({ where } = {}) => clone(findOne(state.webPageTemplates, where)),
    findMany: async ({ select } = {}) => [...state.webPageTemplates.values()].map((row) => picked(clone(row), select)),
  },

  webAsset: {
    findMany: async ({ orderBy } = {}) => ordered([...state.webAssets.values()].map(clone), orderBy),
    findUnique: async ({ where } = {}) => clone(findOne(state.webAssets, where)),
    create: async ({ data } = {}) => {
      const row = { id: `asset-${state.webAssets.size + 1}`, createdAt: new Date(), ...clone(data) };
      state.webAssets.set(row.id, row);
      return clone(row);
    },
    updateMany: async ({ where, data } = {}) => {
      const rows = [...state.webAssets.values()].filter((row) => matches(row, where));
      rows.forEach((row) => Object.assign(row, given(data)));
      return { count: rows.length };
    },
    delete: async ({ where } = {}) => { state.webAssets.delete(where.id); },
  },
  ...Object.fromEntries(['emailCampaign', 'emailTemplate', 'form'].map((name) => [name, { count: async ({ where } = {}) => [...state[`${name}s`].values()].filter((row) => matches(row, where)).length }])),
};

export { state as memoryDb };
export default prisma;
