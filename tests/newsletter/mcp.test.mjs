import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

// Exercise SDK discovery, validation, calls and response serialization without a database.
const store = `
  import { DraftConflictError, NewsletterAccessError } from "${import.meta.resolve("@local/newsletter-studio/store")}";
  export { NewsletterAccessError };
  export const calls = [];
  export const sms = {}, contacts = {};
  const id = "96d0c95f-1a7b-4b91-90e0-b64205c0c112";
  let draft;
  export async function listDrafts() { return draft ? [draft] : []; }
  function check(actor) {
    if (actor.organizationId !== "org" || actor.userId !== "editor") throw new Error("private database error");
  }
  export const audience = {
    async listSegments(actor) {
      check(actor);
      return [{ id, name: "Stories", count: 12, rules: { include: ["private"] } }];
    }
  };
  export const campaigns = {
    async preview(actor, input) {
      check(actor);
      if (input.draftId !== id || input.revision !== 3 || input.segmentIds[0] !== id || input.topic !== "stories") {
        throw new Error("private preview error");
      }
      return { eligible: 8, matched: 15, fingerprint: "private", replyTo: "private@example.org" };
    },
    async list(actor) {
      check(actor);
      return [{ id, draftId: id, revision: 3, subject: "Stories", alternateSubject: "Alternate title", total: 8, recipients: ["private@example.org"] }];
    },
  };
  export const emailOnlyAudience = audience, emailOnlyCampaigns = campaigns;
  export const events = {
    async report(actor, campaignId) {
      check(actor);
      if (campaignId === "a1d9cfa1-015a-4361-a152-98019efb0c53") {
        return { accepted: 10, delivered: 10, trackOpens: true, opened: 6, trackClicks: true, clicked: 2,
          metadata: { mode: "resend", status: "completed", subject: "Earlier", language: "en", internal: "private" },
          variants: [{variant:"B",subject:"Alternate title",assigned:5,accepted:5,delivered:5,opened:3,clicked:1,recipient:"private"}] };
      }
      if (campaignId !== id) throw new Error("private report error");
      return { delivered: 7, failed: 1, trackOpens: false, opened: 0, clicked: 1, trackClicks: true,
        accepted: 8, bounced: 0, delayed: 0, complained: 0, pending: 0, suppressed: 0, unsubscribed: 1, lastEventAt: null,
        links: [{ url: "/private" }], failures: [{ reason: "private" }], email: "private@example.org" };
    },
  };
  export const emailOnlyEvents = events;
  export async function createDraft(actor, content, key) {
    calls.push({ actor, content, key });
    if (key === "reused") throw new DraftConflictError();
    if (key === "fail") throw new Error("private database error");
    return draft = { id, subject: content.subject, revision: 1, content };
  }
  export async function getDraft(actor, requested) {
    if (actor.userId === "revoked") throw new NewsletterAccessError();
    return requested === id ? draft : null;
  }
  export async function updateDraft(actor, requested, expected, content, key) {
    calls.push({ actor, requested, expected, content, key });
    if (draft.revision !== expected) throw new DraftConflictError();
    return draft = { id, subject: content.subject, revision: expected + 1, content };
  }
  export const emailOnlyDrafts = { createDraft, getDraft, listDrafts, updateDraft };
`;
const stub = "data:text/javascript," + encodeURIComponent(store);
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.endsWith("/newsletter/mcp.ts") && ["./store", "./services", "./sms-services"].includes(specifier)) {
      return { shortCircuit: true, url: stub };
    }
    return nextResolve(specifier, context);
  },
});
const { createNewsletterMcpServer } = await import("../../lib/newsletter/mcp.ts");
hooks.deregister();
const { calls } = await import(stub);

const actor = { organizationId: "org", userId: "editor" };
const issue = { language: "he", subject: "הזמנה", preheader: "מפגש", blocks: [{ type: "text", title: "דוגמה", body: "תוכן" }] };

