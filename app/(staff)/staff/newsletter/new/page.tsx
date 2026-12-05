import { getNewsletterLocale, studioText } from "@/lib/newsletter/locale";
import { NewsletterEditor } from "@/components/newsletter/Editor";
import { requireNewsletterActor } from "@/lib/newsletter/session";

export async function generateMetadata() {
  const locale = await getNewsletterLocale();
  return { title: studioText[locale].newDraft };
}

export default async function NewDraft() {
  const actor = await requireNewsletterActor();
  return <NewsletterEditor key={actor.userId} accountId={actor.userId} />;
}
