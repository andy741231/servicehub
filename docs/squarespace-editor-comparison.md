# Squarespace vs. Service Hub Web Editor — block-by-block comparison

**Date:** 2026-11-28
**Squarespace:** v7.1 Fluid Engine, site `maroon-begonia-674l` (The Church in Houston), sandbox page **TEST**
**Ours:** `http://localhost:3000/hub-admin/web/editor/home` (viewed read-only) plus a temporary unpublished fixture page for inserting blocks (deleted afterwards)
**Goal:** make our editor feel like Squarespace. Where ours is already better, it is recorded so we don't regress.

Screenshots: `docs/ui-test-evidence/squarespace-compare/` (`sqsp-*` = Squarespace, `ours-*` = Service Hub).

## How this was tested

- Squarespace: every block in the picker was inserted on TEST, its floating toolbar read, and its Edit panel opened tab by tab. **Not exercised:** the *Sell* group (Product, Pricing Plan, Donation, Scheduling) — skipped on request. The six third-party integrations after Instagram (Tock, SoundCloud, Flickr, OpenTable, Zola, Bandsintown) were inserted and their default render recorded, but their account/ID settings were not filled in. No image, video or audio file was uploaded.
- Ours: all 27 page blocks were inserted on the fixture page; default size and placement recorded; inspector tabs read for Text, Button, Quote and Section; the full settings list was taken from `BlockSettingsPanel.jsx` (`BLOCK_SETTINGS`), not clicked through block by block.
- Squarespace control names come from the product's own `aria-label`s where they exist; a few text-toolbar icons without labels are named from their icon.

---

## 1. The ten differences that matter most

| # | Squarespace | Ours today | Verdict |
|---|---|---|---|
| 1 | **No docked inspector.** Settings open in a small (320 px) draggable popover right next to the selected block or section. The canvas keeps its full width. | Right-docked 340 px inspector, always open; canvas scaled to 80 % to make room. | **Biggest feel gap.** Adopt popovers. _Since 2026-12-23: one layout. The settings open when asked for, beside the page; with the panels shut the page is at 100 %._ |
| 2 | **Atomic blocks.** Text, Image, Button, Shape, Line… each is one small thing, dropped at its natural size (Button 292×63, Image 292×210). Pages are composed from them. | **Composite blocks.** Hero, Introduction, Service times, Quote-with-button… Every block is inserted at full section width (1401 px), including Button and Social links. | Gap. Insert at natural size; keep composites as section templates. |
| 3 | **Light, near-invisible chrome.** White top bar, 6 controls. Everything else appears on hover. | Dark chrome: top bar with 14 controls, section rail, breadcrumb inspector. | Gap in style. |
| 4 | **Every block** has Design (background, stroke, corner, blend, blur, opacity, rotate, scale, offset, skew) and **Animation** (hover/press/loop/scroll/appear/follow + presets). | Design = background, text colour, spacing, alignment, heading size/weight/font. No effects, no animation. | Gap. |
| 5 | **Rich text toolbar** on click: AI, 8 text styles with shortcuts, B, I, colour, size, highlight, link, align, quote, lists, strike, indent/outdent, clear. | Small bubble on selection: B, I, U, S, link, clear. | Gap. |
| 6 | Sections pick one of **10 named colour themes**; text, buttons and links recolour together. | Free colour per section + per block, with a **contrast warning**. | Different. Theirs is faster and always consistent; ours is flexible and safer. Do both. |
| 7 | **View Layouts**: one click re-arranges the section's existing blocks into generated alternatives. | Nothing equivalent. Column mode (1–6) partly covers it. | Gap (nice-to-have). |
| 8 | New blocks **all land on the same top-left spot and pile up** (10 blocks = one unreadable stack). | New blocks go to the **next free row**; nothing overlaps. | **Ours is better.** Keep. |
| 9 | Explicit **Save**; no autosave; no draft — Save publishes. Exit asks to discard. | **Autosave** to a draft + separate **Publish**; "Saved · 03:01 AM"; version history. | **Ours is better.** Keep. |
| 10 | Desktop + Mobile only. | Desktop, **Tablet preview**, Mobile, plus zoom and an Outline panel. | **Ours is better.** Keep. |

---

## 2. Editor shell

### Top bar

| | Squarespace | Ours |
|---|---|---|
| Colour | White, 55 px | Near-black, ~36 px |
| Left | **Save** (black pill, greys out when clean) · Exit · undo · redo | Exit · "Saved" status · page title + Live/Draft dot |
| Centre | Page title + "Page · Published" | Edit / Preview segmented control · Desktop / Tablet / Mobile |
| Right | Desktop / Mobile · Site Styles (paintbrush) · Preview (▶) | Zoom % · undo · redo · Outline · Settings panel · More (⋯) · Help (?) · **Publish** (purple) |
| Count | 8 controls | 14 controls |