async function connect(t, user = actor, scopes = ["newsletter:drafts"]) {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "newsletter-test", version: "1" });
  const server = createNewsletterMcpServer(user, "http://localhost:3000/staff", scopes);
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  t.after(async () => { await client.close(); await server.close(); });
  return client;
}

test("MCP exposes only draft tools, returns private revision links and rejects stale updates", async (t) => {
  const client = await connect(t);
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name).sort(), [
    "create_newsletter_draft", "duplicate_newsletter_draft", "get_newsletter_draft", "get_newsletter_template",
    "list_newsletter_drafts", "list_newsletter_images", "list_newsletter_templates", "update_newsletter_draft",
  ]);
  const call = (name, args = {}) => client.callTool({ name, arguments: args });
  const template = await call("get_newsletter_template");
  assert.equal(template.structuredContent.gallery.length, 8);
  const saved = await call("create_newsletter_draft", { content: issue, key: "first" });
  const { id, reviewUrl } = saved.structuredContent;
  assert.equal(reviewUrl, "http://localhost:3000/staff/newsletter/" + id + "?revision=1");
  assert.ok(saved.content[0].text.includes(reviewUrl));
  assert.deepEqual(calls.at(-1), { actor, content: issue, key: "first" });
  const content = { ...issue, subject: "עדכון" };
  const update = { id, expectedRevision: 1, key: "next", content };
  const updated = await call("update_newsletter_draft", update);
  assert.equal(updated.structuredContent.reviewUrl, reviewUrl.replace("=1", "=2"));
  assert.deepEqual(calls.at(-1), { actor, requested: id, expected: 1, content, key: "next" });
  const stale = await call("update_newsletter_draft", { ...update, key: "another" });
  assert.equal(stale.isError, true);
  assert.match(stale.content[0].text, /get_newsletter_draft/);
  const read = await call("get_newsletter_draft", { id });
  assert.deepEqual(read.structuredContent.content, content);
  assert.equal(read.structuredContent.revision, 2);
});

test("optional grants independently expose audience counts and campaign aggregates without recipient details", async (t) => {
  const id = "96d0c95f-1a7b-4b91-90e0-b64205c0c112";
  const segments = await connect(t, actor, ["newsletter:drafts", "newsletter:segments"]);
  const reports = await connect(t, actor, ["newsletter:drafts", "newsletter:reports"]);
  const call = (client, name, args = {}) => client.callTool({ name, arguments: args });
  for (const client of [segments, reports]) {
    const { tools } = await client.listTools();
    assert.equal(tools.length, client === reports ? 11 : 10);
    const mutations = tools.filter(tool => !tool.annotations.readOnlyHint).map(tool => tool.name).sort();
    assert.deepEqual(mutations, ["create_newsletter_draft", "duplicate_newsletter_draft", "update_newsletter_draft"]);
  }
  assert.equal((await call(segments, "get_newsletter_campaign_report", { id })).isError, true);
  assert.equal((await call(reports, "search_newsletter_segments")).isError, true);
  const search = await call(segments, "search_newsletter_segments", { query: "STOR" });
  assert.deepEqual(search.structuredContent.items, [{ id, name: "Stories", count: 12 }]);
  const target = { draftId: id, revision: 3, segmentIds: [id], topic: "stories" };
  const count = await call(segments, "count_newsletter_recipients", target);
  assert.deepEqual(count.structuredContent, { eligible: 8, matched: 15 });
  assert.equal((await call(segments, "count_newsletter_recipients", { ...target, send: true })).isError, true);
  const campaigns = await call(reports, "list_newsletter_campaigns", { query: "stories" });
  assert.equal(campaigns.structuredContent.items[0].draftId, id);
  const report = await call(reports, "get_newsletter_campaign_report", { id });
  assert.deepEqual(report.structuredContent, {
    id, delivered: 7, failed: 1, trackOpens: false, opened: 0, clicked: 1, trackClicks: true,
    accepted: 8, bounced: 0, delayed: 0, complained: 0, pending: 0, suppressed: 0, unsubscribed: 1, lastEventAt: null,
  });
  const comparison = "compare_newsletter_campaigns";
  const pair = { id, baselineId: "a1d9cfa1-015a-4361-a152-98019efb0c53" };
  assert.equal((await call(segments, comparison, pair)).isError, true);
  const byAlternate = await call(reports, "list_newsletter_campaigns", { query: "alternate" });
  assert.equal(byAlternate.structuredContent.items[0].alternateSubject, "Alternate title");
  const compared = await call(reports, comparison, pair);
  assert.equal(compared.structuredContent.baseline.variants[0].clicked, 1);
  assert.equal(compared.structuredContent.changePercentagePoints.opened, null);
  const revoked = await connect(t, { ...actor, userId: "revoked" }, ["newsletter:drafts", "newsletter:reports"]);
  const forbidden = await call(revoked, comparison, pair);
  assert.equal(forbidden.isError, true);
  assert.doesNotMatch(JSON.stringify([byAlternate, compared, forbidden]), /private|fingerprint|recipients|rules/);
  const denied = await call(revoked, "get_newsletter_campaign_report", { id });
  assert.equal(denied.isError, true);
  assert.doesNotMatch(JSON.stringify([search, count, campaigns, report, denied]), /private|fingerprint|recipients|rules/);
});

