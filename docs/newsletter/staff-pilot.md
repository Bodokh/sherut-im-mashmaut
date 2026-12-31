# Newsletter Studio in Sherut

The staff application supplies Clerk identity, organization permissions, brand assets, PostgreSQL transactions and HTTP routes. The independent `@local/newsletter-studio` package supplies the editor, renderer, draft storage, audience, campaigns, reports and MCP tools.

## Installing a Studio release

For a published release, run `npm run newsletter:sync -- --release 0.9.0` from Sherut, substituting the desired version. For an unpublished build, use the local source instructions below. The GitHub CLI needs read access to [Studio releases](https://github.com/Bodokh/newsletter-studio/releases). The command checks the archive against the release’s `SHA256SUMS`, verifies its package name and version, then installs it under a filename containing the version and a digest prefix. Review the [local checks](#local-checks) and commit the updated `vendor` archive, `package.json` and `package-lock.json` together. CI and deployment use `npm ci` without GitHub credentials or a Studio checkout.

For package development, place the newsletter-studio repository next to this checkout, run `npm ci` in it, then run `npm run newsletter:sync` in Sherut. For an alternate checkout, run `npm run newsletter:sync -- /absolute/path/to/newsletter-studio`. Restart the development server after changing the package.

Use the host migration runner for migrations 019 through 026, which include the package tables and preserve previous drafts. Version 0.3.0 adds a partial index for matching early receipts to in-flight sends in migration 026 (package migration 008). Apply the host copy once through the host ledger.

## Contacts and SMS in 0.7.0

Active CEOs and communications managers can open Contacts and lists or SMS in the Studio. Migration 038 keeps existing managers on email-only access. A CEO must explicitly grant a communications role before a manager can access phone numbers and paid messages. Inactive Staff memberships override both grants. Staff-only SMS and mentoring reminders retain their existing permissions, workers and audience. Mentee service stage is optional and independent of service type. It never subscribes anyone to a list.

Run migrations 027 (mentoring stage), 028 (shared directory) and 029 (SMS) before deploying this version. The directory links existing subscribers by organization and subscriber ID. Check contact counts against nonarchived subscribers and review the migration lock window on a database copy before release. Saving a new contact manually records the signed-in staff member’s approval for the supplied phone number and email address. Only enter contacts who have agreed to those channels. The Subscribers form applies the same approval to a new email address. No confirmation message is sent. Edits and existing opt-outs or suppressions are unaffected. Public signup still requires confirmation. A contact imported from the phone, vCard, CSV or XLSX starts without new consent. Record the basis for imported SMS permission separately. SMS opt-outs follow the normalized number across lists and imports.

See [Micropay configuration and delivery receipts](micropay.md) before enabling live delivery. The scheduled time is when processing can start. Each one-minute cron invocation processes up to eight live destinations, leaving headroom for ten-second provider timeouts. Budget about an hour for a 500-person campaign with a single recurring worker. Verify the provider's actual tariff and capacity before a larger campaign. Review unknown outcomes against the provider before any new approval. Never recreate a campaign after a lost response without checking its history first.

For rollback, stop new approvals, cancel outstanding SMS work and allow active requests to settle before switching delivery off. Preserve the contact and SMS tables, permission records, pending outcomes and opt-out endpoint for already sent messages. Do not roll back to a version without a working unsubscribe handler for previously issued links.

Release 0.6.0 adds the Staff overview, section styles and campaign comparisons. Install the matching editor, renderer and MCP server together. Refresh cached MCP definitions. Earlier editors cannot read drafts with a `style` field, so pause editing before a rollback and retain those revisions. No new migrations or scopes are required.

The overview includes local campaigns in its completion count. Comparisons cover up to seven earlier completed Resend campaigns. Delivery, unique opens and unique clicks use provider-accepted messages as their denominator. Engagement rates include only messages with the corresponding tracking enabled. Historic sends without evidence of tracking show unavailable rates. The chart combines recipient counts when comparing against multiple sends.

Release 0.5.0 adds **Custom HTML** under **Add a section**. Clients can fetch the example from `get_newsletter_template` and submit `{"type":"html","html":"<p>Welcome</p>"}` alongside standard blocks. Refresh cached MCP tool definitions. Existing scopes and migrations are unchanged. Install the matching renderer and editor before enabling writes. If reverting to an older package, pause edits and preserve drafts containing HTML until a compatible renderer is restored.

Release 0.4.1 moves the MCP server into the staff host and adds paged lists. Install the package and staff routes together. This release reuses migration 026. Increment the package version before distributing a changed archive. Webpack identifies cached dependencies by name and version. Restart the dev server after installing an updated package.

## Studio 0.8

Apply migrations 030–036 and 038–041 together before serving the updated package. Version 037 is intentionally skipped. Use a new, later number for any future migration. Migration 038 is the Staff communications grant. Every existing email-only grant keeps its previous scope. A CEO can separately authorize directory access and paid channels. Only a CEO may change budgets and refresh mentoring audiences. Previous opt-outs survive a refresh. Mentoring lists contain uniquely matched active participants with an existing subscription and must be refreshed when stages change.

Open **Studio tools** in the Staff newsletter navigation. On a phone, use the section selector. Projects combine one email segment selection with one SMS list selection. A fallback excludes every contact who has an email on file, including email opt-outs. Projects are reviewed and approved together. The calendar includes stand-alone email and SMS schedules. Version 0.8 split email audiences evenly between two subjects. For the optional automatic follow-up in 0.9, see [Email experiments](#email-experiments).

**Limits and alerts** shows overdue, failed, paused and uncertain email and SMS deliveries. Alerts are in-app. Set the monthly SMS budget and frequency and duplicate windows deliberately. They default to unset. A zero budget freezes new SMS dispatch. Historical emails lack duplicate content hashes. The estimates use the per-segment tariff and Jerusalem calendar months. Review the provider invoice for actual charges.

The minute worker also processes due workflows. Workflow tasks require review, and a draft generated for a contact remains restricted to that contact. The next delay in a chain starts on provider acceptance. Review [Micropay receipts](micropay.md) before interpreting delivery results. The alternate Twilio adapter is packaged for other installations. Staff continues to use Micropay.

A form may collect signups, event registrations or donation referrals. Reconcile donations against the external payment receipt in Staff. Event and donation personalization remains optional. Signed-in Staff should verify event entries before using totals. No payment is taken in Studio. Keep the approved public domain available for published forms and tracked links. In Insights, use the browser print dialog to save a PDF. Opens are estimates and automated requests can count as clicks.

## Studio 0.9.0

Use the Staff copies of these migrations. The table is also a checklist for an upgrade from the previous release.

| Staff file | Studio migration | Change to verify |
| --- | --- | --- |
| `042_newsletter_workflow_reviews.sql` | `021_workflow_reviews` | Open reviews with an existing approved email close automatically. Removing a list member ends waiting and open enrollments for that list. |
| `043_newsletter_flow_sms.sql` | `022_flow_sms` | A workflow SMS references one enrollment and cannot also target lists or segments. |
| `044_newsletter_experiments.sql` | `023_experiments` | A sample campaign can hold recipients until one decision is recorded. |
| `045_newsletter_contact_engagement.sql` | `024_contact_engagement` | Profiles and dynamic rules share a rolling engagement calculation. |

### Reviewed journeys

Open **Studio tools → Automations** with CEO or communications access. Start a workflow on a new contact, a list join or provider acceptance of a previous workflow email. Save downstream steps before triggering the first email. New enrollment uses the saved definition. Editing a workflow leaves existing enrollments on their original version. A contact enters the same workflow once.

- Set the delay in hours. An unconditional action needs no click branch. For a chained click check, the window runs from the upstream email acceptance to the original deadline. A click after the deadline does not count even when the worker runs late. A condition on another selected historical campaign checks that campaign’s history.
- Choose a staff task, email draft, SMS or a branch that exits. Review the contact, language and channel permission. Resolve eligibility warnings against the actual contact record. Changing a language or granting permission merely to bypass a warning is unsafe.
- **Email.** Prepare the draft, review the saved revision, check the one named recipient and approve. **SMS.** Review the number, rendered message, removal link, segment count and estimated price, then confirm the single send. Approval closes the review. Check delivery separately in the campaign report. Only manual tasks use **Mark done**.
- Check workflow history for the version, branch and outcome. **Pause** holds waiting entries and stops enrollment. On resume, overdue entries can become ready immediately. **Cancel entry** ends a waiting or open enrollment. Review already approved campaigns separately before pausing a channel.

### Email experiments

Choose **Run an A/B test** on a regular email. Compare two subjects or select an unsent draft in the same language for different images, content or calls to action. Send test A and B to the signed-in reviewer and inspect both versions. A workflow draft is restricted to its contact.

An even split sends each eligible recipient one version. For a sample, select a whole percentage from 1 to 99, a tracked click or open rate, and a wait from 1 to 168 hours. Check the proposed sample and the remaining count. **The separate approval for the remaining audience authorizes a later send without another prompt.** Pause the campaign before that deadline to stop the next stage. Cancellation prevents sending to the remaining recipients.

The wait starts after sample processing finishes. The decision compares unique responders per accepted sample recipient. The engagement dashboard uses accepted messages across the campaign. Each version needs at least 30 acceptances and at least five expected responses and nonresponses under the pooled rate. B must outperform A in a two-sided test with `p < 0.05`. Otherwise the remaining eligible recipients receive A. A fallback does not establish that A performed better. Read sample results separately from the remaining send. Automated opens and link scanners can skew both metrics.

### Profiles and dynamic audiences

Open a contact in **Contacts and lists**. Filter activity by channel, event or inclusive dates in Israel time. Open a linked email or SMS report to check aggregate performance. Each email shows the assigned subject. For SMS, the system retains the count and first and most recent click times. Intermediate click times are unavailable.

The engagement score looks back 90 days and caps at 100. For each campaign, count one email open for 5 points, one email click for 20 and one SMS click for 20. Repeats and local simulations contribute nothing. A low score may reflect disabled tracking. In the segment builder, combine a minimum or upper bound with a recent SMS click criterion, then preview exclusions. A score never grants contact permission or overrides suppression.

### Local acceptance before release

Use a disposable database, development Clerk credentials, synthetic contacts and both local providers as described under [Local delivery and worker](#local-delivery-and-worker). Check these cases in Hebrew and English at desktop and phone widths.

1. Add a new contact to a test list. Run the worker twice. Confirm one review, an explicit eligibility explanation for a language mismatch, and no outgoing message before approval. Rehearse single-recipient email and SMS on eligible fixtures. Confirm each review closes once and each local outbox contains one message.
2. Enroll a second contact, pause, resume and remove the contact from the triggering list. Verify the original enrollment cannot send after rejoining. Check the workflow’s history and exit reason.
3. Run an even split and check both subjects in the local outbox and the B recipient’s profile. Try a sample with a held audience. Verify separate authorization, pause and cancellation. The PostgreSQL suites exercise the decision deadline, including fallback and consent changes. Local simulation alone cannot prove provider tracking.
4. With synthetic history, filter an SMS click, open its report and compare the contact’s score with a segment preview. Verify an email-only manager cannot open a profile or approve paid SMS. Test the MCP comparison under the reports grant and confirm that dropping the grant hides it.

## Release order

1. **Prepare the build.** Run the [local checks](#local-checks) against the locked archive. Record the staff revision, package version and archive digest, previous working deployment and database recovery point. Rehearse the migration and rollback on an isolated database first.
2. **Verify the target.** The runtime uses `MENTORING_DATABASE_URL`. The migration runner requires `MENTORING_DATABASE_URL_UNPOOLED` on the same branch and database, using the direct host. Compare `SELECT version FROM mentoring.schema_migrations ORDER BY version` with `db/mentoring/*.sql` on an existing installation. Review every pending file. The migration command has no dry-run option.
3. **Migrate during the approved release window.** Run `npm run db:mentoring:migrate` once against the chosen target before starting the new application. The runner locks the migration process, checks applied file hashes and commits pending migrations together. Stop on any mismatch or failure and investigate. Verify the ledger includes the four files through `045_newsletter_contact_engagement.sql` in the [upgrade checklist](#studio-090). Never edit an applied file or run the package migrations separately in Sherut.
4. **Start with delivery disabled.** Use `NEWSLETTER_DELIVERY=disabled` and `NEWSLETTER_SMS_DELIVERY=disabled` while validating staff access, OAuth, the permanent webhook and the scheduler. Keep the worker and public subscription routes reachable. New signup requests return 503 in this mode. Existing preference and unsubscribe links should still work. Use matching production `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` and issuer. Leave `STAFF_MCP_LOCAL_ORIGIN` unset. A Clerk dashboard account and a verified staff identity have separate permissions. Grant the intended user access in this environment.
5. **Check before enabling Resend.** Run [provider checks](#verify-before-enabling-delivery) against the proposed Resend environment in a separate process. The validator expects `NEWSLETTER_DELIVERY=resend` and will reject the disabled configuration. Review existing scheduled and sending campaigns first. Enabling Resend allows the next tick to pick up **all due Resend campaigns**. Pause unrelated work before the seed test. Rebuild with the final settings and confirm the footer, operator inbox and signed receipts before approving a broader send.

After a definitive provider rejection, a resumed recipient may remain queued until 24 hours after the last attempt if the opt-out link has 30 days or less left. The worker then refreshes the link outside the provider’s idempotency window. Leave the recipient queued. A send with an uncertain outcome requires reconciliation before any manual resend.

## Installation in a test environment

1. Use the existing staff environment with a separate test database. Confirm the target of both mentoring database URLs before running the existing `npm run db:mentoring:migrate` command. It applies **all outstanding migrations**. Migration 019 adds independent manager grants and append-only revisions. Keep those tables when rolling back application code so existing drafts are preserved.
2. Sign into the staff workspace as an active CEO with an existing Clerk binding. Open סטודיו לדיוור. The mounted path is `/staff/newsletter` locally or `/newsletter` on the configured staff host. Under הרשאות דיוור, enter the verified primary email of an existing Clerk user and choose Email manager or Communications manager. To downgrade, re-enter the verified email and choose Email manager. Revoke access in the directory to remove the entire grant. This does not send invitations or create mentoring memberships. A newsletter-only manager can open the direct studio link.
3. For remote MCP, configure the staff hostname in `NEXT_PUBLIC_STAFF_HOST` at build and runtime. Set `STAFF_MCP_CLERK_ISSUER` to the HTTPS issuer origin of the same Clerk instance, without a path. If the variable is absent, the host falls back to `NEWSLETTER_CLERK_ISSUER`. Browser editing works independently.
4. Configure Clerk once per environment. Register the exact Staff resource identifier `https://<staff-host>/api/staff/mcp`, enable audience claims and require S256 PKCE. Under **OAuth applications → Settings → Client onboarding**, publish CIMD for clients that support it and allow previously unknown clients to request consent. For apps requiring dynamic registration, publish DCR too. DCR exposes a public registration endpoint across the instance. Keep the hosted consent screen enabled. Set the default dynamic scope to `newsletter:drafts` and review allowed scopes explicitly. Offer `newsletter:segments`, `newsletter:reports`, `newsletter:sms:drafts` and `newsletter:contact-lists` only where intended. Staff independently checks the user’s current grants. See [Clerk OAuth onboarding](https://clerk.com/docs/guides/configure/auth-strategies/oauth/how-clerk-implements-oauth).
5. Open **MCP connections** at `/newsletter/connections` on the staff host or `/staff/newsletter/connections` locally. Connect the client's Streamable HTTP transport to `https://<staff-host>/api/staff/mcp`. Discovery metadata is at `/.well-known/oauth-protected-resource/api/staff/mcp`. The endpoint supports stateless POST requests. Browser calls must use the same origin. Check that the client supports the custom scopes and OAuth registration.

### Staff MCP authorization

The **Imashmaut Staff** server owns discovery, authentication and transport. For every request, Clerk's `authenticateRequest` accepts an OAuth access token with the exact resource audience. A staff session cookie alone cannot authorize the MCP endpoint. The host checks the draft scope and current staff grant, creates a request-specific server and calls `registerNewsletterTools(server, options)` with the authorized actor and optional capabilities.

Existing connections at `/api/staff/newsletter/mcp` retain their separate resource identifier and discovery metadata at `/.well-known/oauth-protected-resource/api/staff/newsletter/mcp`. During migration, register the new audience and reconnect clients to the canonical endpoint. Check that a token for one endpoint is rejected by the other. A missing bearer token should produce HTTP 401 with a resource metadata challenge. A missing draft scope or revoked newsletter grant should produce HTTP 403.

For a local Clerk development instance, use `STAFF_MCP_LOCAL_ORIGIN=http://localhost:43176` with a server listening on that port. Set `NODE_ENV=development`, a `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` beginning with `pk_test_` and the matching HTTPS Clerk issuer. Leave `VERCEL` and `NEXT_PUBLIC_STAFF_HOST` unset. A configured staff hostname takes precedence over the local origin. Register `http://localhost:43176/api/staff/mcp` as the local resource for a client that supports loopback access. Test remote clients against a reachable HTTPS resource.

For a fresh client, leave client credentials blank. Verify that the Staff challenge leads to the correct issuer and that its metadata publishes `client_id_metadata_document_supported` or `registration_endpoint`. The Connections page reports advertised methods only. Verify the actual policy with an unknown compatible client, request the exact resource and draft scope, decline once and confirm no grant, then approve and check tool discovery. No per-client dashboard entry is required for automatic onboarding. Reauthorize for additional scopes. Check the following tool sets using a real manager account on the target environment.

| Grant | Additional tools |
| --- | --- |
| `newsletter:drafts` | `get_newsletter_template`, `list_newsletter_templates`, `list_newsletter_images`, `list_newsletter_drafts`, `get_newsletter_draft`, `create_newsletter_draft`, `update_newsletter_draft`, `duplicate_newsletter_draft` |
| `newsletter:segments` | `search_newsletter_segments`, `count_newsletter_recipients` |
| `newsletter:reports` | `list_newsletter_campaigns`, `get_newsletter_campaign_report`, `compare_newsletter_campaigns` |
| `newsletter:sms:drafts` (CEO or communications manager) | `create_sms_draft` |
| `newsletter:contact-lists` (CEO or communications manager) | `list_contact_lists`, `create_contact_list` |
| Both communications scopes plus `newsletter:segments` | `estimate_campaign_project`, `propose_campaign_project` |
| Both communications scopes plus `newsletter:reports` | `get_campaign_insights` |

The two communications scopes require the base draft scope and an active CEO or communications manager. The compatibility endpoint remains email-only. Check each permission separately with a CEO, a communications manager and an email-only manager. The email-only manager must not see these tools, even with both optional scopes. The assistant cannot browse individual directory records, change membership or consent, or send messages. The contact-list scope also allows authorized staff to read and edit personalized workflow drafts through the draft tools. With the reports scope, it includes workflow campaign reports. Draft copy and subjects may contain personal information. Without the contact-list scope, workflow drafts and their campaign reports are excluded.

Use `create_sms_draft` with a name, language, message and fresh UUID as `idempotencyKey`. Retry an identical operation with the same key. The review URL opens the saved template in Staff. The user must choose recipients and review the personalized messages and cost before approval. List results show names and aggregate counts. Creating an existing list by name returns its ID without changing its members.

For a combined proposal, save the email draft first. Supply its ID, revision and language, active email segment IDs, SMS list IDs, project name and SMS message to `estimate_campaign_project`. Choose `fallback` for SMS contacts without an email address or `both` to allow overlap. An optional ISO timestamp proposes a schedule. Call `propose_campaign_project` with the same input under `project` and a fresh UUID under `idempotencyKey`. The private link opens only for the author with current communications access. Staff must refresh the estimate and explicitly approve the project. A changed draft or deleted target requires a fresh proposal.

With the reports grant, search either subject in `list_newsletter_campaigns` and inspect the variant totals in `get_newsletter_campaign_report`. Pass two distinct campaign IDs as `id` and `baselineId` to `compare_newsletter_campaigns`. Read the change in percentage points and the suggested follow-up. Missing tracking, simulations or incomplete campaigns can leave comparisons unavailable. These tools expose aggregate results and cannot approve a send.

Use `get_campaign_insights` for 7, 30, 90 or 365 days of aggregate trends. It excludes contact rankings, geography and personalized samples. Conversion totals describe the period and do not establish which campaign caused a conversion.

Copy a previous issue by ID and revision, read the copy and update it using its current revision. Recipient counts reflect current eligibility. Approval freezes the audience and the worker checks each address again before delivery. Only the staff UI offers approval and sending.

## Acceptance walkthrough

Ask the client to retrieve the template, draft a Hebrew issue with two approved gallery photos and a closing invitation, and return the private link. Use `get_newsletter_template`, `create_newsletter_draft`, `get_newsletter_draft` and `update_newsletter_draft`. Each mutation needs a fresh key, reused only for the same retry. Updates include the current expectedRevision and the entire content.

Open revision 1 while signed out. Confirm that email or Google login returns to the same revision. Save an edit in the studio, verify that revision 1 is unchanged, then try a stale edit and save a separate copy. Confirm a revoked manager loses access to both tools and preview pages. Verify that a newsletter-only manager cannot open private mentoring data.

The editor accepts gallery photos and hosted HTTPS images. Staff can enable external image loading in the private preview. Review desktop, mobile and text versions. Use the current revision to prepare a campaign, select the audience, inspect exclusions, and approve immediate delivery or a time in Israel. Approved drafts open for copying. Each real recipient gets individual preference and unsubscribe links.

### Check paging and search

In the draft library, search by subject and change language, sort and page. The campaign picker requests `draft.page` with approved drafts excluded. Confirm that the reviewed revision stays selected while paging. In campaign history, try subject, status, language and delivery mode filters. Use `campaign.page` with `selectedId` to keep a report accessible across pages. Both operations start at page 1 and default to 10 results.

In the subscriber directory, search by email, name, source and tag. Filter by language and status, including archived contacts, all blocked contacts and individual suppression reasons. Sort by date, email or name and test the 10, 25, 50 and 100 row options. The staff UI shows page 1 for `overview` page 0. Check that a narrower filter or removal of the final row leaves the user on a valid page. The filtered total changes independently of the overall eligible audience.

### Reading the reports

Switch between Hebrew and English and check the selected campaign, including its date and provider. Delivery rate is delivered messages divided by provider acceptances. Unique openers and unique clickers each use provider-accepted messages with the relevant tracking enabled as the denominator. A recipient can appear in both. When delivery receipts are missing or late, the report omits rates with zero denominators or numerators larger than the denominator. Disabled tracking can show unavailable instead of zero. Automated scanners and mail privacy settings may affect the readings.

Check delivery problems, complaints and opt-outs separately. Delayed messages can also be pending, and complaints can follow delivery. The links table excludes privacy and subscription controls. The audience overview uses all non-archived contacts, and each segment bar shows its share of eligible contacts. Use the preview count for overlapping segments.

## Local delivery and worker

Use synthetic addresses and a disposable database. Start the development server with `NEWSLETTER_DELIVERY=local`, `NEWSLETTER_SMS_DELIVERY=local`, `NEWSLETTER_SMS_PRICE_PER_SEGMENT=0.02`, `NEWSLETTER_PUBLIC_ORIGIN=http://localhost:3000` and a local `CRON_SECRET`. Leave live provider credentials and hosted environment flags unset. Simulated SMS records go to `newsletter.sms_outbox`. Use the same origin in the browser. The local provider writes JSON files under the OS temporary directory in `sherut-newsletter-outbox`. Each file contains the message and any private recipient links. The public footer includes signup when delivery is enabled. Rebuild prerendered pages after changing delivery settings.

Approval and resumption initiate a worker pass. For scheduled campaigns and retries, invoke `GET /api/internal/newsletter` every minute with the configured bearer secret. Local Next development requires a separate invocation. Each worker pass reconciles pending events and handles up to 100 jobs within a 90-second dispatch budget. The deployment schedule lives in vercel.json.

Use the footer to subscribe, then open the local confirmation URL and confirm explicitly. Test preferences, opt-out and one-click unsubscribe. CSV imports require consent evidence for active recipients. Saving a new contact manually records staff approval on the supplied channels. Public signup requires confirmation. Archived, suppressed and opted-out contacts are excluded at delivery.

## Provider settings

Delivery defaults to disabled. Resend mode uses the existing project `RESEND_API_KEY`. Set `NEWSLETTER_RESEND_API_KEY` to override it for newsletter mail. Enable delivery with `NEWSLETTER_DELIVERY=resend`, `NEWSLETTER_FROM`, `NEWSLETTER_REPLY_TO`, `NEWSLETTER_RESEND_WEBHOOK_SECRET` and `CRON_SECRET`. On Vercel only production can use Resend. Set `NEWSLETTER_CONFIRMATION_FROM` to override the newsletter sender. For a confirmation sender on a separately verified domain, disable open and click tracking on that domain and set the server-side secret `NEWSLETTER_CONFIRMATION_RESEND_API_KEY` to a sending key scoped to it. When the secret is omitted, the newsletter key must allow both sender addresses. Delivery uses per-recipient requests and idempotency keys. Configure signed events at `/api/newsletter/webhook` with `NEWSLETTER_RESEND_WEBHOOK_SECRET`. Match `NEWSLETTER_TRACK_OPENS` and `NEWSLETTER_TRACK_CLICKS` to the provider's tracking settings. These flags control reporting availability. Provider settings govern actual collection.

The worker suppresses complaints and permanent bounces and holds ambiguous bounces for review. Default pause thresholds are two complaints at 0.3% or three permanent bounces at 4%. On self-hosted infrastructure, only enable `NEWSLETTER_TRUST_PROXY=true` when the trusted ingress overwrites X-Real-IP. Otherwise signup attempts share a rate limit.

### Shared workspace event handling

Resend forwards subscribed event types across its workspace. The host verifies the signature over the original request bytes, then matches the campaign sender saved at approval and the provider message ID or recipient tag. Confirmation feedback requires the configured confirmation sender, subscriber tag and recipient address. Unrelated events receive an acknowledgment without storing their IDs or links. For an early untagged event matching a send still being recorded, the endpoint can return HTTP 503 to request redelivery. Investigate repeated retries after the worker has settled.

### Verify before enabling delivery

Run the local checks below and verify the archive, lockfile and migrations are included in the release. Keep delivery disabled until the target environment is configured. A temporary tunnel test exercises the local application only. Disable temporary provider endpoints and close their tunnels after use. Keep their signing secrets out of the production environment.

Run `npm run newsletter:check` with the target environment loaded. This validates delivery settings and lists missing variable names. Run `npm run newsletter:check -- --provider` for read-only checks of sender SPF and DKIM, tracking flags, the enabled webhook URL, signing secret and event subscriptions. A send-only key cannot inspect account settings. Supply a separate Resend key with read access as `NEWSLETTER_RESEND_AUDIT_KEY` for that command only, or verify the same settings in the provider dashboard. [Domain details](https://resend.com/docs/api-reference/domains/get-domain) · [Webhook details](https://resend.com/docs/api-reference/webhooks/get-webhook)

Use the canonical public endpoint `https://www.imashmaut.co.il/api/newsletter/webhook`. Subscribe to `email.sent`, `email.delivered`, `email.delivery_delayed`, `email.failed`, `email.suppressed`, `email.bounced` and `email.complained`, plus `email.opened` and `email.clicked` when tracking is enabled. Register the endpoint and verify event delivery before approving subscriber mail.

Use the staff test button to verify the approved operator inbox. Test messages disable subscription controls. For live event verification use a separate campaign with a confirmed internal seed segment, inspect the exact eligible count, approve only that segment and check delivery, displayed images, links, opens and clicks in the report. Exercise the footer opt-out and ensure a new preview excludes the seed address. Inspect authentication results in the received message.

For a provider feedback check, isolate [Resend's test addresses](https://resend.com/docs/dashboard/emails/send-test-emails) in their own segment. Verify the preview contains only `bounced+<label>@resend.dev` and `complained+<label>@resend.dev`, using a new label per run. Check that both signed events succeed, each contact has one audited suppression with the correct reason, both are excluded from future sends, and signup cannot clear the suppression. Keep real subscriber addresses out of this test. Confirm that the protected worker runs on schedule and the permanent endpoint receives events before opening sends to a wider audience.

### Monitoring and recovery

| Signal | Expected behavior and response |
| --- | --- |
| Worker | Check for a scheduled `GET /api/internal/newsletter` every minute. A successful pass returns 204 even when delivery is disabled. On Vercel, a pass with nothing due also returns 204 without touching the database; see [idle scheduled jobs](../mentoring/operations-handoff.md#idle-scheduled-jobs). Check scheduler history for missing runs, 401 for a missing or mismatched bearer secret, and 503 for worker failure. The route requests 120 seconds of runtime. A manual authorized request can send real mail. |
| Webhook | `POST /api/newsletter/webhook` returns 204 for processed and unrelated events. Correlate a seed report with the provider message. Check 401 for signing failures, 413 for payloads above 256 KiB and repeated 503 for configuration or reconciliation failures. |
| Confirmation | `POST /api/newsletter/subscribe` deliberately hides membership and can return 200 even when delivery fails. Check the operator inbox and watch for `Newsletter confirmation delivery failed.` |
| Staff MCP | Discovery should return 200 and advertise the exact resource and issuer. A 404 on discovery together with 503 on the MCP route indicates missing configuration. For 403, check the origin, draft scope and active user grant in the target database. |

For an existing installation, run this read-only check before enabling or restoring deliveries. Compare successive samples with the campaign report. It includes future scheduled campaigns and paused work so the operator can review the entire queue. A persistently high due count warrants investigation even when cron returns 204.

```sql
SELECT c.id, c.status, c.scheduled_at,
       count(*) FILTER (WHERE c.status IN ('scheduled', 'sending')
         AND c.scheduled_at <= now()
         AND ((r.status = 'queued' AND r.next_attempt_at <= now())
           OR (r.status = 'sending' AND r.leased_until <= now()))) AS due,
       count(*) FILTER (WHERE r.status = 'unknown') AS unresolved
FROM newsletter.campaigns c
JOIN newsletter.recipients r ON r.organization_id = c.organization_id AND r.campaign_id = c.id
WHERE c.organization_id = '11111111-1111-4111-8111-111111111111'
  AND c.mode = 'resend'
GROUP BY c.id, c.status, c.scheduled_at
HAVING c.status IN ('scheduled', 'sending', 'paused') OR bool_or(r.status = 'unknown')
ORDER BY c.scheduled_at;
```

Monitor HTTP 503 responses on the cron and webhook routes, the log messages `Newsletter worker failed` and `Newsletter dispatch requires review`, and paused campaigns in the dashboard. Logs contain aggregate counters. If the provider rejects the sender or reports exhausted quota, correct the account issue before a staff member resumes. For uncertain delivery, compare provider receipts and late webhook events before considering another issue. Keep the original draft and campaign IDs available.

Pause affected campaigns in staff. To stop both Studio channels, set `NEWSLETTER_DELIVERY=disabled` and `NEWSLETTER_SMS_DELIVERY=disabled` and roll out that configuration to all workers. These settings do not stop workflow enrollment or the independent mentoring reminder service. Keep the webhook secret, sender settings and cron in place for reconciliation, and keep preference and unsubscribe links serving. Already accepted messages may still arrive. Rebuild static pages to update footer visibility. Preserve the database and host newsletter migrations when rolling back application code. Migration 023 tracks uncertain attempts, 024 reconciles older receipts, 025 indexes directory pages and 026 indexes active receipt lookups.

For 0.9, record all held experiments, workflow reviews and approved single-contact campaigns before rollback. A held sample remainder has no due recipient job until the worker records its decision. The queue query above can therefore show zero due while a decision is pending. Check `experiment_due_at` and `experiment_winner` on the campaign and inspect the scheduled worker. Do not change recipient timestamps or trigger a second campaign to release held rows. Older workers may misinterpret new action types, held audiences or SMS campaigns with empty list selections. Keep incompatible workers stopped and restore a compatible build before resuming.

Roll back to a compatible build with delivery disabled. Verify the effective settings on the selected deployment, since an older build may carry its previous delivery configuration. If it lacks recipient controls or webhook processing, keep those routes on the working release and fix forward. Preserve consent, suppression and receipt history. Never reset recipient statuses to force a retry. Confirm that late events reconcile and existing opt-out links still work before re-enabling delivery. Resume paused campaigns individually after checking sender settings and the operator's current permissions.

## Local checks

In the package checkout, run `NEWSLETTER_PG_BIN=/path/to/postgresql/bin npm test` followed by `npm run test:package` to exercise a clean consumer install. In the host, run `npx tsc --noEmit --incremental false`, `npm run lint` and `npm run build`. Check both test summaries for failures and skipped PostgreSQL suites. Inspect the dashboard at desktop and mobile widths in both languages.

Run `npm run test:mentoring` for staff regressions. Run `NEWSLETTER_PG_BIN=/path/to/postgresql/bin npm run test:newsletter` to include the temporary PostgreSQL integration suite. The suite creates a disposable cluster on a local Unix socket. Without that variable it skips the database tests. The integration test exercises signup, local delivery, concurrent cron calls, signed synthetic events, unsubscribe, suppression and scoped MCP reports on the installed package. The HTTP tests simulate Clerk. External OAuth consent, real inbox rendering and production delivery are outside these checks.
