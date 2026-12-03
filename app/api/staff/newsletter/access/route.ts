import { getNewsletterLocale } from "@/lib/newsletter/locale";
import { privateHeaders } from "@/lib/mentoring/server/http";
import { newsletterSession } from "@/lib/newsletter/session";

export async function GET() {
  try {
    const access = await newsletterSession();
    return Response.json(access.actor ? { userId: access.actor.userId, locale: await getNewsletterLocale() } : { userId: null }, { headers: privateHeaders });
  } catch {
    return Response.json({ userId: null }, { status: 503, headers: privateHeaders });
  }
}