- Squarespace shows a **blue dot on the phone icon** when the mobile layout has changes you haven't looked at. We have no equivalent cue.
- Squarespace preview swaps the title to "Previewing" and hides all chrome except device toggle, reload and close.

**To match:** move Outline, Settings, Help into the ⋯ menu or onto the canvas; keep Publish + Saved status (better than theirs). Consider a light chrome theme.

### Canvas

| | Squarespace | Ours |
|---|---|---|
| Width | Full browser width, 100 % scale | Scaled to 80 % beside the inspector |
| Section rail | None | Numbered rail on the left — _removed 2026-11-28; section controls are on the section, as in Squarespace_ |
| At rest | No outlines at all | No outlines (after the recent quiet-at-rest work) — parity |
| Header/footer | Hovering shows "EDIT SITE HEADER / FOOTER" pill; one click swaps the whole editor into global header/footer mode, with only the title bar changing ("Editing Site Footer · Global") | Separate Header & Footer screen |

**Ours is safer here.** During testing a click meant for empty canvas landed on the footer and silently switched Squarespace into global footer editing; I left with "Exit without saving", which discarded all unsaved changes, and confirmed the footer text was intact. A separate screen for global chrome prevents that mistake. Keep it, but an "Edit header/footer" hover pill that *navigates* there would give the same discoverability.

---

## 3. Sections

### Hover / selection chrome

Squarespace (`sqsp-04-section-hover.png`):
- 2 px blue outline around the section.
- Top-left: **Layers** icon button, **+ ADD BLOCK** pill.
- Top-right card: **EDIT SECTION**, **VIEW LAYOUTS**, then a row of four icons — duplicate, save (heart), move up, move down — then **REMOVE** in red.
- Blue **ADD SECTION** pills centred on the top and bottom edges.
- All controls are white cards with soft shadow, uppercase 11 px labels, icon + text.

Ours (`ours-05-section-selected.png`):
- Purple outline; a single dark toolbar: `Section 2 ▾ · Background & layout · + Block · ↑ · ↓ · duplicate · delete`.
- "+ Section" pill between sections; the rail number selects a section.
- Hover only previews; you must click the rail number or press Enter to get the toolbar.

**To match:** show the section controls on hover (not only after selecting), split into the top-left "add" cluster and top-right "manage" card, add **Save section** (heart) to the toolbar, and confirm removal (Squarespace asks "Remove / Cancel"; ours deletes and relies on undo).

### Add Section

| | Squarespace (`sqsp-02-add-section.png`) | Ours (`ours-11-section-picker.png`) |
|---|---|---|
| Form | Large centred modal, left category list | Large centred modal, category chips on top |
| Categories | Add Blank · Saved · **Introduce** (Intro, About, Contact, Team, FAQs) · **Sell** · **Showcase** (Images, Portfolio, Testimonials, Videos, Calendar, Menus, Audio, Charts) | All · Saved · Start · Content · Media · Community (21 templates) |
| Thumbnails | Rendered in the **site's own colours and fonts** with stock photos; several variants per category | Schematic, grey image placeholders |
| Extras | 3 thumbnail-density buttons; "Personalize templates" (AI) | "FULL WIDTH" badge, one-line description per template |

**To match:** render template thumbnails with the live theme tokens and sample photos; offer 3–6 variants per category instead of one. Our descriptions and FULL WIDTH badge are better — keep.

### Section settings

Squarespace **EDIT SECTION** popover (`sqsp-07-edit-section-*.png`), three tabs:

- **Design** — GRID: Row Count, Gap (zero / medium / custom). SECTION: Fill Screen toggle, Height S / M / L / custom, Alignment top / centre / bottom. STYLING: **Divider** toggle (shaped edge). ANCHOR LINK `#`.
- **Background** — Image / Video / **Art** (animated generative backgrounds); Background Width: Full Bleed / Inset.
- **Colors** — 10 theme rows (Lightest 1–2, Light 1–2, Bright 1–2, Dark 1–2, Darkest 1–2), each an "Aa" swatch; link to the Color Theme Editor.

Ours (inspector, Section): Background Color / Image / Video · Width Full / Standard / Custom · Grid Columns Free / 1 / 2 / 3 / 4 / 6 · Spacing top / bottom / left / right in px · Design · Advanced.

_Update 2026-11-28: ours now has the same three tabs. **Design**: width, height, vertical alignment, bottom edge, grid columns, spacing, advanced. **Background**: colour / image / video with overlay. **Colors**: the section theme._

| Feature | Squarespace | Ours |
|---|---|---|
| Colour themes per section | Yes (10) | No — free colour only |
| Height presets S/M/L + fill screen | Yes | Padding in px (fill-screen exists in data, not surfaced the same way) |
| Vertical alignment of content | Yes | Not in the section panel |
| Section divider shapes | Yes | No |
| Anchor link | Yes | Not seen in the default view (may be under Advanced — not checked) |
| Generative "Art" background | Yes | No |
| Column mode (blocks snap and stack) | No | **Yes** — better for non-designers |
| Content width Standard / Custom | Full bleed / inset only | **Yes** |
| Per-side padding in px | No | **Yes** |

