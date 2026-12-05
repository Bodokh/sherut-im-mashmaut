import { notFound } from "next/navigation";
import { z } from "zod";
import { NewsletterNavigation } from "@/components/newsletter/Navigation";
import { getNewsletterLocale } from "@/lib/newsletter/locale";
import { requireSmsActor } from "@/lib/newsletter/session";
import { smsSettings } from "@/lib/newsletter/sms-services";
import { smsProvider } from "@/lib/newsletter/sms-provider";
import { SmsWorkspace } from "./SmsWorkspace";

export async function generateMetadata() {
  const locale = await getNewsletterLocale();
  return { title: locale === "he" ? "קמפיינים ב־SMS" : "SMS campaigns" };
}

export default async function SmsPage({ searchParams }: {
  searchParams: Promise<{ template?: string | string[]; report?: string | string[] }>;
}) {
  const [actor, locale, { template, report }] = await Promise.all([requireSmsActor(), getNewsletterLocale(), searchParams]);
  if (report !== undefined && (template !== undefined || typeof report !== "string" || !z.uuid().safeParse(report).success)) notFound();
  if (template !== undefined && (typeof template !== "string" || !z.uuid().safeParse(template).success)) notFound();
  return <NewsletterNavigation current="/sms" locale={locale} userId={actor.userId}>
    <SmsWorkspace key={actor.userId + ":" + (template ?? report ?? "")} accountId={actor.userId} locale={locale}
      mode={smsProvider.mode} providerLabel="Micropay" initialTemplateId={template} initialReportId={report} {...smsSettings} />
  </NewsletterNavigation>;
}
