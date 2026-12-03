import "server-only";
import type { User } from "@clerk/nextjs/server";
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

export function managerGrants(userId: string) {
  return withTransaction(async (client) => {
    if (!(await activeCeo(client, userId))) return null;
    const result = await client.query<{ auth_user_id: string; granted_at: Date; active: boolean | null }>(
      `SELECT g.auth_user_id, g.granted_at, m.active
       FROM mentoring.newsletter_managers g LEFT JOIN mentoring.memberships m
         ON m.organization_id = g.organization_id AND m.auth_user_id = g.auth_user_id
       WHERE g.organization_id = $1 ORDER BY g.granted_at DESC, g.auth_user_id`,
      [ORGANIZATION_ID],
    );
    return result.rows.map(row => ({ id: row.auth_user_id, grantedAt: row.granted_at.toISOString(), active: row.active }));
  });
}

export function changeManager(userId: string, targetId: string, operation: "grant" | "revoke") {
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
      "INSERT INTO mentoring.newsletter_managers (organization_id, auth_user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
      values,
    );
    return result.rowCount ? "granted" : "existing";
  });
}
