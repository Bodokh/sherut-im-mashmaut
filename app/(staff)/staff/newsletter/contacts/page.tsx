import { NewsletterNavigation } from "@/components/newsletter/Navigation";
import { getNewsletterLocale } from "@/lib/newsletter/locale";
import { requireSmsActor } from "@/lib/newsletter/session";
import { Directory } from "./Directory";

export async function generateMetadata() {
  const locale = await getNewsletterLocale();
  return { title: locale === "he" ? "אנשי קשר ורשימות" : "Contacts and lists" };
}

export default async function ContactsPage() {
  const [actor, locale] = await Promise.all([requireSmsActor(), getNewsletterLocale()]);
  return <NewsletterNavigation current="/contacts" locale={locale} userId={actor.userId}>
    <Directory key={actor.userId} accountId={actor.userId} locale={locale} />
  </NewsletterNavigation>;
}
