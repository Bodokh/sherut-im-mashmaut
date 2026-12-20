import "server-only";

import { createHash } from "node:crypto";
import { ORGANIZATION_ID, withTransaction } from "../../server/db";
import type { JoinSubmission } from "./validation";

export async function submitJoinRequest(fields: JoinSubmission, source: string): Promise<"accepted" | "limited"> {
  const sourceHash = createHash("sha256").update(source).digest("hex");
  return withTransaction(async (client) => {
    await client.query("DELETE FROM mentoring.join_request_limits WHERE expires_at <= now()");
    const attempt = await client.query(
      `INSERT INTO mentoring.join_request_limits AS limits (source_hash) VALUES ($1)
       ON CONFLICT (source_hash) DO UPDATE SET attempts = limits.attempts + 1
       WHERE limits.attempts < 10`,
      [sourceHash],
    );
    if (attempt.rowCount === 0) return "limited";

    // A retry cannot overwrite someone else's pending details or reveal a match.
    await client.query(
      `INSERT INTO mentoring.join_requests
         (organization_id, display_name, phone, service_type, service_stage, service_place, service_role)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (organization_id, phone) DO NOTHING`,
      [ORGANIZATION_ID, fields.displayName, fields.phone, fields.serviceType, fields.serviceStage,
        fields.servicePlace || null, fields.serviceRole || null],
    );
    return "accepted";
  });
}
