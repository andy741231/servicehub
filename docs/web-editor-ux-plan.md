# Web Editor — UX Review 3 & Plan

_Reviewed 2026-11-27 on `/hub-admin/web/editor/home`, plus `test1` (a busier page), at 1440 / 1280 / 1024 px: code read + headless-browser probe. Every write the editor made during the probe was intercepted in the browser — nothing was saved, published or uploaded. Screenshots: [`ui-test-evidence/editor-ux-3/`](ui-test-evidence/editor-ux-3/) (linked below by number)._

_Revised the same day after a side-by-side with the Squarespace (Fluid Engine) editor on a live church site, browsed read-only (Save stayed disabled throughout; nothing was changed). Its screenshots are the `sqs-*` files in the same folder; the comparison is §3 and it changed Phases 1, 2, 4 and 5 and added Decision D7._

Builds on [`web-editor-plan.md`](web-editor-plan.md) (B / U / V / R items). New IDs: **H** hierarchy (section vs block) · **M** mode (edit vs preview) · **I** icons · **W** width · **X** other.

Paths: editor files are in `client/src/pages/web/editor/` (canvas chrome in its `fluid/` folder); site renderer files are in `client/src/site/`.

## 1. Summary

The engine underneath is solid — one renderer, autosave, undo, the column model, cut/paste. What makes the editor feel unintuitive is the chrome on top of it:

1. **Sections and blocks wear the same clothes.** Same teal outline, same white pill toolbars with the same icons, same corner positions — and a section is *named after its first block*, so a "Parallax hero ▾" section chip sits on top of a "Parallax hero" block label. (H1–H8)
2. **Edit mode looks exactly like the live site** until you hover, and Preview is a separate screen whose only way back scrolls under the site's header. (M1–M5)
3. **The icons are stock glyphs in pastel tiles** — ✨ Sparkles for both heroes, a waving hand for "Introduction", and the same glyph meaning two different things in four places. (I1–I6)
4. **There is no "standard" width.** Sections offer Narrow / Medium / Wide, blocks cap themselves at six different widths, and a new block arrives one column wide — a new Parallax hero becomes a 1/3-width portrait card. (W1–W4)
5. Plus 13 other issues: menus clipped at the canvas edge, a false "text is nearly invisible" warning on the hero, the Add Block panel squeezing the page into its tablet layout, no "unpublished changes" state, and more. (X1–X13)

| Phase | What | Size | Depends on |
|---|---|---|---|
| 0 | Fix what's broken | 1–2 days | — |
| 1 | Sections and blocks you can't confuse | ~1 week | 0 |
| 2 | Edit and Preview you can tell apart | 3–4 days | 1 (shares the gutter/desk layout) |
| 3 | Section width: Full / Standard / Custom + add-block defaults | ~1 week | — (can run in parallel with 1) |
| 4 | Icons and visual language | 3–4 days | 1 (toolbar shapes settled) |
| 5 | Panels, page settings, publish state, section picker | 3–4 days | 1, 2 |

## 2. Findings

### H — Sections and blocks get mixed up

| ID | Finding | Evidence · code |
|---|---|---|
| H1 | **Identical chrome for both levels.** Selected section and selected block: the same 2px `--admin-primary` teal outline. Hover: the same 1px teal at 45 %. Both toolbars are white rounded pills with the same shadow and the same icons (sliders = settings, copy = duplicate, trash = delete). | [04](ui-test-evidence/editor-ux-3/04-block-selected.jpg), [05](ui-test-evidence/editor-ux-3/05-section-selected.jpg) · `FluidSection.jsx:437–440, 498–561` · `FluidBlock.jsx:333–339, 345–386` |
| H2 | **A section is named after its first block** (`blockTypeLabel(blocks[0].type)`). On `test1`, a section holding 10 blocks (5 of them heroes) is the "Image section" because an Image happens to come first. Layers calls the same section "Section 2 · 10 blocks". That's three names for one thing. | [07](ui-test-evidence/editor-ux-3/07-section-named-after-first-block.jpg), [15](ui-test-evidence/editor-ux-3/15-layers-naming.jpg) · `FluidSection.jsx:341` · `EditorInspector.jsx:591–593` · `LayersPanel.jsx:100` |
| H3 | **Chrome positions collide.** Section toolbars sit in the section's top-left and top-right corners. A first-row block in the first section puts its toolbar in the top-right corner and its drag handle in the top-left (`chromeInside`) — the same spots. Hovering a block inside a selected section fades the section toolbars to 30 % (still clickable) and drops the block's name chip on top of the section's chip. | [06](ui-test-evidence/editor-ux-3/06-section-and-block-labels-collide.jpg) · `FluidSection.jsx:333–338, 493, 536` · `FluidBlock.jsx:205, 348, 520` |
| H4 | **Hover leaks across levels.** Pointing at any block counts as hovering its section, so the section's "Add Section" pills appear while you point at a block. | [08](ui-test-evidence/editor-ux-3/08-block-hover-shows-section-pill.jpg) · `WebEditor.jsx:1013–1017` |
| H5 | **Selecting a section is hard.** Block drag overlays cover almost the whole section: hit-testing down the right edge of `test1`'s section 2 found the section at 1 point of 8 and block overlays at the other 7. The inspector's hint "click a section's background" rarely works. The routes that do work (Esc from a block, ⋯ → Select section, Enter on a keyboard-focused section) are all hidden. | probe · `EditorInspector.jsx:582` |
| H6 | **Vocabulary crosses levels.** Parallax hero's own height control is labelled "Section height". "Columns" is both a section setting and a Feature cards setting. "Layout" is both a block tab and a section group. | [04](ui-test-evidence/editor-ux-3/04-block-selected.jpg) · `BlockSettingsPanel.jsx:122` |
| H7 | **Add Block and Add Section look the same** (teal "+ Add …" pills, same icon). Many "sections" in the picker are a single block (Quote, Video, Contact, Location, Proof points), so the two buttons often produce the same thing. | `FluidSection.jsx:519–526` · `SectionGap.jsx:33–42` · `sectionTemplates.js` |
| H8 | **No visible hierarchy in the inspector.** A block shows "Image block" with Content / Design / Layout tabs. A section shows "Section \| Page" tabs and "Section 2 · Image". There's no breadcrumb and no way up from a block to its section in the panel. | `EditorInspector.jsx:588–622` |

### M — Edit and Preview aren't distinct

| ID | Finding | Evidence · code |
|---|---|---|
| M1 | **At rest, edit mode is the live page.** No section boundaries, labels or frame, and the canvas runs edge to edge. All structure is hover-only, so a glance at the page shows nothing that says "you're editing". | [01](ui-test-evidence/editor-ux-3/01-edit-view-at-rest.jpg) vs [02](ui-test-evidence/editor-ux-3/02-preview-top.jpg) |
| M2 | **Preview's way back disappears.** Preview is a separate full-screen render whose white "Back to editor" bar scrolls under the site's sticky header: after a 900px scroll, the button's centre hit-tests to `div.hf-nav`. Esc doesn't leave Preview, so the only other exit is Ctrl+P. You can't switch devices in Preview. | [03](ui-test-evidence/editor-ux-3/03-preview-back-button-covered.jpg) · `WebEditor.jsx:1159–1241` |
| M3 | **Preview and canvas show different headers** on non-home pages (V4, still open). `test1`'s canvas shows the shared "Harbor Church" header; its preview shows the page's own "Site name" header. | [03](ui-test-evidence/editor-ux-3/03-preview-back-button-covered.jpg) |
| M4 | **Tablet is preview-only, silently.** No inspector, no chrome, and clicks do nothing. The only explanation is the button's tooltip. | [14](ui-test-evidence/editor-ux-3/14-tablet-preview-unlabeled.jpg) |
| M5 | **Editor-only placeholders are styled as site content.** An empty optional button renders as a real gold button with faint italic "Button (optional)", and every button carries a white link-chain bubble. Edit mode reads as a broken page, not as an editor. | [01](ui-test-evidence/editor-ux-3/01-edit-view-at-rest.jpg), [08](ui-test-evidence/editor-ux-3/08-block-hover-shows-section-pill.jpg) · `site/fields.jsx` · `siteEditBridge.jsx:122–230` |

