import { listJoinRequests } from "@/lib/mentoring/features/join/review";
import { getVerifiedIdentity } from "@/lib/mentoring/server/auth";
import { serverFailure } from "@/lib/mentoring/server/db";
import { accountBindingFailure, privateFailure, privateHeaders, unauthenticated } from "@/lib/mentoring/server/http";

export async function GET(request: Request) {
  try {
    const identity = await getVerifiedIdentity();
    if (!identity) return unauthenticated();
    const binding = accountBindingFailure(request, identity.userId);
    if (binding) return privateFailure(binding);
    const offset = new URL(request.url).searchParams.get("offset");
    if (offset !== null && !/^\d{1,9}$/.test(offset)) {
      return privateFailure({ ok: false, error: { code: "validation", message: "מספר העמוד אינו תקין." } });
    }
    const result = await listJoinRequests(identity.userId, identity.verifiedEmail, identity.passwordEnabled, offset === null ? null : Number(offset));
    return Response.json(result, { headers: privateHeaders });
  } catch (error) {
    return privateFailure(serverFailure(error));
  }
}