test("MCP rejects external actors, delivery options and unsafe content, and hides failures", async (t) => {
  const client = await connect(t);
  const before = calls.length;
  for (const extra of [{ actor }, { send: true }, { content: { ...issue, recipients: [] } }, { key: "  " }]) {
    const result = await client.callTool({ name: "create_newsletter_draft", arguments: { content: issue, key: "op", ...extra } });
    assert.equal(result.isError, true);
  }
  assert.equal(calls.length, before);
  const invalid = await client.callTool({
    name: "update_newsletter_draft",
    arguments: { id: crypto.randomUUID(), content: issue, key: "bounds", expectedRevision: 2147483647 },
  });
  assert.equal(invalid.isError, true);
  assert.equal(calls.length, before);
  const reused = await client.callTool({ name: "create_newsletter_draft", arguments: { key: "reused", content: issue } });
  assert.equal(reused.isError, true);
  assert.match(reused.content[0].text, /fresh key/);
  const revoked = await connect(t, { ...actor, userId: "revoked" });
  const args = { name: "get_newsletter_draft", arguments: { id: crypto.randomUUID() } };
  for (const result of [
    await client.callTool(args), await revoked.callTool(args),
    await client.callTool({ name: "create_newsletter_draft", arguments: { key: "fail", content: issue } }),
  ]) {
    assert.equal(result.isError, true);
    assert.doesNotMatch(JSON.stringify(result), /reviewUrl|private database error|localhost/);
  }
});

test("combined MCP tools require the intersection of their OAuth scopes", async t => {
  const base = ["newsletter:drafts", "newsletter:sms:drafts", "newsletter:contact-lists"];
  const segments = "newsletter:segments", reports = "newsletter:reports";
  const projects = ["estimate_campaign_project", "propose_campaign_project"];
  const insights = ["get_campaign_insights"];
  async function check(scopes, expected) {
    const client = await connect(t, actor, scopes);
    const names = (await client.listTools()).tools.map(tool => tool.name);
    assert.deepEqual(names.filter(name => [...projects, ...insights].includes(name)).sort(), expected.slice().sort());
  }
  const { NewsletterAccessError } = await import(stub);
  for (const scopes of [[], [...base.slice(1), segments, reports]]) {
    assert.throws(() => createNewsletterMcpServer(actor, "http://localhost:3000/staff", scopes), NewsletterAccessError);
  }
  for (const omitted of base.slice(1)) await check([...base.filter(scope => scope !== omitted), segments, reports], []);
  await check([...base, segments], projects);
  await check([...base, reports], insights);
  await check([...base, segments, reports], [...projects, ...insights]);
});
