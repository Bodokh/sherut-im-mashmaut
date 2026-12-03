# Micropay for SMS campaigns

The Staff app uses its existing [Micropay transport](../mentoring/micropay-integration.md) for newsletter SMS. Approval, scheduling, recipient selection and opt-outs stay in the newsletter package. Internal Staff messages and automated mentoring reminders retain their existing configuration and permissions.

## Local rehearsal

Run the development app with a disposable database and synthetic contacts. Outside a hosted environment, `development` and `test` default to local simulation when `NEWSLETTER_SMS_DELIVERY` is unset. An explicit value of `local` also selects simulation in those environments. The sender reads `Local demo`. A rehearsal stores the final text in `newsletter.sms_outbox`, including an opt-out link for the local contact. Treat these messages as private. Use a loopback origin for local links.

No Micropay credential is required. Never use live API validation to simulate a campaign. Micropay's [SMS API](https://site.micropay.co.il/api/send-sms.php) may send messages when `validate` is provided.

To run the adapter and receipt tests with mocked transport and database writes, use the following command from the repository root.

```sh
node --conditions=react-server --import ./tests/mentoring/server/typescript-loader.mjs \
  --experimental-strip-types --test tests/newsletter/sms-provider.test.mjs tests/newsletter/sms-receipt.test.mjs
```

## Live configuration

Live newsletter SMS is disabled by default. Apply the contact and SMS migrations and verify the public HTTPS unsubscribe flow and scheduler before enabling it. Reuse existing server settings in place. Keep all credentials out of browser code, URLs, logs and source control.

| Setting | Required value |
| --- | --- |
| `MENTORING_SMS_PROVIDER` | `micropay` |
| `MENTORING_MICROPAY_TOKEN` | Existing SMS-enabled Micropay token |
| `MENTORING_MICROPAY_SENDER` | Existing verified sender approved for this use |
| `MENTORING_SMS_SENDING_ENABLED` | `true` |
| `NEWSLETTER_SMS_DELIVERY` | `micropay` |
| `NEWSLETTER_SMS_PRICE_PER_SEGMENT` | Positive decimal number in ILS from the actual account tariff |
| `CRON_SECRET` | Existing scheduler secret |
| `NODE_ENV` | `production` |
| `VERCEL_ENV` | `production` on Vercel |

An unset or invalid tariff disables live delivery. An absent tariff in simulation means the cost estimate is unavailable. The preview counts each personalized message including its opt-out URL. Unicode, multipart encoding and provider-side billing rules can change the charge. Reconcile estimates with the provider's invoice.

The transport supports canonical Israeli mobile numbers of the form `+9725XXXXXXXX`. Each final message is limited to 1,000 UTF-16 code units. There is one immediate request per recipient, with a ten-second timeout. The package schedules queued messages and does not upload lists to Micropay. Campaign throughput depends on worker batch size, cron frequency and provider response time.

The [historical sender check](../mentoring/micropay-integration.md#confirmed-evidence) recorded a personal sender being substituted by Micropay. Confirm current sender authorization in the provider account before launch. Verify the displayed sender and opt-out flow on an approved test handset before any broad campaign. No provider setting changes are part of this local implementation.

## Interpreting outcomes

A valid Micropay task ID confirms queue acceptance only. Explicit rejection is a failure. Network failure, timeout or a malformed or contradictory reply leaves an unknown outcome. Do not resend unknown outcomes automatically. Check the provider's outgoing report before considering manual follow-up. The [campaign status endpoint](https://site.micropay.co.il/api/campaign-status.php) cannot establish handset delivery.

## Optional trusted delivery receipt relay

The [Micropay delivery callback](https://site.micropay.co.il/api/webhook-dlr.php) is configured at account level. Its public contract does not specify a signature or authenticated origin. No direct callback is configured on the shared account. Without verified receipts the report can show accepted messages indefinitely.

Only connect a relay that independently authenticates the Micropay source and filters for this integration. A relay that merely forwards anonymous Internet requests cannot establish authenticity. Confirm the provider's supported authentication method and coordinate shared-account routing before activation.

1. Set `NEWSLETTER_SMS_RECEIPT_SECRET` to a dedicated high-entropy random value of at least 32 non-whitespace characters, separate from both the scheduler secret and Micropay token. Configure the same secret on the trusted relay. This endpoint remains usable for late receipts after outbound delivery is paused.
2. Forward campaign delivery events only. Use HTTPS `POST /api/internal/newsletter/sms-receipt` with `Authorization: Bearer <relay-secret>`, `Content-Type: application/json` and a body no larger than 4 KiB. Use the original Micropay string fields as shown below.
3. Treat HTTP 200 as success and HTTP 400 as malformed. Investigate HTTP 401 credentials. Honor `Retry-After` for HTTP 503 because the receipt can arrive before the task ID commits. Bound retries and quarantine unresolved events for manual reconciliation. Never retry the original SMS in response to a failed callback.

```json
{"type":"pushreg","msgid":"73628","phone":"0501234567","status":"ok"}
```

The host matches the organization, Micropay campaign mode, original normalized phone and task ID. Status `ok` confirms delivery and `nd` records failure. Repeated matching receipts are idempotent. Unmatched or conflicting events do not update campaign results.

## Pause and recovery

Set `NEWSLETTER_SMS_DELIVERY=disabled` and redeploy the worker and Staff app to pause only campaign SMS. Leave the shared mentoring flags intact. Resolve outstanding claims and review queued campaigns before re-enabling. Preserve the live public opt-out route and any trusted receipt relay for previously submitted campaigns.
