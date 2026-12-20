import "server-only";

import type { PoolClient } from "pg";
import type { StaffProfile } from "../../contracts";
import { MentoringServerError, withTransaction } from "../../server/db";
import { iso, requireIdentity } from "../../server/repository";
import { JOIN_PAGE_SIZE, type JoinRequest, type JoinRequestPage } from "./contracts";

export function canReviewJoinRequests(actor: StaffProfile) {
  return actor.active && (actor.role === "ceo" || actor.role === "coordinator");
}

const columns = `id, display_name AS "displayName", phone, service_type AS "serviceType",
  service_stage AS "serviceStage", service_place AS "servicePlace", service_role AS "serviceRole"`;

// Keep pending applicants out of the workspace snapshot and offline storage.
export async function listJoinRequests(
  authUserId: string, verifiedEmail: string | null, passwordEnabled: boolean, offset: number | null,
): Promise<JoinRequestPage> {
  return withTransaction(async (client) => {
    const actor = await requireIdentity(client, authUserId, verifiedEmail, passwordEnabled);
    if (!canReviewJoinRequests(actor)) throw new MentoringServerError("forbidden", "אין הרשאה לצפות בבקשות הצטרפות.");
    const { rows: [{ total }] } = await client.query<{ total: number }>(
      "SELECT count(*)::int AS total FROM mentoring.join_requests WHERE organization_id = $1", [actor.organizationId]);
    // The collapsed dashboard needs only a count, never applicant details.
    if (offset === null || offset >= total) return { total, requests: [] };
    const { rows } = await client.query<Omit<JoinRequest, "createdAt"> & { createdAt: Date }>(
      `SELECT ${columns}, created_at AS "createdAt" FROM mentoring.join_requests
       WHERE organization_id = $1 ORDER BY created_at, id LIMIT $2 OFFSET $3`,
      [actor.organizationId, JOIN_PAGE_SIZE, offset]);
    return { total, requests: rows.map((row) => ({ ...row, createdAt: iso(row.createdAt) })) };
  }, { repeatableRead: true });
}

// A second reviewer must observe either the original request or its removal.
// Throw on conflict so even the DELETE is rolled back if card creation fails.
export async function consumeJoinRequest(client: PoolClient, actor: StaffProfile, requestId: string, approve: boolean) {
  const { rows: [request] } = await client.query<Omit<JoinRequest, "createdAt">>(
    `DELETE FROM mentoring.join_requests WHERE organization_id = $1 AND id = $2 RETURNING ${columns}`,
    [actor.organizationId, requestId]);
  if (!request) throw new MentoringServerError("conflict", "הבקשה כבר טופלה. יש לרענן את הרשימה.", "requestId");
  if (approve) {
    // Include earlier local-format numbers. Never expose the existing card to another team.
    const digits = request.phone.slice(1);
    const local = request.phone.startsWith("+972") ? "0" + request.phone.slice(4) : null;
    const match = await client.query(
      `SELECT 1 FROM mentoring.participants WHERE organization_id = $1 AND deleted_at IS NULL
       AND regexp_replace(phone, '[^0-9]', '', 'g') IN ($2, $3, $4) LIMIT 1`,
      [actor.organizationId, digits, local, "00" + digits]);
    if (match.rowCount) throw new MentoringServerError("conflict", "מספר הטלפון כבר מופיע בכרטיס חניכה. יש לבדוק את הפרטים לפני סגירת הבקשה.", "duplicatePhone");
  }
  return request;
}
