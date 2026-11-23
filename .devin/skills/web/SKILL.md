---
name: web
argument-hint: "[page|block|template]"
description: >
  [web] Master blueprint for the Web sub-app: a Squarespace-like visual page builder.
  Use this skill whenever working on the web builder, public renderer, themes,
  blocks, or CMS data model. Trigger at the start of any Web sub-app session.
allowed-tools:
  - read
  - grep
  - glob
  - exec
  - edit
  - write
  - ask_user_question
  - todo_write
---

# Web Builder — Squarespace-like CMS (`client/src/pages/web`)

## 1. Overview

The **Web** sub-app is a visual, block-based CMS with two halves:

1. **Admin editor** (`/hub-admin/web/editor/<slug>`) — a WYSIWYG editor where
   the canvas renders the *same components as the public site* inside a
   same-origin iframe. Sections are a CSS grid; blocks are placed in them by
   drag/resize, edited inline, and autosaved as drafts until Published.
2. **Public renderer** (`/:slug`) — a thin page that fetches the published
   page and renders it through `client/src/site/` components with the site
   theme (`siteStyle` tokens → CSS variables + Google Fonts).

**Core philosophy:** pages are an ordered list of **sections**; each section
holds **blocks** positioned on a grid. One renderer (`client/src/site/`) is
shared by the public site and the editor canvas — the editor never has its
own copy of a block's markup.

**The canonical state-of-the-editor doc is `docs/web-editor-plan.md`** — read
it first for what's built, known bugs, and open work. E2E tests live in `e2e/`
(`E2E_USERNAME=<admin> npm run e2e`).

## 2. Stack & Conventions

- React + Vite + Tailwind. `react-rnd` for drag/resize overlays, `lucide-react`
  icons, `marked` for legacy markdown text fields.
