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
├── IconPicker.jsx           # Curated icon picker used by navigation editing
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
    ├── sectionTemplates.js  # 19 ready-made sections (+ Blank, colour variants), saved-section helpers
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
        ├── SectionHeightHandle.jsx # Corner arrow + bottom edge: drag a section's height
        ├── FluidBlock.jsx   # Block + react-rnd overlay + auto-grow
        └── columnLayout.js  # Column-mode placement math (snap/stack/restack)

client/src/site/             # Shared renderer — the ONLY block markup
├── SiteBlock.jsx            # block.type → rendered component (public + editor)
├── SiteSections.jsx         # Section layout math, overlays, widths, hidden
├── SiteChrome.jsx           # Site header/footer (fluid sections or legacy fallback)
├── ChromeBlocks.jsx         # Chrome block renderers + ChromeDataContext
│                            #   (nav, logo, link-list, footer-text)
├── SiteMenu.jsx             # Desktop/mobile stored-menu renderer (flyout,
│                            #   mega, promo cards, tabs, legacy parity)
├── menuIcons.js             # Curated static lucide icon map for menu items
├── fields.jsx               # Editable field primitives (text/image/link)
├── FormEmbed.jsx            # Embeds a Forms-app form (/form/:id?embed=1)
├── NewBlocks.jsx            # Newer block renderers: Spacer, Accordion, Embed,
│                            #   Audio, SocialLinks, FormBlock
├── Carousel.jsx             # Slideshow block
├── siteTheme.js             # tokens → CSS vars, fonts, palette presets
└── siteRichText.js          # Rich-text render/sanitize helpers

client/src/pages/public/Home.jsx  # Thin public page → site/ components
server/src/controllers/web*.js    # web.js (aggregate) + webPages/Styles/webNavSettings/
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
- **Navigation** — the page tree is the menu. `WebPage.navConfig` stores optional per-page display metadata; `WebSiteStyle.navSettings` stores open-on, panel width and View-all behavior. Saving page metadata updates navigation immediately.

### `fluidConfig` (per-section JSON)

```js
{
  gridColumns: 24, rowHeight: 80, gap: { horizontal: 8, vertical: 8 },
  columns: 3,                // column layout: 1|2|3|4|6 — absent = freeform
  contentWidth: 'medium',    // narrow|medium|wide inner max-width
  backgroundImage: '<url>', backgroundOverlay: 'none|light|medium|dark',
  backgroundVideo: '<url>',  // looping muted bg video
  height: 'custom',          // s|m|l|screen|custom — absent = automatic
  heightPx: 640,             // custom height (never smaller than the content)
  heightMobile: 480,         // phones' own height, absent = automatic
  fillScreen: false, minHeight: 320, // older sections; read as a custom height
  verticalAlignment: 'top',  // top|center|bottom, when there is spare height
  hidden: false,             // eye icon — skips render on the public site
}
```

### Block placement

`content._fluid` / `._fluidMobile` = `{ colStart, colEnd, rowStart, rowEnd,
zIndex }` on the grid (`fluidConfig.gridColumns`, default 24 desktop / 6 mobile).

Read heights through `sectionHeight` / `sectionHeightPatch` in
`SiteSections.jsx`, never from the keys directly.

### Section vs. block

A section is a band of the page (background, width, height, layout); a block is
one piece of content inside it. A ready-made section is an ordinary section that
arrives with several simple blocks (heading, text, button, image), so each part
can be moved or deleted. A single block does the whole job only where it does
something simple blocks can't (slideshow, parallax, cards, table, accordion,
map, video, events list). Changing a template never changes existing pages.
Rows are a fixed 80px from 1200px up (the same as the editor canvas); from 768
to 1199px the last row of each block may grow with its content (`growingRows` in
`SiteSections.jsx`), pushing what follows down. Check new templates at
1440, 1024, 768 and 375 (`ready-made sections` in
`e2e/web-editor-default-layout.spec.mjs` does).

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
  Stacked blocks keep their desktop height as a minimum, except parallax heroes
  and slideshows (`setsOwnHeight`), which take their own height — unless the
  slideshow is set to fill its block. On phones a hero's share of the window is
  a minimum too: it grows when its text needs more room.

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

### Page-tree navigation

There is no separate Menu screen. The Pages tree is the public navigation: visible published pages become top-level items, children become flyout/mega/tabs rows, and grandchildren are the deepest supported level. Saving page metadata updates navigation immediately; hidden or unpublished rows prune their whole subtree. Dragging only reorders within a list; an item moves to another parent through **Shown under** in its settings (`pages/web/navParents.js`), which appends it to the end of that list.

