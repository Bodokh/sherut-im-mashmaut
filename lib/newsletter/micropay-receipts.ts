import "server-only";
import { z } from "zod";
import { ORGANIZATION_ID, withTransaction } from "@/lib/mentoring/server/db";
import { privateHeaders, readJsonBody } from "@/lib/mentoring/server/http";
import { normalizeStaffMobile } from "@/lib/mentoring/features/reminders/policy";
import { sms } from "@/lib/newsletter/sms-services";

const response = (status: number) => new Response(null, { status, headers: privateHeaders });
const receipt = z.object({
  type: z.literal("pushreg"),
  msgid: z.string().regex(/^[1-9]\d{0,19}$/),
  phone: z.string().regex(/^05\d{8}$/),
  status: z.enum(["ok", "nd"]),
});

// A shared account also reports non-Studio sends. Retry an unmatched callback
// only while a Studio worker could still be recording that phone's task ID.
async function awaitingTaskId(phone: string) {
  return withTransaction(async client => {
    const result = await client.query(
      `SELECT 1 FROM newsletter.sms_recipients r JOIN newsletter.sms_campaigns c
         ON c.organization_id=r.organization_id AND c.id=r.campaign_id
       WHERE r.organization_id=$1 AND c.mode='micropay' AND r.phone=$2
         AND r.status='sending' AND r.provider_id IS NULL LIMIT 1`, [ORGANIZATION_ID, phone]);
    return result.rowCount === 1;
  });
}

export async function receiveMicropay(request: Request, source: "direct" | "relay") {
  const body = await readJsonBody(request, 4096);
  if (!body.ok) return response(400);
  if (source === "direct" && z.object({ type: z.literal("momt") }).safeParse(body.value).success) return response(200);
  const parsed = receipt.safeParse(body.value);
  if (!parsed.success) return response(400);
  const phone = normalizeStaffMobile(parsed.data.phone);
  if (!phone) return response(400);
  try {
    const event = {
      providerId: parsed.data.msgid, phone, status: parsed.data.status === "ok" ? "delivered" : "failed",
    } as const;
    // Take this snapshot first. If a worker commits between the reads, the
    // receipt will match. A pending claim alone never establishes delivery.
    const retryUnmatched = source === "relay" || await awaitingTaskId(phone);
    const matched = await sms.receipt(ORGANIZATION_ID, event);
    if (!matched && retryUnmatched) return new Response(null, { status: 503, headers: { ...privateHeaders, "Retry-After": "30" } });
    return response(200);
  } catch {
    return response(503);
  }
}
