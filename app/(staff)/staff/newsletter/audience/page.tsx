import { NewsletterWorkspace } from "@/components/newsletter/Workspace";
import { NewsletterNavigation } from "@/components/newsletter/Navigation";
import { canManageCommunications } from "@/lib/newsletter/managers";
import { requireNewsletterActor } from "@/lib/newsletter/session";
import { getNewsletterLocale } from "@/lib/newsletter/locale";

export default async function AudiencePage() {
  const [actor, locale] = await Promise.all([requireNewsletterActor(), getNewsletterLocale()]);
  return <NewsletterNavigation current="/audience" locale={locale} userId={actor.userId}>
    <NewsletterWorkspace key={actor.userId} accountId={actor.userId} page="audience" contactRules={await canManageCommunications(actor.userId)} locale={locale} />
  </NewsletterNavigation>;
}
