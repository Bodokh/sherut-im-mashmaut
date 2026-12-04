import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { ORGANIZATION_ID as org } from "../../lib/mentoring/server/db.ts";
import { mentoringAudiences as sync } from "../../lib/newsletter/mentoring-audiences.ts";
import { NewsletterAccessError } from "../../lib/newsletter/store.ts";

// Called only from the disposable newsletter PostgreSQL cluster.
export async function verifyMentoringAudiences(pool) {
  const actor = { organizationId: org, userId: "audiences-" + randomUUID() };
  const ceo = randomUUID();
  await pool.query(`INSERT INTO mentoring.memberships(id,organization_id,auth_user_id,display_name,role)
    VALUES ($1,$2,$3,'Mentoring audience owner','ceo')`, [ceo, org, actor.userId]);
  const other = { ...actor, userId: randomUUID() };
  await pool.query("INSERT INTO mentoring.newsletter_managers(organization_id,auth_user_id) VALUES ($1,$2)", [org, other.userId]);
  await assert.rejects(sync.preview(other, {}), NewsletterAccessError);
  await assert.rejects(sync.preview({ ...actor, organizationId: randomUUID() }, {}), NewsletterAccessError);

  async function participant(phone, stage, lifecycle = "active") {
    const id = randomUUID();
    await pool.query("INSERT INTO mentoring.resource_ids(id,organization_id,kind) VALUES ($1,$2,'participant')", [id, org]);
    await pool.query(`INSERT INTO mentoring.participants(id,organization_id,created_by,phone,service_stage,lifecycle)
      VALUES ($1,$2,$3,$4,$5,$6)`, [id, org, ceo, phone, stage, lifecycle]);
    return id;
  }
  const before = await participant("052-777-0001", "before");
  await participant("0527770002", "after");
  await participant("0527770003", "during");
  await participant("0527770004", "during");
  await participant("+972527770004", "after", "paused");
  await participant("0527770005", "after", "closed");
  await participant("0527770006", null);
  await participant("0527770007", "during");
  await participant("0527770008", "after");
  const email = randomUUID();
  await pool.query(`INSERT INTO newsletter.subscribers(organization_id,id,email,language,source,status)
    VALUES ($1,$2,'stage@example.test','he','test','subscribed')`, [org, email]);
  await pool.query("UPDATE newsletter.contacts SET phone='+972527770002' WHERE organization_id=$1 AND id=$2", [org, email]);
  for (const i of [1, 2, 3, 4, 5, 6, 8]) {
    const phone = "+97252777000" + i;
    if (i !== 2) await pool.query(`INSERT INTO newsletter.contacts(organization_id,phone,custom_fields,archived)
      VALUES ($1,$2,'{"city":"Haifa"}',$3)`, [org, phone, i === 8]);
    await pool.query("INSERT INTO newsletter.sms_permissions(organization_id,phone,status) VALUES ($1,$2,$3)",
      [org, phone, [2, 3].includes(i) ? "unsubscribed" : "subscribed"]);
  }
  await pool.query(`UPDATE newsletter.contacts SET custom_fields='{"imashmaut.serviceStage":"free text"}'
    WHERE organization_id=$1 AND phone='+972527770003'`, [org]);
  const preview = await sync.preview(actor, {});
  assert.deepEqual(preview.groups.map(g => g.total), [1, 0, 1]);
  assert.equal(preview.skipped, 4);
  assert.doesNotMatch(JSON.stringify(preview), /[+]97252777000|052-777/);
  assert.equal((await pool.query("SELECT 1 FROM newsletter.contact_lists WHERE organization_id=$1 AND name LIKE 'ליווי · %'", [org])).rowCount, 0);
  await pool.query("UPDATE mentoring.participants SET service_stage='during' WHERE id=$1", [before]);
  await assert.rejects(sync.approve(actor, { revision: preview.revision }), { code: "changed" });
  const changed = await sync.preview(actor, {});
  await assert.rejects(sync.approve(other, { revision: changed.revision }), NewsletterAccessError);
  await sync.approve(actor, { revision: changed.revision });
  const result = await pool.query(`SELECT d.phone, d.custom_fields, d.sms_status FROM newsletter.contact_directory d
    JOIN newsletter.contact_members m ON m.contact_id=d.id AND m.organization_id=d.organization_id
    WHERE d.organization_id=$1 AND d.phone LIKE '+97252777000%' ORDER BY d.phone`, [org]);
  assert.deepEqual(result.rows, [
    { phone: "+972527770001", custom_fields: { city: "Haifa", "imashmaut.serviceStage": "during" }, sms_status: "subscribed" },
    { phone: "+972527770002", custom_fields: { "imashmaut.serviceStage": "after" }, sms_status: "unsubscribed" },
  ]);
  assert.equal((await pool.query(
    "SELECT custom_fields FROM newsletter.contacts WHERE organization_id=$1 AND phone='+972527770003'", [org])).rows[0].custom_fields["imashmaut.serviceStage"], "free text");
  await pool.query("UPDATE newsletter.contact_lists SET name='Renamed list' WHERE organization_id=$1 AND name LIKE '%During service'", [org]);
  const renamed = await sync.preview(actor, {});
  assert.equal(renamed.groups[1].name, "Renamed list");
  assert.equal(renamed.fieldUpdates, 0);
  await pool.query("UPDATE mentoring.participants SET lifecycle='paused' WHERE id=$1", [before]);
  const removal = await sync.preview(actor, {});
  assert.deepEqual(removal.groups.map(g => g.removed), [0, 1, 0]);
  await sync.approve(actor, { revision: removal.revision });
  assert.deepEqual((await pool.query(
    "SELECT custom_fields FROM newsletter.contacts WHERE organization_id=$1 AND phone='+972527770001'", [org])).rows[0].custom_fields, { city: "Haifa" });
  assert.equal((await pool.query("SELECT 1 FROM mentoring.audit WHERE actor_id=$1 AND action='newsletter.mentoring.sync'", [ceo])).rowCount, 2);
  await pool.query("UPDATE mentoring.memberships SET active=false WHERE id=$1", [ceo]);
  await assert.rejects(sync.preview(actor, {}), NewsletterAccessError);
}
