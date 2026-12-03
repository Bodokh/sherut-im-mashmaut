import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { ORGANIZATION_ID } from "../../lib/mentoring/server/db.ts";
import { changeManager, isNewsletterCeo, managerGrants } from "../../lib/newsletter/managers.ts";
import { resolveNewsletterActor } from "../../lib/newsletter/store.ts";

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
  assert.ok(Number.isFinite(Date.parse(grant.grantedAt)));
  assert.ok(await resolveNewsletterActor(ORGANIZATION_ID, manager));
  const membership = await pool.query("SELECT id FROM mentoring.memberships WHERE auth_user_id = $1", [manager]);
  assert.equal(membership.rowCount, 0);
  assert.equal(await managerGrants(manager), null);
  assert.equal(await changeManager(manager, manager, "revoke"), "denied");
  assert.equal(await changeManager(ceo, manager, "revoke"), "revoked");
  assert.equal(await resolveNewsletterActor(ORGANIZATION_ID, manager), null);
  await pool.query("UPDATE mentoring.memberships SET active = false WHERE auth_user_id = $1", [ceo]);
  assert.equal(await changeManager(ceo, manager, "grant"), "denied");
  assert.equal(await isNewsletterCeo(ceo), false);
}