### I — Icons feel AI-generated

| ID | Finding | Evidence · code |
|---|---|---|
| I1 | ✨ `Sparkles` for **both** Hero and Parallax hero — today's universal "AI" glyph — and again on a gradient "Pro Tips" box in the shortcuts dialog. | `editorUtils.js:37–38` · `EditorDialogs.jsx:67–70` |
| I2 | Glyphs that don't describe the block: Introduction = waving hand, Button = mouse pointer, Features = star, Trust bar = award ribbon, Basics = shapes, Social = globe. | `editorUtils.js:28–58` |
| I3 | Duplicates (U19 came back with the new blocks): Images (Media category + Gallery), LayoutGrid (Lists & features + Feature cards), Code (Embed category + Code block), Sparkles (Hero + Parallax hero). | [09](ui-test-evidence/editor-ux-3/09-add-block-panel-squeezes-canvas.jpg) |
| I4 | Every glyph sits in the same pastel rounded-square tile, the rail repeats a glyph beside every category, and panel headers carry decorative glyphs (Inspector, section header, shortcuts dialog). That uniform "icon in a pastel tile" pattern is what reads as generated. | `BlockPicker.jsx:32–34, 131` · `EditorInspector.jsx:609, 680` |
| I5 | **One glyph, two meanings.** Eye = Preview (top bar) **and** Hide section. Layers = Layers panel **and** Arrange. Sliders = section settings **and** block settings. The ⚙ gear holds no settings (history, template, shortcuts, live page). | `EditorToolbar.jsx:55, 120, 157` · `FluidSection.jsx:506, 546` · `FluidBlock.jsx:358, 364` |
| I6 | Icon-only toolbars, and the pencil ("Edit text") shows on blocks with no text (Image, Spacer, Divider, Code, Map, Form). | `FluidBlock.jsx:354` |

### W — Section width and new-block defaults

| ID | Finding | Evidence · code |
|---|---|---|
| W1 | Width options are Narrow 760 / Medium 1100 / Wide (= unset = full). In the local database, 17 sections are unset, 3 are Medium and none are Narrow. | `EditorInspector.jsx:485–490` · `SiteSections.jsx:29–33` |
| W2 | **No single standard width.** The header container is 1280px and the footer's is 1152px. Blocks cap themselves at 672 (Form), 768 (Text, Accordion, Audio), 896 (Introduction, Contact, Video), 1024 (Hero), 1152 (Features, Highlights, Gallery, Testimonials, Events, Quote, Map, Trust bar) or 1280 (legacy Grid). Sections look contained only because blocks centre themselves, and side-by-side blocks don't line up with the header. | `SiteBlock.jsx:101–508` · `NewBlocks.jsx:34, 100, 159` · `ChromeBlocks.jsx:76` · `SiteChrome.jsx:102` |
| W3 | **New blocks arrive one column wide** (1/3 of a default 3-column section). A new Text block is a narrow strip, and a new Parallax hero is a 1/3-width portrait card. | [10](ui-test-evidence/editor-ux-3/10-new-text-block-one-column.jpg), [11](ui-test-evidence/editor-ux-3/11-new-parallax-hero-one-column.jpg) · `WebEditor.jsx:784–794` |
| W4 | **Full-bleed blocks don't get a full-bleed section.** Home's Parallax hero sits in a section with 48px top and bottom padding (cream bands above and below it), and its grid rows run ~90px past the image. | [04](ui-test-evidence/editor-ux-3/04-block-selected.jpg), [05](ui-test-evidence/editor-ux-3/05-section-selected.jpg) |

### X — Other interface issues

| ID | Finding | Evidence · code |
|---|---|---|
| X1 | The block ⋯ menu (and Arrange) is clipped at the canvas's right edge: menus always open rightwards, inside an iframe that clips overflow. | [12](ui-test-evidence/editor-ux-3/12-block-menu-clipped.jpg) · `FluidBlock.jsx:571` |
| X2 | **Contrast false positive.** The Parallax hero (white text on a photo) gets "1.0:1 — the text is nearly invisible". The check walks *up* from the block root and only stands down for CSS background images, but Parallax hero and Slideshow paint their photos as child elements. | [13](ui-test-evidence/editor-ux-3/13-contrast-false-positive.jpg) · `EditorInspector.jsx:163–194` |
| X3 | The Parallax hero Content tab has ~25 controls in one scroll. Scrim colour-stop hex fields are truncated ("#eadf"), the "Opacity % / Position %" labels wrap, and one position field shows a stray glyph. | [04](ui-test-evidence/editor-ux-3/04-block-selected.jpg) · `BlockSettingsPanel.jsx:120–143` |
| X4 | At 1440px, Add Block (380px) + the inspector (320px) squeeze the canvas to 740px. That's below the 0.8 scale floor, so the page re-lays out at tablet width (hamburger header) while you're choosing blocks. | [09](ui-test-evidence/editor-ux-3/09-add-block-panel-squeezes-canvas.jpg) · `CanvasFrame.jsx:28, 46–51` |
| X5 | The Add Block panel names its target only in text ("Click to add to section 1"); the target section isn't highlighted on the canvas. | `BlockPicker.jsx:97–102` |
| X6 | Once the inspector is closed, the top bar has no toggle to reopen it; only the block and section settings buttons bring it back. | `WebEditor.jsx:143, 1529` |
| X7 | Page settings (title, address) are only reachable by selecting a *section* and switching to its Page tab. | `EditorInspector.jsx:614–619` |
| X8 | **No "unpublished changes" state.** The bar still says "Page · Published" after edits: the server returns only `hasPublishedSnapshot` (its comment promises more), and the Publish button always looks the same. | `EditorToolbar.jsx:135` · `server/src/controllers/web.js:527–528` |
| X9 | In Layers, the close button is a ">" chevron (it reads as "expand"). There's no rename and no drag to reorder sections, and row actions only appear on hover. | [15](ui-test-evidence/editor-ux-3/15-layers-naming.jpg) · `LayersPanel.jsx:66–72` |
| X10 | Keyboard focus on a block looks the same as hover (1px teal at 45 %). V6 is still open (`focus:outline-none`). | `FluidBlock.jsx:430` |
| X11 | The section picker predates the new blocks: it has no Parallax hero, Slideshow, Gallery, Image + text, FAQ, Feature cards or Table. Its thumbnails leave their lower half empty. | [16](ui-test-evidence/editor-ux-3/16-section-picker.jpg) · `sectionTemplates.js` |
| X12 | The page-end "Add Section" button (a grey box with "or press +") looks unlike the pills between sections. | `WebEditor.jsx:1505–1518` |
| X13 | The section chip ("Hero ▾") looks like a section-type picker but holds Paste / Save / Move up / Move down. | `FluidSection.jsx:508–516` |

## 3. Compared with Squarespace

Same kind of page (a church home page with a photo hero and text) in both editors. Squarespace screenshots: `sqs-01` … `sqs-09` in [`ui-test-evidence/editor-ux-3/`](ui-test-evidence/editor-ux-3/).

