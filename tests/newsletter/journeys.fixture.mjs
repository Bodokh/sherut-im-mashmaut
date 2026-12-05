import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Loaded after the host integration suite installs a socket-only test database.
export async function verifyStaffJourneys(pool) {
  const { ORGANIZATION_ID: org } = await import("../../lib/mentoring/server/db.ts");
  const { flows } = await import("../../lib/newsletter/studio-services.ts");
  const { contacts, sms, runSmsQueue } = await import("../../lib/newsletter/sms-services.ts");
  const { campaigns, runNewsletterQueue, audience } = await import("../../lib/newsletter/services.ts");
  const { smsProvider } = await import("../../lib/newsletter/sms-provider.ts");
  const { provider } = await import("../../lib/newsletter/provider.ts");
  const { NewsletterAccessError } = await import("../../lib/newsletter/store.ts");
  assert.equal(provider.mode, "local");
  assert.equal(smsProvider.mode, "local");
  const actor = { organizationId: org, userId: randomUUID() };
  const editor = { organizationId: org, userId: randomUUID() };
  await pool.query(`INSERT INTO mentoring.newsletter_managers(organization_id,auth_user_id,communications)
    VALUES ($1,$2,true), ($1,$3,false)`, [org, actor.userId, editor.userId]);
  const list = await contacts.saveList(actor, { name: "New supporters" });
  const initial = await flows.save(actor, {
    name: "Welcome", listId: list.id, delayHours: 0,
    yes: { kind: "email", subject: "Welcome", language: "he", body: "Thanks for joining" },
  });
  await flows.save(actor, {
    name: "SMS reminder", sourceFlowId: initial.id, delayHours: 0,
    yes: { kind: "sms", language: "he", body: "תזכורת לקראת המפגש" },
  });
  const contact = await contacts.save(actor, {
    name: "Test", email: "journey@example.test", phone: "0507654321", language: "he",
    listIds: [list.id], manualApproval: true,
  });
  assert.equal(await flows.run(org), 1);
  const [task] = (await flows.page(actor, {})).tasks;
  const draft = await flows.draft(actor, { id: task.id });
  const input = { draftId: draft.id, revision: 1, segmentIds: [] };
  await assert.rejects(campaigns.preview(editor, input), NewsletterAccessError);
  await assert.rejects(campaigns.test(editor, { draftId: draft.id, revision: 1, key: randomUUID() },
    "restricted@example.test"), NewsletterAccessError);
  await verifyWorkflowDraftAccess(pool, actor, editor, draft.id);
  const preview = await campaigns.preview(actor, input);
  assert.equal(preview.eligible, 1);
  assert.equal(preview.workflowRecipient.email, contact.email);
  const approved = await campaigns.approve(actor, { ...input, fingerprint: preview.fingerprint });
  await verifyWorkflowReportAccess(actor, editor, approved.id);
  assert.equal((await flows.page(actor, {})).total, 0);
  assert.equal(await flows.run(org), 0);
  await runNewsletterQueue();
  assert.equal(await flows.run(org), 1);
  assert.equal(await flows.run(org), 0);
  const [next] = (await flows.page(actor, {})).tasks;
  assert.equal(next.action.kind, "sms");
  const request = { id: next.id };
  await assert.rejects(sms.flowSmsPreview(editor, request), NewsletterAccessError);
  const estimate = await sms.flowSmsPreview(actor, request);
  assert.equal(estimate.recipient.phone, contact.phone);
  assert.equal(estimate.cost, 0.02 * estimate.segments);
  const approval = { ...request, confirmed: true, key: randomUUID(), fingerprint: estimate.fingerprint };
  await assert.rejects(sms.flowSmsApprove(editor, approval), NewsletterAccessError);
  const campaign = await sms.flowSmsApprove(actor, approval);
  assert.equal((await flows.page(actor, {})).total, 0);
  await Promise.all([runSmsQueue(), runSmsQueue()]);
  const report = await sms.report(actor, { id: campaign.id });
  assert.equal(report.campaign.accepted, 1);
  assert.equal(report.items[0].phone, contact.phone);
  await assert.rejects(contacts.history(editor, { id: contact.id }), NewsletterAccessError);
  const history = await contacts.history(actor, { id: contact.id });
  assert.equal(history.engagement.score, 0);
  assert.deepEqual(new Set(history.items.filter(item => item.local).map(item => item.channel)), new Set(["sms", "email"]));
  const rules = { mode: "all", include: [{ field: "scoreAtLeast", value: "10" }], exclude: [] };
  await assert.rejects(audience.previewSegment(editor, rules), { status: 403 });
  assert.equal((await audience.previewSegment(actor, rules)).smsEligible, 0);
}

