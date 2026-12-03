import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { ORGANIZATION_ID } from "@/lib/mentoring/server/db";
import { privateHeaders, readJsonBody } from "@/lib/mentoring/server/http";
import { normalizeStaffMobile } from "@/lib/mentoring/features/reminders/policy";
import { sms } from "@/lib/newsletter/sms-services";

const digest = (value: string) => createHash("sha256").update(value).digest();
const response = (status: number) => new Response(null, { status, headers: privateHeaders });
const receipt = z.object({
  type: z.literal("pushreg"),
  msgid: z.string().regex(/^[1-9]\d{0,19}$/),
  phone: z.string().regex(/^05\d{8}$/),
  status: z.enum(["ok", "nd"]),
});

// Micropay does not document signed DLRs. Only an authenticated relay that
// verifies the source and filters this account's traffic may post here.
export async function POST(request: Request) {
  const secret = process.env.NEWSLETTER_SMS_RECEIPT_SECRET;
  if (!secret || !/^\S{32,}$/.test(secret) || secret === process.env.CRON_SECRET ||
    secret === process.env.MENTORING_MICROPAY_TOKEN) return response(503);
  const authorization = request.headers.get("authorization") ?? "";
  if (!timingSafeEqual(digest(authorization), digest("Bearer " + secret))) return response(401);
  const body = await readJsonBody(request, 4096);
  if (!body.ok) return response(400);
  const parsed = receipt.safeParse(body.value);
  if (!parsed.success) return response(400);
  const phone = normalizeStaffMobile(parsed.data.phone);
  if (!phone) return response(400);
  try {
    const matched = await sms.receipt(ORGANIZATION_ID, {
      providerId: parsed.data.msgid, phone, status: parsed.data.status === "ok" ? "delivered" : "failed",
    });
    // A valid receipt can race the commit recording the provider's task ID.
    if (!matched) return new Response(null, { status: 503, headers: { ...privateHeaders, "Retry-After": "30" } });
    return response(200);
  } catch {
    return response(503);
  }
}
