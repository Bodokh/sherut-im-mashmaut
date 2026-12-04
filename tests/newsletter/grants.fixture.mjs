import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { ORGANIZATION_ID } from "../../lib/mentoring/server/db.ts";
import { canManageCommunications, changeManager, isNewsletterCeo, managerGrants } from "../../lib/newsletter/managers.ts";
import { resolveStudioAccess } from "../../lib/newsletter/store.ts";

// Called only from the isolated PostgreSQL fixture.
export async function testGrants(pool) {
  const [ceo, manager, inactive] = Array.from({ length: 3 }, () => "user_" + randomUUID().replaceAll("-", ""));
  await pool.query(
    `INSERT INTO mentoring.memberships (organization_id, id, auth_user_id, role, display_name, active)
     VALUES ($1, $2, $3, 'ceo', 'Test CEO', true), ($1, $4, $5, 'mentor', 'Inactive', false)`,
    [ORGANIZATION_ID, randomUUID(), ceo, randomUUID(), inactive],
  );
  assert.equal(await isNewsletterCeo(ceo), true);
  assert.equal(await changeManager(ceo, manager, "grant"), "granted");
  assert.equal(await changeManager(ceo, manager, "grant"), "existing");
  assert.equal(await changeManager(ceo, inactive, "grant"), "inactive");
  assert.equal(await changeManager(ceo, ceo, "grant"), "ceo");
  const grant = (await managerGrants(ceo)).find(row => row.id === manager);
  assert.equal(grant.active, null);
  assert.equal(grant.communications, false);
  assert.equal(await canManageCommunications(ceo), true);
  assert.equal(await canManageCommunications(manager), false);
  assert.equal(await changeManager(manager, manager, "grant", true), "denied");
  assert.equal(await changeManager(ceo, inactive, "grant", true), "inactive");
  assert.equal(await changeManager(ceo, manager, "grant", true), "granted");
  assert.equal(await canManageCommunications(manager), true);
  assert.equal(await changeManager(ceo, manager, "grant", true), "existing");
  const { contacts, sms } = await import("../../lib/newsletter/sms-services.ts");
  const { NewsletterAccessError } = await import("../../lib/newsletter/store.ts");
  const actor = { organizationId: ORGANIZATION_ID, userId: manager };
  await contacts.lists(actor, {});
  await sms.page(actor, {});
  assert.equal(await changeManager(ceo, manager, "grant", false), "granted");
  await assert.rejects(contacts.lists(actor, {}), NewsletterAccessError);
  await assert.rejects(sms.page(actor, {}), NewsletterAccessError);
  assert.equal(await changeManager(ceo, manager, "grant", true), "granted");
  assert.ok(Number.isFinite(Date.parse(grant.grantedAt)));
  assert.deepEqual(await resolveStudioAccess(ORGANIZATION_ID, manager), { actor, communications: true });
  const membership = await pool.query("SELECT id FROM mentoring.memberships WHERE auth_user_id = $1", [manager]);
  assert.equal(membership.rowCount, 0);
  assert.equal(await managerGrants(manager), null);
  assert.equal(await changeManager(manager, manager, "revoke"), "denied");
  assert.equal(await changeManager(ceo, manager, "revoke"), "revoked");
  assert.equal(await resolveStudioAccess(ORGANIZATION_ID, manager), null);
  assert.equal(await canManageCommunications(manager), false);
  await assert.rejects(sms.page(actor, {}), NewsletterAccessError);
  assert.equal(await changeManager(ceo, manager, "grant", true), "granted");
  await pool.query(
    `INSERT INTO mentoring.memberships (organization_id,id,auth_user_id,role,display_name,active)
     VALUES ($1,$2,$3,'mentor','Inactive manager',false)`, [ORGANIZATION_ID, randomUUID(), manager],
  );
  assert.equal(await canManageCommunications(manager), false);
  await assert.rejects(contacts.lists(actor, {}), NewsletterAccessError);
  assert.equal(await changeManager(ceo, manager, "revoke"), "revoked");
  await pool.query("UPDATE mentoring.memberships SET active = false WHERE auth_user_id = $1", [ceo]);
  assert.equal(await changeManager(ceo, manager, "grant"), "denied");
  assert.equal(await isNewsletterCeo(ceo), false);
}
