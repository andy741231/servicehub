# Prompt — Web editor UX polish: chrome states, block cut/paste, style copy/paste

You are working in the **Service Hub** repo (`C:\Users\andy7\CascadeProjects\servicehub`).
Read `agent.md`, `THEME.md`, `.devin/skills/web/SKILL.md`, and `docs/web-editor-plan.md`
before starting. The active editor is the Fluid Engine — `client/src/pages/web/editor/`
with the canvas in a same-origin iframe rendering `client/src/site/` components.

This task has 4 parts — all editor-side; public output must stay pixel-identical.

## Safety rules

- Never open, edit, or publish real site pages (`home`, `about`, etc.). Use
  `createFixturePage()` / `deleteFixturePage()` from `e2e/helpers.mjs`.
- Intercept image uploads (`POST /api/web/assets`) so nothing hits blob storage.
- Never run `npm ci`. Do not push. Work on a new branch.

## Context: current chrome model

**Section chrome** (`fluid/FluidSection.jsx`) — gated by
`chromeVisible = (isHovered || selected) && !hasSelectedBlock` (~line 307),
identical for hover and selected:
- "Add section above" pill centered at `top: -14` (~L435–448)
- "Add Section" pill centered at `bottom: -14` (~L546–558)
- Top-left cluster: settings/type menu/Add Block · Top-right: hide/duplicate/delete

**Block chrome** (`fluid/FluidBlock.jsx`):
- Hover: primary type label at `top: -24` + 2px solid outline (~L320–324, 382–389)
- Selected: same solid outline + toolbar at `top: -46` + drag handle + resize handles
- Editing: dashed outline

---

## 1. One "Add section" affordance per boundary — hover wins

**Bug:** section i's bottom pill (`bottom: -14`, calls `onAddSectionBelow(i)`) and
section i+1's top pill (`top: -14`, calls `onAddSectionBelow(i)` — the same slot)
both render at the shared boundary. When i is selected and i+1 is hovered (or the
reverse), the two identical pills paint on top of each other.

**Requirement:** exactly one Add-section affordance per inter-section gap at any
moment. When an adjacent pair mixes selected + hovered, the **hovered** section's
affordance wins.

Implementation is your call — e.g. suppress the selected-but-not-hovered section's
boundary pills while another section is hovered (needs a hovered-section signal at
the level that renders all sections — `FluidSection` instances can't see each
other), or dedupe by rendering only one pill per gap (the first section still
needs its own "add above" pill since nothing sits above it). Keep pills aligned on
the boundary so a cursor moving onto the pill finds the same affordance, not a
flicker. Make sure the existing `hasSelectedBlock` chrome suppression also covers
the pills.

## 2. Rework hover vs. active states — complementary, not competing

Today hover and selected show the *same* full section chrome, and block/section
chrome collide (a block toolbar at `top:-46` overlaps the section's top-left/
top-right clusters when the block sits near the section top — `chromeInside`
only handles `sectionIndex === 0 && rowStart <= 1`). Reconsider the model around:

- **Hover = preview** — thin/soft outline + type label only, no action chrome.
- **Active/selected = actions** — full toolbar, handles, pills.
- **One action-chrome owner at a time** — a hovered block inside a
  hovered/selected section shouldn't stack block label + block outline + all the
  section toolbars. Selected state may keep its outline for context but yields
  interactive chrome to whatever is hovered. Decide the exact precedence
  (hover block > selected block > hovered section > selected section is a
  reasonable order) and document it in code comments.
- Hover state must be visually distinguishable from selected (softer tone —
  not the same primary outline that means "this is active").
- Fix the block-toolbar/section-chrome collision near section tops (extend
  `chromeInside` or reposition).
- Preserve: 44px-ish touch targets on toolbar buttons, z-2000 section chrome
  above block overlays, `pointer-events: none` on hover labels, Escape
  selection-walk (text → block → section → none), and `isTypingTarget` guards.

## 3. Cut & paste blocks between sections

- In-app clipboard (React state on `WebEditor` — do **not** touch the OS
  clipboard: no permissions needed and we don't clobber the user's data).
  Store a deep clone of `{ type, content }`.
- **Cut** (`Ctrl+X` on selected block(s), and a menu item for discoverability):
  copy then remove — reuse the delete path so the same undo toast applies.
  Multi-select aware if `selectedBlockIds` holds more than one.
- **Paste** (`Ctrl+V`): insert into — in order — after the selected block's
  position in its section; else into the hovered/selected section using the
  normal add-block placement (column-mode sections get the next free column
  slot via `columnLayout.js`); else appended to the last section. After paste,
  select the new block and show a brief toast/highlight.
- Existing helpers to build on: `addBlockToSection` (~L727),
  `duplicateBlock` (~L836), `moveBlockToSection` (~L857),
  `editorUtils.duplicateBlock` clone (~L189), `handleKeyDown` (~L442 — already
  listens on `document` + `canvasDoc`, with `mod` and `isTypingTarget`).
- Cut must work across sections; pasting into the same section is effectively
  a move. Cutting the last block from a section leaves the empty-section UI
  intact.

## 4. Copy & paste block style

"Style" = `block.style` (`content._style`), the keys the inspector's Design tab
writes via `onStyle` (`EditorInspector.jsx` `BlockDesign` ~L200):
`backgroundColor`, `color`, `paddingTop`, and the heading controls for
`HEADING_BLOCKS` — enumerate the file for the full key list.

- **Copy style** — stores a deep clone of the selected block's `style` in a
  separate style-clipboard state (independent of the block clipboard; survives
  until replaced or the editor unmounts).
- **Paste style** — replaces the target block's `style` object through the same
  `onStyle`/update path so it's a single undo step. Keys the target doesn't
  render are inert — paste the whole object; don't filter by target type.
- Affordance: "Copy style" / "Paste style" items in the block toolbar's
  overflow/more menu (paintbrush/Format-Painter metaphor; "Paste style"
  disabled until a style exists in the clipboard). Optional shortcuts
  (e.g. `Ctrl+Alt+C` / `Ctrl+Alt+V`) — check for conflicts with existing
  shortcuts first (Ctrl+S/Z/Y/P, G, Delete, arrows, Ctrl+X/C/V if you added
  them above) and document whatever you choose in the keyboard-help dialog
  (`EditorDialogs.jsx`).

---

## Verify

1. Fixture page only. Manually verify: single Add-section pill at every
   boundary incl. selected+hovered adjacency; hover→select transitions show
   preview then action chrome; cut/paste within + across sections incl. a
   column-mode section; paste style across different block types.
2. Add e2e cases in `e2e/web-editor.spec.mjs` for the boundary-pill dedupe and
   the cut/paste + paste-style flows; keep existing tests green (`npm run e2e`).
3. `npm -w client run build` and `npm -w server test` pass.
4. Public parity: no `client/src/site/` behavioral changes expected; spot-check
   a published fixture page.

## Report back

- The final hover/selected precedence model you implemented (one short section,
  with the reasoning).
- Before/after description or screenshots of the boundary-pill fix and the new
  hover vs. active styling.
- Which clipboard affordances/shortcuts shipped, and any conflict you found.
- Verification results (e2e, build, server tests) and anything deferred.
