import { createHash, timingSafeEqual } from "node:crypto";
import { privateHeaders } from "@/lib/mentoring/server/http";
import { runSmsQueue } from "@/lib/newsletter/sms-services";
import { runNewsletterQueue } from "@/lib/newsletter/services";

export const maxDuration = 120;
const hash = (value: string) => createHash("sha256").update(value).digest();

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (request.method !== "GET" || !secret || !timingSafeEqual(hash(request.headers.get("authorization") ?? ""), hash("Bearer " + secret))) {
    return new Response(null, { status: 401, headers: privateHeaders });
  }
  try {
    const results = await Promise.allSettled([runNewsletterQueue(), runSmsQueue()]);
    if (results.some(result => result.status === "rejected")) return new Response(null, { status: 503, headers: privateHeaders });
    return new Response(null, { status: 204, headers: privateHeaders });
  } catch {
    return new Response(null, { status: 503, headers: privateHeaders });
  }
}
