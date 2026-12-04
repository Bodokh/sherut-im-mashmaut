import { createHash, timingSafeEqual } from "node:crypto";
import { privateHeaders } from "@/lib/mentoring/server/http";
import { receiveMicropay } from "@/lib/newsletter/micropay-receipts";

const digest = (value: string) => createHash("sha256").update(value).digest();
const response = (status: number) => new Response(null, { status, headers: privateHeaders });
// Micropay does not document signed DLRs. Only an authenticated relay that
// verifies the source and filters this account's traffic may post here.
export async function POST(request: Request) {
  const secret = process.env.NEWSLETTER_SMS_RECEIPT_SECRET;
  if (!secret || !/^\S{32,}$/.test(secret) || secret === process.env.CRON_SECRET ||
    secret === process.env.MENTORING_MICROPAY_TOKEN) return response(503);
  const authorization = request.headers.get("authorization") ?? "";
  if (!timingSafeEqual(digest(authorization), digest("Bearer " + secret))) return response(401);
  return receiveMicropay(request, "relay");
}
