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
  const preview = await campaigns.preview(actor, input);
  assert.equal(preview.eligible, 1);
  assert.equal(preview.workflowRecipient.email, contact.email);
  await campaigns.approve(actor, { ...input, fingerprint: preview.fingerprint });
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
