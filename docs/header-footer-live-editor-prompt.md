# Prompt — Header & Footer editor: make it a live editor

You are working in the **Service Hub** repo (`C:\Users\andy7\CascadeProjects\servicehub`).
Read `agent.md`, `THEME.md`, `.devin/skills/web/SKILL.md`, and `docs/web-editor-plan.md`
before starting. This task is editor-side only; public output must stay pixel-identical.

## Safety rules

- Never open, edit, or publish real site pages (`home`, `about`, etc.) — the
  header/footer endpoint persists drafts to the `home` page's `header`/`footer`
  fields; saving is the only mutation that should happen.
- Intercept image uploads (`POST /api/web/assets`) in tests — nothing hits blob storage.
- Never run `npm ci`. Do not push. Work on a new branch.

## Current state

`client/src/pages/web/HeaderFooter.jsx` (~587 lines) is a **form-based** editor:
tab switcher (Header | Footer), field panels for logo/site name/logo image/width/
height/padding/margin + `styles` colors; footer section cards
(`contact-info` | `text` | `links`) + copyright + colors; Save / Publish
(`POST /web/:slug/publish-header-footer`); a "Live on the site" status chip.

Its two "Live preview" strips (~L361 header, ~L519 footer) are **hand-rolled
approximations** — a div with the logo image + text — they don't render the real
nav, CTA, mobile menu, footer sections, or the actual component markup.

## Goal

Turn the preview into a **live editor**: the real site chrome components, rendered
with the real theme, editable in place — the same WYSIWYG contract the page editor
has with the public renderer.

### 1. Live preview stage (real components)

- Replace the hand-rolled strips with `<SiteHeader pageData={draft} sticky={false}/>`
  and `<SiteFooter pageData={draft}/>` from `client/src/site/SiteChrome.jsx`.
- `pageData` = `{ title, header, footer, nav }` built from the editor's draft
  state. `GET /web/admin/:slug` already returns `{ header, footer, siteStyle, nav,
  headerFooterLive }` — use the returned `nav` (falls back to `header.navigation`
  inside SiteHeader).
- Wrap the stage in the same `.public-site` theme scope the canvas uses
  (`siteTheme.js` applies `siteStyle.tokens` → CSS vars) so colors/fonts match
  the public site exactly. The editor's own chrome must not be affected — use
  the `.site-editor` / `.site-editor-chrome` pattern already in `index.css`
  (the unlayered editor-canvas block at the end of the file).
- Preview must update live as the draft state changes (it already re-renders —
  just feed it the draft objects).

### 2. Editable on the canvas

Make the preview itself the edit surface — click-to-edit, like the page canvas:

- Reuse the machinery the editor already has: `site/fields.jsx` editable
  primitives (`Text`, `Link`, `ListAdd` item add/remove), `InlineTextEditor.jsx`
  floating format toolbar, `siteEditBridge.jsx` for wiring fields → commit path.
- Editable surface, at minimum:
  - **Header:** logo text (inline text), CTA label + href, nav item labels +
    hrefs, nav item add/remove/reorder (only if `header.navigation` is the
    source — `pageData.nav` is derived from Pages and is **display-only** here;
    don't build nav management, show the real nav for context).
  - **Footer:** section title/content/links inline, add/remove/reorder sections
    (the three types that already exist), copyright text.
- Selection chrome consistent with the page editor: dashed outline while
  editing, type label on hover, Escape commits and deselects, `isTypingTarget`
  guards for shortcuts.
- Fields not naturally inline-editable (logo image upload, width/height, padding/
  margin numbers, bg/text colors) stay in the form panels — that's expected.
  Decide whether panels become a right-side inspector for the clicked element or
  stay below the stage; keep it simple.

### 3. Breakpoint preview

- Add the shared `components/builder/BuilderBreakpointSelector` (it's already
  shared with Forms/Email — restyling it affects those apps; just embed it) so
  the stage can be viewed at desktop / tablet / mobile widths.
- At mobile width the real header collapses to the hamburger menu — the preview
  must let it open (`SiteHeader` keeps `mobileOpen` internally; verify it's
  clickable inside the stage).

### 4. Keep the contract intact

- Draft state, `isDirty`, Save, Publish, Reset, and the "Live on the site" /
  "Saved, not live yet" status chip all stay exactly as they are — this is a
  rendering + editing-surface change, not a data-flow change.
- The header/footer are site-wide: remind in UI where users are editing
  (existing copy is fine).

## Files

- `client/src/pages/web/HeaderFooter.jsx` — the editor (rewrite its render)
- `client/src/site/SiteChrome.jsx` — `SiteHeader`, `SiteFooter` (props:
  `pageData`, `sticky`, `currentPath`)
- `client/src/site/fields.jsx`, `siteEditBridge.jsx`, `InlineTextEditor.jsx` —
  inline-edit machinery (`editor/`)
- `client/src/site/siteTheme.js` — theme scope
- `client/src/index.css` — unlayered `.public-site .site-editor-chrome` block
  at the bottom (editor-chrome-inside-site styling already solved)
- `client/src/components/builder/BuilderBreakpointSelector.jsx` — breakpoints
- `server/src/controllers/web.js` — `loadSiteContext()` for what `admin/:slug`
  returns

## Verify

1. Preview matches the public site: screenshot the live header/footer on a
   published page vs. the editor stage at the same width — must be identical.
2. Desktop + mobile widths; open the mobile menu in the preview.
3. Edit inline (logo text, a footer link, copyright), Save, confirm the change
   on the public site; Publish flow unchanged.
4. `npm -w client run build` and `npm -w server test` pass; `npm run e2e` green
   (add a HeaderFooter smoke case if cheap — don't over-invest, the page has no
   existing e2e coverage).

## Report back

- What's inline-editable vs. left in the form panels, and why.
- Screenshots of the new stage at desktop + mobile.
- Verification results and anything deferred.
