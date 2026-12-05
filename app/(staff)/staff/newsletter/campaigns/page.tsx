import { notFound } from "next/navigation";
import { z } from "zod";
import { NewsletterWorkspace } from "@/components/newsletter/Workspace";
import { NewsletterNavigation } from "@/components/newsletter/Navigation";
import { requireNewsletterActor } from "@/lib/newsletter/session";
import { getDraft } from "@/lib/newsletter/store";
import { staffPublicPath } from "@/lib/staff-host";
import { provider } from "@/lib/newsletter/provider";
import { getNewsletterLocale, studioText } from "@/lib/newsletter/locale";

export async function generateMetadata() {
  const locale = await getNewsletterLocale();
  return { title: studioText[locale].campaigns };
}

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ draft?: string | string[]; revision?: string | string[]; report?: string | string[] }> }) {
  const actor = await requireNewsletterActor();
  const { draft, revision, report } = await searchParams;
  if (report !== undefined && (draft !== undefined || typeof report !== "string" || !z.uuid().safeParse(report).success)) notFound();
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
    {stale && <p role="alert" className="mb-5 rounded-lg bg-[var(--studio-warning-soft)] text-[var(--studio-warning)] p-4">
      {copy.changed}{" "}
      <a className="underline" href={staffPublicPath("/staff/newsletter/" + selected.id + "?revision=" + selected.revision)}>
        {copy.reviewLatest}
      </a>.
    </p>}
    <NewsletterWorkspace key={actor.userId + (report ?? initialDraft?.id ?? "") + (initialDraft?.revision ?? "")} accountId={actor.userId}
      page="campaigns" locale={locale} initialReportId={report}
      trackOpens={process.env.NEWSLETTER_TRACK_OPENS === "true"} trackClicks={process.env.NEWSLETTER_TRACK_CLICKS === "true"} initialDraft={initialDraft} deliveryMode={provider.mode} />
  </NewsletterNavigation>;
}
