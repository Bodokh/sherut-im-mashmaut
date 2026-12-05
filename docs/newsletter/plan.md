# Open-source newsletter platform and Sherut staff integration

Discussion draft • 3 December 2026 • No production changes

**Scope under review** — See the [build-or-integrate decision brief](build-or-integrate.md). Test existing delivery platforms before committing to a standalone backend. The sections below capture desired behavior and the original implementation proposal.

## What success looks like

A staff editor turns approved material into a bilingual newsletter, a publisher knows exactly who will receive it, and a reader can choose what to receive or leave immediately. Staff can explain why someone received a message, what happened to it, and whether it prompted the intended action. The organization never pays for model requests through a fallback API account.

**Agreed scope** — Both public website signups and existing opt-in lists are in the first release. A new Newsletter Manager role and the CEO can manage and send campaigns. Each issue can have any topic. Staff supply a brief in their preferred AI client and review the result inside a reusable branded header and footer. MCP ships independently of the optional in-app ChatGPT integration.

### The signature template

Design the frame first. Review the same template with a short personal note, a photo-led story and a multi-section digest before implementing the editor.

| Region | Design and behavior |
| --- | --- |
| Fixed masthead | A compact deep navy band (#102d40), existing logo mark, live Hebrew or English organization name, a fine sage rule (#b8d0bc) and a restrained edition date. Keep the opening headline visible on a phone. |
| AI-composed body | Airy white canvas, bold headline, optional full-width approved photograph, readable paragraphs and one clear primary action. Support a short letter with no image or button too. Use selected media with alt text and preserve aspect ratios. |
| Fixed footer | A pale mint panel (#dceadf) with a warm sign-off, monitored reply address, organization identity, postal address, website, privacy link and why the reader is receiving this. Give **הסרה מרשימת התפוצה** and **ניהול העדפות** prominent, separated links with English equivalents. |
| Delivery controls | The renderer inserts recipient-specific unsubscribe and preference URLs after generation, including plain-text equivalents. No AI or campaign edit can remove them. Block a send if any required link or disclosure is missing. Use safe test links in previews. |

Use the existing 620px email layout as a starting point. Test at 320px and 375px, with images blocked, dark mode, Hebrew mixed with English URLs, and real Gmail, Outlook and Apple Mail inboxes. Keep the essential text and actions legible even if styling is stripped. Freeze the template revision with each approved issue.

### Who can do what

The CEO assigns or removes Newsletter Manager access. Both roles can import contacts, manage audiences, use their own ChatGPT connection, draft, test, approve, send, pause and view results. One authorized person can complete the workflow. Record who approved and sent each version. Treat newsletter access as an additional organization-scoped assignment so existing staff can retain their current role. A newsletter-only member receives no mentoring access. Test both directions and enforce the separation server-side.

### Example issue, with no fixed theme or cadence

1. A reader signs up in the public footer in Hebrew, confirms her address and chooses lectures and events. No staff account is needed.
2. An editor selects a published story and an upcoming lecture, adds the registration link and chooses the goal “event registrations.” The editor asks their AI client to create a draft through the Sherut newsletter MCP connection.
3. The assistant proposes a subject, preview text, story and invitation. It flags a missing venue. The editor supplies it and receives a private preview link in chat. They open the staff workspace, check the mobile preview and send a test to an authorized staff inbox.
4. The publisher picks Hebrew readers interested in events. An illustrative review shows 430 matches across two segments, 35 overlapping addresses, 12 unsubscribed, 3 blocked and 380 eligible. Each exclusion has a reason. The publisher approves this version and schedules it in Israel time.
5. Someone opts out overnight. The worker skips that address. A new subscriber waits for the next issue. The report reconciles 380 approved, 379 attempted and one skipped, with delivery outcomes and engagement reported separately.

## Independent product, first installed at Sherut

Keep the reusable product in a separate open-source repository. It owns the newsletter editor, template and block format, campaign revisions, audience and consent rules, delivery, reports and MCP tools. Ship a documented installation path and a sample configuration with fictional data. Keep Sherut’s Clerk membership mapping, organization settings, real branding, sender credentials and subscriber data in the private deployment. Installing the module should not require forking it. The existing staff repository is the first consumer.

## First release — draft in chat, review and send in staff

The AI client handles the conversation and generation. The Imashmaut Staff MCP server at `/api/staff/mcp` registers the newsletter package's tools to save structured content and return a private review URL. It makes no model calls and requires no ChatGPT plan grant. Connect the same remote MCP service from ChatGPT, Claude or another client that supports authenticated tool calls and writes. Per-client installation and workspace policy are separate from product functionality. See the [staff setup guide](staff-pilot.md#staff-mcp-authorization) for OAuth registration and migration of existing connections.

1. A Newsletter Manager or CEO connects the Sherut MCP endpoint through the client and authorizes draft access using their staff identity. Resolve the organization from the authorized connection. Recheck current membership, role and draft access on every call.
2. The client reads the template guidance, drafts in conversation and submits a subject, preheader, language and ordered content blocks. Validate the block types, lengths, media references and destination URLs. Custom HTML sections accept validated email fragments. The renderer owns branding, disclosures and unsubscribe links.
3. After saving, return the draft ID, revision, short title, validation warnings and an absolute review URL on the configured staff origin. Chat can display a clickable “Review newsletter” link. Never invent a URL for an unsuccessful save.
4. The link opens the exact saved revision after staff sign-in, preserving the destination across login. The URL contains an opaque draft ID and revision only. It conveys no authority and contains no content, credentials or recipient information. A forwarded link requires the same staff permission checks.
5. The reviewer sees the actual email rendering, subject and preheader, can switch between desktop and mobile, edit, or send an internal test. Use the delivery renderer with safe preview substitutions. Choose the audience and inspect exclusions in staff. Only an explicit staff confirmation can schedule or send the reviewed version.
6. Follow-up chat requests update the same draft and return a fresh review link. Show a newer-version warning on old links and block stale approval. Never modify an approved, scheduled or sent version through MCP. Start a new draft for changes to a locked issue.

| MCP tool | Contract |
| --- | --- |
| `get_newsletter_template` | Return permitted blocks, public brand guidance, language options and content constraints. |
| `create_newsletter_draft` | Persist one draft with an idempotency key and return its private review link. |
| `get_newsletter_draft` | Fetch an authorized draft by ID with its editable content, latest revision and review link. |
| `update_newsletter_draft` | Require the expected revision and an idempotency key. On conflict, ask the client to fetch the latest draft before applying edits. |

Use the same draft validation, storage and rendering for the staff editor and MCP. Log actor, organization, tool, draft, revision and outcome without copying the chat. Keep subscriber data, audience selection, test sends, approval, scheduling and delivery out of the MCP tools. No client-specific AI SDK is required for these tools.

**First end-to-end demonstration** — Create a Hebrew draft from chat, open the returned link, revise one paragraph in chat, and compare both versions in staff. Verify a repeated call creates no duplicate, a concurrent edit survives, and a signed-out, unauthorized or deactivated viewer cannot read a draft. Confirm that no email leaves the system until an authorized staff action. Repeat with a second compatible AI client against the same installation.

## Separate integration — in-app Sign in with ChatGPT

The [linked cookbook](https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt) demonstrates a local desktop app. [OpenAI’s integration guide](https://developers.openai.com/siwc/token-sharing-open-source) directs remotely hosted apps to the [interest form](https://openai.com/form/sign-in-with-chatgpt-interest/). The [quickstart](https://developers.openai.com/siwc/quickstart) distinguishes identity from permission for eligible Plus and Pro subscribers to use their plan allowance or available credits. Hosted access for this organization is unconfirmed.

**Only for the embedded assistant** — Obtain approval for hosted plan usage and prove one text generation with each of two staff accounts in staging. Confirm the supported models, permitted endpoints, user controls, data handling and usage reporting under that approval. Sign-in alone fails this milestone. Do not adapt the local registration flow for the shared server. While pending, ship MCP drafting and the staff editor independently. Keep the embedded assistant disabled until this proof passes.

- Keep Clerk as the staff identity. An active, authorized member chooses **Continue with ChatGPT**, grants plan usage, sees the connected account, and can manage usage or disconnect. No connection is inherited from a campaign author.
- Bind each authorization to the current staff member and organization. Follow the approved OAuth flow with state and PKCE, protect credentials server-side, and exclude them from logs, offline storage and shared drafts. Recheck membership and grant for each generation. On disconnect or deactivation, invalidate local access and revoke where supported.
- An explicit editor action triggers each request. If access is denied, expired, revoked or exhausted, preserve the draft and explain the next action. Never use a shared key, another editor’s grant or an automatic paid fallback. Do not promise a credit balance unless supplied by OpenAI. Email delivery still incurs provider usage.
- Give the agent only the selected approved text, public links, style guide, language, goal and a general audience description. Exclude recipient records, private mentoring data, donor histories and identifiable stories without publication approval. Treat source material as content. Limit output to editable blocks. The agent cannot query contacts, change consent, publish, schedule or send. Scheduled delivery needs no AI.

## Workspace and reader experience

| Area | First release | Acceptance check |
| --- | --- | --- |
| Campaigns | Drafts, in review, scheduled, sending, paused, completed, cancelled. Show owner, next action and warnings. Duplicate past issues as drafts. | Copying an issue carries no recipients, approval, schedule or results. |
| Audience | Search, add, edit, archive, filter by status, maintain tags, inspect consent and delivery history. Separate private staff tags from reader-selected topics. | Editing an address requires fresh verification. Prior address suppression survives edits, deletion handling and reimport under the approved retention policy. |
| Segments | Create, rename, edit, clone and archive saved rules with all/any groups and exclusions. Filter by language, declared topics, tags, source and signup date. Preview count and explain matches. | Overlaps yield one send per address per issue across editions. Exclusions win. Editing a saved rule never expands an approved audience. |
| Studio | One branded block template with heading, text, image with alt text, story, button and protected footer. Subject, preheader, reply-to, plain text, autosave, revisions and restore. | Preview HE RTL and EN LTR on mobile and desktop. Detect conflicting edits, missing links, unresolved fields and missing language editions. Never silently send the wrong language. |
| AI drafting | Use the connected chat client first and the optional embedded assistant later. Draft from a brief, shorten a section, suggest subject lines, adapt language or tone, flag missing facts, translate with review. | Show changes before applying. Accept or reject by block, undo and retain human edits. Never invent quotes, dates, impact figures or URLs. |
| Review and send | Internal test, audience breakdown, approvals, schedule, pause and cancel remaining work. | Changes to approved content, sender or targeting require reapproval. A repeated publish action creates one dispatch. Accepted messages cannot be recalled. |
| Reports | Campaign totals, unique engagement by link, exclusion reasons, failure categories, trends and authorized individual history. | Show pending and unknown outcomes explicitly. Test traffic is excluded. Disabled tracking displays “Unavailable.” |
| Settings | Roles, verified sender and monitored reply address, domain status, templates, topics, consent wording, suppression history and last webhook activity. | Server enforces access on every action. Only Newsletter Managers and the CEO can publish. Existing mentor or coordinator status alone grants no access. |

### Signup, preferences and consent

- Place a short email field and clear subscribe action in the shared website footer in both languages. Explain expected content and cadence, link the notice, default language from the page and let readers change it. Make topics optional after confirmation. Provide a dedicated signup URL for event QR codes.
- Use double opt-in as a product safeguard. Rate-limit submissions, return a neutral response, and send a time-limited confirmation with an explicit confirmation action so link scanners cannot subscribe people. Record purpose, wording version, source, timestamp and confirmation. Pending addresses receive no campaigns.
- Keep membership and deliverability separate. An address may be subscribed yet blocked. Manual creation starts without marketing permission. Never infer consent from a lecture request, donation, staff account or mentoring relationship. Rejoining after opt-out requires fresh confirmation. Complaints and permanent bounces stay blocked through normal signup and imports.
- Provide no-login topic and language preferences plus a visible global unsubscribe in each issue. Support [RFC 8058](https://www.rfc-editor.org/rfc/rfc8058) one-click POST with signed opaque recipient links and appropriate signed headers. A human-facing GET opens a simple page with an immediate opt-out action. Repeats succeed safely. Process emailed removal requests through the same suppression path. Keep essential operational messages separate.
- Support CSV import in the first release. Bring prior opt-outs and suppressions first. Preview column mapping, duplicates, invalid addresses, consent source/date/purpose and conflicts before committing. Quarantine missing evidence without emailing those rows. Keep an import audit and undo new additions without undoing later opt-outs. Reimporting the same file must not duplicate records or reactivate suppressed addresses.

## Delivery and reporting

Reuse the existing Resend integration. Prefer [Resend Broadcasts](https://resend.com/docs/dashboard/broadcasts/introduction) if a staging test proves frozen targeting, per-recipient event correlation, suppression synchronization, cancellation behavior and timely opt-outs. Test an unsubscribe after scheduling. If the provider cannot honor those constraints, verify support and terms for application-managed newsletter sends before using the existing worker pattern. Choose one delivery path. Avoid parallel schedulers or two independent consent authorities.

1. Store consent and campaign decisions in Postgres, scoped by organization. Use a dedicated verified newsletter subdomain with SPF, DKIM, DMARC alignment and a monitored reply-to. [Resend tracking](https://resend.com/docs/dashboard/domains/tracking) defaults off and applies across a domain. Keep confirmation, preference and staff mail outside tracked marketing. Verify [Gmail sender requirements](https://support.google.com/mail/answer/81126?hl=en), capacity, billing, sending rate and unsubscribe headers against a received message.
2. Freeze issue version, edition, sender and deduplicated recipient IDs at approval. Store schedule in UTC and display Asia/Jerusalem with the date and offset. Recheck permission, unchanged address, current topic eligibility and suppression at dispatch. Sync provider-side changes back. Hold sends on stale suppression sync. A pause stops work still under our control.
3. For application-managed delivery, use bounded batches with leases, rate limits and a unique issue/address record. Persist the provider message ID. Retry transient request failures with backoff and the same payload and key. [Resend email idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys) lasts 24 hours. Hold ambiguous outcomes beyond that window for reconciliation. Never retry an accepted message on a delayed-delivery signal.
4. Verify webhook signatures against the original body. Persist matched campaign events once before acknowledging. Discard unrelated shared-workspace receipts and request redelivery for early untagged events that match an in-flight send. Process duplicates and out-of-order events safely and alert on failures or missing activity. Keep event time and receipt time. Suppression takes precedence over later delivery or engagement signals.
5. For [Resend events](https://resend.com/docs/webhooks/event-types), record accepted/sent, delayed, delivered, failed, bounced, suppressed, complained, opened and clicked. Immediately block marketing on complaint or permanent bounce. Honor provider suppressions. Hold unclear bounce classifications for review. A delay alone is temporary. Pause on systemic errors, excessive complaints or bounce spikes using thresholds agreed before launch. Retain suppression reasons and audit any exceptional resolution.
6. Count distinct recipients separately from event totals. Show delivered divided by accepted, observed unique opens and unique clickers divided by accepted messages with the corresponding tracking enabled, plus opt-outs, complaints, top links and pending outcomes. Delivery means acceptance by the receiving server. Privacy proxies, image blocking and scanners distort engagement. Exclude utility links from campaign goals. Never automate resends based on unopened messages.
7. Pick one outcome per issue, such as registrations or lecture enquiries. Add campaign-level UTM parameters without personal identifiers. Count completed actions only where the destination confirms them. Report outbound clicks separately for external donation pages.

## Sherut installation map

| Existing repository surface | Proposed ownership |
| --- | --- |
| `components/mentoring/shell.tsx`, `lib/mentoring/server/auth.ts`, `lib/mentoring/server/repository.ts` | Add the newsletter entry to the existing workspace, with the staff host exposing `/newsletter`. Reuse active membership checks. Keep the module online-only and outside mentoring snapshots. |
| `components/site/Footer.tsx`, `i18n/legal/{he,en}.ts`, `proxy.ts` | Public signup, preferences, confirmation, unsubscribe and signed webhook routes on the public host. Preserve the existing promise that enquiries do not enroll anyone. |
| `lib/email/brand.ts`, `lib/mentoring/server/staff-onboarding*.ts`, `vercel.json` | Reuse brand rendering and proven worker patterns where needed. Keep newsletter queues and tracking separate from staff onboarding. Existing five-minute cron cadence is a reference for scheduling precision. |

**Logical records** — Subscriber and verified address, consent events, topic preferences, staff tags, suppressions, saved segment rules, campaign and immutable localized versions, approval and recipient snapshot, dispatch attempts and provider events, staff OAuth connection and audit history. Keep one normalized address per organization, preserve the original spelling, and avoid provider-specific alias merging. Do not store credentials in audit history. Use provider-managed records where they meet the same guarantees.

## Rollout and proof

| Phase | Deliverable | Exit condition |
| --- | --- | --- |
| 0 — Feasibility | Create the independent package and demonstrate a draft round trip from MCP to a private Sherut preview. Test Resend and inventory consent evidence. | Prove draft creation and revision without any hosted ChatGPT grant. Prove unsubscribe, event mapping and sender isolation with controlled recipients before choosing transport. |
| 1 — Audience | Newsletter Manager access, website footer, confirmation, preferences, CSV import, subscriber directory, consent history, saved segments and suppressions. | Repeated import, missing consent, duplicate signup, expired confirmation, changed address, overlapping rules and unsubscribe tests pass in HE and EN. |
| 2 — Editorial | Approve masthead and footer across three sample layouts, then build the editor, revisions, test sends, approvals and scheduling. Connect MCP edits to the same revisions. Track the optional embedded assistant separately. | Test RTL/LTR, plain text, mobile, accessibility, two-editor conflicts, role restrictions, revoked MCP access and stale preview links. |
| 3 — Delivery | Dispatch, signed events, reports, reconciliation, kill switch and alerts. | Simulate duplicate jobs, worker interruption, late opt-out, event replay, complaint, bounce, quota failure and cancellation. Verify real test inboxes separately from API acceptance. |
| 4 — Pilot | Internal seed list, then a small approved opt-in audience with a named operator monitoring feedback. | Zero duplicate or known suppressed sends, every attempt traceable, all test complaints blocked before the next dispatch, and no model calls by the MCP server. Stop dispatch on discrepancies while leaving opt-outs and webhooks running. |

**Product measures** — Aim for a reviewed first draft within 15 minutes of a complete brief. Track confirmation rate, audience growth, time to publish and completed actions per delivered issue. Establish engagement baselines over the first three issues before setting growth targets.

**Privacy review before public collection and sending** — Have Israeli counsel review section 30A applicability by campaign purpose, including fundraising, required subject and sender disclosures, removal channels, targeted direct mailing, minors, tracking, retention, deletion requests and overseas processors. Update both notices and approve a policy for minimal suppression evidence after deletion. See the [Israeli Privacy Protection Authority guidance](https://www.gov.il/BlobFolder/legalinfo/direct_mail_2/he/DirectMail_Tikon13.pdf). These are product safeguards and review items, not legal certification.

## What to explore after the pilot

- **First priority** — A monthly issue builder that collects approved website stories and events since the last send, shows what was already featured and asks editors for any missing facts. Add event-specific QR signup and source reporting.
- **Next** — Separate supporter and school editions, reusable approved story blocks, a welcome series, frequency caps across campaigns, and a public archive for issues explicitly cleared for publication.
- **Later** — Subject experiments once there is enough volume, conversion integrations and AI-assisted campaign summaries using aggregate data only. Defer a full drag-and-drop designer, behavior-based profiling and cross-channel automation. Autonomous AI publishing stays out of scope.

## Decisions for the team

- **Owner** — Existing list size, file format, consent evidence and prior opt-outs. Each campaign defines its own objective and language.
- **Publisher** — Initial Newsletter Manager assignments, verified sender identity, monitored reply inbox and approved brand assets.
- **Engineering** — MCP endpoint and deployment ownership, optional embedded ChatGPT approval, Resend account limits and costs, feasible transport, webhook monitoring and pause thresholds.
- **Privacy lead** — Approved wording, permitted segmentation and tracking, data retention and treatment of younger subscribers.
