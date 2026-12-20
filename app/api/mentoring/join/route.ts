import { ipAddress } from "@vercel/functions";
import { submitJoinRequest } from "@/lib/mentoring/features/join/server";
import { joinSubmissionSchema } from "@/lib/mentoring/features/join/validation";
import { failureStatus, privateHeaders, readCommandBody } from "@/lib/mentoring/server/http";

function result(status: number) {
  return Response.json({ ok: status === 202 }, { status, headers: privateHeaders });
}

export async function POST(request: Request) {
  const body = await readCommandBody(request, 4096);
  if (!body.ok) return result(failureStatus(body));
  const parsed = joinSubmissionSchema.safeParse(body.value);
  if (!parsed.success) return result(400);

  try {
    // Only trust the deployment's proxy. Other hosts share one fallback bucket.
    const address = process.env.VERCEL === "1" ? ipAddress(request) : undefined;
    const outcome = await submitJoinRequest(parsed.data, address ?? "unknown");
    return result(outcome === "limited" ? 429 : 202);
  } catch {
    return result(503);
  }
}