---

## 4. Blocks: picker, selection, movement

### Block picker

Squarespace (`sqsp-05-block-picker.png`): 330 px white popover under **ADD BLOCK**; search field; group headings; two-column tiles, each a 16 px line icon + label on a light-grey rounded rectangle. 39 blocks in 6 groups.

Ours (`ours-07-block-picker.png`): 340 px dark popover; search; uppercase group headings; two-column rows with line icons. 27 blocks in 6 groups. Tiles can be clicked **or dragged onto any section**, and the header says which section it will add to.

This is already close. Differences: ours has no tile background (rows, not tiles), and the dark theme. Drag-from-picker and the "Adding to Section 1" hint are ours only — keep.

### Where a new block lands

- Squarespace: always the same top-left cell, at the block's natural size, **on top of whatever is there** (`sqsp-06-overlap-pile.png`).
- Ours: next free row, full width, never overlapping.

Take their natural sizing, keep our placement.

### Selected block

| | Squarespace (`sqsp-b-text.png`) | Ours (`ours-09-button-selected.png`) |
|---|---|---|
| Outline | 1 px blue | 1 px teal |
| Handles | **8** small white squares (corners + edges) | 4 corner squares |
| Toolbar | White pill above the block, icons only | White pill above the block: grip circle · type chip `Button ▾` · `↑ Section` · `Settings` · duplicate · delete |
| Toolbar contents | **Changes per block** (see below) | Same for every block |
| Move | Drag the block body anywhere | Drag the grip circle |

Squarespace block toolbar, by block:

| Block | Toolbar |
|---|---|
| Text | Write · Edit · Align Vertically · Pin · Duplicate · Remove |
| Image | Edit · Link · Align · Align Vertically · Pin · Move Forward · Move Backward · Duplicate · Remove |
| Button | Edit · **style dropdown (Primary ▾)** · Link · Pin · Forward · Backward · Duplicate · Remove |
| Shape | Edit · Pin · Duplicate · Remove |
| Most others | Edit · Align Vertically · Pin · (Forward · Backward) · Duplicate · Remove |

Move Forward / Backward appear only when blocks overlap. **Pin** fixes a block to the viewport edge.

**To match:** context-aware toolbar (link button on Image/Button, style dropdown on Button, align on Text/Image); 8 handles; drag by the body. Our type chip and "↑ Section" are helpful and have no Squarespace equivalent — keep.

### Drag and resize

Squarespace (`sqsp-08-drag-grid.png`): while dragging, a **24-column grid of rounded cells** fades in across the section, a dashed vertical guide marks the centre line, and the block's blue outline snaps to cells. Rows are added as you drag down. The grid disappears on release.

Ours: 24-column grid with alignment guide lines during drag/resize (from `FluidSection.jsx`); the grid overlay is a toggle on the **G** key rather than automatic. Not captured in a screenshot this session — the drag handle wasn't found by my script, so this is from code, not observation.

**To match:** show the cell grid automatically during any drag or resize and hide it on drop.

### Layers / outline

- Squarespace **Layers** (`sqsp-10-layers.png`): per-section floating list, icon + block type, click to select.
- Ours **Outline** (`ours-12-outline.png`): whole-page tree of sections and blocks, drag to reorder, double-click to rename, per-section move/duplicate/delete.

**Ours is better.** One bug seen while it was open: React logged `validateDOMNesting: <button> cannot appear as a descendant of <button>` — worth fixing.

### Devices

- Squarespace mobile (`sqsp-12-mobile.png`): 413 px frame centred on white, blocks auto-stacked, can be rearranged independently of desktop.
- Ours mobile (`ours-13-mobile.png`): 375 px frame, same independent editing, and a tablet preview.

Parity or better.

---

## 5. Block settings panel

Squarespace has **three different editors**, which is inconsistent:

1. **New popover** (most blocks): draggable, 320 px, tabs **Content · Design · Animation**.
2. **Legacy centred modal** that dims the page (Chart: Data · Design · Import/Export — `sqsp-b-chart-tab1.png`).
3. **Legacy small popover** for data-bound blocks (Calendar, Tag Cloud, RSS, Page Link, Instagram — `sqsp-b-calendar-edit.png`).

Ours has **one** inspector with **Content · Design · Position** for every block, plus a breadcrumb (Page › Section 1 › Button). That consistency is better; the docked placement is what differs.

### Design tab — shared controls

