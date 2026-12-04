import { notFound } from "next/navigation";
import { z } from "zod";
import { NewsletterWorkspace } from "@/components/newsletter/Workspace";
import { NewsletterNavigation } from "@/components/newsletter/Navigation";
import { requireNewsletterActor } from "@/lib/newsletter/session";
import { getDraft } from "@/lib/newsletter/store";
import { staffPublicPath } from "@/lib/staff-host";
import { provider } from "@/lib/newsletter/provider";
import { getNewsletterLocale, studioText } from "@/lib/newsletter/locale";

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ draft?: string | string[]; revision?: string | string[] }> }) {
  const actor = await requireNewsletterActor();
  const { draft, revision } = await searchParams;
  if (draft !== undefined && (typeof draft !== "string" || !z.uuid().safeParse(draft).success)) notFound();
  const [selected, locale] = await Promise.all([draft ? getDraft(actor, draft) : null, getNewsletterLocale()]);
  if (draft && !selected) notFound();
  const copy = studioText[locale];
  const stale = selected && revision !== String(selected.revision);
  const initialDraft = selected && !stale ? {
    id: selected.id, revision: selected.revision, subject: selected.subject,
    language: selected.language, updatedAt: selected.updatedAt, approved: !!selected.approved, workflow: selected.workflow,
  } : undefined;
  return <NewsletterNavigation current="/campaigns" locale={locale} userId={actor.userId}>
    {stale && <p role="alert" className="mb-5 rounded-lg bg-amber-50 p-4">
      {copy.changed}{" "}
      <a className="underline" href={staffPublicPath("/staff/newsletter/" + selected.id + "?revision=" + selected.revision)}>
        {copy.reviewLatest}
      </a>.
    </p>}
    <NewsletterWorkspace key={actor.userId + (initialDraft?.id ?? "") + (initialDraft?.revision ?? "")} accountId={actor.userId}
      page="campaigns" locale={locale} initialDraft={initialDraft} deliveryMode={provider.mode} />
  </NewsletterNavigation>;
}
