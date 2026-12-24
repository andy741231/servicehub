# Handoff: two screens that handle a failed load badly

_Written 24 December 2026. Neither fault is fixed yet. Both were reproduced in the browser with made-up answers._

**In short:** when their data can't be loaded (server restarting, database away), Styles can overwrite the site's colors and fonts, and My Profile breaks with a technical error. Fix Styles first, because it can lose data.

Both faults are older than the sign-in fixes of 24 December. Those fixes make them a little easier to meet: someone whose sign-in can't be renewed because the server is away now stays on the page, where they used to be sent to the sign-in page.

## 1. Styles can overwrite the site's styles

**Where:** `client/src/pages/web/Styles.jsx`, the `.catch` at line 121. Address: `/hub-admin/web/styles`.

**What happens:** when `GET /api/web/styles` fails, the screen fills in `DEFAULT_TOKENS` as if they were the site's own styles, and says nothing. As soon as one value is changed, Save is on. It sends the whole set, and `updateSiteStyles` in `server/src/controllers/webStyles.js` replaces everything stored. The site's own colors, fonts and palette are gone.

**Reproduce:** answer `GET /api/web/styles` with a 500, change one color, press Save, and look at the body of the `PUT`: all the built-in values are in it.

**Suggested fix:** show no form until the real styles are there. On a failure, show a short message with "Try again", as `Assets.jsx` does (`failed` and `load`, message at line 226). `MenuStrip.jsx` has the same rule in its comment above `load`.

**Keep:** a site that has never saved styles gets a good answer without `tokens`. The built-in ones are right there, and can be saved.

**Done when:**
- after a failed load there are no fields and no Save button, only the message and "Try again"
- "Try again" loads the real styles
- a site without saved styles still starts with the built-in ones

## 2. My Profile breaks

**Where:** `client/src/pages/directory/MyProfile.jsx`. Addresses: `/directory/me` (church members) and `/hub-admin/directory/me` (admin).

**What happens:** when the record can't be loaded, the `.catch` (around line 80) sets an error text and ends the loading state, but `member` is still `null`. The page then reads `member.photoUrl` (line 158) and fails. The person sees "Unexpected Application Error! Cannot read properties of null (reading 'photoUrl')". The error text is never seen. Nothing is saved, so nothing is lost.

**Reproduce:** answer `GET /api/directory/auth/me` with a member and `GET /api/directory/me` with a 500, then open `/directory/me`.

**Suggested fix:** before the main `return`, next to the `notLinked` case, show a short message with "Try again" when there is no `member`. `DirectoryDashboard.jsx` already does this with `EmptyState`. Don't show the form with empty values instead: saving it could blank the person's record.

**Done when:**
- a failed load shows the message and "Try again", at both addresses
- "Try again" opens the profile
- a 404 still shows "No directory record linked to your account"

## Tests

Add one Playwright test for each screen, with a made-up API: fail once, check the message, press "Try again", check the real data. For Styles, also check that no `PUT` was sent. `e2e/sign-in-check.spec.mjs` shows how the answers are made up.

```powershell
$env:E2E_USERNAME='admin'; npx playwright test -c e2e/playwright.config.mjs <name>
```

- Tests must not save to the database. Don't run `web-editor.spec`, `editor-ux-3.spec`, `ui-findings.spec` or `web-editor-lifecycle.spec`.
- Check both screens in light and dark mode, and with the keyboard.
- Keep each file's line endings.

## Everything else that was checked

All 30 screens were opened with their data failing. Only these two do harm. Minor: Search and Payment reconciliation show "nothing found" when loading failed. Some Forms and Email screens do something similar, but both apps are on hold.

## State of the checkout

Branch `web-editor-ux-polish`. The sign-in fixes are finished but not committed, and the checkout also holds uncommitted web editor work. Don't reset, stash or overwrite anything. When this was written, `Styles.jsx` and `MyProfile.jsx` had no uncommitted changes.