| Area | Squarespace | Ours today | What we take |
|---|---|---|---|
| **Getting into editing** | The page opens as a framed, read-only card in the dashboard with one black **Edit** button ([sqs-01](ui-test-evidence/editor-ux-3/sqs-01-view-mode.jpg)). Editing is a deliberate step; the bar then reads Save · Exit · undo/redo. | The page opens straight into editing; nothing marks the switch. | The explicit step is part of why their edit mode feels distinct — at rest their edit canvas is as clean as ours. Our desk + rail (Phase 2) gives the same "you're editing now" signal without adding a step. |
| **Section hover** | Full-width blue outline; solid blue **ADD SECTION** tabs centred on the top and bottom edges; top-left `Layers` + **ADD BLOCK** (labelled); top-right a white card of **text-labelled** actions — EDIT SECTION, VIEW LAYOUTS, an icon row (duplicate · save · up · down), REMOVE; a section-height handle bottom-right ([sqs-02](ui-test-evidence/editor-ux-3/sqs-02-section-hover.jpg)). | Icon-only pills in the same style as the block toolbar (H1). | **Section actions carry words.** Sections are the big, labelled, page-level controls; blocks get the small ones. |
| **Block hover** | Thin outline + a tiny **solid** blue uppercase tag with the type ("TEXT", "ACCORDION") above the block. The section's chrome stays visible too ([sqs-03](ui-test-evidence/editor-ux-3/sqs-03-block-hover.jpg)). | White chip with teal text — the same chip style as the section's (H1). | Block tag = small solid chip, unmistakably different from section controls. Note: Squarespace also shows both levels on hover; it separates them by **form, size and words, not colour** (both are the same blue). |
| **Block selected** | The section's chrome disappears except one small Layers button; the block gets a compact icon toolbar and 8 handles ([sqs-04](ui-test-evidence/editor-ux-3/sqs-04-block-selected.jpg)). | Same idea (section chrome hides), but our block toolbar looks like the section's. | Keep; make the two toolbars look different (Phase 1). |
| **Section names** | Sections have **no name on the canvas** — never a block type. An optional **anchor name** lives in section settings. | Sections are named after their first block (H2). | Confirms H2: stop naming sections by block type. Our "Section 2 · Welcome" names are still worth it (rail, Layers, breadcrumb need a label), and an anchor name falls out of the same field. |
| **Section settings** | "EDIT SECTION" opens a **floating panel beside the section** — Design (grid rows, gap, fill screen, height S/M/L, vertical alignment, divider shape, anchor) · Background · Colors ([sqs-05](ui-test-evidence/editor-ux-3/sqs-05-section-settings.jpg)). The page keeps its full width. | A docked 320px inspector that is always open, so the desktop canvas is scaled to 80 % (X4, zoom). | Settings on demand — see Decision **D7**. |
| **Add Block** | A **popover anchored to the section's Add Block button**, over the page (it doesn't push or shrink it). Search on top, category **headings** in one scroll (Essentials, Sell, …), a two-column list where the **text label leads** and a tiny monochrome glyph sits beside it ([sqs-06](ui-test-evidence/editor-ux-3/sqs-06-add-block.jpg)). | A docked 380px panel with a category rail and pastel icon tiles; it squeezes the page into its tablet layout (X4, I4). | Anchored popover (Phase 5.1) and a label-first list with small, consistent glyphs (Phase 4) — not big icon tiles. |
| **Width** | No per-section width in section settings. Width is **site-wide**: Site Styles → Spacing → **Page Width (Max)** and **Site Margin** sliders ([sqs-09](ui-test-evidence/editor-ux-3/sqs-09-spacing.jpg)). Their hero photo is a *section background*, edge to edge. | Narrow / Medium / Wide per section; no site standard (W1, W2). | Our "Standard width" token in Styles is the same idea — add **Site margin** next to it. Full / Standard / Custom per section goes further than Squarespace, as you asked. A full-bleed hero belonging to its own full section matches how they model heroes (supports D3). |
| **Site Styles** | Cards showing **rendered samples** — a type specimen, a colour strip, a real button, a real form field ([sqs-08](ui-test-evidence/editor-ux-3/sqs-08-site-styles.jpg)). | — | "Pictures over glyphs": show the thing itself wherever we can. |
| **Preview** | The **same top bar and canvas, same scroll position**; the subtitle switches from "Page · Published" to **"Previewing"**, undo/redo disappear, and a clear **✕ Close** sits top-right ([sqs-07](ui-test-evidence/editor-ux-3/sqs-07-preview.jpg)). | A separate full-screen view whose back button scrolls away (M2). | Exactly Phase 2.3. |
| **Devices** | Desktop and Mobile only. | Desktop, Tablet (silently preview-only), Mobile. | Supports D4: Tablet only in Preview, or drop it. |
| **Saving** | Explicit Save, greyed out until something changes. | Autosave with a "Saved · time" status. | Keep autosave — the status line already gives the same feedback. |

