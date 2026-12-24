# Email: what's left to do

_Written 22 December 2026. Email work is on hold while the web editor comes first. Start here when it resumes._

**In short: don't send a real campaign yet.** Items 1 to 6 come first, and the template Builder can't save anything.

**One thing can start now, without any programming:** the DNS records for `churchinhouston.org` (item 2). Someone else has to add them, so it may take a while.

How each item was checked is in brackets: **[tried]** means it was reproduced with made-up data, **[code]** means it was read in the code but not tried. File paths are relative to `client/src/pages/email/` unless they start with `server/`.

## Must be fixed before a real campaign

1. **There is no way to unsubscribe.** Emails carry no unsubscribe link, and nothing in the app can mark someone as unsubscribed. Bulk and marketing email generally has to offer this by law, along with a postal address in the email, and Gmail and Yahoo expect it from bulk senders. Check which rules apply to these emails. People marked "unsubscribed" in the database are already left out when sending, so what's missing is the link, the page behind it, the postal address and a button for staff. [code: `server/src/services/emailService.js`, `server/src/controllers/email.js`]

2. **The sender address is a temporary one from Azure.** Emails come from `donotreply@…azurecomm.net`, which may land in junk. Microsoft lists its limit as 5 emails a minute and 10 an hour, and it can't be raised, so even a small list goes over it. (`startup.md` says 100 a day; go by Microsoft's page.) The plan was to use `serviceoffice@churchinhouston.org`. That needs DNS records from whoever manages the domain, listed in `startup.md` under "Custom Domain Setup". On 22 December 2026 Azure still showed all of them as not started.

3. **People can be skipped without anyone noticing.** If some emails in a campaign fail, they are counted as "bounced" and the campaign is still marked Sent. A sent campaign can't be sent again, so those people never get it. The sending limits make this likely. Your own domain is better but limited too: 30 a minute, and people report 100 an hour. Needed: slow down to the limit, try the failed ones again, and show who didn't get it. Ask Microsoft for a higher limit early: it can take up to 3 days. [code: `server/src/services/campaignSender.js`]

4. **A long list will show an error while it's still sending.** Send Now sends every email before it answers, and Azure cuts off a request after about 4 minutes. Sending continues, but the screen says it failed. Needed: start the sending, answer right away and show progress. Do this together with item 3. [code: `sendCampaign` in `server/src/controllers/email.js`]

5. **Anyone who can sign in can use email.** The menu hides Email from people without access, but the server only checks that they are signed in. They could still read the lists or send a campaign. The website part already has the right check: `requireAppAccess('web')` in `server/src/routes/web.js`. [code: `server/src/routes/email.js`]

6. **Sending a real campaign hasn't been tested.** All tests use a fake email service. When the items above are done, send one campaign to a list with only yourself on it, and look at it in Outlook, Gmail and on a phone.

## Template Builder

7. **Saving a template always fails.** The code that turns the blocks into an email now takes a moment to finish, and the Builder doesn't wait for it. It sends an empty value, and the server refuses it. The local database has no templates at all. Fix: wait for `compileEmailHtml` in `builder/EmailBuilder.jsx`. [tried]

8. **"Open email-safe HTML preview" doesn't open anything.** It has the same cause as item 7, and browsers also block this kind of link. Show the preview inside the page instead. [tried]

9. **Choosing a template in a campaign strips its design.** The campaign's text editor only keeps simple text, so pictures, columns, buttons and colours are gone as soon as the template is chosen, before anything is typed. In the test, a template with a picture and 8 layout tables came out with none. This needs a decision, see below. [tried]

10. Smaller things in the Builder: [code]
   - "Published" and "Draft" make no difference: campaigns list every template.
   - The button always says "Save draft", also for a published template.
   - Leaving the page with unsaved changes gives no warning.
   - A failed save shows only a status, not the reason.
   - Text is edited as raw HTML, and pictures need a web address: there is no upload.

## Campaigns

11. **Emails over about 100,000 characters can't be saved**, and the message is only "Something went wrong!". It's the server's limit on the size of a request, `small` in `server/src/middleware/jsonBody.js` (pages of the website have their own, larger one). The server now answers 413 with a reason; the email screens don't show it yet. [code]
12. **Preview shows `{{name}}`** instead of an example name. [code]
13. **There's no "send me a test" on the campaign screen.** The separate Test Email screen sends its own text, not the campaign. [code]
14. **The buttons still work on a campaign that was already sent.** The server refuses, so nothing goes out twice, but the screen should not offer it. [code]

## Mailing lists

15. **You can't see who is on a list**, or correct, remove or unsubscribe one person. The server can already list and delete people; the screen is missing. [code: `MailingLists.jsx`]
16. **"Export" does nothing.** [code]
17. **The three-dot buttons do nothing**, on the lists and on the campaign table. [code]
18. **"Add Email" accepts someone who is already on the list**, and doesn't check the address on the server. A campaign still emails each address once. [code]
19. **Errors are hidden.** If creating or deleting a list or adding a person fails, the screen says nothing. [code]
20. **The subscriber count includes people who unsubscribed.** That is why Send Now says "up to". [code]

## Figures

21. **Delivered, opened, clicked and unsubscribed always stay at 0**, because nothing receives those events from Azure. The open rate on the dashboard is therefore always 0%. Either connect them or hide them. [code]
22. **The analytics page has made-up example figures in its code** (1,250 sent, 890 opened). Take them out so they can never be shown as real. [code: `CampaignAnalytics.jsx`]

## Switching on scheduled sending

The code is ready, but it's off everywhere. When it's needed, and after items 1 to 6:

1. Deploy the code. The deploy also updates the database for long emails (`20261222_campaign_body_nvarchar_max`).
2. In production, look at campaigns already marked Scheduled. Times saved by the old code are 5 or 6 hours too early.
3. In Azure, add `EMAIL_SCHEDULE_ENABLED=true` to production only, as a **slot setting**. Staging and this computer use the same email account, so they must not have it.

## Decisions to make first

- **Item 9: how should a campaign use a Builder template?** Suggestion: a campaign made from a template opens in the Builder, and the simple text editor stays for plain emails.
- **Item 21: are open and click figures wanted?** They mean tracking the people who get the emails. If not, hide those figures.
- **Item 4: a separate sending queue, or sending from the server itself?** The blueprint asks for a queue. The scheduler that exists now may be enough for small lists.

## Suggested order

Ask for the DNS records now (item 2). When work resumes: 5 and 7 first, as they are small and stand alone. Then 3 and 4 together, then 1, then 9 with 8, and 6 as the last step before real use. The rest can follow in any order.

## Already done, not committed yet

Creating a campaign and importing a CSV file no longer crash. Send Now asks first, saves first, and emails each person at most once. Emails over 1,000 characters work. `{{name}}`, `{{firstName}}`, `{{lastName}}` and `{{email}}` are filled in, also in the subject line. Scheduled sending is written but switched off.

- Tests: `server/tests/campaignSending.test.mjs`, `server/tests/emailImport.test.mjs`, `e2e/email-screens.spec.mjs`. They don't cover the Builder, templates or figures.
- Full design: [`.devin/skills/email/SKILL.md`](../.devin/skills/email/SKILL.md). It describes the goal, not what exists today.
- Azure's limits: [Service limits](https://learn.microsoft.com/en-us/azure/communication-services/concepts/service-limits) and [asking for more](https://learn.microsoft.com/en-us/azure/communication-services/concepts/email/email-quota-increase).
