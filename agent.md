---
name: service-hub
description: >
  Master blueprint for building Service Hub — a multi-purpose web platform with pluggable sub-apps.
  Use this skill whenever working on any part of the Service Hub project: scaffolding, adding a new
  sub-app, wiring permissions, setting up auth, building UI shells, writing API routes, or preparing
  for Azure deployment. Trigger this skill at the start of every Service Hub coding session to stay
  consistent with the architecture.

  **For UI/UX work:** Also invoke the `ui-ux-pro-max` skill for advanced design guidance, accessibility
  best practices, interaction patterns, and UX validation when building or reviewing UI components.
  Prefer **shadcn/ui** (https://ui.shadcn.com) for accessible, Radix-based primitives — it integrates
  cleanly with the Tailwind + React stack used here. shadcn is wired as an **MCP server** (`shadcn`)
  in `.devin/mcp_config.json` — invoke it via MCP
  (`mcp_call_tool` with `server_name: "shadcn"`) to generate/install components directly.
  See `startup.md` → "AI Agent & Team Tooling Setup → Enable MCP Servers" for install + verification.
---

# Service Hub — Multi-App Platform

## Project Overview

Service Hub is a **monorepo, single-backend, multi-frontend** web platform. All sub-apps share one auth system, one database, and one shell UI. New sub-apps plug in with minimal changes.

**Stack:** Node.js · React · Azure SQL (SQL Server) · Tailwind CSS · @hello-pangea/dnd · react-hook-form + zod · react-colorful · @react-email · react-rnd
**Local dev DB:** SQL Server 2022 in **Docker** (`docker-compose.yml` → container `servicehub-mssql`, DB `servicehub_dev` on `localhost:1433`). Refresh it from Azure `stage` with `npm run db:pull` (BACPAC via SqlPackage). Setup: `startup.md` → Step 3.  
**Staging DB:** Azure SQL `stage` (free serverless, auto-pauses), used by the App Service `staging` slot only. `test-servicehub` was retired 2026-10-25 (paused, not deleted).  
**Production DB:** Azure SQL `production-servicehub`  
**Deploy:** Azure App Service (`houstonservicehub.azurewebsites.net`)  
**Node.js:** **24** everywhere: local dev, CI (`setup-node` `'24'` in `azure-deploy.yml`) and Azure (production + staging run **24.22.3** under iisnode, checked 2026-11-28 from the `w3wp` → `node.exe` path in Kudu `/api/processes`). Use the same major locally (Windows: `winget install --id OpenJS.NodeJS.24`). The floor is **20.19**: below it, the client unit tests can't load jsdom 29 (`ERR_REQUIRE_ESM` from `html-encoding-sniffer`). App setting `WEBSITE_NODE_DEFAULT_VERSION` is **`~24` on both slots** (set 2026-11-28; not slot-sticky), matching the site's Node version setting.  
**CI/CD:** GitHub Actions → Azure (push to `main` builds + runs server tests & bundle check → deploys to `staging` → smoke tests verify commit SHA, DB, and Directory guards → applies prod migrations → deploys the same verified zip to `production` via Kudu → verifies prod commit SHA + health). **Auto-swap is OFF** (2026-10-18) so smoke tests gate production. Both slots run **`WEBSITE_RUN_FROM_PACKAGE=1`** (sticky): deploys mount the zip in seconds instead of ~60 min of KuduSync extraction; `wwwroot` is read-only (uploads already live in `site\uploads`, outside `wwwroot`). iisnode's own `logDirectory` can't write under RFP — use Azure **filesystem app logging** (`az webapp log config --application-logging filesystem`; auto-disables ~12 h) → `LogFiles\Application`. (Future upgrade: zero-downtime OIDC `slot swap` via `github-servicehub-deploy` once an Azure Owner grants `Website Contributor` — see `startup.md`.)
**Version Control:** GitHub (`github.com/andy741231/servicehub`)

> **Web Builder editor note:** The active visual editor is the **Fluid Engine**
> (`WebEditor.jsx` → `editor/fluid/FluidSection.jsx` +
> `FluidBlock.jsx`). Each section is a 24-column CSS Grid; blocks are
> positioned via grid coordinates (`colStart`/`colEnd`/`rowStart`/`rowEnd`)
> stored in `content._fluid`. Drag and resize use `react-rnd` with
> snap-to-grid; height grows blocks and pushes content down. Sections can
> run in **column mode** (`fluidConfig.columns` ∈ {1,2,3,4,6}, new sections
> default to 3): blocks snap into columns, span whole columns, and stack
> vertically — overlap/z-order applies only to freeform sections. Press "G"
> to toggle the grid overlay. The canvas renders the real public components
> (`client/src/site/`) inside a same-origin iframe — there is no separate
> editor copy of a block. The Craft.js/Puck `editor-lab/` spike was removed
> (2026-11-22); the engine decision is final. See `docs/web-editor-plan.md`.

---

## Documentation Map

| Doc | Purpose |
|-----|---------|
| `agent.md` (this file) | Architecture, conventions, schema workflow, deploy — the canonical rules |
| `THEME.md` | Design tokens and component patterns (read before any UI work) |
| `startup.md` | Developer setup, CLI/MCP install, env vars, deploy runbook, Azure services |
| `.devin/skills/<app>/SKILL.md` | Per-sub-app blueprint and current status (web, forms, email, directory, portal, admin, auth) |
| `md files/directory/` | Directory requirements (`directory-startup.md`) and migration plan/runbook (`directory-migration.md`, referenced by `§` in server code comments) |
| `md files/web-editor/` | Web editor UX reviews, test plan, and Craft/Puck spike (see its `README.md` for status) |
| `docs/web-editor-ux-plan.md` | Web editor UX plan (review 3 + Squarespace comparison): phases 0–5, decisions D1–D7, per-phase status notes |
| `docs/email-todo.md` | Email: what's left to do before the first real campaign, checked 2026-12-22 (on hold) |
| `md files/design/` | Modal/dialog system spec, Pushpay ChMS design reference |
| `md files/guides/` | Beginner guides (Git/GitHub) |
| `docs/manuals/` | End-user Church Directory manuals (HTML → PDF) |
| `scratch/` | Gitignored archive for superseded docs and one-off scripts |

When two docs disagree, this file wins; fix the other doc.

---

## Folder Structure

```
service-hub/
├── client/                         # React frontend (Vite)
│   ├── src/
│   │   ├── components/             # Shared UI (Button, Modal, Table, GlobalSearch, etc.)
│   │   ├── layouts/
│   │   │   ├── AppShell.jsx        # Side menu (the apps, and an app's sections) + topbar wrapper
│   │   │   └── AuthLayout.jsx      # Login/register pages
│   │   ├── pages/
│   │   │   ├── auth/               # Login, Register
│   │   │   ├── admin/              # User Management
│   │   │   ├── web/                # App 1 - Web Builder
│   │   │   │   ├── index.jsx           # Mounts editor/WebEditor
│   │   │   │   ├── WebShell.jsx        # Pass-through shell ("View site" TopBar action)
│   │   │   │   ├── Pages.jsx           # Page list / management
│   │   │   │   ├── Styles.jsx          # Site theme tokens + color palette + page layout
│   │   │   │   ├── StyleSamples.jsx    # Live site sample + font specimen pickers
│   │   │   │   ├── HeaderFooter.jsx    # Header & Footer tabs + save/publish state
│   │   │   │   ├── HeaderEditor.jsx    # Header canvas: Edit button → settings panel
│   │   │   │   ├── ChromeEditor.jsx    # Footer Fluid Engine editor + section inspector
│   │   │   │   ├── chromeSections.js   # Legacy header/footer → fluid sections migration
│   │   │   │   ├── DraftTemplates.jsx  # Site-wide draft presets
│   │   │   │   ├── PageTemplates.jsx   # Reusable page snapshots
│   │   │   │   ├── WebDashboard.jsx    # Web app dashboard
│   │   │   │   ├── WebVersionHistoryPanel.jsx # Page version history
│   │   │   │   ├── Assets.jsx          # Media asset library
│   │   │   │   ├── useSiteColorPresets.js # theme tokens → picker presets
│   │   │   │   └── editor/             # Fluid Engine (active visual editor)
│   │   │   │       ├── WebEditor.jsx      # Orchestrator: state, autosave, publish
│   │   │   │       ├── EditorToolbar.jsx  # Top chrome
│   │   │   │       ├── CanvasFrame.jsx    # Same-origin iframe canvas
│   │   │   │       ├── EditorInspector.jsx# Right panel (breadcrumb: page › section › block)
│   │   │   │       ├── BlockPicker.jsx    # "Add block" popover (anchored to its + Block)
│   │   │   │       ├── blockGlyphs.jsx    # Schematic picker glyphs (one per block)
│   │   │   │       ├── LayersPanel.jsx    # Outline: rename, drag-to-reorder sections
│   │   │   │       ├── SectionPicker.jsx  # Section templates + saved sections
│   │   │   │       ├── BlockSettingsPanel.jsx # Content-tab fields
│   │   │   │       ├── siteEditBridge.jsx # Wires site fields → inline editing
│   │   │   │       ├── InlineTextEditor.jsx # contentEditable + floating toolbar
│   │   │   │       ├── editorUtils.js     # BLOCK_TYPES, factories, helpers
│   │   │   │       └── fluid/             # react-rnd + CSS Grid canvas
│   │   │   │           ├── SectionRail.jsx  # Left rail: section numbers + section toolbar
│   │   │   │           ├── FluidSection.jsx
│   │   │   │           ├── FluidBlock.jsx
│   │   │   │           └── columnLayout.js  # Column-mode placement math
│   │   │   ├── forms/              # App 2 - Form Builder
│   │   │   ├── email/              # App 3 - Email Sender
│   │   │   ├── directory/          # App 4 - Directory
│   │   │   ├── portal/             # App 5 - Portal
│   │   │   ├── Welcome.jsx         # Post-login landing page
│   │   │   ├── Search.jsx          # Full search results page
│   │   │   └── public/             # Thin public pages → site/ components
│   │   ├── site/                   # Shared renderer: the ONLY block markup —
│   │   │                           # used by public pages AND the editor canvas
│   │   │   ├── SiteBlock.jsx       # block.type → component
│   │   │   ├── SiteSections.jsx    # Section layout, overlays, column stacking
│   │   │   ├── SiteChrome.jsx      # Site header/footer wrapper
│   │   │   ├── ChromeBlocks.jsx    # NavBlock/LogoBlock — header/footer markup
│   │   │   ├── NewBlocks.jsx       # Newer block renderers
│   │   │   ├── Carousel.jsx        # Carousel block
│   │   │   ├── fields.jsx          # Editable field primitives
│   │   │   ├── FormEmbed.jsx       # Embeds Forms-app forms
│   │   │   ├── siteTheme.js        # tokens → CSS vars, fonts, presets
│   │   │   └── siteRichText.js     # Rich-text render helpers
│   │   ├── search/                 # Global search registry (pluggable providers)
│   │   │   └── registry.js
│   │   ├── store/                  # Zustand global stores
│   │   │   └── authStore.js        # JWT + user state (permissions via user.permissions array)
│   │   └── utils/                  # api.js (axios instance), helpers
│   └── public/
│
├── server/                         # Node.js + Express backend
│   ├── src/
│   │   ├── routes/
│   │   │   ├── index.js            # ← ROUTE REGISTRY (plug new routes here)
│   │   │   ├── auth.js
│   │   │   ├── users.js
│   │   │   ├── web.js
│   │   │   ├── email.js
│   │   │   ├── forms.js
│   │   │   ├── directory.js        # App 4 - Directory (church phone list)
│   │   │   └── hub-admin.js        # portal placeholder (frontend-only for now)
│   │   ├── middleware/
│   │   │   ├── auth.js             # JWT verify
│   │   │   └── permissions.js      # App-level access guard
│   │   ├── controllers/            # Business logic, one file per domain
│   │   ├── models/                 # Prisma schema / query helpers
│   │   └── db/
│   │       └── client.js           # Prisma client singleton
│   ├── app.cjs                     # CJS entry-point shim for iisnode
│   └── package.json
│
├── shared/                         # Shared constants (app IDs, roles, etc.)
│   └── constants.js
│
├── prisma/
│   ├── schema.prisma               # Single source of truth for DB schema
│   └── seed.js                     # Seeds roles + admin user
│
├── .github/
│   └── workflows/
│       └── azure-deploy.yml        # CI/CD: build → zip → Kudu deploy on push to main
│
├── web.config                      # IIS/iisnode config for Azure App Service (Windows)
├── .env                            # Local dev secrets — never commit
├── .env.example                    # Template — safe to commit
└── .env.production.example         # Production env var reference
```

---

## App Registry (Key Extensibility Pattern)

Every sub-app is registered in **two places**. Permissions, sidebar nav, and route guards all derive from these files.

**`client/src/layouts/AppShell.jsx`** (frontend app registry):
```js
export const APPS = [
  {
    id: APP_IDS.WEB, label: 'Website', path: '/hub-admin/web/dashboard', Icon: Globe,
    children: [
      { label: 'Pages',     path: '/hub-admin/web/pages',     Icon: Files },
      { label: 'Styles',    path: '/hub-admin/web/styles',    Icon: Palette },
      { label: 'Assets',    path: '/hub-admin/web/assets',    Icon: Images },
      { label: 'Templates', path: '/hub-admin/web/templates', Icon: LayoutTemplate },
    ],
  },
  // ... other apps follow the same pattern with their own children
];
```

Each app entry has: `id` (APP_IDS key, also the part of the address after
`/hub-admin/`), `label`, `path` (the app's first page, which its name in the
menu leads to), `Icon` (lucide-react), and `children` (its other sections). The
first page is not listed in `children`: there is no "Dashboard" row.

**`shared/constants.js`** (backend app IDs):
```js
export const APP_IDS = {
  WEB: 'web',
  FORMS: 'forms',
  EMAIL: 'email',
  DIRECTORY: 'directory',
  PORTAL: 'portal',
};
```

To add a new sub-app:
1. Add the ID to `shared/constants.js`
2. Add the app object (with `children`) to the `APPS` array in `client/src/layouts/AppShell.jsx`
3. Create the page folder in `client/src/pages/` (include a `<App>Shell.jsx` pass-through)
4. Add the route in the frontend router (`client/src/App.jsx`)
5. Add the backend route in `server/src/routes/`
6. (Optional) Add a search provider in `client/src/search/registry.js`

---

## Navigation & Shell Architecture

### Side menu (`SideMenu` in `AppShell.jsx`)

The menu goes with the page. Its level comes from the address, so the two can't
differ:

- **Inside an app**: "All apps", then the app's name (a link to its first page)
  and its sections. The row of the page you are on is lit.
- **Anywhere else**: the list of apps. A row is a link: one click opens the app's
  first page and, with it, its sections.
- **"All apps"** shows that list without leaving the page (the app you are in is
  lit, and leads back to its sections). It must stay harmless: the Forms and
  Email builders don't ask before work is lost.
- **Someone with one app** always has its sections, and no "All apps".
- **Small windows**: the menu opens over the page. An app's row keeps it open (now
  with the sections), any other row shuts it. Shut, nothing in it can be reached.