Where we go further on purpose: the section **rail** (Squarespace's corner menu covers block content — we removed ours for exactly that in U4), section names, the breadcrumb, and per-section Full / Standard / Custom width.

## 4. Design direction

1. **Two levels, two looks, two places.** Sections are indigo and square-cornered, and their controls live on the page edge (a rail in a gutter left of the canvas) with **text labels**. Blocks are teal, with a small solid type tag and a compact floating toolbar on the block. The two never share a colour, a shape or a screen position. (Squarespace manages with one colour by making section controls big and worded and block tags tiny; we do that *and* split the colours, because our sections and blocks also overlap in position.)
2. **One name per thing.** A section is "Section 2" or the name you gave it ("Welcome", "Service times"). The same string appears in the rail, inspector, Layers, toasts and screen-reader labels, and it's never a block type.
3. **Hover previews only its own level.** Pointing at a block shows that block's outline and name, nothing else. Section chrome responds to the rail and the section's padding; Add Section responds to the gap between sections.
4. **The hierarchy is always on screen.** The inspector breadcrumb reads Page › Section 2 · Welcome › Text. With nothing selected, the inspector shows the Page.
5. **Edit looks like editing; Preview looks like the site.** In Edit, the page sits on a desk with the section rail and section boundaries visible at rest. In Preview, the same canvas runs with the chrome off, under the same top bar in a "Preview" state.
6. **Words first, pictures second, glyphs last.** Block choices lead with their name, beside a small, consistent schematic glyph; settings show rendered samples (Squarespace's Site Styles cards). Actions have text labels; icons appear only where they're universal.
7. **Settings come to you.** Panels open next to what you're editing when you ask for them, and the page keeps its real width the rest of the time (Decision D7).

## 5. Plan

### Phase 0 — Fix what's broken (1–2 days)

- [x] **P0.1 Preview exit (M2).** Keep the bar above the site's sticky header: make it `fixed` with a higher z-index and offset the page by its height. Make Esc leave Preview. Phase 2 replaces this view, but ship the fix now. — `WebEditor.jsx` live view
- [x] **P0.2 Edge-aware menus (X1).** Block ⋯, Arrange and the section menu measure the room left in the canvas document and open leftwards or upwards when needed. — `FluidBlock.jsx` `ToolbarMenu`, `FluidSection.jsx` `SectionMenu`
- [x] **P0.3 Contrast check (X2).** Stay quiet for blocks that paint their own photos: `parallax-hero`, `carousel`, `image`, Feature cards in overlay/hover mode, and Hero with a background image. Use a catalog flag rather than guessing from the DOM. — `EditorInspector.jsx`
- [x] **P0.4 Parallax hero settings (X3, H6).** Split the tab into collapsible groups: Motion · Background layer · Middle layer · Foreground layer · Phone · Scrim · Buttons. Make colour-stop rows wide enough for a full hex code, move "%" into an input suffix, and rename "Section height" to "Height". — `BlockSettingsPanel.jsx`
- [x] **P0.5 "Edit text" only where there's text (I6).** Show the pencil only when the block has an inline text field. — `FluidBlock.jsx`
- [x] **P0.6 Inspector toggle (X6)** in the top bar beside Layers. Remember open/closed per browser in `localStorage`, wrapped in try/catch. — `EditorToolbar.jsx`, `WebEditor.jsx`
- [x] **P0.7 Layers close button = ✕ (X9).** — `LayersPanel.jsx`
- [x] **P0.8 Focus ring (X10 / V6).** A 2px `:focus-visible` ring, offset from the block and distinct from hover. — `FluidBlock.jsx`
- [x] **P0.9 Stop-gap icon fixes (I1, I3).** Give Hero, Parallax hero, Gallery, Feature cards and Code distinct glyphs, and drop the Sparkles and gradient from the shortcuts dialog. (Phase 4 replaces the picker glyphs entirely.) — `editorUtils.js`, `EditorDialogs.jsx`

**Done when:** every item has an e2e or unit check (in the style of `ui-findings.spec.mjs`); Preview's back control still hit-tests correctly after scrolling; no menu overflows the canvas at 1024–1440px.

> **Status 2026-11-27: done.** Notes on how it landed:
> - P0.1: the preview bar stays sticky (z above the site header) and the site's sticky header sticks *below* it (`index.css` `.editor-preview`); a "Previewing · Esc to go back" hint sits next to the button.
> - P0.3: `paintsOwnPhoto(block)` in `editorUtils.js` (a function, since Hero and Feature cards depend on their content).
> - P0.4: fields can declare `group`; `BlockContentSettings` renders ungrouped fields, then one collapsible group per name. Parallax hero is the first user.
> - P0.5: the pencil shows when the rendered block has a `[contenteditable]` field — no per-type list to maintain.
> - P0.8 also found and fixed: hidden section toolbars (opacity 0) were still in the Tab order — six invisible buttons, "Remove section" among them, before each section's first block. They now use `visibility: hidden` too.
> - P0.9: Hero → Heading1, Parallax hero → Layers3, Introduction → Megaphone, Gallery → GalleryThumbnails, Feature cards → PanelsTopLeft, Code → CodeXml; a unit test keeps page-picker glyphs unique.
> - Checks: `e2e/editor-ux-3.spec.mjs` (P0.1, P0.2/5/6, P0.8), `editorUtils.test.js`.

### Phase 1 — Sections and blocks you can't confuse (~1 week)

- [x] **1.1 Level tokens.** Add `--editor-section` (indigo-600 `#4F46E5`, the same hue family as the G grid overlay) with `--editor-section-soft`, and `--editor-block` (teal-600, today's selection colour) with `--editor-block-soft`. Keep them fixed in both admin themes (the canvas is always light). Replace `--admin-primary` in canvas chrome with these tokens, and document them in THEME.md. — `index.css`
- [x] **1.2 Section rail.** A new `fluid/SectionRail.jsx`, rendered by WebEditor beside CanvasFrame in the same scroll container: a 44px gutter with one bar per section, positioned from the `[data-section-index]` rects × `data-canvas-scale` (ResizeObserver on the canvas root). Its states:
  - **Rest:** a thin neutral line and the section number.
  - **Hover:** indigo, with a name tag.
  - **Selected:** an indigo bar with the **section toolbar** attached to its top: `Section 2 · Welcome ▾ · Background & layout · + Block · ↑ ↓ · Duplicate · Delete`. The ▾ menu holds Rename, Hide on site, Save section and Paste block here.

  The rail also lists "Header (shared)" and "Footer (shared)", which link to Header & Footer. On Mobile it sits left of the phone frame. Keyboard: rail items are buttons, ↑ / ↓ move between them, and Enter selects. The Header & Footer editor (`bare` sections) keeps its current chrome.
- [x] **1.3 Remove in-canvas section chrome:** the corner toolbars, the section hover chip and the 30 % fade logic (`FluidSection.jsx:314–338, 470–563`). The selected section keeps a 2px indigo outline on the canvas so you can see its extent.
- [x] **1.4 Section names.** Store the name in `fluidConfig.name` (no schema change).
  - Set it from the template on insert (e.g. "Welcome"), fall back to "Section N", and name duplicates "… (copy)".
  - Use one helper, `sectionLabel(section, index)`, for the rail, inspector, Layers, toasts and aria-labels, and delete `sectionTypeLabel`.
  - Rename from the rail menu, the inspector header, or by double-clicking in Layers.
- [x] **1.5 Hover isolation (H4).** A section's hover state comes from the rail, its padding and its empty grid — not from its blocks. Add Section shows when the pointer is within ±12px of a boundary, over the rail's "+" between bars, or when a neighbouring section is selected. — `WebEditor.jsx` `gapActive`, `FluidSection.jsx` hover handlers
- [x] **1.6 Inspector breadcrumb (H8).** Show `Page › Section 2 · Welcome › Text` at the top of the inspector; each crumb selects its level. With nothing selected, the inspector shows Page settings; the section's Page tab goes away, which also fixes X7.
- [x] **1.7 Block toolbar and tag.** One pill: `⠿ | Text ▾ | ↖ Section | Settings | Duplicate | Delete`. The drag grip joins the pill, and ▾ holds Cut / Copy / Paste, Copy / Paste style and Arrange. "↖ Section" replaces the "Select section" item buried in ⋯. The hover tag becomes a small **solid** teal chip with the uppercase type ("TEXT"), as in Squarespace — never the white chip the section used.
- [x] **1.8 Two verbs, two looks (H7, X5, X12).**
  - **Add Section:** an indigo full-width hairline with a centred "+ Section" tab, used both between sections and at the page end.
  - **Add Block:** a teal "+ Block" inside sections.
  - While the block picker is open, it says "Add a block to Section 2 · Welcome" and outlines that section on the canvas.
- [x] **1.9 Vocabulary (H6).** Block fields never say "section". Rename the section "Layout" group to "Grid" and the block "Layout" tab to "Position".

**Done when:**
- An e2e script completes five tasks with no Esc, no ⋯ menu and no hover hunting: select the section that holds block X, change its background, add a block to it, add a section below it, and rename it.
- No section label equals a block type unless the user typed it.
- While a block is hovered, no `[data-section-gap]` and no section toolbar is visible (e2e).
- The rail and block toolbars never overlap at 1024 / 1280 / 1440px, including first-row blocks in section 1 (e2e bounding boxes).

> **Status 2026-11-27: done** (D5 = recommended indigo / teal; D7 = docked inspector). How it landed:
> - **Rail** (`fluid/SectionRail.jsx`): an overlay in the editor window, measured from the canvas (ResizeObserver + editor scroll), so it needs no changes inside the iframe. The selected section's toolbar — `Section 2 · Name ▾ · Background & layout · + Block · ↑ ↓ · Duplicate · Delete` — sits at the section's top-left, starting in the rail, and stays pinned under the top bar while you scroll the section. Hide, rename, save and paste are in the ▾ menu. It fades and lets drops through while a block is dragged in from Add Block (otherwise a drop on the section's top-left landed on the toolbar).
> - Rail hover and canvas hover are tracked separately (moving from a section onto its own rail bar fired "rail on" then a late "canvas off" that cleared it).
> - Names: `sectionLabel()` in `editorUtils.js` ("Section 2" / "Section 2 · Welcome"); templates name their section, duplicates get "(copy)", **Rename** in the ▾ menu and the inspector. Labels always start "Section N".
> - Header & Footer bars (`bare`) keep their in-canvas Add Block pill and any-pointer hover.
> - Breadcrumb replaces the inspector headers and the Section | Page tabs; nothing selected = Page settings. Block tab "Layout" → "Position", section group "Layout" → "Grid".
> - Block toolbar: `Text ▾ · Section · ✎ · Settings | Duplicate · Delete`; Arrange is in the ▾ menu with clipboard and style.
> - Not done here: the rail has no "+" between bars (the canvas "+ Section" tabs cover it). ~~First-row toolbar overlap checked at 1440 only~~ — now checked at 1024 / 1280 / 1440 (2026-11-28, below).
> - e2e: the hover/selection test was rewritten for the new model; ~20 locators moved to `sectionTools(page)` (helpers); `inspectorTitle` reads the breadcrumb. Full suite: 74/74 pass with four pre-existing failures excluded (U39, P3 — Header & Footer screen redesign; P2 — colour-picker tooltip wording; U42 — marked "expected to fail" but the migration is now applied locally).

### Phase 2 — Edit and Preview you can tell apart (3–4 days)

- [x] **2.1 The desk (M1).** In Edit, the page sits on a neutral desk (`--editor-desk`), with the rail gutter on the left and a 1px border plus a soft shadow around the page. Section boundaries are visible at rest through the rail.
- [x] **2.2 Edit | Preview toggle.** A segmented control left of the device switcher replaces the Preview text button. Esc and Ctrl+P switch back to Edit.
- [x] **2.3 Preview inside the editor frame (M2, M3)** — the Squarespace model ([sqs-07](ui-test-evidence/editor-ux-3/sqs-07-preview.jpg)). Render Preview in the same CanvasFrame at the same scroll position, read-only, with every editor layer off (rail, desk, panels, placeholders). Links stay inert (U36). The dark top bar stays where it was: the page subtitle changes to **"Previewing"**, undo/redo hide, and a labelled **✕ Close preview** button appears on the right.
  - Delete the separate full-screen live view (`WebEditor.jsx:1159–1241`); the hidden back button and the header mismatch (V4) go with it.
- [x] **2.4 Devices by mode (M4).** Edit offers Desktop and Mobile — all Squarespace offers at all. Preview offers Desktop, Tablet and Mobile. Choosing Tablet while editing switches to Preview with a one-line note. (Decision D4.)
- [x] **2.5 Placeholders look like editor chrome (M5).** Empty optional fields render as dashed teal chips ("+ Button", "+ Subtitle"), never as site-styled content. Link bubbles show only on hover or focus of their button. Public output is unchanged. — `site/fields.jsx`, `siteEditBridge.jsx`
- [x] **2.6 Zoom readout.** When the canvas is scaled, show "80 %" beside the device switcher. Clicking it offers "Fit" or "100 % (hide panels)".

**Done when:** an edit-at-rest screenshot and a preview screenshot differ at a glance (desk, rail, toggle state); Preview's top bar is reachable at any scroll position on every device; `test1` shows the same header in Edit and Preview.

> **Status 2026-11-27: done** (D4 = recommended: Tablet is preview-only). How it landed:
> - **Desk:** `--editor-desk` / `--editor-desk-edge` (index.css, light and dark admin themes). In Edit the rail gutter is desk-coloured and the page has a hairline edge and soft shadow; Mobile sits on the desk as a device frame. Preview on Desktop has no desk.
> - **Edit | Preview** toggle (`EditorToolbar` `ModeToggle`, aria-pressed buttons) left of the device switcher. Esc leaves Preview; Ctrl/Cmd+P switches both ways from anywhere (it used to be ignored while a button had focus, and the browser's print dialog opened instead).
> - **Preview in the canvas frame:** the same CanvasFrame, with a new `viewportHeight` mode — the iframe becomes a fixed-height viewport that scrolls itself, so the site's sticky header sticks and parallax reads real scroll. The editing tree is swapped for the public renderer (SiteHeader / SiteSections / SiteFooter, `.public-site.site-preview`); rail, desk, panels and placeholders are off; links and form submits are inert. The scroll position carries across in both directions. The old full-screen live view (and `PublicHome` in the editor) is gone.
> - **Top bar in Preview:** subtitle "Previewing"; undo/redo, Layers and Settings panel are hidden but keep their room, with **✕ Close preview** in it — so the toggle never moves under the pointer (e2e checks its x).
> - **Preview is read-only:** only Esc, Ctrl+P, Ctrl+S and ? work. Before, Delete or an arrow key in Preview acted on the hidden selection.
> - **Devices:** Tablet is labelled "opens Preview" in Edit; choosing it switches to Preview with a toast. Leaving Preview from Tablet returns to Desktop; Mobile stays Mobile.
> - **Placeholders (2.5):** `site/fields.jsx` now passes `optional` to the editor fields; an empty optional Text/Link renders a dashed teal **"+ Button" / "+ Subtitle"** chip (label from the field's placeholder, "(optional)" dropped) that opens the real field, focused (`InlineTextEditor` `autoFocus`). Link-URL bubbles show only on hover/focus of their button (always on touch). Public output unchanged.
> - **Zoom readout (2.6):** "80 %" in a fixed-width slot while the canvas is scaled; its menu offers "100 % (hide panels)".
> - Also: SiteHeader's scrolled shadow listens to its own window (it lives in the iframe in Preview).
> - Checks: `editor-ux-3.spec.mjs` P2.1–2.6 (replacing P0.1); `siteEditBridge.test.js`; U14, U34/U36, R3/R4/R5, N2 and "preview hides the editor" updated. Full e2e: 78 pass with the same four pre-existing failures excluded.

### Phase 3 — Section width: Full / Standard / Custom (~1 week, including parity checks)

**Model.** Everything lives in the `fluidConfig` JSON and the site style tokens, so no migration is needed:

| Field | Values | Meaning |
|---|---|---|
| `fluidConfig.width` | `full` · `standard` · `custom` | Full = edge to edge. Standard = the site's standard width. Custom = `customWidth`. |
| `fluidConfig.customWidth` | 480–1920 (px, step 10) | Used only with `custom`. |
| `tokens.layout.standardWidth` | default 1152 (Decision D1) | Styles → Layout → "Standard width"; emitted as `--site-standard-width`. Squarespace's equivalent is Site Styles → Spacing → "Page Width (Max)". |
| `tokens.layout.siteMargin` | default `clamp(16px, 4vw, 32px)` | Styles → Layout → "Site margin" (Squarespace has the same slider): the side gutter for Standard and Custom sections; emitted as `--site-margin`. |

**Reading old data** (public pages stay pixel-identical):

| Stored today | Read as |
|---|---|
| no `width`, `contentWidth` unset | `full` |
| `contentWidth: 'medium'` | `custom`, 1100 |
| `contentWidth: 'narrow'` | `custom`, 760 |

New code writes only `width` / `customWidth`.

- [x] **3.1 Renderer.** `sectionContentWidthStyle(cfg)` resolves the three modes. Standard and Custom are centred with the `--site-margin` side gutter, so content never touches the screen edge on phones. — `SiteSections.jsx` (+ unit tests beside it)
- [x] **3.2 Styles tokens.** Add "Standard width" and "Site margin" sliders (with number fields) to Styles; `siteThemeStyle` emits `--site-standard-width` and `--site-margin`. — `pages/web/Styles.jsx`, `site/siteTheme.js`
- [x] **3.3 Inspector.** Put "Width: Full | Standard | Custom" directly under Background — it's a primary decision, not a spacing detail. Custom reveals a px input and a slider, with the hint "Standard is 1152 px (set in Styles)". This replaces Narrow / Medium / Wide. — `EditorInspector.jsx` `SectionSettings`
- [x] **3.4 Defaults when creating a section.** A new blank section is Standard. Each template declares its width (the Call to action band is Full; text, cards and contact templates are Standard). Pasted and duplicated sections keep their own width.
- [x] **3.5 Defaults when adding a block.** Add a catalog flag `sectionWidth: 'full'` to `parallax-hero` and `carousel` (Slideshow); every other block is standard.
  - **Any new block** spans the **full content width** of its section (all columns), stacked below the existing content, instead of one column. If it's dropped into a row that already holds blocks, it fills that row's free columns (Decision D6).
  - **Parallax hero / Slideshow into an empty section:** that section becomes Full with zero padding, and the block spans it.
  - **Parallax hero / Slideshow into a section with content:** a new Full, zero-padding section is inserted right after it, holding the block. The block is selected and a toast says "Parallax hero added in its own full-width section · Undo" (Decision D3).
  - **Existing sections:** when a Parallax hero or Slideshow is the only block in a section, the inspector offers "Make edge-to-edge" (Full + zero padding). This fixes W4 on today's home page in one click.

  — `WebEditor.jsx` `addBlockToSection`, `pasteFromClipboard`; `editorUtils.js` `BLOCK_TYPES`; `fluid/columnLayout.js`
- [x] **3.6 Blocks fill their cell in Standard / Custom sections (W2).** A section with an explicit width carries `data-section-width`. Inside it, block wrappers drop their own `max-w-*` / `mx-auto` caps, and only running text keeps a reading measure (`max-width: 70ch` on paragraphs). Legacy Full sections keep today's caps, so nothing already published moves. — `SiteBlock.jsx`, `NewBlocks.jsx`, `index.css`
- [x] **3.7 Header and footer** use `--site-standard-width` (Decision D2 — a visible change, approved separately). — `ChromeBlocks.jsx`, `SiteChrome.jsx`

**Done when:**
- Unit tests cover the legacy-width mapping, full-span placement in column and freeform sections, and both Parallax hero / Slideshow paths (convert an empty section, or insert a new section).
- e2e on a fixture page:
  - Text added to a Standard section spans its full content width.
  - A Parallax hero added to a non-empty section creates a Full section below it.
  - A Slideshow added to an empty section turns that section Full.
  - A Custom 900px width persists and renders on the published fixture.
- All 9 published pages are pixel-identical (desktop + mobile) unless D2 is approved.

> **Status 2026-11-27: 3.1–3.5 done; 3.6 and 3.7 open.** Built with the recommended answers to D1 (Standard = 1152 px), D3 (a Parallax hero / Slideshow added to a section with content gets its own Full section, with Undo) and D6 (a dropped block fills the free columns of its row; a clicked one gets the full width) — each is one constant or one branch to change.
> - Model: `fluidConfig.width` / `customWidth`; `tokens.layout.standardWidth` / `siteMargin` (Styles → Page layout) → `--site-standard-width` / `--site-margin`. Old `contentWidth` sections keep their exact old style, and sections with no width stay Full, so published pages are unchanged by construction (covered by `site/sectionWidth.test.js`; not pixel-diffed).
> - Placement rule: `newBlockColumns()` in `fluid/columnLayout.js` (+ unit tests). Paste is unchanged (pasted blocks keep their size).
> - Also: a lone Parallax hero / Slideshow in a capped or padded section shows **Make edge-to-edge** in the section inspector (fixes W4 on existing pages in one click).
> - e2e: `editor-ux-3.spec.mjs` W1–W3; `ui-findings.spec.mjs` RS4 and CM2 updated to the new behaviour (old Medium still reads as Custom 1100; new blocks fill the width).
> - ~~Open: 3.6 and 3.7~~ — done 2026-11-27 (3.6 approved; D2 = "use the same width"):
>   - **3.6:** `sectionWidthAttr(cfg)` puts `data-section-width` on the grid of new-model Standard / Custom sections (site and editor). Inside, `index.css` lifts block caps `max-w-3xl … 7xl`; narrow text measures (`max-w-2xl` and below) stay, and `.prose` paragraphs / lists keep 72ch (centred / right-aligned ones keep their alignment). Full and legacy-width sections have no marker — published pages don't move.
>   - **3.7:** the header / footer *content row* (`.public-container`, used by the nav bar and the classic footer) is now `min(--site-standard-width, 100% − 2 × --site-margin)`. The bars themselves stay full-bleed. (A first attempt capped the header's fluid grid at Standard; that also cut the nav block's own background, so it was reverted — fluid header/footer sections keep their own width setting.) At 1440px the logo moved 4px (it was a 1160px container); it now lines up with Standard section text.
>   - Checks: `site/sectionWidth.test.js` (marker); e2e W3 (hero fills 1152px in a Standard section; header row 1152px, header bar full width).

### Phase 4 — Icons and visual language (3–4 days)

- [x] **4.1 Block glyphs.** A new `blockGlyphs.jsx` holds one small inline SVG per block (20×20 viewBox, 1.5 stroke, `currentColor`, monochrome), drawn as a schematic of what the block makes (table below) — the Squarespace approach ([sqs-06](ui-test-evidence/editor-ux-3/sqs-06-add-block.jpg)): small, consistent, and secondary to the name. No new dependencies, no Lucide in the picker.
- [x] **4.2 Picker list.** Replace the tile grid with a **label-first two-column list**: glyph + name on one row, the one-line description on hover/focus (tooltip) and in search. Category **headings** in a single scroll replace the rail; search stays on top. Optional: on hover, a larger rendered preview of the block (same live-render trick as the section picker thumbnails) — the "picture" when it's useful, not on every tile. Regroup by intent:
  - **Text & buttons:** Text, Button, Quote, Divider, Spacer
  - **Heroes & banners:** Hero, Parallax hero, Introduction, Service times
  - **Media:** Image, Gallery, Slideshow, Video, Audio
  - **Cards & lists:** Features, Feature cards, Highlights, Testimonials, Trust bar, Accordion, Events, Table
  - **Forms & maps:** Form, Contact, Map
  - **Embed & social:** Code, Social links
- [x] **4.3 Chrome icon audit (I5, I6):**

  | Today | Problem | Change |
  |---|---|---|
  | Eye — Preview (top bar) | Same eye as Hide section | Edit \| Preview text toggle (Phase 2) |
  | Eye / EyeOff — Hide section | Same eye as Preview | "Hide on site" in the section ▾ menu + a "Hidden" badge on the rail |
  | ⚙ — More actions | A gear with no settings in it | `⋯ More` (History, Save as template, View live page) + a separate `?` Help (Shortcuts) |
  | Layers glyph ×2 | Layers panel **and** Arrange | Layers → "Outline" (`ListTree`); Arrange items use `BringToFront` / `SendToBack` inside the block ▾ menu |
  | Sliders ×2 | Section settings **and** block settings | Text labels: "Settings" (block), "Background & layout" (section) |
  | Pencil — Edit text | Shown on blocks without text | Removed: click the text, or press Enter on a focused block |
  | Decorative glyphs in headers | Inspector, section header, shortcuts dialog | Removed; the breadcrumb is the header |

- [x] **4.4 Rules.** Add an "Editor iconography" section to THEME.md:
  - Icons only for universal actions: undo, redo, duplicate, delete, drag, close, devices. Text labels for everything else.
  - 16px, stroke 1.75, no tinted icon tiles.
  - No Sparkles, wands or stars anywhere in the editor.
  - One glyph = one meaning.

- [x] **4.5 Styles shows rendered samples.** Where the Styles screen and inspector pick fonts, colours, buttons or form styles, show the rendered thing (a type specimen, a swatch strip, a real button) instead of an icon — Squarespace's Site Styles cards ([sqs-08](ui-test-evidence/editor-ux-3/sqs-08-site-styles.jpg)).

Glyph drawings (each at 20×20, so keep them to two or three strokes):

| Block | Drawing |
|---|---|
| Text | Heading bar + three text lines, the last one short |
| Button | Rounded pill with a short label line |
| Quote | Large opening quote mark + two lines + a short citation line |
| Divider | A single horizontal rule with small end caps |
| Spacer | Two dashed lines with an up/down arrow between them |
| Hero | Tinted panel with a thick centred title bar, a subtitle line and a pill |
| Parallax hero | Three offset stacked panels (back to front) with a title bar on top |
| Introduction | Solid band with a title bar, a line and a pill |
| Service times | Split panel: text lines on the left, a two-row time list on the right |
| Image | Frame with a sun and a mountain |
| Gallery | 3 × 2 grid of small frames |
| Slideshow | One frame with ‹ › chevrons and three dots under it |
| Video | Frame with a play triangle |
| Audio | Play circle + waveform bars |
| Features | Three cards, each a circle + two lines |
| Feature cards | Three cards with filled image tops |
| Highlights | Three image cards, each with a small pill |
| Testimonials | Speech bubble + avatar dot + name line |
| Trust bar | Three large numerals with a line under each |
| Accordion | Three stacked bars with chevrons, the first one open |
| Events | Date chip + two lines, repeated twice |
| Table | 3 × 3 grid with a filled header row |
| Form | Two input boxes + a pill |
| Contact | Envelope, phone and pin rows, each with a line |
| Map | Folded map with a pin |
| Code | `< />` brackets in a frame |
| Social links | Three circles in a row |

**Done when:** every block has its own drawn glyph; no glyph appears with two meanings (a unit test over the editor's lucide imports and `blockGlyphs`); no picker label wraps.

> **Status 2026-11-27: done.** How it landed:
> - **4.1 Glyphs:** `editor/blockGlyphs.jsx` — `BLOCK_GLYPHS` (data: path / rect / circle parts on a 20×20 grid, 1.5 stroke, `soft` and `bold` accents) and `<BlockGlyph type>`. All 31 block types (incl. Header & Footer blocks) have one; the catalog no longer carries Lucide icons (`Icon` and `CATEGORY_ICONS` are gone).
> - **4.2 Picker:** one scrolling, label-first two-column list under six intent headings (`BLOCK_CATEGORIES`; Header & Footer blocks get their own heading first in that editor). Search on top spans all groups and shows each result's description; otherwise the description is the tooltip. Arrow keys move through the list (↓ from search enters it, ↑ from the top returns). Button names are unchanged (`Add Text block`), so drag, click and the e2e helpers work as before. Not done: the optional hover preview.
> - **4.3 Audit:** ⚙ → **⋯ More** (Version history, Save as template, View live page) and a separate **? Help** button (Keyboard shortcuts). Layers → **Outline** (`ListTree`, panel "Outline", no header glyph). The pencil is gone from the block toolbar: **Enter on a selected block edits its text** (added to the shortcuts dialog). The eye now means only "hidden" (rail mark, section menu); Preview is the Edit | Preview toggle (Phase 2). No Sparkles / wands / stars remain under `pages/web/`.
> - **4.4 THEME.md:** new "Web Editor" section — level tokens (`--editor-section`, `--editor-block`, `--editor-desk`) and the iconography rules (this also covers 1.1's "document the tokens").
> - **4.5 Styles:** a live **sample of the site** (`pages/web/StyleSamples.jsx`), drawn inside `.public-site` with the tokens being edited: eyebrow, heading, body, serif quote, the site's real buttons, a card, the colour + palette strip. Font fields are listboxes whose button and options are drawn in their own font (all 14 offered fonts load on this screen). The admin-coloured previews (font box, swatch circles, radius demo) are gone. Typography now sits beside the sample, under Colors. Serif fonts now save as `"X, serif"` (they used to get a sans-serif fallback).
>   - The sample can't be sticky: in the app shell the document scrolls, not `<main>` (an `overflow-y-auto` that never scrolls), so `position: sticky` has nothing to hold on to.
>   - **Decided 2026-11-27: Border Radius slider removed** from Styles (the card is now just "Spacing"); the stored token rides along untouched. Why: the token doesn't reach published pages. `siteThemeStyle` sets `--radius-card-value` / `--radius-base-value`, but Tailwind's `rounded-card` / `rounded-base` read `--radius-card` / `--radius-base`, which are resolved once at `:root` (16px / 10px). Making it work (`.public-site { --radius-card: var(--radius-card-value); … }`) would change the corners of every card on published pages (to 5px with today's default), so it needs approval. The sample draws cards the way the site does today.
> - Checks: `editorUtils.test.js` (every block has a unique glyph inside the 20×20 grid; six groups, none empty; no catalog icons); e2e RS2/4.2 (headings, label-first items with 20px glyphs, arrow keys, search descriptions), RS1 (⋯ More, ? Help, Outline), P0.2/P0.6/4.3 (no pencil; Enter edits), U15/U16 and U40 (Outline), 4.5 (sample redraws with fonts; specimen listbox by mouse and keyboard; saved values). Full e2e: 79 pass with the same four pre-existing failures excluded.

### Phase 5 — Panels, page settings, publish state, section picker (3–4 days)

- [x] **5.1 Add Block as an anchored popover (X4, X5)** — the Squarespace model. It opens from the "+ Block" control that was clicked (rail toolbar, empty-section button), floats over the page instead of pushing it, and so already says *where* the block goes. It stays open for several adds (U32), closes on Esc / outside click, and the page keeps its desktop layout. Dragging from the popover onto the page still works.
- [x] **5.2 Page settings (X7)** are reachable from the page title in the top bar and from the inspector when nothing is selected (with 1.6).
- [x] **5.3 Publish state (X8).** The server returns `hasUnpublishedChanges`, comparing the draft with the snapshot the way `headerFooterIsLive` does. The bar shows "Live", "Draft · not published" or "Changes not published", and the button reads "Publish changes" with a dot when there's something to publish.
- [x] **5.4 Section picker refresh (X11).** Add templates for Parallax hero (Full), Slideshow (Full), Gallery, Image + text (2 columns), FAQ (Accordion), Feature cards and Table. Mark Full-width templates with a badge, and size thumbnails to their content.
- [x] **5.5 Layers becomes an outline (X9).** It uses the same names as the rail, supports rename and drag-to-reorder for sections, and keeps actions visible on the selected row.
- [x] ~~**5.6 Settings on demand (D7).**~~ _Settled 2026-12-23 in another way: one layout, with the settings beside the page only when you open them (see D7)._ First _dropped: D7 decided to keep the inspector docked._ Selecting a block or section no longer opens a docked inspector. "Settings" (block) and "Background & layout" (section) open the same panel content as a **floating panel beside the selection** (Squarespace's Edit Section, [sqs-05](ui-test-evidence/editor-ux-3/sqs-05-section-settings.jpg)), with the breadcrumb at its top; a pin button docks it on the right for people who want it to stay. Unpinned, the desktop canvas renders at 100 % instead of 80 %. The page-level panel (nothing selected) opens from the page title.

**Done when:** opening Add Block at 1440px leaves the canvas in its desktop layout; with settings unpinned the canvas is at 100 % at 1440px; editing a published fixture flips the status to "Changes not published", and Publish clears it (e2e).

> **Status 2026-11-27: done** (5.6 dropped under D7). How it landed:
> - **5.1 Add Block popover:** `BlockPicker` takes an `anchor` rect. In the page editor it floats (`fixed`, 340px) just below the "+ Block" that opened it — the rail toolbar's, or a canvas one, mapped out of the scaled iframe — shrinking to the room below, or flipping above only when there's clearly more room there. The canvas keeps its layout and scale (e2e compares `data-canvas-scale` and the iframe's x before and after). It stays open for several adds, closes on Esc or a mousedown outside it (editor or canvas document), and fades and lets the pointer through while a block is dragged from it, so you can drop under it. The Header & Footer editor keeps the docked panel (no anchor). Outline and Add Block can now be open together.
> - **5.2 Page settings:** the page title in the top bar is a button ("Page settings: …") that clears the selection and opens the inspector on Page.
> - **5.3 Publish state:** the server compares the draft with `publishedSnapshot` on content only (`hasUnpublishedChanges()` in `controllers/web.js` strips ids, foreign keys, order and timestamps, which change on every save). It's returned by the admin fetch, every save, and publish. The bar shows **Live** · **Changes not published** · **Draft · not published** · **Unpublished · hidden from the site** with a coloured dot, and the button reads **Publish changes** with a dot when there's something to publish. Unsaved edits on a published page count as changes straight away. (Checked on `home`: it currently has real unpublished changes — a gallery and feature cards in section 2.)
> - **5.4 Section picker:** new templates — Parallax hero and Slideshow (Full, zero padding), Image and text (2 columns), Gallery, Feature cards, FAQ, Table — and a **Media** group (Slideshow, Image and text, Gallery, Video). Full-bleed templates (and saved Full sections) carry a "Full width" badge; thumbnails are measured to their content (72–210px) instead of a fixed 150px crop; empty photos show a neutral placeholder in thumbnails only (inserted sections start empty).
> - **5.5 Outline:** rows use `sectionLabel` (same as the rail); double-click or F2 renames in place; dragging a section row reorders (indigo drop line; the moved section is selected; Move up/down stay for keyboard); the selected section row is indigo and the selected block row teal, each with its actions always visible; collapsed state follows section ids, so new sections open expanded.
> - Checks: `editor-ux-3.spec.mjs` P5.1, P5.2/5.3 (publish → edit → "Changes not published" → Publish → "Live", against the server), P5.4, P5.5. Full e2e: 83 pass with the four pre-existing failures excluded.

## 6. Decisions needed

| # | Question | Recommendation |
|---|---|---|
| D1 | What should the Standard width be? | **1152 px.** Most blocks and the footer already use it, so Standard sections look the same as today's contained blocks. (1200 is the other common choice; 1280 matches only the header.) |
| D2 | Should the header and footer follow the Standard width? | **Decided 2026-11-27: yes, same width.** The content row follows Standard width and site margin; the bars stay full-bleed. |
| D3 | Where does a Parallax hero or Slideshow go when added to a section that already has blocks? | **A new full-width section below it**, with Undo. Squarespace treats a full-bleed hero as a section (its photo is the section background), which supports this. The alternatives are switching the whole section to Full (which changes its other blocks) or letting the block break out of its section (which fights the grid). |
| D4 | What is Tablet? | **A preview-only device** under the Edit / Preview toggle; editing happens on Desktop and Mobile. Squarespace offers only Desktop and Mobile. |
| D5 | Which colour for sections? | **Indigo-600 `#4F46E5`** — 6.3:1 on white, the same hue family as the G grid overlay, and clearly apart from block teal. Shape, words and placement carry the distinction too, for colour-blind users. (Squarespace uses one blue for both and relies on form alone; with our rail that would also work, so this is the cheapest decision to revisit.) |
| D6 | How wide is a new block dropped into a partly filled row? | **It fills that row's free columns.** Click-to-add and drops on empty rows get the full width. |
| D7 | Docked inspector, or settings on demand? | **Settled 2026-12-23: one layout, on demand and docked.** The user asked for a single layout instead of a classic and a new one. The settings open when asked for (a block's or section's Settings, or the top bar), beside the page and never over it, and stay until closed; open or shut is remembered. On a wide window the outline is open at first; beside a panel the page is drawn a little smaller, never under 80 %, and with both shut it is at 100 %. What you look at stays where it is when a panel opens. The floating popover, its pin and the switch between layouts are gone. Earlier: **Decided 2026-11-27: keep it docked.** 5.6 is dropped; the top-bar Settings panel toggle (P0.6) covers "more room for the page". (Original recommendation: on demand, with a pin.) Squarespace opens settings as a floating panel beside the section and keeps the page full width; our always-open 320px inspector is why the desktop canvas runs at 80 % and why Add Block squeezes the page. People who like the docked panel can pin it. |

## 7. Keep as is

The single renderer in an iframe · autosave + undo · Esc walk-up · cut / copy / paste and style paste · the column model (including "Free") · live section-picker thumbnails · error boundaries · the contrast check (once X2 is fixed) · container queries in blocks · the save-error banner.

## 8. Verification (every phase)

- **Safety (unchanged):** use fixture pages only (`createFixturePage` / `deleteFixturePage` in `e2e/helpers.mjs`), intercept `POST /api/web/assets`, and never edit or publish real pages. To look at a real page, intercept every non-GET request in the browser, as this review did.
- **e2e:** add a new `e2e/editor-ux-3.spec.mjs` for the "Done when" checks; existing suites stay green (`npm run e2e`).
- **Public parity:** all published pages stay pixel-identical at desktop and mobile, except changes approved under D2.
- **Accessibility:** the rail and the breadcrumb are keyboard-operable with visible focus; touch targets are ≥ 32px; the Preview state is announced.
- **Build and tests:** `npm -w client run build`, `npm -w server test`, client unit tests.

## 8a. Completion status (2026-11-28)

Every numbered item in Phases 0–5 is done, except **5.6**, which was dropped under D7 (docked inspector).

_Update 2026-12-23:_
- _One editor layout (D7); below 1,200 px one panel at a time, on a phone panels come up from the bottom._
- _The settings of blocks and sections mix words, icons, previews and small pictures; a color nobody picked shows as a plain color._
- _Tablet (2.4) still only previews, but choosing Desktop or Mobile afterwards goes back to editing._
- _Opening a page or looking at it in another view never changes it._
- _Draft Templates and Page Templates are one Templates screen._

"Done when" checks added at the end (`editor-ux-3.spec.mjs`):
- **Phase 1, five tasks:** select the section that holds a block, change its background, add a block, add a section below it, rename it. No Esc, no ⋯ menu, no hover.
- **Phase 0 / 1 at 1024, 1280 and 1440px:** the section toolbar and block toolbar never show together. The block toolbar on a first-row block stays clear of the rail and inside the canvas, and the block ▾ menu stays inside the canvas.
- **§8 accessibility:** ↑ / ↓ move between rail bars and Enter selects (this was missing: the arrows only worked inside the section ▾ menu). Switching to Preview and back is announced through the editor's live region (this was missing too).
- **Phase 4:** no Add Block label wraps.
- **1.2:** on Mobile the rail sits left of the phone frame, level with its sections.

Not done:
- **4.2 hover preview** (marked optional): no larger rendered preview of a block on hover in the picker.
- **1.5 rail "+"**: no "+" between rail bars. The canvas "+ Section" tabs cover adding sections.
- **Phase 3 pixel parity:** published pages weren't pixel-diffed. They're unchanged by construction: sections with no width, or the legacy `contentWidth`, render exactly as before, and the new marker and CSS (3.6) apply only to new-model Standard / Custom sections. Unit tests cover this in `site/sectionWidth.test.js`. The approved D2 change moved the header's content row by about 4px at 1440.
- **Phase 4 "unit test over lucide imports":** it covers the picker glyphs (unique per block, none from Lucide), not every Lucide glyph in the editor. THEME.md states the one-glyph-one-meaning rule.
- **§9** stays out of scope (V7, V8, SEO description, image cropping).

## 9. Carried over / out of scope

- V7 (hidden admin-nav tab stops before the editor) and V8 (Header & Footer colour fields) — still open from UI review 2.
- An SEO description in Page settings needs a `WebPage` column (a migration).
- Cropping inside the image dialog (the U33 remainder).
