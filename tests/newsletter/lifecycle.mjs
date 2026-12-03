import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

// Run inside the host migration suite's disposable cluster. All delivery uses its private outbox.
export async function verifyNewsletterLifecycle(t, pool, outbox) {
  const { ORGANIZATION_ID: organizationId } = await import("../../lib/mentoring/server/db.ts");
  const { provider } = await import("../../lib/newsletter/provider.ts");
  assert.equal(provider.mode, "local");
  const { POST: subscriptions } = await import("../../app/api/newsletter/[action]/route.ts");
  const { POST: webhook } = await import("../../app/api/newsletter/webhook/route.ts");
  const { GET: worker } = await import("../../app/api/internal/newsletter/route.ts");
  const { audience, campaigns } = await import("../../lib/newsletter/services.ts");
  const { createNewsletterMcpServer } = await import("../../lib/newsletter/mcp.ts");
  const actor = { organizationId, userId: "editor-" + randomUUID() };
  await pool.query("INSERT INTO mentoring.newsletter_managers (organization_id,auth_user_id) VALUES ($1,$2)",
    [organizationId, actor.userId]);
  const server = createNewsletterMcpServer(actor, "https://staff.example.test",
    ["newsletter:drafts", "newsletter:segments", "newsletter:reports"]);
  const client = new Client({ name: "newsletter-lifecycle", version: "1" });
  const [remote, local] = InMemoryTransport.createLinkedPair();
  t.after(async () => { await client.close(); await server.close(); });
  await server.connect(local);
  await client.connect(remote);
  async function call(name, args = {}) {
    const result = await client.callTool({ name, arguments: args });
    assert.ok(!result.isError, name + " failed");
    assert.doesNotMatch(JSON.stringify(result), /@example\.test|[?&]token=/);
    return result.structuredContent;
  }
  async function messages() {
    const files = (await readdir(outbox)).filter(file => file.endsWith(".json"));
    return Promise.all(files.map(async file => JSON.parse(await readFile(join(outbox, file), "utf8"))));
  }
  const origin = process.env.NEWSLETTER_PUBLIC_ORIGIN;
  async function submit(action, data) {
    const response = await subscriptions(new Request(origin + "/api/newsletter/" + action, {
      method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(data),
    }), { params: Promise.resolve({ action }) });
    assert.equal(response.status, 200);
  }
  for (const address of ["reader", "bounce", "complaint", "failed"]) {
    await submit("subscribe", { email: address + "@example.test", language: "en", consent: true });
  }
  const confirmations = await messages();
  assert.equal(confirmations.length, 4);
  for (const mail of confirmations) {
    const url = new URL(mail.text.split("\n").find(line => line.startsWith(origin)));
    assert.equal(url.pathname, "/en/newsletter/confirm");
    await submit("confirm", { token: url.searchParams.get("token") });
  }
  const segment = await audience.saveSegment(actor, {
    name: "Readers", rules: { mode: "all", include: [{ field: "language", value: "en" }], exclude: [] },
  });
  const segments = await call("search_newsletter_segments", { query: "Read" });
  assert.deepEqual(segments.items, [{ id: segment.id, name: "Readers", count: 4 }]);
  const content = { language: "en", subject: "Community news", preheader: "Upcoming events",
    blocks: [{ type: "text", title: "Hello", body: "Read the programme", action: "See events", url: "https://example.org/events" }] };
  const draft = await call("create_newsletter_draft", { content, key: randomUUID() });
  const target = { draftId: draft.id, revision: draft.revision, segmentIds: [segment.id] };
  assert.equal((await call("count_newsletter_recipients", target)).eligible, 4);
  const { fingerprint } = await campaigns.preview(actor, target);
  const campaign = await campaigns.approve(actor, { ...target, fingerprint });
  const run = () => worker(new Request(origin + "/api/internal/newsletter", {
    headers: { authorization: "Bearer " + process.env.CRON_SECRET },
  }));
  for (const response of await Promise.all([run(), run()])) assert.equal(response.status, 204);
  const sent = (await messages()).filter(mail => mail.subject === content.subject);
  assert.equal(sent.length, 4);
  assert.equal(new Set(sent.map(mail => mail.headers["List-Unsubscribe"])).size, 4);
  const key = randomBytes(32);
  process.env.NEWSLETTER_RESEND_WEBHOOK_SECRET = "whsec_" + key.toString("base64");
  async function feedback(address, kind, extra = {}) {
    const mail = sent.find(item => item.to === address + "@example.test");
    const body = JSON.stringify({ type: "email." + kind, created_at: new Date().toISOString(),
      data: { email_id: mail.id, from: mail.from, to: [mail.to], ...extra } });
    const id = "msg_" + randomUUID();
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac("sha256", key).update([id, timestamp, body].join(".")).digest("base64");
    const request = new Request(origin + "/api/newsletter/webhook", {
      method: "POST", body, headers: { "svix-id": id, "svix-timestamp": timestamp, "svix-signature": "v1," + signature },
    });
    assert.equal((await webhook(request.clone())).status, 204);
    assert.equal((await webhook(request)).status, 204);
  }
  await feedback("reader", "complained", { from: "other@example.test" });
  await feedback("reader", "bounced", { email_id: randomUUID(), bounce: { type: "Permanent" } });
  assert.equal((await pool.query("SELECT 1 FROM newsletter.delivery_events WHERE organization_id=$1", [organizationId])).rowCount, 0);
  await feedback("reader", "delivered");
  await feedback("reader", "opened");
  await feedback("reader", "clicked", { click: { link: "https://example.org/events?private=1" } });
  await feedback("failed", "failed");
  const originalSender = process.env.NEWSLETTER_FROM;
  process.env.NEWSLETTER_FROM = "new-sender@example.test";
  try {
    await feedback("bounce", "bounced", { bounce: { type: "Permanent" } });
  } finally {
    process.env.NEWSLETTER_FROM = originalSender;
  }
  await feedback("complaint", "delivered");
  await feedback("complaint", "complained");
  const reader = sent.find(mail => mail.to === "reader@example.test");
  assert.match(reader.html, /Manage preferences/);
  assert.match(reader.text, /Unsubscribe/);
  const url = reader.headers["List-Unsubscribe"].slice(1, -1);
  const optOut = new Request(url, { method: "POST", body: new URLSearchParams(reader.headers["List-Unsubscribe-Post"]) });
  assert.equal((await subscriptions(optOut, { params: Promise.resolve({ action: "unsubscribe" }) })).status, 200);
  const report = await call("get_newsletter_campaign_report", { id: campaign.id });
  assert.equal(report.accepted, 4);
  assert.equal(report.delivered, 2);
  for (const field of ["opened", "clicked", "failed", "bounced", "complained", "unsubscribed"]) {
    assert.equal(report[field], 1, field);
  }
  assert.equal((await call("list_newsletter_campaigns")).items[0].id, campaign.id);
  const copy = await call("duplicate_newsletter_draft", { id: draft.id, revision: draft.revision, key: randomUUID() });
  assert.notEqual(copy.id, draft.id);
  assert.equal((await call("count_newsletter_recipients", { ...target, draftId: copy.id })).eligible, 1);
}
