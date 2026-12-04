import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { privateHeaders } from "@/lib/mentoring/server/http";

const deny = (status: number) => new Response(null, { status, headers: privateHeaders });

// Micropay can pass an identification key in the callback URL. Store only
// its digest here. Each configured restriction must pass independently.
export function rejectMicropay(request: Request, channel: "delivery" | "blocks") {
  if (process.env.VERCEL !== "1" || process.env.VERCEL_ENV !== "production") return deny(503);
  const ips = process.env.NEWSLETTER_MICROPAY_CALLBACK_IPS;
  const delivery = process.env.NEWSLETTER_MICROPAY_DELIVERY_SHA256;
  const blocks = process.env.NEWSLETTER_MICROPAY_BLOCKS_SHA256;
  const expected = channel === "delivery" ? delivery : blocks;
  if (ips === undefined && expected === undefined) return deny(503);
  if (ips !== undefined) {
    const addresses = ips.split(",").map(ip => ip.trim());
    if (addresses.some(ip => !isIP(ip))) return deny(503);
    const source = request.headers.get("x-vercel-forwarded-for");
    if (!source || !isIP(source) || !addresses.includes(source)) return deny(403);
  }
  if (expected !== undefined) {
    if (!/^[a-f0-9]{64}$/.test(expected) || delivery === blocks) return deny(503);
    const keys = new URL(request.url).searchParams.getAll("key");
    if (keys.length !== 1 || !/^[a-f0-9]{64}$/.test(keys[0]) ||
        !timingSafeEqual(createHash("sha256").update(keys[0]).digest(), Buffer.from(expected, "hex"))) return deny(403);
  }
  return null;
}
