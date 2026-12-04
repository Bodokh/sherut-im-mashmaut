import { z } from "zod";
import { readMicropayResponse } from "@/lib/mentoring/features/reminders/micropay";
import { normalizeStaffMobile } from "@/lib/mentoring/features/reminders/policy";
import { privateHeaders, readJsonBody } from "@/lib/mentoring/server/http";
import { rejectMicropay } from "@/lib/newsletter/micropay-auth";
import { applyMicropayBlock } from "@/lib/newsletter/micropay-block";

const response = (status: number) => new Response(null, { status, headers: privateHeaders });
const change = z.object({
  type: z.literal("blocklist"), event: z.enum(["new", "update"]),
  phone: z.string().regex(/^\d{8,15}$/), suid: z.string().regex(/^\d+$/), smsout: z.enum(["0", "1"]),
});
const check = z.object({
  status: z.literal(1), action: z.literal("check"), message: z.literal("OK"),
  data: z.object({
    invalid: z.array(z.unknown()).length(0),
    results: z.tuple([z.object({ phone: z.string(), smsout: z.union([z.literal(0), z.literal(1)]), level: z.enum(["account", "account,subuser", "subuser", "none"]) })]),
  }),
});

export async function POST(request: Request) {
  const denied = rejectMicropay(request, "blocks");
  if (denied) return denied;
  const body = await readJsonBody(request, 4096);
  if (!body.ok) return response(400);
  const parsed = change.safeParse(body.value);
  if (!parsed.success) return response(400);
  const { phone, suid, smsout } = parsed.data;
  // Unblocking at the provider is never permission to subscribe in Studio.
  if (suid !== "0" || smsout !== "1" || !/^05\d{8}$/.test(phone)) return response(200);
  const mobile = normalizeStaffMobile(phone);
  if (!mobile) return response(200);
  const token = process.env.MENTORING_MICROPAY_TOKEN;
  if (!token) return response(503);
  try {
    // Recheck current state so a delayed or replayed notification alone
    // cannot suppress a number. Never send a write action to Micropay.
    const result = await fetch("https://www.micropay.co.il/extApi/blockList.php", {
      method: "POST", headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ token, act: "check", list: phone }),
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(5000),
    });
    if (!result.ok) {
      await result.body?.cancel();
      return response(503);
    }
    const verified = check.parse(await readMicropayResponse(result)).data.results[0];
    if (verified.phone !== phone) return response(503);
    if (verified.smsout === 1) {
      if (verified.level === "none") return response(503);
      if (verified.level !== "subuser") await applyMicropayBlock(mobile);
    }
    return response(200);
  } catch {
    return response(503);
  }
}
