import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { Pool } from "pg";
import "../server/typescript-loader.mjs";

const enabled = process.env.MENTORING_INTEGRATION_TESTS === "1";

test("manual staff SMS keeps recipient authority and a single durable handoff", { skip: !enabled, timeout: 120_000 }, async (t) => {
  assert.notEqual(process.env.NODE_ENV, "production");
  assert.notEqual(process.env.VERCEL_ENV, "production");
  assert.ok(process.execArgv.includes("--conditions=react-server"));
  assert.ok(process.env.MENTORING_DATABASE_URL);
  const { staffFromRow } = await import("../../../lib/mentoring/server/repository.ts");
  const { staffSmsRecipientKey } = await import("../../../lib/mentoring/features/staff-messages/contracts.ts");
  const { createStaffSmsBatch, loadStaffSmsBatches, purgeParticipantStaffSms } = await import("../../../lib/mentoring/features/staff-messages/server.ts");
  const { claimStaffSms, expireStaffSmsLeases, recordStaffSmsResult, runStaffSmsDispatcher } = await import("../../../lib/mentoring/features/staff-messages/dispatcher.ts");
  const database = new Pool({ connectionString: process.env.MENTORING_DATABASE_URL_UNPOOLED ?? process.env.MENTORING_DATABASE_URL, max: 5 });
  const organizationId = randomUUID();
  const otherOrganizationId = randomUUID();
  const now = new Date().toISOString();
  const accepted = { provider: "test_only", credentialsConfigured: true, sendingEnabled: true, async send() { return { state: "provider_accepted", providerReference: `test-${randomUUID()}` }; } };

  async function transaction(run) {
    const client = await database.connect();
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL lock_timeout='5s'");
      const result = await run(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally { client.release(); }
  }
  t.after(async () => {
    try {
      await transaction(async (client) => {
        for (const table of ["staff_sms_deliveries", "staff_sms_batches", "operations", "participants", "resource_ids", "memberships"]) {
          await client.query(`DELETE FROM mentoring.${table} WHERE organization_id=ANY($1::uuid[])`, [[organizationId, otherOrganizationId]]);
        }
        await client.query("DELETE FROM mentoring.organizations WHERE id=ANY($1::uuid[])", [[organizationId, otherOrganizationId]]);
      });
    } finally { await database.end(); }
  });
  assert.ok((await database.query("SELECT to_regclass('mentoring.staff_sms_deliveries_participants_idx') AS name")).rows[0].name, "Apply migration 018 to the isolated development database first.");
  await database.query("INSERT INTO mentoring.organizations(id,name) VALUES($1,'Manual SMS integration fixture'),($2,'Other manual SMS fixture')", [organizationId, otherOrganizationId]);

  async function member(role = "mentor", phone = "0501234567", overrides = {}) {
    const id = randomUUID();
    return staffFromRow((await database.query(`INSERT INTO mentoring.memberships(id,organization_id,display_name,role,phone,active,sms_muted)
      VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`, [id, overrides.organizationId ?? organizationId, `Fixture ${role} ${id.slice(0, 8)}`, role, phone, overrides.active ?? true, overrides.smsMuted ?? false])).rows[0]);
  }
  async function participant(actor, phone, lifecycle = "active") {
    const participantId = randomUUID();
    const displayName = `Fixture mentee ${participantId.slice(0, 8)}`;
    await transaction(async (client) => {
      await client.query("INSERT INTO mentoring.resource_ids(id,organization_id,kind) VALUES($1,$2,'participant')", [participantId, actor.organizationId]);
      await client.query("INSERT INTO mentoring.participants(id,organization_id,display_name,phone,lifecycle,created_by) VALUES($1,$2,$3,$4,$5,$6)",
        [participantId, actor.organizationId, displayName, phone, lifecycle, actor.id]);
    });
    return { participantId, expectedVersion: 1, displayName };
  }

  async function purge(actor, target) {
    return transaction(async (client) => {
      const args = [actor.organizationId, target.participantId];
      await client.query("SELECT id FROM mentoring.participants WHERE organization_id=$1 AND id=$2 FOR UPDATE", args);
      const blocker = await purgeParticipantStaffSms(client, ...args);
      if (!blocker) await client.query("DELETE FROM mentoring.participants WHERE organization_id=$1 AND id=$2", args);
      return blocker;
    });
  }
  async function batch(actor, recipients, transport = accepted) {
    const command = { type: "send_staff_sms", operationId: randomUUID(), message: "בדיקת צוות", recipients: recipients.map((target) => "id" in target ? { staffId: target.id, expectedVersion: target.version } :
      "participantId" in target ? { participantId: target.participantId, expectedVersion: target.expectedVersion } : target)
      .sort((a, b) => staffSmsRecipientKey(a).localeCompare(staffSmsRecipientKey(b))) };
    return transaction(async (client) => {
      const result = await createStaffSmsBatch(client, actor, command, now, transport);
      await client.query("INSERT INTO mentoring.operations(organization_id,actor_id,operation_id,payload_hash,response) VALUES($1,$2,$3,$4,$5::jsonb)", [actor.organizationId, actor.id, command.operationId, "0".repeat(64), JSON.stringify({ ok: true, staffSmsBatchId: result.batchId })]);
      return result;
    });
  }
  async function deliveries(batchId) {
    return (await database.query("SELECT * FROM mentoring.staff_sms_deliveries WHERE organization_id=$1 AND batch_id=$2 ORDER BY id", [organizationId, batchId])).rows;
  }
  async function delivery(id) {
    return (await database.query("SELECT * FROM mentoring.staff_sms_deliveries WHERE organization_id=$1 AND id=$2", [organizationId, id])).rows[0];
  }
  const isDomainFailure = (error) => ["forbidden", "validation", "conflict", "unavailable"].includes(error?.code);

  await t.test("creation validates current CEO, current recipient versions, scope, preferences and transport", async () => {
    const ceo = await member("ceo");
    const mentor = await member();
    await assert.rejects(batch(mentor, [mentor]), isDomainFailure);
    await database.query("UPDATE mentoring.memberships SET active=false,version=version+1 WHERE id=$1", [ceo.id]);
    await assert.rejects(batch(ceo, [mentor]), isDomainFailure);
    const currentCeo = await member("ceo");
    const stale = await member();
    await database.query("UPDATE mentoring.memberships SET phone='0521234567',version=version+1 WHERE id=$1", [stale.id]);
    const ineligible = [stale, await member("mentor", "not a phone"), await member("mentor", null), await member("mentor", "0501234567", { active: false }), await member("ceo", "0501234567", { smsMuted: true }), await member("mentor", "0501234567", { organizationId: otherOrganizationId })];
    for (const recipient of ineligible) await assert.rejects(batch(currentCeo, [recipient]), isDomainFailure);
    for (const transport of [null, { ...accepted, sendingEnabled: false }, { ...accepted, credentialsConfigured: false }]) await assert.rejects(batch(currentCeo, [mentor], transport), isDomainFailure);
    assert.equal((await database.query("SELECT count(*) FROM mentoring.staff_sms_batches WHERE organization_id=$1", [organizationId])).rows[0].count, "0");
  });

  await t.test("department heads can send and review batches, with mute and revocation checked again before dispatch", async () => {
    const memberRow = await member("coordinator");
    const head = staffFromRow((await database.query(`UPDATE mentoring.memberships
      SET auth_user_id=$2, department_head='national', version=version+1 WHERE id=$1 RETURNING *`, [memberRow.id, randomUUID()])).rows[0]);
    const recipient = await member("mentor", "0521234567");
    const result = await batch(head, [recipient]);
    const history = await transaction((client) => loadStaffSmsBatches(client, head));
    assert.ok(history.some((item) => item.id === result.batchId));
    const dispatch = (batchId) => runStaffSmsDispatcher({ organizationId, batchId, transport: accepted, transaction, now: () => now });
    assert.equal((await dispatch(result.batchId)).claimed, 1);
    const muted = await batch(head, [head]);
    await database.query("UPDATE mentoring.memberships SET sms_muted=true,version=version+1 WHERE id=$1", [head.id]);
    assert.equal((await dispatch(muted.batchId)).claimed, 0);
    assert.equal((await deliveries(muted.batchId))[0].reason, "recipient_ineligible");
    const pending = await batch(head, [recipient]);
    await database.query("UPDATE mentoring.memberships SET department_head=NULL,sms_muted=false,version=version+1 WHERE id=$1", [head.id]);
    assert.equal((await dispatch(pending.batchId)).claimed, 0);
    assert.equal((await deliveries(pending.batchId))[0].reason, "sender_ineligible");
    await assert.rejects(batch(head, [recipient]), { code: "forbidden" });
    assert.deepEqual(await transaction((client) => loadStaffSmsBatches(client, head)), []);
  });

  await t.test("shared normalized numbers create one delivery and diagnostics stay management-only", async () => {
    const ceo = await member("ceo");
    const first = await member("mentor", "050-123-4567");
    const second = await member("coordinator", "+972501234567");
    const result = await batch(ceo, [first, second]);
    assert.equal(result.recipientCount, 2);
    assert.equal(result.deliveryCount, 1);
    const [queued] = await deliveries(result.batchId);
    assert.deepEqual([...queued.recipient_staff_ids].sort(), [first.id, second.id].sort());
    const diagnostics = await transaction((client) => loadStaffSmsBatches(client, ceo));
    const view = diagnostics.find((item) => item.id === result.batchId);
    assert.equal(view.message, "בדיקת צוות");
    assert.equal(view.recipientCount, 2);
    assert.deepEqual([...view.deliveries[0].recipientStaffIds].sort(), [first.id, second.id].sort());
    assert.deepEqual(await transaction((client) => loadStaffSmsBatches(client, second)), []);
    await database.query("UPDATE mentoring.memberships SET active=false WHERE id=$1", [first.id]);
    const claim = await transaction((client) => claimStaffSms(client, organizationId, queued.id, now, accepted));
    assert.ok(claim, "One still-eligible originally selected account retains the shared destination.");
    assert.equal(claim.recipient, "+972501234567");
    await transaction((client) => recordStaffSmsResult(client, claim, { state: "provider_accepted", providerReference: "shared-test" }, now));
    assert.equal((await delivery(queued.id)).state, "provider_accepted");
  });

  await t.test("staff, an active mentee and a manual number can share one delivery", async () => {
    const ceo = await member("ceo");
    const mentor = await member("mentor", "050-813-4567");
    const mentee = await participant(ceo, "+972508134567");
    const result = await batch(ceo, [mentor, mentee, { phone: "0508134567" }, { phone: "0528134567" }]);
    assert.equal(result.recipientCount, 4);
    assert.equal(result.deliveryCount, 2);
    const queued = await deliveries(result.batchId);
    const shared = queued.find((row) => row.destination === "+972508134567");
    assert.deepEqual(shared.recipient_staff_ids, [mentor.id]);
    assert.deepEqual(shared.recipient_participant_ids, [mentee.participantId]);
    assert.deepEqual(shared.recipient_names, [mentor.displayName], "Mentee names are resolved from their records instead of copied.");
    assert.equal(shared.has_manual_recipient, true);
    const view = (await transaction((client) => loadStaffSmsBatches(client, ceo))).find((item) => item.id === result.batchId);
    const diagnostics = view.deliveries.find((item) => item.id === shared.id);
    assert.deepEqual(diagnostics.recipientParticipantIds, [mentee.participantId]);
    assert.deepEqual(diagnostics.recipientNames, [mentor.displayName, mentee.displayName, "מספר ידני ••••4567"]);
    assert.doesNotMatch(JSON.stringify(view), /972508134567|972528134567/);
    for (const target of queued) {
      const claim = await transaction((client) => claimStaffSms(client, organizationId, target.id, now, accepted));
      assert.equal(claim.recipient, target.destination);
      await transaction((client) => recordStaffSmsResult(client, claim, { state: "provider_accepted", providerReference: "mixed-batch" }, now));
    }
  });

  await t.test("mentee delivery requires a current active in-organization card with a valid mobile", async () => {
    const ceo = await member("ceo");
    const foreignCeo = await member("ceo", "0501234567", { organizationId: otherOrganizationId });
    const stale = await participant(ceo, "050-123-4567");
    await database.query("UPDATE mentoring.participants SET version=2 WHERE id=$1", [stale.participantId]);
    const invalid = [stale, await participant(ceo, null), await participant(ceo, "031234567"), await participant(ceo, "0501234567", "paused"), await participant(foreignCeo, "0501234567")];
    for (const target of invalid) await assert.rejects(batch(ceo, [target]), isDomainFailure);
    await assert.rejects(batch(ceo, [{ phone: "+12025550123" }]), isDomainFailure);
    for (const change of ["phone", "lifecycle"]) {
      const mentee = await participant(ceo, "0508134567");
      const message = await batch(ceo, [mentee]);
      const [queued] = await deliveries(message.batchId);
      await database.query("UPDATE mentoring.participants SET phone=$2,lifecycle=$3,version=version+1 WHERE id=$1",
        [mentee.participantId, change === "phone" ? "0528134567" : "0508134567", change === "lifecycle" ? "paused" : "active"]);
      assert.equal(await transaction((client) => claimStaffSms(client, organizationId, queued.id, now, accepted)), null);
      assert.equal((await delivery(queued.id)).reason, "recipient_ineligible");
    }
  });

  await t.test("purge guards in-flight sends and removes only recipient data linked to the card", async () => {
    const ceo = await member("ceo");
    const mentee = await participant(ceo, "0508134567");
    const sole = await batch(ceo, [mentee]);
    const shared = await batch(ceo, [mentee, { phone: "+972508134567" }]);
    const [claimedSole] = await deliveries(sole.batchId);
    const [queuedShared] = await deliveries(shared.batchId);
    const claim = await transaction((client) => claimStaffSms(client, organizationId, claimedSole.id, now, accepted));
    assert.ok(claim);
    assert.equal(await purge(ceo, mentee), "dispatching");
    await transaction((client) => recordStaffSmsResult(client, claim, { state: "uncertain" }, now));
    assert.equal(await purge(ceo, mentee), "uncertain");
    assert.equal((await delivery(queuedShared.id)).recipient_participant_ids[0], mentee.participantId);

    await transaction((client) => recordStaffSmsResult(client, claim, { state: "provider_accepted", providerReference: "known-after-investigation" }, now));
    assert.equal(await purge(ceo, mentee), null);
    assert.deepEqual(await deliveries(sole.batchId), []);
    const purged = (await transaction((client) => loadStaffSmsBatches(client, ceo))).find((item) => item.id === shared.batchId);
    assert.equal(purged.recipientCount, 1);
    assert.doesNotMatch(JSON.stringify(purged), new RegExp(mentee.participantId));
    assert.deepEqual(purged.deliveries[0].recipientNames, ["מספר ידני ••••4567"]);
    const manualClaim = await transaction((client) => claimStaffSms(client, organizationId, queuedShared.id, now, accepted));
    assert.equal(manualClaim.recipient, "+972508134567");
    await transaction((client) => recordStaffSmsResult(client, manualClaim, { state: "provider_accepted", providerReference: "manual-after-purge" }, now));
  });

  await t.test("simultaneous purges of two mentees in one batch leave no destination or message", async () => {
    const ceo = await member("ceo");
    const first = await participant(ceo, "0508134567");
    const second = await participant(ceo, "0508134567");
    const message = await batch(ceo, [first, second]);
    assert.deepEqual(await Promise.all([purge(ceo, first), purge(ceo, second)]), [null, null]);
    assert.deepEqual(await deliveries(message.batchId), []);
    const history = await transaction((client) => loadStaffSmsBatches(client, ceo));
    assert.equal(history.some((item) => item.id === message.batchId), false);
  });

  await t.test("a changed phone, muted recipient or revoked sender cancels without rerouting", async () => {
    for (const change of ["phone", "mute", "sender"]) {
      const ceo = await member("ceo");
      const recipient = await member("ceo", "0521234567");
      const result = await batch(ceo, [recipient]);
      const [queued] = await deliveries(result.batchId);
      if (change === "phone") await database.query("UPDATE mentoring.memberships SET phone='0531234567',version=version+1 WHERE id=$1", [recipient.id]);
      if (change === "mute") await database.query("UPDATE mentoring.memberships SET sms_muted=true,version=version+1 WHERE id=$1", [recipient.id]);
      if (change === "sender") await database.query("UPDATE mentoring.memberships SET role='mentor',version=version+1 WHERE id=$1", [ceo.id]);
      assert.equal(await transaction((client) => claimStaffSms(client, organizationId, queued.id, now, accepted)), null);
      assert.equal((await delivery(queued.id)).state, "cancelled");
    }
  });

  await t.test("simultaneous claims permit one handoff and late acceptance survives sender revocation", async () => {
    const ceo = await member("ceo");
    const recipient = await member();
    const result = await batch(ceo, [recipient]);
    const [queued] = await deliveries(result.batchId);
    const claims = await Promise.all([transaction((client) => claimStaffSms(client, organizationId, queued.id, now, accepted)), transaction((client) => claimStaffSms(client, organizationId, queued.id, now, accepted))]);
    assert.equal(claims.filter(Boolean).length, 1);
    const claim = claims.find(Boolean);
    await database.query("UPDATE mentoring.memberships SET active=false,version=version+1 WHERE id=$1", [ceo.id]);
    await transaction((client) => recordStaffSmsResult(client, { ...claim, claimToken: randomUUID() }, { state: "provider_accepted", providerReference: "wrong-token" }, now));
    assert.equal((await delivery(queued.id)).state, "dispatching");
    await transaction((client) => recordStaffSmsResult(client, claim, { state: "provider_accepted", providerReference: "late-accepted" }, now));
    assert.equal((await delivery(queued.id)).state, "provider_accepted");
    await transaction((client) => recordStaffSmsResult(client, claim, { state: "uncertain" }, now));
    assert.equal((await delivery(queued.id)).state, "provider_accepted", "Known acceptance must not regress.");
    await transaction((client) => recordStaffSmsResult(client, claim, { state: "delivered", providerReference: "Bearer-secret" }, now));
    const preserved = await delivery(queued.id);
    assert.equal(preserved.state, "provider_accepted", "An untrusted delivery reference cannot erase known acceptance.");
    assert.equal(preserved.provider_reference, "late-accepted");
  });

  await t.test("dispatch commits its claim before the provider and never resends an unknown timeout", async () => {
    const ceo = await member("ceo");
    const recipient = await member();
    const result = await batch(ceo, [recipient]);
    const [queued] = await deliveries(result.batchId);
    let sends = 0;
    let providerObserved = null;
    const timeoutTransport = { ...accepted, async send(input) {
      sends += 1;
      providerObserved = { recipient: input.recipient, state: (await delivery(queued.id)).state };
      return new Promise(() => {});
    } };
    const outcome = await runStaffSmsDispatcher({ organizationId, batchId: result.batchId, transport: timeoutTransport, transaction, now: () => now, timeoutMs: 1_000 });
    assert.equal(outcome.claimed, 1);
    assert.equal(sends, 1);
    assert.deepEqual(providerObserved, { recipient: "+972501234567", state: "dispatching" }, "Provider observes the committed claim from a separate connection.");
    assert.equal((await delivery(queued.id)).state, "uncertain");
    await runStaffSmsDispatcher({ organizationId, batchId: result.batchId, transport: timeoutTransport, transaction, now: () => now, timeoutMs: 50 });
    assert.equal(sends, 1);
  });

  await t.test("interrupted pending work recovers while expired committed claims never resend", async () => {
    const ceo = await member("ceo");
    const recipient = await member();
    const pending = await batch(ceo, [recipient]);
    let sends = 0;
    const transport = { ...accepted, async send() { sends += 1; return { state: "provider_accepted", providerReference: "recovered-pending" }; } };
    await runStaffSmsDispatcher({ organizationId, batchId: pending.batchId, transport, transaction, now: () => now });
    assert.equal(sends, 1);
    const interrupted = await batch(ceo, [recipient]);
    const [queued] = await deliveries(interrupted.batchId);
    const claim = await transaction((client) => claimStaffSms(client, organizationId, queued.id, now, accepted));
    assert.ok(claim);
    const claimed = await delivery(queued.id);
    const expiredAt = new Date(new Date(claimed.lease_expires_at).getTime() + 1).toISOString();
    assert.equal(await transaction((client) => expireStaffSmsLeases(client, organizationId, expiredAt)), 1);
    assert.equal((await delivery(queued.id)).state, "uncertain");
    await runStaffSmsDispatcher({ organizationId, batchId: interrupted.batchId, transport, transaction, now: () => expiredAt });
    assert.equal(sends, 1);
    await transaction((client) => recordStaffSmsResult(client, claim, { state: "provider_accepted", providerReference: "accepted-after-lease" }, expiredAt));
    assert.equal((await delivery(queued.id)).state, "provider_accepted");
  });
});