- **Canvas iframe:** `editor/CanvasFrame.jsx` renders the page in a same-origin
  `<iframe>` (real media queries → Tablet/Mobile previews are true viewports;
  admin CSS can't leak in). Editor chrome lives in the outer window.
- **Inline editing:** `site/fields.jsx` editable field primitives →
  `editor/siteEditBridge.jsx` → `editor/InlineTextEditor.jsx`
  (contentEditable + dark floating toolbar, `document.execCommand`).
- **Theme:** `site/siteTheme.js` resolves `siteStyle.tokens` → CSS vars;
  same code on public site and canvas.
- **Serialization:** Azure SQL has no JSON type — `WebBlock.content` is a JSON
  **string** (`fluid` coords ride inside as `_fluid`, styles as `_style`),
  `WebSection.fluidConfig` is its own JSON-string column. Controllers
  parse/serialize at the boundary. Never switch `content` to `Json` in Prisma.
- `@hello-pangea/dnd` remains in Forms/Email/Pages-list apps but is **not**
  used by the web editor canvas.
- The Craft.js / Puck `editor-lab/` spike was deleted (2026-11-22) — the
  engine decision is final.

## 3. File Map

```
client/src/pages/web/
├── index.jsx                # Mounts editor/WebEditor
├── WebShell.jsx             # Pass-through shell ("View site" TopBar action)
├── Pages.jsx                # Page list / management
├── Styles.jsx               # Site theme tokens + color palette editor
├── DraftTemplates.jsx       # Site-wide draft presets
├── PageTemplates.jsx        # Reusable page snapshots
├── Assets.jsx               # Media asset library
├── HeaderFooter.jsx         # Site header & footer editor (Fluid Engine surface)
├── ChromeEditor.jsx         # Reusable fluid editor for header/footer chrome
├── chromeSections.js        # Legacy header/footer → fluid sections migration/seeds
├── useSiteColorPresets.js   # siteStyle.tokens → preset swatches for pickers
└── editor/
    ├── WebEditor.jsx        # Orchestrator: state, autosave/publish, selection
    ├── EditorToolbar.jsx    # Top chrome: exit/preview/status/breakpoints/publish
    ├── CanvasFrame.jsx      # Same-origin iframe canvas
    ├── EditorInspector.jsx  # Right panel: block Content/Design/Layout + Section/Page
    ├── BlockPicker.jsx      # Docked left "Add block" panel (categories, search, drag)
    ├── SectionPicker.jsx    # Ready-made + saved sections (modal)
    ├── sectionTemplates.js  # 13 prebuilt sections, saved-section helpers
    ├── BlockSettingsPanel.jsx  # Content settings fields + ImageField
    ├── EditorDialogs.jsx    # Confirm/prompt dialogs for editor actions
    ├── EditorErrorBoundary.jsx  # Per-canvas/per-block crash isolation
    ├── LayersPanel.jsx      # Stacking-order panel
    ├── AssetLibrary.jsx     # Upload/browse media inside the editor
    ├── EditableImage.jsx    # Image field with real asset-library upload
    ├── siteEditBridge.jsx   # Wires site fields → inline editing state
    ├── InlineTextEditor.jsx # contentEditable + floating format toolbar
    ├── editorUtils.js       # BLOCK_TYPES, categories, factories, autoStackFluid
    └── fluid/
        ├── FluidSection.jsx # Section grid + chrome + drop targets
        ├── FluidBlock.jsx   # Block + react-rnd overlay + auto-grow
        └── columnLayout.js  # Column-mode placement math (snap/stack/restack)

client/src/site/             # Shared renderer — the ONLY block markup
├── SiteBlock.jsx            # block.type → rendered component (public + editor)
├── SiteSections.jsx         # Section layout math, overlays, widths, hidden
├── SiteChrome.jsx           # Site header/footer (fluid sections or legacy fallback)
├── ChromeBlocks.jsx         # Chrome block renderers + ChromeDataContext
│                            #   (nav, logo, link-list, footer-text)
├── fields.jsx               # Editable field primitives (text/image/link)
├── FormEmbed.jsx            # Embeds a Forms-app form (/form/:id?embed=1)
├── NewBlocks.jsx            # Newer block renderers: Spacer, Accordion, Embed,
│                            #   Audio, SocialLinks, FormBlock
├── Carousel.jsx             # Slideshow block
├── siteTheme.js             # tokens → CSS vars, fonts, palette presets
└── siteRichText.js          # Rich-text render/sanitize helpers

client/src/pages/public/Home.jsx  # Thin public page → site/ components
server/src/controllers/web*.js    # web.js (aggregate) + webPages/Styles/
                                  # DraftTemplates/Assets/Versions controllers
server/src/routes/web.js          # Route wiring + guards
```

## 4. Data Model

### Prisma (abbreviated — `prisma/schema.prisma` is truth)

- **WebPage** — `slug`, `title`, `description`, `header`/`footer` (JSON strings),
  `isPublished`, `hideFromNav`, `navLabel`, `parentId`, `order`, `publishedSnapshot`
  (JSON of the live copy). Draft and published are separate payloads.
- **WebSection** — `order`, `columns` (legacy, unused), spacing
  (`padding*`, `margin*`), `backgroundColor`, `fluidConfig` (JSON string).
- **WebBlock** — `type`, `order`, `content` (JSON string incl. `_fluid`,
  `_fluidMobile`, `_style`).
- **WebSiteStyle** — `tokens` JSON: `{ colors:{primary,secondary,accent,
  background,text,muted}, fonts:{heading,body,serif}, spacing:{base},
  borderRadius:{default}, palette:[{name,value}] }`; `draftTemplates` JSON.
- **WebPageTemplate** — saved page snapshots. **WebPageVersion** — autosave/
  publish history. **WebAsset** — uploaded media (Azure blob URL).

### `fluidConfig` (per-section JSON)

```js
{
  gridColumns: 24, rowHeight: 80, gap: { horizontal: 8, vertical: 8 },
  columns: 3,                // column layout: 1|2|3|4|6 — absent = freeform
  contentWidth: 'medium',    // narrow|medium|wide inner max-width
  backgroundImage: '<url>', backgroundOverlay: 'none|light|medium|dark',
  backgroundVideo: '<url>',  // looping muted bg video
  fillScreen: false, minHeight: 320,
  verticalAlignment: 'top',  // top|center|bottom
  hidden: false,             // eye icon — skips render on the public site
}
```

### Block placement

`content._fluid` / `._fluidMobile` = `{ colStart, colEnd, rowStart, rowEnd,
zIndex }` on the grid (`fluidConfig.gridColumns`, default 24 desktop / 6 mobile).

## 5. Layout models

- **Freeform** (legacy default for existing sections): blocks sit at exact
  grid coords and may overlap (z-index ordering, Layers panel).
- **Column mode** (`fluidConfig.columns` ∈ {1,2,3,4,6}; new sections default
  to 3): each column = 24/n grid columns; a block snaps into a column, spans
  whole columns on horizontal resize, and **stacks vertically** inside it —
  rows are derived (block's `rowStart` = bottom of the block above; a
  multi-column block sits below the deepest spanned column). `columnLayout.js`
  re-derives coords on every placement change; stored format is unchanged, so
  the public renderer needs no column logic. No overlap → Arrange/Layers
  controls hide in column sections. Setting "Free" restores freeform.
- **Mobile:** blocks without a `fluidMobile` layout auto-stack full-width in
  reading order; "Auto layout · Customize" freezes measured positions for
  hand-tuning; "Reset to auto" reverts. Column sections collapse to the stack.

## 6. Block Registry (`editorUtils.js` `BLOCK_TYPES`, 23 types)

| Category | Blocks |
|----------|--------|
| Basics | text · image · button · divider · spacer · hero · intro · quote |
| Media | gallery · carousel (Slideshow) · video · audio |
| Lists & features | trust-bar · features · highlights · testimonials · accordion |
| Community | split-banner (Service times) · events |
| Forms | form (Forms-app embed) · contact |
| Embed | embed (raw HTML/iframe) · map |
| Social | social (icon link row) |

Each entry: `{ id, name, Icon, category, rows, description, keywords }`.
`rows` = default height for new blocks (auto-fitted to content on insert).

### Adding a new block type

1. Render it in `client/src/site/` — add the component in `NewBlocks.jsx` (or
   `SiteBlock.jsx` for simple ones) and wire the `block.type` branch in
   `SiteBlock.jsx`, which is the single renderer for public + editor. Use
   `fields.jsx` primitives for editable text/images/links so the block is
   inline-editable for free. List-style fields get "+ / ×" item affordances.
2. Non-inline settings (URLs, toggles, item lists) go through the inspector's
   Content tab — see `BlockContentSettings` in `BlockSettingsPanel.jsx`.
3. Register it in `BLOCK_TYPES` (+ `BLOCK_CATEGORIES` if a new category) with a
   default `rows` and search keywords; give `createBlock`/`makeDefaultBlockContent`
   sensible seed content.
4. Controllers are block-type-agnostic — no server change unless the model
   itself grows a field. Verify on a temp page (editor + published).

## 7. Editor architecture

- **One mode + autosave:** opening a page = editing it. Drafts autosave ~1.5 s
  after the last change (serialized saves; retries on failure); **Publish**
  writes the public snapshot; **Preview** hides chrome; **Exit** saves and
  returns to Pages. `useBlocker` guards in-app navigation.
- **Chrome:** `EditorToolbar` (left: exit/preview/save-status/title; right:
  icon device switcher, undo/redo, solid Publish, overflow actions incl.
  version history, save-as-template, shortcuts, layers, view-live).
- **Panels:** `BlockPicker` docked left (category rail + tile grid, search,
  Enter adds first match, drag onto a section inserts at that row/column);
  `EditorInspector` docked right — block Content/Design/Layout tabs (Layout
  shows column + span + stack position in column sections) or Section/Page
  tabs (background color/image/video + overlay %, 4-side px spacing, content
  width, columns, Design/Advanced groups); `SectionPicker` modal for 13
  prebuilt + user's saved sections; `LayersPanel` for z-order (freeform only).
- **Selection model:** hover = *preview* only (thin faint outline + name
  chip, never clickable); selection = *actions* (solid outline, toolbars,
  handles). Precedence (documented in `FluidSection.jsx`): hovered block >
  selected block > hovered section > selected section. Section toolbars
  show only for the selected section (click its background, Enter on it, or
  Esc from a block); a selected block hides its section's chrome. "Add
  Section" pills are one `SectionGap` per boundary, rendered by WebEditor
  (never two per gap). Click selects; click-again edits text; Esc walks up
  text → block → section → none. `isTypingTarget` guards every shortcut
  (Ctrl+S save, Ctrl+Z/Y undo/redo, G grid overlay, Delete).
- **Clipboard (in-app, never the OS clipboard — `editor/blockClipboard.js`):**
  Ctrl/Cmd+X/C/V cut/copy/paste blocks (paste: below the selected block,
  else into the selected/hovered section with normal add placement, else the
  last section); Ctrl/Cmd+Alt+C/V copy/paste a block's whole `style`.
  Also in the block toolbar's ⋯ menu and the section menu (Paste block here).
- **Auto-grow:** edits that overflow a block's rows grow it (and push blocks
  below / re-stack columns) — after edits only, never on load.