`WebPage.navConfig` stores sanitized optional display metadata (`shared/webNav.js`): top-level display type, icons/badges, child descriptions, and top-level promo content. Heading rows use `__heading_<random>` slugs with no href or seeded hero block. `WebSiteStyle.navSettings` is managed through `GET/PUT /web/nav-settings` and controls `openOn`, `panelWidth`, and `showViewAll`. `buildNav()` is the single server-side mapping used by page contexts; rendering lives in `site/SiteMenu.jsx` and `site/menuIcons.js`, with mobile as an accordion. Panels and the phone drawer scroll by themselves when taller than the window. Only the four Header → Dropdown colors are stored: headings, cards, tabs and hover states derive from them in `site/dropdownColors.js` (`--hf-dd-heading`, `--hf-dd-tint`), so don't hard-code theme colors inside a panel.

`client/src/site/menuShape.js` holds the menu's layout rules, shared by the desktop panels and the phone drawer: the current page (whole path parts), whether there is a panel to open, columns per row, and mega/tabs menus whose sub-items have no links (shown as one short list). `NavBlock` measures the bar: menu items move closer together, then give way to the menu button. A link item's address must pass `isSafeMenuHref` (checked in the Pages dialog through `menuLinks.js` and again in `webPages.js`).

Safeguards for the live site: the `home` page can go offline but never be deleted or given another slug (it holds the shared header/footer), enforced in `webPages.js`. New pages start as drafts; links and headings have no draft state. A published page without a `publishedSnapshot` gets one from its current content the moment it is first edited (`keepLiveContent()` in `webPageContent.js`; call it from anything that rewrites page content), so drafts never show publicly. When a slug changes, the old one is kept as `{ oldSlug: pageId }` under `forwards` in `WebSiteStyle.navSettings` (`webForwards.js`); the public page API then answers 404 with `movedTo`, and `Home.jsx` goes there. Questions and warnings on the Pages screen come from `pages/web/pageQuestions.js`.

Pages screen rows: **Edit** always opens the editor, settings are always "Page/Link/Heading settings", **View** is for published pages and drafts get **Preview** (`/hub-admin/web/editor/<slug>?preview=1` opens the editor in Preview). `whyNotInMenu()` (`pageQuestions.js`) explains the "Not in menu" label; "Unpublished edits" comes from `GET /api/web/pages?changes=1`, which only this screen asks for because it reads every live page. `load()` never replaces the list with a spinner after the first time, so you keep your place. A page can't take an address in `APP_ADDRESSES` (`webPages.js`): add new top-level screens and `PUT /api/web/<name>` settings there (a server test checks). `WebPage.isReserved` is no longer used by the UI.

Menu preview: **Preview** in the item window shows the unsaved item in the site's own header (`MenuPreview.jsx`). `menuWithItem()` puts it in the menu with the server's rules (`sanitizeNavConfig`, `buildNav` from `shared/webNav.js`), so a new menu setting only has to go through `asItem()` in `Pages.jsx`. It saves nothing. "Mega menu settings" (`MenuSettings.jsx`) works the same way: changes stay in the panel until Save, Preview shows them (`menuWithSettings()`), and leaving the page asks first. Both functions are in `unsavedMenu.js`. Dragging, publishing and deleting still take effect at once.

Pages screen list: one recursive `NavList` (each level is its own drag list, with the parent's id as `droppableId` and `type`: without the type, a mouse drop lands in a neighbour's list and isn't saved) of `NavRow`s. Search, the status filter and folding live in `pages/web/pageList.js`; dragging is off while the list is narrowed down, and folded items are kept in `localStorage` (`webPages.folded`). Every button in a row has a `data-control` name, which ↑/↓ use to reach the same button in the next row: give new ones a name too. After a change that can remove the focused row, call `keepPlace(rowsFrom(id))`. Small text on a `*-light` background uses the `*-strong` colors (see THEME.md). In a window, mark the first field with `data-autofocus` for `useFocusTrap` (`components/Dialog.jsx`), not `autoFocus`.

Text colours: in the admin `text-primary`, `text-success` and the like are darker (lighter in dark mode) than the matching `bg-*`, so small text reads; `.site-editor-chrome` inside the canvas gets them too. The site itself (`.public-site`, `.visitor-page`) keeps its own. Block and section names in panels use `--editor-block-text` / `--editor-section-text`; text on the dark editor bar sits in `.on-editor-chrome`. See THEME.md, “Readable text”.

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
| `GET /admin/:slug` | Editor fetch: draft + `siteStyle` + `nav`/`navSettings` |
| `GET/PUT /nav-settings` | Site navigation behavior settings |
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
