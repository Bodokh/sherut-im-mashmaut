# Email marketing for Sherut — build or integrate?

Decision brief · 3 December 2026 · Based on published documentation and repositories. No live account, campaign or inbox tests.

## Recommendation

Start with **Resend Broadcasts plus a small staff editor and approval flow**. Sherut already uses Resend for transactional mail and has a bilingual renderer. Broadcasts is a separate marketing product. Confirm pricing and audience limits for the actual opt-in list before committing. If the entire backend must be open source, pilot **listmonk** instead. Pick one system to own subscriptions and dispatch.

Keep the independent open-source project focused on what staff experience. An editor asks an AI client for a newsletter, gets a staff-only link, edits the body inside a protected branded frame, reviews the recipients and authorizes the exact version to send. The model never needs mailing list access. A reusable package is worth extracting if a second installation can repeat this flow with different branding and identity.

The earlier [product plan](plan.md) describes the desired behavior. Treat its backend and repository scope as provisional until the pilot below. No new product name, license or repository is decided.

## What the market already provides

| Candidate | Evidence of fit | Cost or gap for Sherut |
| --- | --- | --- |
| [Resend Broadcasts](https://resend.com/docs/api-reference/broadcasts/create-broadcast) | Accepts HTML, drafts and scheduled campaigns. [Segments](https://resend.com/docs/dashboard/contacts/manage-segments), [reader topics](https://resend.com/docs/dashboard/contacts/manage-topics), [CSV import](https://resend.com/changelog/csv-contacts-import), [events](https://resend.com/docs/webhooks/event-types) and [automatic suppression](https://resend.com/changelog/suppression-list-support) cover much of delivery. | Hosted and [priced by contacts](https://resend.com/pricing). Creating a broadcast can also send it. Keep that operation behind the staff approval action. Prove frozen targeting and late opt-outs. Named segments alone do not demonstrate saved dynamic rules. |
| [listmonk](https://github.com/knadh/listmonk) | AGPLv3, Go and Postgres. [Templates](https://listmonk.app/docs/templating/) put a body inside a branded frame. [Campaign APIs](https://listmonk.app/docs/apis/campaigns/) include preview, testing and analytics. [Roles](https://listmonk.app/docs/roles-and-permissions/) separate managing campaigns from sending. [Double opt-in](https://listmonk.app/docs/concepts/) is built in. | Run and maintain another service. Resend is absent from the [native bounce integrations](https://listmonk.app/docs/bounces/). Bridge signed feedback including complaints, or select a supported transport. Verify per-recipient delivery reporting and test-send permissions. |
| [Plunk](https://github.com/useplunk/plunk) | AGPLv3. [Official MCP](https://docs.useplunk.com/guides/mcp-server) already creates campaigns, manages segments and can send with confirmation. [List hygiene](https://docs.useplunk.com/guides/list-hygiene) handles hard bounces and complaints. | Its documented MCP options include read-only and broader writes. Confirming in chat would not enforce staff-only publication. The [localization list](https://docs.useplunk.com/guides/localization) omits Hebrew for the automatic footer and subscriber pages. |
| [Newsletter by Andrea Pollastri](https://github.com/andreapollastri/newsletter) | MIT. Laravel and Filament with an editor role, HTML templates, preview, REST, MCP message creation, one-click unsubscribe and tracking. Strong precedent for the proposed workflow. | Separate administration and identity. The documented MCP tools include draft or ready creation and reports. Verify editor restrictions, revision updates, feedback webhooks and private preview links before adopting. |
| [OpenNewsletter](https://github.com/clawnify/OpenNewsletter) | MIT. AI drafting, design tokens, reusable templates, mobile preview, embedded signup, confirmation and Resend feedback. Closest reference for the editor experience. | Cloudflare Workers and D1. Its standalone assistant uses OpenRouter. Verify client-neutral MCP, staff identity, protected layout and targeting before considering a port. |
| [OpenCadence](https://github.com/krunalcodes/OpenCadence) | MIT. Visual templates, segments, newsletters, Resend bounce and complaint handling and suppression. | Separate application, authentication and worker. Its AI assistant expects an OpenAI-compatible endpoint and key. Staff review links and draft-only MCP remain unverified. |
| [EmaReach](https://github.com/ritik-prog/emareach) | MIT. The likely “Emma Reach” match. Strong mailbox-based outbound sequences, warm-up, A/B templates and engagement tracking. [Feedback handlers](https://github.com/ritik-prog/emareach/blob/main/emareach-backend/routes/webhooks.py) include SendGrid. | Its core workflow is outbound prospecting. A protected newsletter frame, opt-in subscriber journey, native Resend feedback and embedded draft review were not established. |
| [OpenMail](https://github.com/kaijiabo/openmail) | Native MCP, broadcast API, templates, analytics and Resend. | The [Elastic License 2.0](https://github.com/kaijiabo/openmail/blob/main/LICENSE) restricts some hosted offerings. Avoid assuming unrestricted reuse based on the README. |

## What is actually worth building

**Reuse** the existing staff authentication, newsletter roles to be added to that system, site footer, bilingual email styling and provider delivery capabilities. Start with a small set of editable body blocks. If richer editing is needed, evaluate the [React Email editor](https://react.email/editor) and its [direction guidance](https://react.email/docs/components/html). The header, legal footer and provider unsubscribe placeholder stay outside the editable body. Test mixed Hebrew and English in received mail.

**Build** only the workflow that joins those pieces. Use the same saved draft for manual editing and MCP. Provide template guidance, creation, retrieval and revision tools. Enforce staff identity, role, revision checks and a private link. Keep provider credentials and all send, schedule, subscriber and export operations outside MCP. No hosted ChatGPT plan grant is needed for that architecture. Embedded ChatGPT generation stays optional.

**Prove before building more** whether the chosen provider can enforce the audience decision. Let staff create and edit contacts and rules in their workspace. Use provider APIs for routine work. Keep consent evidence, approval and exclusion reasons locally where the provider cannot represent them. Avoid duplicating the whole mailing database or writing a second sending queue.

## Pilot and decision criteria

1. Use synthetic addresses in an isolated test audience. Import a duplicate and a prior opt-out. Confirm a footer signup. Combine overlapping filters and check unique eligible counts. Verify global and topic exclusions.
2. Create one Hebrew issue from an MCP client. Open the private link, revise it from chat and verify that a stale approval and an unauthorized viewer are blocked. Repeat with English and another compatible client. No recipient data should enter the AI conversation.
3. Review a test email on mobile and desktop. Check subject, preheader, direction, protected header and footer, plain text, delivered links and one-click unsubscribe. Confirm there is no double tracking or duplicate footer.
4. Approve a controlled audience. Add a subscriber and remove another before dispatch. The late addition must stay out and the opt-out must be skipped. Verify that the reviewed body and template stay unchanged. Test provider-supported bounce and complaint simulations, repeated events and the campaign report.
5. **Use Resend** if it passes and the contact price works. **Try listmonk** if hosted cost, audience control or self-hosting blocks it. If either backend works, stop building infrastructure. If both fail, document the exact missing capability before implementing it. Publish a reusable module only after testing a second host with different branding and access rules.

## Product positioning to test

“Turn a conversation into a branded email campaign your team can review and send inside its own app.”

AI writing, templates, MCP and newsletters already exist. The differentiation hypothesis is an installable review experience with protected branding, bilingual rendering, limited AI permissions and host-owned approval across providers. This review found no verified drop-in match for the entire combination. That is a reason to test the integration, not evidence of market demand.