- **Color:** all color fields use `components/ColorPicker.jsx` with
  `presets` from `useSiteColorPresets` (theme tokens + `tokens.palette`);
  commit-on-close = one undo step per pick.
- **Versions:** autosaves snapshot `WebPageVersion` at most every 10 min;
  explicit saves always do. `POST /page/:slug/versions/:versionId/restore`.

## 8. Header & Footer

`HeaderFooter.jsx` edits the shared site chrome on the same Fluid Engine
surface as pages (`ChromeEditor.jsx`): header/footer are fluid sections stored
as `header.sections`/`footer.sections` (marked `fluid: true`) with columns,
block picker, clipboard, drag/resize — everything the page editor has, minus
page-level settings. Chrome block types — `nav`, `logo`, `link-list`,
`footer-text` — live in `site/ChromeBlocks.jsx` and read nav/title data via
`ChromeDataContext` (`SiteBlock` itself still takes only `{ block }`).
Legacy header/footer objects migrate to sections on load (`chromeSections.js`);
an explicit `fluid` marker keeps intentionally-empty chrome empty. On public
pages `SiteChrome.jsx` renders fluid chrome via `SiteSections`, falling back to
the fixed layout for unmigrated records — parity is preserved either way.
Chrome is still read-only inside the *page* editor canvas; published separately
via `POST /:slug/publish-header-footer`.

