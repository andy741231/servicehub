# Handoff: two screens that handle a failed load badly, and a deployment that can be refused

_Written 24 December 2026. None of the three is fixed yet. The two screens were reproduced in the browser with made-up answers; the deployment really failed once._

**In short:** when their data can't be loaded (server restarting, database away), Styles can overwrite the site's colors and fonts, and My Profile breaks with a technical error. Fix Styles first, because it can lose data. Separately, a deployment sometimes stops because the database refuses GitHub's machine (item 3); that needs an Azure Owner, so ask early.

Both screen faults are older than the sign-in fixes of 24 December. Those fixes make them a little easier to meet: someone whose sign-in can't be renewed because the server is away now stays on the page, where they used to be sent to the sign-in page.

## 1. Styles can overwrite the site's styles

**Where:** `client/src/pages/web/Styles.jsx`, the `.catch` after `api.get('/web/styles')`. Address: `/hub-admin/web/styles`.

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

## 3. A deployment can be refused by the database firewall

**Where:** `.github/workflows/azure-deploy.yml`, the "Apply database migrations" steps in `deploy-staging` and `deploy-production`.

**What happens:** the firewall of the Azure SQL server `houstonservice-test` lets in machines inside Azure and a few saved addresses. GitHub sometimes runs a job on a machine outside Azure. The database then answers "Client with IP address … is not allowed to access the server", and the deployment stops. It happened on 24 December 2026 ([run 51628921611](https://github.com/andy741231/servicehub/actions/runs/51628921611), first attempt, region `us-west-2`). The live site stays on its old version, because migrations run before anything is deployed.

**Until it is fixed:** choose "Re-run failed jobs" on the run's page. It usually gets another machine; the second attempt went through.

**Lasting fix:** each of the two jobs lets its own address in, just for the time it needs.

**Step 1, needs an Azure Owner.** The Azure identity `github-servicehub-deploy` exists and already trusts `main`, but has no role yet. Our own account is only a Contributor and can't give it one. Ask an Owner for a custom role on the SQL server `houstonservice-test` with only these actions:
- `Microsoft.Sql/servers/firewallRules/read`
- `Microsoft.Sql/servers/firewallRules/write`
- `Microsoft.Sql/servers/firewallRules/delete`

The identity's ids are in `startup.md`, under "Emergency rollback / future zero-downtime OIDC swap". That section asks an Owner for another role too, so ask for both at once.

**Step 2, in GitHub.** Add the repository variables `AZURE_CLIENT_ID`, `AZURE_TENANT_ID` and `AZURE_SUBSCRIPTION_ID`. No password is needed.

**Step 3, in the workflow.** In both jobs (a draft, not tried yet):

```yaml
    permissions:
      contents: read
      id-token: write # to sign in to Azure
    env:
      FIREWALL_RULE: github-${{ github.job }}-${{ github.run_id }}-${{ github.run_attempt }}
    steps:
      # before the first step that uses the database
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - name: Let this machine in to the database
        run: |
          IP=$(curl -fsS -4 https://api.ipify.org)
          az sql server firewall-rule create -g App-Services-And-Related -s houstonservice-test \
            -n "$FIREWALL_RULE" --start-ip-address "$IP" --end-ip-address "$IP" -o none

      # right after the migrations
      - name: Close the database again
        if: always()
        run: az sql server firewall-rule delete -g App-Services-And-Related -s houstonservice-test -n "$FIREWALL_RULE"
```

**Watch out:**
- A new firewall rule can take up to 5 minutes to work. The migration steps must try again for that long: staging tries twice, 30 seconds apart, and production only once.
- The "Resolve any failed migrations" steps use the database too, and hide their errors (`|| true`). Put the new steps before them.
- Check that `DATABASE_URL_PROD` points at the same server. `houstonservice-test` is the only one our account can see, but the secret itself can't be read. If it is another one, the role and the rule are needed there too.
- Keep the rule `AllowAllWindowsAzureIps`: the live site itself probably reaches the database through it.
- Don't open the firewall to all addresses instead.
- Every push to `main` deploys to the live site, a change to the workflow too.

**Done when:**
- a deployment goes through, and its log shows the rule being made and removed in both jobs
- no `github-…` rule is left on the server afterwards, also when a migration failed

## Tests for the two screens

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

The sign-in fixes and the web editor work are committed, and all branches are merged into `main`, which is pushed and live (24 December 2026, `139c8e8`). `Styles.jsx` now also keeps theme keys it does not edit, such as `buttons`; keep that when fixing item 1.