Tests: `e2e/side-menu.spec.mjs`.

### Sub-App Shells

Each sub-app has a `<App>Shell.jsx` that is a **pass-through wrapper** rendering
`<Outlet />`. Section navigation lives in the side menu (an app's `children`),
not in the TopBar. Shells may optionally register TopBar actions via
`useTopBar().registerActions` (e.g. WebShell's "View site" link).

### TopBar

The TopBar layout is: **left** (hamburger on mobile + sub-app title), **center**
(global search bar, hidden on mobile), **right** (sub-app actions + shared user
menu with theme toggle + logout). The TopBar no longer hosts sub-app section
tabs — those moved into the sidebar.

### Welcome Page (`/hub-admin/welcome`)

Shown after login for all users with at least one accessible sub-app. Contains:
user greeting, app cards grid, quick stats (scoped to accessible apps), and
recent activity. Login redirect logic in `Login.jsx` sends users here.

### Global Search

A global search bar in the TopBar searches across app content, scoped to the
user's accessible apps. Uses a pluggable provider pattern
(`client/src/search/registry.js`): each app registers a provider with
`{ appId, label, Icon, search(query) }`. The registry filters by accessible app
IDs at query time. A dropdown shows live results; pressing Enter navigates to
the full search page at `/hub-admin/search`.

---

## Database Schema (Prisma)

### Schema Change Workflow (IMPORTANT)

Azure SQL does not support shadow databases, so `prisma migrate dev` (which
auto-generates migration files) does not work. The workflow is:

1. **Edit `prisma/schema.prisma`** — add/modify models
2. **Run `npx prisma db push`** — syncs your local Docker DB (`servicehub_dev`) directly
3. **Create a migration file manually** — this is the critical step that's easy
   to miss. `db push` does NOT create a migration file, but production deploy
   uses `prisma migrate deploy` which ONLY applies migration files. Without a
   migration file, the change will never reach production.
   - Create `prisma/migrations/<YYYYMMDD_descriptive_name>/migration.sql`
   - Use `IF NOT EXISTS` guards so the migration is idempotent (safe to re-run
     on DBs where `db push` already applied the change)
   - See existing migrations like `20260707_add_user_preferences` for the pattern
4. **Do NOT add the migration to the `resolve` step** — the resolve step
   (`prisma migrate resolve --applied`) marks a migration as applied WITHOUT
   running the SQL. It's only for migrations that failed partway. New migrations
   should be left out of resolve so that `migrate deploy` actually executes them.
   Only add to resolve if a migration previously failed mid-application.

**Why this matters:** If you skip step 3, the feature will work locally but
silently fail in production because the table/column doesn't exist. If you
incorrectly add the migration to the resolve step (step 4), the migration gets
marked as applied without the SQL ever running — same result. Both happened
with the `FormFolder` table — see commits `217d1cf` and `653feb0` for the fix.

> The model excerpts below are abbreviated. `prisma/schema.prisma` is the source
> of truth (it also holds `WebPageTemplate`, `WebPageVersion`, `FormFolder`,
> `EmailTemplate`, `InboundEmail`, and the `Directory*` models).

### Core (shared across all apps)
```prisma
model User {
  id           String   @id @default(uuid())
  username     String?  @unique
  email        String
  password     String
  name         String
  isActive     Boolean  @default(true)
  refreshToken String?
  createdAt    DateTime @default(now())
  roles        UserRole[]
  permissions  AppPermission[]
}

model Role {
  id    String     @id @default(uuid())
  name  String     @unique   // "super_admin" | "admin" | "editor" | "viewer"
  users UserRole[]
}

model UserRole {
  userId String
  roleId String
  user   User @relation(fields: [userId], references: [id])
  role   Role @relation(fields: [roleId], references: [id])
  @@id([userId, roleId])
}

model AppPermission {
  id        String  @id @default(uuid())
  userId    String
  appId     String  // matches APPS[].id
  canAccess Boolean @default(false)
  user      User @relation(fields: [userId], references: [id])
  @@unique([userId, appId])
}
```

### App 1 — Web Builder
```prisma
model WebPage {
  id          String     @id @default(uuid())
  slug        String     @unique
  title       String
  template    String     @default("modern")
  header      String?    // JSON serialized — parsed/serialized in controller
  footer      String?    // JSON serialized — parsed/serialized in controller
  isPublished Boolean    @default(true)
  navLabel    String?
  href        String?    // for external link nav items
  parentId    String?    // self-referencing for sub-menu items
  order       Int        @default(0) // for drag-and-drop reordering
  isReserved  Boolean    @default(false) // reserved for system use
  hideFromNav Boolean    @default(false) // hide from main navigation
  navConfig   String?    // JSON serialized navigation display config
  navConfig   String?    // JSON serialized navigation display config
  blocks      WebBlock[]
  sections    WebSection[]
  updatedAt   DateTime   @updatedAt
}


model WebSection {
  id             String     @id @default(uuid())
  pageId         String
  order          Int
  columns        Int        @default(1)   // 1 = full-width, 2-6 = multi-column
  gap            Int        @default(24)  // px gap between columns
  paddingTop     Int        @default(48)
  paddingBottom  Int        @default(48)
  paddingLeft    Int        @default(0)
  paddingRight   Int        @default(0)
  marginTop      Int        @default(0)
  marginBottom   Int        @default(0)
  fluidConfig    String?                // JSON — Fluid Engine: { columns, gap, minHeight, ... }
  backgroundColor String?               // optional hex / CSS colour
  page           WebPage    @relation(fields: [pageId], references: [id])
  blocks         WebBlock[]
}

model WebBlock {
  id        String      @id @default(uuid())
  pageId    String
  sectionId String?
  type      String      // "hero" | "text" | "image" | "features" | ...
  order     Int
  content   String      // JSON serialized — parsed/serialized in controller
  page      WebPage     @relation(fields: [pageId], references: [id], onDelete: NoAction, onUpdate: NoAction)
  section   WebSection? @relation(fields: [sectionId], references: [id], onDelete: NoAction, onUpdate: NoAction)
}
```

### App 2 — Form Builder
```prisma
model Form {
  id          String           @id @default(uuid())
  title       String           @db.NVarChar(255)
  schema      String           @db.NVarChar(Max) // JSON serialized — parsed/serialized in controller
  createdAt   DateTime         @default(now())
  updatedAt   DateTime         @updatedAt
  deletedAt   DateTime?        // Soft delete support
  submissions FormSubmission[]
  versions    FormVersion[]
}

model FormSubmission {
  id        String   @id @default(uuid())
  formId    String
  data      String   @db.NVarChar(Max) // JSON serialized — parsed/serialized in controller
  createdAt DateTime @default(now())
  form      Form @relation(fields: [formId], references: [id])
}

model FormVersion {
  id        String   @id @default(uuid())
  formId    String
  title     String   @db.NVarChar(255)
  schema    String   @db.NVarChar(Max) // JSON snapshot of the form schema at save time
  savedById String   // User who saved this version
  savedByName String @db.NVarChar(255) // Display name cached at save time
  versionNumber Int  // Sequential version counter per form
  createdAt DateTime @default(now())
  form      Form     @relation(fields: [formId], references: [id])
}
```

### App 3 — Email Sender
```prisma
model EmailCampaign {
  id             String             @id @default(uuid())
  name           String
  subject        String
  bodyHtml       String
  status         String             // "draft" | "scheduled" | "sent" | "paused"
  scheduledAt    DateTime?
  sentAt         DateTime?
  mailingListId  String?
  mailingList    MailingList?       @relation(fields: [mailingListId], references: [id])
  createdAt      DateTime           @default(now())
  updatedAt      DateTime           @updatedAt
  deletedAt      DateTime?          // Soft delete support
  logs           EmailLog[]
  metrics        CampaignMetrics?
}

model MailingList {
  id          String      @id @default(uuid())
  name        String
  description String?
  createdAt   DateTime    @default(now())
  updatedAt   DateTime    @updatedAt
  recipients  Recipient[]
  campaigns   EmailCampaign[]
}

model Recipient {
  id            String      @id @default(uuid())
  email         String
  firstName     String?
  lastName      String?
  customFields  String?     // JSON serialized for custom contact fields
  status        String      @default("active") // "active" | "unsubscribed" | "bounced" | "complained"
  mailingListId String
  list          MailingList @relation(fields: [mailingListId], references: [id])
  createdAt     DateTime    @default(now())
  updatedAt     DateTime    @updatedAt
}

model EmailLog {
  id         String        @id @default(uuid())
  campaignId String
  recipient  String
  status     String        // "sent" | "delivered" | "opened" | "clicked" | "bounced" | "complained" | "unsubscribed"
  sentAt     DateTime      @default(now())
  metadata   String?       // JSON serialized for additional event data
  campaign   EmailCampaign @relation(fields: [campaignId], references: [id])
}

model CampaignMetrics {
  id          String        @id @default(uuid())
  campaignId  String        @unique
  sent        Int           @default(0)
  delivered   Int           @default(0)
  opened      Int           @default(0)
  clicked     Int           @default(0)
  bounced     Int           @default(0)
  unsubscribed Int          @default(0)
  complained  Int           @default(0)
  campaign    EmailCampaign @relation(fields: [campaignId], references: [id])
}
```

### App 1 — Web Builder (extended)
```prisma
model WebSiteStyle {
  id             String   @id @default(uuid())
  tokens         String   // JSON: { colors: { primary, secondary, accent, background, text, muted }, fonts: { heading, body, serif }, spacing: { base }, borderRadius: { default }, palette: [{ name, value }] }
  draftTemplates String?  // JSON: { homeDraft: {...}, pageDraft: {...} }
  updatedAt      DateTime @updatedAt
}

model WebAsset {
  id           String   @id @default(uuid())
  filename     String
  originalName String
  mimeType     String
  size         Int
  url          String   // relative path like /uploads/filename
  createdAt    DateTime @default(now())
}
```

> **Pattern for future apps:** prefix new models conceptually (e.g. `InvoiceItem`, `InventoryProduct`) and add them here. No changes needed to auth or permissions.

---

## Auth System & Security

- **JWT** stored in `httpOnly` cookie (not localStorage)
- **CSRF Protection:** SameSite cookie configuration + anti-CSRF double-submit token verification
- Access token: 15 min expiry
- Refresh token: 7 days, stored in DB
- Middleware chain: `verifyToken` → `checkAppPermission(appId)`

```js
// server/src/middleware/permissions.js
export const requireAppAccess = (appId) => async (req, res, next) => {
  const permission = await prisma.appPermission.findUnique({
    where: { userId_appId: { userId: req.user.id, appId } }
  });
  if (!permission?.canAccess) return res.status(403).json({ error: 'Access denied' });
  next();
};

// Usage in routes:
router.get('/forms', verifyToken, requireAppAccess('forms'), formsController.list);
```

---

## Build Phases

Work through these in order. Complete each phase before moving to the next.

| Phase | Focus | Key Deliverables |
|-------|-------|-----------------|
| **1** | Monorepo scaffold | Folder structure, `package.json` workspaces, Turborepo setup, `.env.example` |
| **2** | Database | `prisma/schema.prisma` (core tables + soft delete patterns), `prisma db push`, seed script |
| **3** | Auth & Security | Register, login, logout, JWT & CSRF middlewares, refresh token |
| **4** | User Management | User CRUD, role assignment, app permission toggles (`/admin/users`) |
| **5** | App Shell | React Router v6, lazy-loaded routes, side menu from the `APPS` registry, welcome page, global search, permission guards |
| **6** | App 1 — CMS | Block editor UI, public homepage render, image upload |
| **7** | App 2 — Forms | Drag-and-drop builder, submission inbox, CSV export |
| **8** | App 3 — Email | Template builder, mailing lists, campaign scheduler, send logs |
| **9** | Azure Deploy | GitHub Actions CI/CD, env secrets on Azure App Service |
| **10** | App 4 — Directory | Church phone list: member CRUD, public browse, self-service login |
| **11** | App 5 — Portal | Payment reconciliation (inbound email) + dashboard |

(Phases 10–11 are built — see `.devin/skills/directory` and `.devin/skills/portal`.)

---

## Environment Variables

**`.env.example` is the canonical template** — copy it to `.env` for local dev
(never commit `.env`) and fill in the `<ask_team>` / `<MSSQL_SA_PASSWORD>`
placeholders (`startup.md` → Step 2). It covers:

- `DATABASE_URL` (local Docker `servicehub_dev`), `DATABASE_URL_STAGE`
  (`npm run db:pull` source), `DATABASE_URL_PROD` (admins only)
- `JWT_SECRET` / `JWT_REFRESH_SECRET`, `CLIENT_URL`
- `AZURE_COMMUNICATION_*` — email sending (App 3)
- `AZURE_STORAGE_*` — uploads go to Azure Blob (`site\uploads` locally)
- `INBOUND_EMAIL_WEBHOOK_SECRET` — Google Apps Script inbound webhook
- `TEST_ADMIN_*` — local browser-test admin (see Browser Testing above)

Production env vars are set directly on the Azure App Service (not in any
committed file); `.env.production.example` lists the production keys.

---

## Azure Deployment

| Azure Resource | Purpose |
|----------------|---------|
| App Service `houstonservicehub` | Hosts Express server + built React frontend (Windows, iisnode, Node 24; resource group `App-Services-And-Related`, slots `production` + `staging`) |
| Azure SQL `stage` | Staging-slot database (free serverless) + source for `npm run db:pull` |
| Azure SQL `test-servicehub` | Retired 2026-10-25 (paused, unused) |
| Docker `servicehub-mssql` (local) | Each developer's dev database (`servicehub_dev`) |
| Azure SQL `production-servicehub` | Production database |
| GitHub Actions `azure-deploy.yml` | CI/CD: builds, assembles self-contained package, deploys to the `staging` slot via Kudu ZIP API |

**Deploy flow on push to `main`:**
1. `build` — `npm ci`, build React frontend, `npx prisma generate` (Windows + Linux binaries), schema/migration drift check, assemble a self-contained `deploy/` folder (no workspace symlinks) and zip it
2. `deploy-staging` — apply staging DB migrations, upload the zip to the **staging** slot via Kudu (`AZURE_DEPLOY_USER_STAGING` / `AZURE_DEPLOY_PWD_STAGING`)
3. `smoke-tests` — homepage, `/api/health`, login page, DB-backed page API on staging
4. `swap-production` — apply production DB migrations and check production health
5. **Manual:** after verifying staging, promote with `az webapp deployment slot swap --resource-group App-Services-And-Related --name houstonservicehub --slot staging --target-slot production` (auto-swap is OFF — see CI/CD note at the top; run the same command to roll back)

**iisnode note:** The entry point is `server/app.cjs` (a CJS shim that dynamically imports the ESM `src/index.js`). The `web.config` at root configures IIS to route all traffic through iisnode.

---

## Adding a New Sub-App (Checklist)

When you're ready to add App 4, 5, etc.:

- [ ] Add entry to `shared/constants.js` (`APP_IDS`)
- [ ] Add entry to `client/src/layouts/AppShell.jsx` (`APPS` array with `children`)
- [ ] Create `client/src/pages/<appname>/` (include `<App>Shell.jsx` pass-through + `<App>Dashboard.jsx`)
- [ ] Add the frontend route in `client/src/App.jsx` (nest under `<AppShell>`)
- [ ] Create `server/src/routes/<appname>.js`
- [ ] Register route in `server/src/routes/index.js`
- [ ] Add Prisma models to `schema.prisma`, run `npx prisma db push`, **then create a migration file** (see Schema Change Workflow above)
- [ ] Seed default `AppPermission` rows for existing users
- [ ] (Optional) Add a search provider in `client/src/search/registry.js`

That's it. Auth, permissions, sidebar, nav, and search update automatically.

---

## Browser Testing (Playwright / Puppeteer)

When a task needs a real browser (UI verification, e2e flows):

1. **Dev server up?** `http://localhost:3000` must respond (Vite + API —
   `startup.md` → dev servers).
2. **Browser reachable?** The Playwright MCPs attach to Chrome's CDP port.
   If the tool can't connect, launch a debug Chrome once:
   ```bash
   "C:/Program Files/Google/Chrome/Application/chrome.exe" \
     --remote-debugging-port=9222 \
     --user-data-dir="$TEMP/servicehub-e2e-profile"
   ```
   The dedicated profile keeps the session cookie between launches — log
   in once per profile, not once per test.
3. **Log in** with the local seeded admin — canonical creds are the
   `TEST_ADMIN_*` vars in `.env.example` (LOCAL DEV ONLY, seeded by
   `prisma/seed.js`; fallback literals: `admin` / `Admin@2024!` on
   `http://localhost:3000/hub-admin`). If a session cookie is still valid
   the app lands straight on `/hub-admin/welcome` — skip the form.
   Re-seed if login stops working: `npm run prisma:seed`.
4. **Begin testing.** Notes:
   - `beforeunload` dialogs fire when the editor has unsaved drafts —
     accept them when navigating away mid-test.
   - Screenshots/logs go under `.playwright-mcp/` or `scratch/` (both
     gitignored); writes elsewhere fail sandboxing.
   - The editor canvas is a same-origin iframe — query via
     `iframe.contentDocument`; inside canvas code use the element's own
     `document`/`window`, not the outer globals.

**Automated e2e (Playwright):** with the dev server up, run
`E2E_USERNAME=admin npx playwright test -c e2e/playwright.config.mjs`
(add a spec file or `-g <pattern>` to narrow it). The `-c` config supplies the
base URL, and `E2E_USERNAME` lets `e2e/helpers.mjs` mint a session cookie.
Specs run serially per file and work only on temporary fixture pages
(`createFixturePage`). They never edit or publish real site pages.
Client unit tests: `cd client && npx vitest run`. Server: `cd server && npm test`.

---

## Design System

**Always read `THEME.md` before writing any UI code.**

The project uses a semantic token design system. All visual decisions (colors, spacing, radius, shadows, typography) are defined in `THEME.md` and implemented in:
- `client/src/index.css` — CSS variable values + base styles + utility classes
- `client/tailwind.config.js` — Tailwind token names that map to the CSS variables

**Rules:**
- Use token class names only: `bg-primary`, `text-text-muted`, `border-border`, `rounded-card`, `shadow-card`
- Never use raw Tailwind color values: no `bg-blue-600`, `text-gray-400`, `border-gray-200`
- Use typography utilities: `.text-display`, `.text-heading`, `.text-body`, `.text-label`
- Use `.card` utility class for all card containers
- Use `.badge`, `.badge-success`, etc. for status indicators
- Changing the theme = edit `THEME.md` and update CSS variables in `index.css` only

---

## Coding Conventions

- **React:** functional components + hooks only. No class components.
- **State:** Zustand for global state (auth, permissions) instead of React Context providers. Local `useState` for component state. App-specific stores live under each sub-app's folder (e.g. `client/src/pages/forms/store/formStore.js`, `client/src/pages/email/store/emailStore.js`); only the shared auth store lives in `client/src/store/authStore.js`.
- **API calls:** centralized `client/src/utils/api.js` (axios instance with base URL + interceptors, handles CSRF header attachment automatically).
- **Styling:** Tailwind utility classes only, using semantic token names from `THEME.md`. No raw color values.
- **Backend:** async/await throughout. No callbacks. Errors bubble to a global Express error handler.
- **ORM:** Prisma for all DB access. No raw SQL except for complex reports.
- **Commits:** conventional commits (`feat:`, `fix:`, `chore:`) on feature branches. PRs to `main`.

---

## References

- See `.env.example` for all required environment variable keys.
- See `.env.production.example` for production-specific variable reference.
- See `prisma/seed.js` to understand the default roles and admin user.