## 9. Templates

- **Page templates** (`WebPageTemplate`, `PageTemplates.jsx`) — full-page
  snapshots; the editor's save-as-template posts one;
  `POST /page-templates/:id/apply/:slug`.
- **Draft templates** (`WebSiteStyle.draftTemplates`, `DraftTemplates.jsx`) —
  site-wide defaults applied to new home/page drafts.
- **Saved sections** — section toolbar "Save section" stores a reusable
  section; the SectionPicker's "Saved" category inserts it.

## 10. API (`server/src/routes/web.js`)

| Route | Notes |
|-------|-------|
| `GET/POST /pages`, `PATCH/DELETE /pages/:id`, `PUT /pages/reorder` | Page management |
| `GET /admin/:slug` | Editor fetch: draft + `siteStyle` + `nav` |
| `PUT /page/:slug`, `PUT /:slug` | Save draft (sections+header+footer) |
| `POST /:slug/publish` · `/unpublish` · `/publish-header-footer` | Publish flows |
| `GET /page/:slug`, `GET /:slug` | Public fetch (published snapshot) |
| `GET/PUT /styles` | `WebSiteStyle.tokens` — verbatim JSON round-trip (palette included) |
| `GET/PUT /draft-templates` | Site draft presets |
| `GET/POST/DELETE /page-templates`, `POST /page-templates/:id/apply/:slug` | Templates |
| `GET /page/:slug/versions`, `POST …/versions/:versionId/restore` | History |
| `GET/POST/DELETE /assets` | Media library (`upload.single('file')`) |

All mutating routes run `verifyToken` + `requireAppAccess('web')`; public GETs
are open. Uploads go to Azure blob storage — intercept them in tests.

## 11. Dialogs & Toasts

**Never** `window.confirm()`/`alert()`/`prompt()`. Use
`components/Dialog.jsx` `useConfirm()`/`useAlert()` and `components/Toast.jsx`
`useToast()` — mount `ConfirmDialogMount`/`AlertDialogMount`/`ToastMount`
inside the component that calls the hook. `danger` variant for destructive
actions; editor prompts use `EditorDialogs.jsx`.

## 12. Working on the editor — checklist

- Public output is sacred: `client/src/site/` changes must keep published
  pages pixel-identical unless the change intends otherwise — screenshot
  before/after at desktop + mobile.
- Never test on real pages (`home`, `about`…): `createFixturePage()` /
  `deleteFixturePage()` from `e2e/helpers.mjs`; intercept `POST /api/web/assets`.
- `npm run e2e` before and after; `npm -w client run build`; `npm -w server test`.
- Live browser checks need auth: creds are `TEST_ADMIN_*` in
  `.env.example` (local seeded admin) — workflow in `agent.md` →
  "Browser Testing". Never guess credentials.
- Watch for the cross-realm iframe: canvas code must use the element's own
  `document`/`window`/`ResizeObserver`, not the outer window's.
- One undo step per user action — batch derived changes (e.g. a re-stack)
  into the same history entry.
