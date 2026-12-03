import assert from "node:assert/strict";
import test from "node:test";
import { providerIssues } from "../../scripts/newsletter/provider-check.mjs";

const env = {
  NEWSLETTER_FROM: "Updates <news@updates.example.org>",
  NEWSLETTER_TRACK_CLICKS: "true",
  NEWSLETTER_RESEND_WEBHOOK_SECRET: "secret-only-for-test",
};
const origin = "https://example.org";
function service(details) {
  return {
    list: async ({ after }) => ({ data: after
      ? { data: [details], has_more: false }
      : { data: [{ id: "other", name: "other.example.org" }], has_more: true } }),
    get: async id => {
      assert.equal(id, details.id);
      return { data: details };
    },
  };
}
function fixture() {
  const domain = {
    id: "sender", name: "updates.example.org", status: "verified", capabilities: { sending: "enabled" },
    open_tracking: false, click_tracking: true,
    records: ["SPF", "SPF", "DKIM"].map(record => ({ record, status: "verified" })),
  };
  const hook = {
    id: "hook", endpoint: origin + "/api/newsletter/webhook", status: "enabled",
    events: ["sent", "delivered", "delivery_delayed", "failed", "suppressed", "bounced", "complained", "clicked"]
      .map(name => "email." + name),
    signing_secret: env.NEWSLETTER_RESEND_WEBHOOK_SECRET,
  };
  return { domain, hook, api: { domains: service(domain), webhooks: service(hook) } };
}

test("provider check inspects the configured sender, tracking and enabled webhook across pages", async () => {
  const { api, hook, domain } = fixture();
  assert.deepEqual(await providerIssues(api, env, origin), []);
  domain.records[0].status = "pending";
  domain.open_tracking = true;
  hook.events = hook.events.filter(event => event !== "email.complained");
  hook.signing_secret = "wrong-secret";
  const issues = await providerIssues(api, env, origin);
  assert.equal(issues.length, 4);
  assert.match(issues.join(" "), /email.complained/);
  assert.doesNotMatch(issues.join(" "), /secret-only-for-test|wrong-secret/);
});

test("provider check requires the separate confirmation domain and matching webhook address", async () => {
  const { api, hook } = fixture();
  hook.endpoint += "-other";
  const issues = await providerIssues(api, { ...env, NEWSLETTER_CONFIRMATION_FROM: "news@example.org" }, origin);
  assert.equal(issues.length, 2);
  assert.match(issues[0], /domain/);
  assert.match(issues[1], /webhook/);
});

test("provider check detects unusable senders and tracking DNS independently of receiving", async () => {
  const { api, domain } = fixture();
  domain.status = "failed";
  assert.match((await providerIssues(api, env, origin)).join(), /authentication/);
  domain.status = "partially_failed";
  domain.records.push({ record: "Receiving", status: "failed" });
  assert.deepEqual(await providerIssues(api, env, origin), []);
  domain.records.push({ record: "Tracking", status: "pending" });
  assert.match((await providerIssues(api, env, origin)).join(), /tracking DNS/);
});
