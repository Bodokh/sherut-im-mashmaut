import { getNewsletterLocale } from "@/lib/newsletter/locale";
import { privateHeaders } from "@/lib/mentoring/server/http";
import { newsletterSession } from "@/lib/newsletter/session";

export async function GET() {
  try {
    const access = await newsletterSession();
    const data = access.status === 200
      ? { userId: access.actor.userId, communications: access.communications, locale: await getNewsletterLocale() }
      : { userId: null };
    return Response.json(data, { headers: privateHeaders });
  } catch {
    return Response.json({ userId: null }, { status: 503, headers: privateHeaders });
  }
}
