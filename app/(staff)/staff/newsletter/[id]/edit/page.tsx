import { getNewsletterLocale } from "@/lib/newsletter/locale";
import { notFound } from "next/navigation";
import { z } from "zod";
import { NewsletterEditor } from "@/components/newsletter/Editor";
import { requireNewsletterActor } from "@/lib/newsletter/session";
import { getDraft } from "@/lib/newsletter/store";

export async function generateMetadata() {
  const locale = await getNewsletterLocale();
  return { title: locale === "he" ? "עריכת ניוזלטר" : "Newsletter editor" };
}

export default async function EditDraft({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireNewsletterActor();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const draft = await getDraft(actor, id);
  if (!draft) notFound();
  return <NewsletterEditor key={actor.userId + ":" + id} accountId={actor.userId} initial={draft} />;
}