async function verifyWorkflowDraftAccess(pool, actor, editor, id) {
  const { getDraft, listDrafts, listDraftPage, listVersions, updateDraft, DraftNotFoundError } =
    await import("../../lib/newsletter/store.ts");
  const original = await getDraft(actor, id);
  assert.equal(original.workflow, true);
  assert.equal(await getDraft(editor, id, 1), null);
  assert.deepEqual(await listVersions(editor, id), []);
  assert.equal((await listDrafts(editor)).some(row => row.id === id), false);
  const filtered = await listDraftPage(editor, { q: original.subject, excludeWorkflows: false });
  assert.equal(filtered.items.some(row => row.id === id), false);
  await assert.rejects(updateDraft(editor, id, 1, original.content, randomUUID()), DraftNotFoundError);

  const scopes = ["newsletter:drafts", "newsletter:contact-lists"];
  const update = { id, expectedRevision: 1, content: original.content, key: randomUUID() };
  for (const [who, grant, permitted] of [
    [actor, ["newsletter:drafts"], false], [editor, scopes, false], [actor, scopes, true],
  ]) {
    await withMcp(who, grant, async call => {
      try {
        const result = await call("get_newsletter_draft", { id });
        if (permitted) {
          assert.equal(result.structuredContent.workflow, true);
          // A connection created before a downgrade must lose access immediately.
          await pool.query("UPDATE mentoring.newsletter_managers SET communications=false WHERE organization_id=$1 AND auth_user_id=$2",
            [actor.organizationId, actor.userId]);
          assert.equal((await call("get_newsletter_draft", { id })).isError, true);
        } else assert.equal(result.isError, true);
        const list = await call("list_newsletter_drafts", { query: original.subject });
        assert.equal(list.structuredContent.items.some(item => item.id === id), false);
        assert.equal((await call("update_newsletter_draft", update)).isError, true);
      } finally {
        if (permitted) await pool.query("UPDATE mentoring.newsletter_managers SET communications=true WHERE organization_id=$1 AND auth_user_id=$2",
          [actor.organizationId, actor.userId]);
      }
    });
  }
  assert.equal((await getDraft(actor, id)).revision, 1);
}

async function withMcp(who, grant, run) {
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const { InMemoryTransport } = await import("@modelcontextprotocol/sdk/inMemory.js");
  const { createNewsletterMcpServer } = await import("../../lib/newsletter/mcp.ts");
  const server = createNewsletterMcpServer(who, "http://localhost:3000/staff", grant);
  const client = new Client({ name: "workflow-permissions", version: "1" });
  const [a,b] = InMemoryTransport.createLinkedPair();
  const call = (name, args) => client.callTool({ name, arguments: args });
  try {
    await server.connect(a);
    await client.connect(b);
    await run(call);
  } finally {
    await client.close();
    await server.close();
  }
}

async function verifyWorkflowReportAccess(actor, editor, id) {
  const { campaigns, events } = await import("../../lib/newsletter/services.ts");
  assert.equal((await campaigns.page(editor, { selectedId: id })).selected, undefined);
  await assert.rejects(events.report(editor, id), /Campaign unavailable/);
  const base = ["newsletter:drafts", "newsletter:reports"];
  const full = [...base, "newsletter:contact-lists"];
  for (const [who, grant, permitted] of [[actor, base, false], [editor, full, false], [actor, full, true]]) {
    await withMcp(who, grant, async call => {
      const list = await call("list_newsletter_campaigns", { query: "Welcome" });
      assert.equal(list.structuredContent.items.some(item => item.id === id), permitted);
      const report = await call("get_newsletter_campaign_report", { id });
      assert.equal(!report.isError, permitted);
      if (!permitted) assert.doesNotMatch(JSON.stringify(report), /Welcome/);
    });
  }
}