| Control | Squarespace | Ours |
|---|---|---|
| Background | Toggle + colour | Colour |
| Text colour | In text toolbar | Yes, **with contrast warning** |
| Stroke (none / solid / dashed) | Yes | No |
| Corner radius | Image, Video, Shape | Feature cards only |
| Blend mode | Yes | No |
| Blur | Yes | No |
| Opacity, Rotate, Scale X/Y, Offset X/Y, Skew, Anchor | Yes, with per-field reset | No |
| Drop shadow | Shape | No |
| Space above / below (px) | No | **Yes** |
| Heading size / weight / font | Via text styles | **Yes** |
| Text alignment | In text toolbar | Yes |

### Animation tab (Squarespace only)

Triggers: **On Hover, On Press, Loop, On Scroll, On Appear, Follow**. Presets shown as animated thumbnails: **Grow, Lift, Look, Jump, Squish, Jitter**, or "Start blank" (`sqsp-b-text-animation.png`). Present on every block except Accordion, Markdown, Summary, Newsletter.

We have nothing here except the hover effects inside Feature cards and parallax in Parallax hero.

### Position tab (ours only)

Column, width in columns, position in column (move up/down), height in rows. Squarespace has no numeric position controls at all — everything is dragging. **Ours is better** for precision and for keyboard users.

---

## 6. Text editing

| | Squarespace (`sqsp-b-text-toolbar.png`, `sqsp-b-text-styles.png`) | Ours (`ours-08-text-toolbar.png`) |
|---|---|---|
| When it appears | On click into the text; replaces the block toolbar | On text selection; small dark bubble |
| Controls | Squarespace AI · **Text Style ▾** · B · I · Text Color · text size · Text Highlight · Link · Alignment · Quote · bullets · numbers · strikethrough · Outdent · Indent · Clear Formatting | B · I · U · S · Link · Clear formatting |
| Text styles | Heading 1–4, Paragraph 1–3, Monospace, each with a keyboard shortcut | Heading / Subheading / Paragraph exist in `InlineTextEditor.jsx`; not shown in the bubble I saw |
| Placeholder | "Write here..." | "Start writing your content here…" |

The code also defines Quote, bullet list, numbered list and align left/centre/right buttons, but they did not appear in the bubble for the quote text I selected. Whether they show for the Text block specifically was not confirmed.

**To match:** one full toolbar on click (not only on selection), with a style dropdown tied to the site's type scale, text colour, highlight, lists, alignment and indent always visible.

### Link editor

Squarespace (`sqsp-13-link-editor.png`): popover with a type switch (`URL ▾`), one input "Enter link, search, or add files", and a **live list of the site's pages** (title + slug) grouped by navigation.

Ours: a plain text field, "Button link", in the inspector.

**To match:** page-picker link popover opened from the block toolbar.

---

## 7. Block-by-block

Legend: **=** parity · **<** ours is weaker · **>** ours is stronger · **—** we have no equivalent.

### Essentials

| Squarespace | Ours | Squarespace settings | Ours settings | |
|---|---|---|---|---|
| **Text** | Text | Toolbar formatting only; Design: background, stroke, blend, blur, transforms; Animation | Inline; Design: background, text colour, spacing, alignment, heading size/weight/font | **<** toolbar, **>** contrast warning |
| **Image** (292×210, dashed "+" placeholder) | Image (full width) | Content: upload (20 MB), link. Design: **Fit / Fill**, **Shape** mask, Corner, transforms | Image, alt text, sizing, focal position, caption, link | **=** content; **>** alt text prompt, caption; **<** shape masks, corner |
| **Button** | Button | Content: text, link. Design: style (Primary / Secondary / Tertiary), layout Fit / Fill | Link, style, alignment; label typed on the block | **=**; **<** link picker |
| **Video** | Video | **Upload** (30 min, storage meter), custom thumbnail, lazy loading, description; corner, stroke | YouTube / Vimeo URL only | **<** no upload, no thumbnail |
| **Form** | Form, Contact | Form name, button text, field editor, post-submit, submissions, export, email notification, reCAPTCHA; Design: style, button alignment, first-input highlight, **Lightbox** | Picks a form built in the Forms app | **=** different model. Ours reuses the Forms app (good); **<** no lightbox mode |
| **Accordion** | Accordion | Items; title/description text style, expand first, **allow multiple open**, dividers, icon (plus/arrow), icon size, thickness, placement, row padding | Show first open; questions list | **<** styling options |
| **Shape** | — | Shape picker, stretch, colour, blend, stroke, drop shadow, blur | — | **—** |
| **Scrolling** (marquee) | — | Items + separator, link; wave intensity, text style, size, direction, speed, pause on hover, fade edges, spacing | — | **—** |
| **Line** | Divider | Transforms only (style from Site Styles) | Style, line width | **>** |

### Display

