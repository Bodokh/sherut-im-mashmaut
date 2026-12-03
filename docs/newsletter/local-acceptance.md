# Newsletter Studio 0.5.0 local acceptance

On 3 December 2026 the staff app installed `vendor/local-newsletter-studio-7984e7b245f487bc.tgz`. Its SHA-256 is `73bad18517e1e225ac3cbd81463074f9b3a882110379827b1558010a2597c4bf`. Lockfile integrity and installed source matched. The fresh consumer install, production build, focused staff lint, 91 package tests, 47 newsletter tests and 683 staff regression tests passed without skips.

A development Clerk OAuth client created a separate draft and edited its custom HTML through the staff MCP. A repeated update returned the same revision. The staff editor rejected unsupported styling and saved a valid second HTML card in revision 3. Checked the saved source, English and Hebrew labels, mobile layout, plain text, protected footer and private preview. PostgreSQL confirmed three revisions and no campaign. The original issue stayed at revision 2. The temporary verification client was closed. No email was sent or deployed. Rendering in external inboxes remains unverified for these cards.

## Previous acceptance pass

### Newsletter Studio 0.4.1 local acceptance

Tested 3 December 2026 against the staff app, Clerk development and an isolated PostgreSQL database. The local delivery adapter was active. No production campaign was created or sent during this pass.

The installed archive is `vendor/local-newsletter-studio-8684d9f01287326e.tgz`. Its SHA-256 is `6d2e691c390f4efb0cbe40989f5c68bed83b4727af37a20c0dc09dfc8c439b16`. The installed source matched the adjacent repository and the archive passed the lockfile integrity check.

| Check | Result |
| --- | --- |
| Package and consumer | 86 tests passed. A fresh consumer installed the archive and verified imports, UI assets, migrations and both language examples. |
| Staff | 46 newsletter tests and 683 mentoring tests passed with no skips. Production build and focused lint passed. |
| Clerk OAuth | A local PKCE client obtained a grant from Clerk development. Staff exposed 12 tools, including draft writes, segment counts and campaign reports. No send tool was exposed. |
| Draft integrity | Created a five-image Hebrew issue, read it back and edited it. Repeating both writes returned the same revisions. PostgreSQL contained two revisions and no campaign for this issue. |
| Browser | A real newsletter manager opened the private second revision, editor, draft list, audience, segments, connections and campaign reports. Checked 320, 375 and 390 pixel phone views across the flows and restored desktop size. Checked English and Hebrew, including an empty contact search and reset. |
| Feedback | The earlier single-recipient report displayed one accepted, one delivered, one unique open and one unique clicker. The simulated feedback report displayed one bounce and one complaint. These were existing receipts. |
| Delivery | Disposable database tests covered duplicate dispatch, scheduling, stale approvals, signed events, opt-outs, suppression and renewal of expiring opt-out links on retries. |

## Release boundary

The local client was closed after verification. Cloud AI clients need a reachable HTTPS staff endpoint and their own authorized connection. Production Clerk settings, permanent Resend webhook, tracking, sender settings, database migrations and worker activation require the [release procedure](./staff-pilot.md). Production readiness checks must run with the target configuration. The local delivery configuration intentionally fails the live Resend preflight.

The package uses MIT as a proposed license. Confirm ownership and licensing before public distribution. Neither repository was published or deployed in this pass.
