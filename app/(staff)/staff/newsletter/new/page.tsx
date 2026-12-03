import { NewsletterEditor } from "@/components/newsletter/Editor";
import { requireNewsletterActor } from "@/lib/newsletter/session";

export default async function NewDraft() {
  const actor = await requireNewsletterActor();
  return <NewsletterEditor key={actor.userId} accountId={actor.userId} />;
}
