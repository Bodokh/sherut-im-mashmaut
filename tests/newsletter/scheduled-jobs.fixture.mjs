import assert from "node:assert/strict";
import { randomUUID as uuid } from "node:crypto";

const base = Date.parse("2099-01-01T00:00:00Z");
const at = (minute) => new Date(base + minute * 60_000);

/** Each source of work sits one minute after the last; stepping past one must reveal the next. */
export async function verifyNextDue(pool) {
  const { ORGANIZATION_ID: organization_id } = await import("../../lib/mentoring/server/db.ts");
  const { nextDueAt } = await import("../../lib/scheduled-jobs.ts");
  const client = await pool.connect();
  const insert = async (table, values) => {
    const row = { organization_id, ...values };
    const columns = Object.keys(row);
    await client.query(`INSERT INTO ${table}(${columns}) VALUES (${columns.map((_, index) => "$" + (index + 1))})`, Object.values(row));
  };
  const campaign = async (values) => {
    const id = uuid();
    await insert("newsletter.campaigns", { id, draft_id: uuid(), revision: 1, subject: "s", language: "en", approved_by: "u", fingerprint: "f",
      segment_ids: [], sender: "s", reply_to: "r", mode: "local", template: {}, token_marker: "t", status: "sending", scheduled_at: at(-60), ...values });
    return id;
  };
  const recipient = (campaign_id, values) => insert("newsletter.recipients", { campaign_id, subscriber_id: uuid(), email: uuid(), ...values });
  const sms = async (values) => {
    const id = uuid();
    await insert("newsletter.sms_campaigns", { id, approved_by: "u", approval_key: uuid(), fingerprint: "f", request_digest: "d", name: "n", message: "m",
      language: "en", sender: "s", public_origin: "o", mode: "local", list_ids: [uuid()], segment_ids: [], segments: 1, currency: "ILS", ...values });
    return id;
  };
  const flowRun = async (enabled, due_at) => {
    const id = uuid();
    await insert("newsletter.flows", { id, enabled, changed_by: "u" });
    await insert("newsletter.flow_runs", { flow_id: id, contact_id: uuid(), version: 1, due_at });
  };
  const reminder = (values) => insert("mentoring.reminder_jobs", { id: uuid(), participant_id: uuid(), recipient_staff_id: uuid(), kind: "appointment",
    occurrence_key: "k", generation: "g", scheduled_at: at(-60), reference_at: at(0), last_evaluated_by: uuid(), created_at: at(-60), updated_at: at(-60), ...values });
  const staffSms = (values) => insert("mentoring.staff_sms_deliveries", { id: uuid(), batch_id: uuid(), destination: "+972501234567",
    recipient_staff_ids: [uuid()], recipient_names: ["n"], created_at: at(-60), updated_at: at(-60), ...values });

  try {
    // Only due times matter here, so skip foreign keys and enrolment triggers in this disposable cluster.
    await client.query("SET session_replication_role=replica");
    const paused = await campaign({ status: "paused", scheduled_at: at(1) });
    await recipient(paused, { next_attempt_at: at(1) });
    await flowRun(false, at(1));
    await flowRun(true, at(2));
    await insert("newsletter.sms_recipients", { campaign_id: await sms({ status: "sending", scheduled_at: at(-60) }), contact_id: uuid(), name: "n",
      phone: "+972501234567", segments: 1, status: "sending", updated_at: at(-2) });
    await sms({ status: "scheduled", scheduled_at: at(4) });
    const sending = await campaign({});
    await recipient(sending, { status: "sending", lease_id: uuid(), leased_until: at(5) });
    await recipient(sending, { next_attempt_at: at(6) });
    await campaign({ status: "scheduled", scheduled_at: at(7) });
    // Recipients held for a subject test wait at infinity until its result is due.
    await recipient(await campaign({ experiment_due_at: at(8) }), { experiment_remainder: true, next_attempt_at: "infinity" });

    await reminder({ state: "cancelled", scheduled_at: at(1) });
    await reminder({ state: "dispatching", claim_token: uuid(), lease_expires_at: at(2) });
    await reminder({ state: "pending", scheduled_at: at(3) });
    // The next weekly repeat has no row yet. It keeps the same local time, also across a clock change.
    const week = 7 * 24 * 60;
    await reminder({ kind: "seven_day_overdue", state: "delivered", scheduled_at: at(4 - week) });
    await reminder({ kind: "seven_day_overdue", state: "cancelled", scheduled_at: at(5 - week) });
    await reminder({ kind: "seven_day_overdue", state: "delivered", scheduled_at: new Date("2099-03-25T10:00:00Z") });

    await insert("mentoring.staff_onboarding_emails", { staff_id: uuid(), recipient_email: "a@example.test", status: "cancelled", next_attempt_at: at(1) });
    await insert("mentoring.staff_onboarding_emails", { staff_id: uuid(), recipient_email: "b@example.test", next_attempt_at: at(2) });

    await staffSms({ state: "pending", created_at: at(1) });
    await staffSms({ state: "dispatching", claim_token: uuid(), claimed_at: at(1), lease_expires_at: at(2), provider: "local" });
  } finally {
    await client.query("RESET session_replication_role");
    client.release();
  }

  for (const [job, minutes] of Object.entries({
    newsletter: [2, 3, 4, 5, 6, 7, 8], reminders: [2, 3, 4, (Date.parse("2099-04-01T09:00:00Z") - base) / 60_000], "staff-onboarding": [2], "staff-messages": [1, 2],
  })) {
    let since = at(0);
    for (const minute of minutes) {
      since = await nextDueAt(job, since);
      assert.deepEqual(since, at(minute), `${job} work at minute ${minute}`);
    }
    assert.equal(await nextDueAt(job, since), null, `${job} has nothing after its last item`);
  }
}