| Squarespace | Ours | Notes | |
|---|---|---|---|
| **Summary** | Highlights / Events (manual lists) | Pulls items from a blog, events, products or video page; layouts Wall / Carousel / List / Grid; item count; toggles for title, image, excerpt, metadata | **<** ours is hand-entered, not bound to content |
| **Newsletter** | — (Form can do it) | Title, description, disclaimer, button text, name field, post-submit; layout Stack / Float; storage tab | **—** |
| **Quote** | Quote, Testimonials | Quote + source; "Appear" effect | **>** ours has a button and a multi-testimonial block |
| **Audio** | Audio | Upload or link; title, artist, download link, podcast metadata; style Classic / Minimal, Dark / Light | **<** metadata and styles |
| **Calendar** | Events (list) | Month grid bound to an events/blog collection | **<** no calendar grid |
| **Map** | Map | Business name + address fields; grayscale, zoom, labels, terrain, controls | **<** map styling |
| **Menu** | — | Plain-text markup → restaurant menu with tabs | **—** not relevant |
| **Chart** | — | Bar / Line / Pie, spreadsheet grid, CSV import/export, palettes | **—** |

### Code

| Squarespace | Ours | Notes | |
|---|---|---|---|
| **Code** | Code | Mode (HTML…), "display source", line-numbered editor | **=**; ours adds height + screen-reader name (**>**) |
| **Markdown** | — | Markdown editor with cheatsheet link | **—** |
| **Embed** | Code / Video | Paste a **URL** and it resolves the embed; or code snippet; custom thumbnail | **<** no paste-a-URL embed |

### Links

| Squarespace | Ours | Notes | |
|---|---|---|---|
| **Social Links** | Social links | Uses site-wide connected accounts with show/hide; border, alignment, size XS–XL | **=**; **<** size/border options, site-wide source |
| **Search Field** | — | Site-wide or single page; Dark / Light; quick-preview dropdown | **—** |
| **Page Link** | — | Visual card linking to a page | **—** (Highlights is close) |
| **Tag Cloud**, **RSS**, **Archive** | — | Bound to a blog collection | **—** needs a blog first |

### Integrations

Instagram, Tock, SoundCloud, Flickr, OpenTable, Zola, Bandsintown — each bound to a third-party account or ID. Only Instagram is plausibly useful for a church site. **—**

### Blocks we have that Squarespace doesn't (as single blocks)

| Ours | Closest Squarespace route | |
|---|---|---|
| **Hero**, **Introduction**, **Service times** | Section templates built from Text + Button + Image | **>** faster for non-designers |
| **Parallax hero** (3 layers, scroll/mouse, mobile crop, scrim) | Section background image with a scroll effect | **>** |
| **Slideshow** (fade/slide, focal point, per-slide CTA) | Gallery *section* (not a block) | **>** as a block |
| **Gallery** | Gallery section | **=** |
| **Feature cards** (content / hover-reveal / icon, 8 hover effects) | List section | **>** |
| **Features**, **Highlights**, **Testimonials**, **Trust bar** | List sections | **>** as blocks |
| **Table** (merge, nested tables, mobile stacking) | None — needs Code or Markdown | **>** |
| **Spacer** | Not needed (free placement) | n/a |

---

## 8. Style and icons

| | Squarespace | Ours |
|---|---|---|
| Chrome colour | White `#fff`, black text, one accent blue `#3b7bfa`-ish for selection and add buttons | Near-black panels, purple accent for sections/Publish, teal for blocks |
| Accent usage | One colour for every editing affordance | Two (purple = section, teal = block) — clearer hierarchy |
| Destructive | Red icon + red "REMOVE" text | Red trash icon |
| Corners | 4–6 px on controls, 8 px on popovers | Fully rounded pills, 8–12 px popovers |
| Shadows | Soft, wide (`0 4px 24px rgba(0,0,0,.12)`-like) on every floating control | Mostly borders on dark |
| Labels | UPPERCASE 11 px with letter-spacing on buttons; sentence case in panels | Sentence case throughout |
| Icons | Thin (1.5 px) custom line set, 16–20 px, always black | lucide line icons, similar weight |
| Tooltips | Black pill, white text, on every icon button | `title` attributes |
| Placeholders | Realistic **demo content** (stock photos, lorem) until data is bound; empty-state card = UPPERCASE title + one instruction line | Dashed boxes with an icon and "Add image" |
| Site Styles (`sqsp-14-site-styles.png`) | Canvas slides left; right panel of **visual preview tiles**: Themes, Fonts, Colors, Buttons, Forms, Misc | Separate Styles screen |

Our icon set is already a good match. The gaps are the light surface, shadows instead of borders, real tooltips, and demo content in empty blocks.

---

## 9. Where ours is better — keep these

1. **Auto-placement** of new blocks; Squarespace stacks them on one spot.
2. **Autosave + draft + Publish + version history**; Squarespace has one Save that goes live.
3. **Tablet preview, zoom, whole-page Outline.**
4. **One consistent settings panel**; Squarespace has three generations of editor UI.
5. **Column mode** for sections.
6. **Contrast warning** on colour choices, alt-text prompts, screen-reader names.
7. **Position tab** with numeric column/width/height.
8. **Table, Parallax hero, Feature cards, Slideshow-as-block.**
9. **Header/footer on their own screen** — no accidental global edits.
10. **Drag a block from the picker** onto any section.

