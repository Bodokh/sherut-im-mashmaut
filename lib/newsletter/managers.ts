import "server-only";
import type { User } from "@clerk/nextjs/server";
import type { NewsletterActor } from "@local/newsletter-studio/store";
import type { PoolClient } from "pg";
import { ORGANIZATION_ID, withTransaction } from "../mentoring/server/db";

export function verifiedManagerId(users: User[], email: string): string | null {
  if (users.length !== 1) return null;
  const [user] = users;
  const primary = user.primaryEmailAddress;
  if (user.banned || user.locked || user.deprovisioned ||
      primary?.verification?.status !== "verified" || primary.emailAddress.toLowerCase() !== email) {
    return null;
  }
  return user.id;
}

export async function activeCeo(client: PoolClient, userId: string) {
  const result = await client.query(
    `SELECT id FROM mentoring.memberships
      WHERE organization_id = $1 AND auth_user_id = $2 AND active AND role = 'ceo'
      FOR SHARE`,
    [ORGANIZATION_ID, userId],
  );
  return result.rowCount === 1;
}

export function isNewsletterCeo(userId: string) {
  return withTransaction((client) => activeCeo(client, userId));
}

// Hold the relevant grant through the read or write, including idempotent replays.
export async function studioAccess(client: PoolClient, actor: NewsletterActor): Promise<"communications" | "email" | null> {
  const params = [actor.organizationId, actor.userId];
  const membership = await client.query<{ active: boolean; role: string }>(
    "SELECT active, role FROM mentoring.memberships WHERE organization_id = $1 AND auth_user_id = $2 FOR SHARE",
    params,
  );
  const member = membership.rows[0];
  if (member && !member.active) return null;
  if (member?.role === "ceo") return "communications";
  const grant = await client.query<{ communications: boolean }>(
    "SELECT communications FROM mentoring.newsletter_managers WHERE organization_id = $1 AND auth_user_id = $2 FOR SHARE",
    params,
  );
  if (!grant.rows[0]) return null;
  return grant.rows[0].communications ? "communications" : "email";
}

export function canManageCommunications(userId: string) {
  return withTransaction(async client =>
    await studioAccess(client, { organizationId: ORGANIZATION_ID, userId }) === "communications");
}

export function managerGrants(userId: string) {
  return withTransaction(async (client) => {
    if (!(await activeCeo(client, userId))) return null;
    const result = await client.query<{ auth_user_id: string; granted_at: Date; communications: boolean; active: boolean | null }>(
      `SELECT g.auth_user_id, g.granted_at, g.communications, m.active
       FROM mentoring.newsletter_managers g LEFT JOIN mentoring.memberships m
         ON m.organization_id = g.organization_id AND m.auth_user_id = g.auth_user_id
       WHERE g.organization_id = $1 ORDER BY g.granted_at DESC, g.auth_user_id`,
      [ORGANIZATION_ID],
    );
    return result.rows.map(row => ({ id: row.auth_user_id, grantedAt: row.granted_at.toISOString(), active: row.active, communications: row.communications }));
  });
}

export function changeManager(userId: string, targetId: string, operation: "grant" | "revoke", communications = false) {
  return withTransaction(async (client) => {
    // Recheck under the same transaction after the Clerk directory lookup.
    if (!(await activeCeo(client, userId))) return "denied";
    const values = [ORGANIZATION_ID, targetId];
    if (operation === "revoke") {
      await client.query("DELETE FROM mentoring.newsletter_managers WHERE organization_id = $1 AND auth_user_id = $2", values);
      return "revoked";
    }
    const { rows } = await client.query<{ role: string; active: boolean }>(
      "SELECT role, active FROM mentoring.memberships WHERE organization_id = $1 AND auth_user_id = $2 FOR SHARE",
      values,
    );
    if (rows[0]?.active === false) return "inactive";
    if (rows[0]?.role === "ceo") return "ceo";
    const result = await client.query(
      `INSERT INTO mentoring.newsletter_managers AS g (organization_id, auth_user_id, communications)
       VALUES ($1, $2, $3)
       ON CONFLICT (organization_id, auth_user_id) DO UPDATE
         SET communications = EXCLUDED.communications, granted_at = now()
         WHERE g.communications <> EXCLUDED.communications`,
      [...values, communications],
    );
    return result.rowCount ? "granted" : "existing";
  });
}