---

## 10. Recommended roadmap

### P1 — changes the feel most

1. ✅ **Contextual settings popover** beside the selected block/section instead of the docked inspector (keep Content · Design · Position tabs; make docking an option). Canvas returns to 100 %. — _Done 2026-11-28: `InspectorPopover.jsx`. "Settings", "Background & layout" and the page title open it to the right of the selection (else left, else against the window edge). It can be dragged by its handle and closes when the selection changes. **Dock** pins the old right-hand panel and **Float** returns; the choice is remembered per browser, and the top-bar Settings-panel toggle is the docked panel. Selecting alone doesn't open settings. e2e: P1-1._ _**Replaced 2026-12-23** at the user's wish for a single layout: no popover, no Dock / Float. The settings open beside the page when asked for and stay until closed._
2. ✅ **Natural-size insertion**: Button, Image, Social links, Divider, Text insert at content size, placed in the next free cell. — _Done 2026-11-28: catalog `naturalCols` (Button 6, Social 6, Image 8, Divider 8, Text 14 of 24 columns) and `naturalSlot()` (beside the bottom row's blocks when there's room, else a new row; a drop centres on the pointer; never overlaps). In column sections a small block takes one column, the shortest one. Composite blocks still fill the width. Tests: unit `columnLayout.test.js`; e2e P1-2 and W1. **Extended 2026-11-28 to every page block**: each has a `naturalCols` (e.g. Quote 14, Hero / Intro 16, Features / Cards 18, Video / Map / Form 12, Audio / Newsletter 10). Only Parallax hero, Slideshow, Scrolling text and Gallery (its columns follow its width) still fill the width._
3. ✅ **Full text toolbar on click**: style dropdown (H1–H4, P1–P3), colour, lists, alignment, indent, link. — _Done 2026-11-28 (`InlineTextEditor.jsx`). The toolbar already opened when the cursor went into text, not only on selection. Added: a **Text style** menu (Heading 1–4, Paragraph, each shown at its size), a **Text color** menu with the site theme's Text / Muted / Primary / Accent plus an accent-tint **highlight** and "No highlight", and **Indent / Outdent**. Colours save as `<span style="color: …">` (kept by the sanitizer). Not done: P1–P3 paragraph sizes (the site has one paragraph size). e2e: P1-3._
4. ✅ **Link picker popover** listing site pages. — _Done 2026-11-28 (`LinkPicker.jsx`). The site's pages (title, path, a Draft tag for unpublished ones) are listed under every link input: the text toolbar's link field, a button's link bubble on the canvas, and the inspector's link fields (including list items' "Card URL" / button links). All pages show until you type, then they filter. Pick one to link it, or type any URL as before. e2e: P1-4._
5. ✅ **Section controls on hover**, split into add (top-left) and manage (top-right) clusters; confirm on remove. — _Done 2026-11-28, with one difference. With no section selected, the section toolbar follows the hovered section: its rail bar or its own area, **never a block**, which keeps the UX plan's hover isolation. It lingers 350 ms, and stays while the pointer is on it. **Remove section** now asks first, from the rail and the Outline ("Remove Section 3? Its 1 block will be removed too…"), and the Undo toast stays. Not done: splitting the toolbar into two clusters. The single worded toolbar in the rail is kept, because it doesn't cover the section's content. e2e: P1-5. **Reworked 2026-11-28 to match Squarespace**: the section rail is gone. The section under the pointer (blocks included) shows its controls on itself (`SectionControls.jsx`): **+ Add block** top-left and a card top-right with the section menu, **Edit section**, Layouts, ↑ ↓, Duplicate and Remove. Moving to another section moves them there. With the pointer off the page, the selected section keeps them. They hide in the section whose block is selected, where the block toolbar is the chrome. On a phone-width canvas they wrap._
6. ✅ **Automatic grid overlay** during drag/resize; 8 resize handles; drag by block body. — _2026-11-28. The grid overlay already showed automatically during drag and resize (`onShowGrid` / `onHideGrid`); G toggles it at other times. §4 described this from code, and it's now checked in e2e. Resizing already worked from all 8 handles; the 4 edge handles now also show a square, like the corners. **Drag by body** already works for an unselected block (press and drag anywhere on it). A selected block keeps the grip, because its body passes clicks through to its text and image controls. e2e: P1-6._

### P2 — capability gaps

7. ✅ **Section colour themes** (named presets from Styles) alongside free colour. — _Done 2026-11-28: **Lightest, Tint, Accent, Dark, Darkest** (plus Default), computed from the site's colour tokens in `siteThemeStyle` (`--th-<theme>-<var>`). A section's `fluidConfig.theme` maps every colour variable, so background, text, cards, buttons and links recolour together. Tailwind's colour utilities are re-declared on themed sections so classes like `text-subtle` follow too. A section's own background colour or image still wins, and the picker says so, with "Use the theme's". Body text clears 4.5:1 on every theme (unit test). It's chosen with "Aa" tiles at the top of the section settings. e2e: P2-7._
8. ✅ **Block effects**: corner radius, stroke, opacity, shadow on every block. — _Done 2026-11-28: an **Effects** group in the Design tab for corner radius (which clips photos), border width / style / colour (defaulting to the theme's border colour), opacity, and shadow (Soft / Medium / Strong). e2e: P2-8._
9. ✅ **Block animation**: On Appear and On Hover with 4–6 presets. — _Done 2026-11-28: **On appear**: Fade up (default), Fade, Zoom in, Slide in, None. **On hover**: Grow, Lift, Glow, Dim. They play on the site and now also in **Preview**, which runs the reveal observer in its frame instead of forcing everything visible. The editing canvas keeps blocks still, and reduced motion turns them off. e2e: P2-9._
10. ✅ **Context-aware block toolbar** (link on Image/Button, style on Button, align on Text/Image). — _Done 2026-11-28: a Button gets **Button style**, **Button alignment** and **Link** on its toolbar; an Image gets **Link**. The link popover lists the site's pages (P1-4). Text alignment is in the text toolbar. Also fixed: a selected block's toolbar layer now sits above its neighbours', because a menu opening over the next block sent the click there. That also affected the existing ▾ menu. e2e: P2-10._
11. ✅ **Section height S / M / L / fill-screen** and vertical alignment in the section panel. — _Done 2026-11-28: **Height** Auto / S / M / L / Screen (40 / 60 / 80 / 100 % of the window, correct on the canvas through `--canvas-vh`) and **Vertical alignment** now sit under Width; before, they were hidden in a collapsed "Design" group. Older pixel minimums show as "Custom". e2e: P2-11._
12. ✅ **Themed section-template thumbnails** with several variants per category. — _Done 2026-11-28: the thumbnails already rendered live in the site's theme. Added **colour variants** using the section themes: Welcome · Dark, Three features · Tint, Quote · Accent, Stories · Dark, Image and text · Dark, Upcoming events · Tint, FAQ · Tint, Two columns of text · Lightest. Each sits next to its base; the section is named after the base. e2e: P2-12._
13. ✅ New blocks: **Shape**, **Scrolling text**, **Newsletter**, **Embed by URL**, **Search**. — _Done 2026-11-28 (`site/MoreBlocks.jsx`):_
    - _**Shape**: rounded, rectangle, circle, pill, triangle, diamond or blob, in any colour._
    - _**Scrolling text**: speed, direction, size and separator. It pauses on hover, and is still while editing and with reduced motion._
    - _**Newsletter**: a **placeholder** for now (decided 2026-11-28). The form is real but stores nothing. The editor marks it "Not connected yet", and the site says sign-up isn't open yet._
    - _**Embed** (by URL): YouTube, Vimeo, Spotify, SoundCloud, Loom and Google Calendar / Docs embed links become players; anything else shows as a link card. Custom HTML stays in the Code block._
    - _**Search**: a search box over **published** pages (published snapshots only, never drafts; pages hidden from navigation are skipped), served by the new public, read-only `GET /api/web/search`._

    _Each has a picker glyph, settings and defaults. e2e: P2-13._
14. ✅ **Video upload** and custom thumbnail; Audio title/artist/download. — _Done 2026-11-28: the Video block takes an uploaded **MP4 / WebM** (up to 50 MB, the asset limit) or a YouTube / Vimeo link, plus a **Thumbnail**. A file plays with the thumbnail as its poster; a link shows the thumbnail with a play button and loads the player on click. Audio gets a **Speaker** line and an optional **Download** link. e2e: P2-14._

### P3 — polish

15. ✅ ~~Light chrome theme~~; shadows over borders; real tooltips. — _2026-11-28. **Light chrome: not needed.** The editor already follows the admin theme; it looked dark only because the account was on the dark theme. **Tooltips** (`EditorTooltips.jsx`): every `title` on the editor's own controls (top bar, rail, panels, and the toolbars drawn on the canvas) shows as a quick dark pill on hover or keyboard focus. The native tooltip is held back while it shows and the `title` comes back after. Iframes are left alone (their title is their accessible name), and so are titles in site content. Shadows: the popovers added in P1/P2 use soft shadows. e2e: P3-15/16._
16. ✅ Demo content in empty data blocks. — _2026-11-28: an empty Image shows a neutral sample photo, so the layout reads like the finished page, with the "+ Add image" chip on it. Editor controls still never pass for site content (UX plan 2.5), and the site shows nothing. Section-picker thumbnails already used sample photos (P5.4). e2e: P3-15/16._
17. ✅ "Unreviewed mobile changes" dot on the device toggle. — _2026-11-28: when a desktop edit adds, removes, moves or re-columns blocks, **Mobile** gets a dot (and "has layout changes you haven't checked" in its name) until you open it. The check counts blocks, their columns and their reading order, not row numbers, which auto-fit nudges on its own. e2e: P3-17._
18. ✅ **View Layouts** (generated re-arrangements). — _2026-11-28: **Layouts** in the section toolbar shows the section's blocks re-arranged as Stacked, Centred, Two columns, Three columns, Feature on the left and Feature on top (`fluid/layoutVariants.js`). Each is drawn as a small schematic and only offered when it differs from the current layout; it keeps every block, its height and its reading order, with no overlaps (unit-tested). One click applies it, and a column-mode section gets a matching column count. **Fixed along the way:** one Undo now reverts a change *and* the blocks re-fitting their height after it. Automatic fits fold into the last history step; before, the first Undo only undid the fit. e2e: P3-18._
19. ✅ Section divider shapes; Map styling; Accordion icon options. — _2026-11-28:_
    - _**Bottom edge** (section settings): Slant, Curve, Wave or Zigzag, with a height. It's drawn with a CSS mask; on the site the section tucks over the next one so its background fills the cut, and on the canvas it doesn't, so the next section's controls stay reachable._
    - _**Map**: an address alone now shows a Google map (the public embed, no API key), with zoom, Map / Satellite, black-and-white, height and an optional "Get directions" link._
    - _**Accordion**: icon (Chevron, Plus, Arrow, None) and its side, lines between questions, row spacing, and **one answer open at a time** (the native exclusive `<details name>`)._

    _e2e: P3-19._
20. ✅ Fix the nested `<button>` warning in the Outline panel. — _Checked 2026-11-28: it doesn't reproduce on the current Outline (rebuilt in the UX plan's Phase 5): no `button button` in the editor or canvas, and no React nesting warning, on a fixture page or on `home` (read-only), with rows selected or being renamed._

### Not recommended

- Squarespace's Save-publishes model, its overlapping drop position, its one-click jump into global header/footer editing, and its mixed legacy modals.
- Sell, Menu, Chart, Tag Cloud, RSS, Archive and the restaurant/music integrations — out of scope for this site.

---

## 11. Not done yet — carried over from the web-editor UX plan

`docs/web-editor-ux-plan.md` (Phases 0–5) is implemented. These items from it are open, and they feed into the roadmap above (§10):

| Item | From | Status | Roadmap overlap |
|---|---|---|---|
| **Hover preview in Add Block** — a larger rendered preview of a block when its picker row is hovered | Plan 4.2 (marked optional) | Not built | §10 P3-16 (demo content) uses the same live-render idea |
| **"+" between section-rail bars** to add a section from the rail | Plan 1.5 | Dropped 2026-11-28: the rail was removed; the canvas "+ Section" tabs cover it | §10 P1-5 (section controls on hover) |
| **Pixel diff of published pages** after the section-width change | Plan Phase 3 "Done when" | Not run. Pages are unchanged by construction (only Standard / Custom sections in the new width model are affected; covered by `site/sectionWidth.test.js`); D2 moved the header's content row by about 4px | — |
| **Glyph test over every editor icon** | Plan Phase 4 "Done when" | Partial: the unit test covers the Add Block glyphs (unique, no Lucide); the one-glyph-one-meaning rule is in THEME.md | §8 |
| **Settings on demand** (floating panel beside the selection, pin to dock) | Plan 5.6 | Dropped under D7 (2026-11-27); reversed 2026-11-28 (popover with a pin); **settled 2026-12-23**: one layout, the settings open beside the page when asked for and stay until closed | §10 P1-1, done |
| **New blocks fill their section's width** | Plan 3.5 / D6 | **Replaced 2026-11-28**: every page block inserts at its natural size; only Parallax hero, Slideshow, Scrolling text and Gallery fill the width | §10 P1-2 |
| V7: hidden admin-nav tab stops before the editor | Plan §9 (from UI review 2) | Open | — |
| V8: Header & Footer colour fields | Plan §9 (from UI review 2) | Open; colours now open from the canvas ("Header bar settings") | §2 Canvas |
| SEO description in Page settings | Plan §9 | Open; needs a `WebPage` column (migration) | — |
| Cropping inside the image dialog (U33 remainder) | Plan §9 | Open | §7 Image (shape masks) |
| Production `WEBSITE_NODE_DEFAULT_VERSION` still `~22` | Ops, 2026-11-28 | Done: both slots `~24` (production set by hand) | — |

## 12. State left behind

- **Squarespace TEST page:** saved with one section containing a text block ("Editor comparison sandbox") and a default "LEARN MORE" button. Header, footer and Site Styles were opened but not changed.
- **Service Hub:** `home` was only viewed and selected, never edited. The temporary page `sqsp-compare` was deleted.
