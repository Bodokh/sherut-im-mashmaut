import { notFound } from "next/navigation";
import { z } from "zod";
import { NewsletterNavigation } from "@/components/newsletter/Navigation";
import { getNewsletterLocale } from "@/lib/newsletter/locale";
import { requireSmsActor } from "@/lib/newsletter/session";
import { smsSettings } from "@/lib/newsletter/sms-services";
import { smsProvider } from "@/lib/newsletter/sms-provider";
import { SmsWorkspace } from "./SmsWorkspace";

export default async function SmsPage({ searchParams }: {
  searchParams: Promise<{ template?: string | string[] }>;
}) {
  const [actor, locale, { template }] = await Promise.all([requireSmsActor(), getNewsletterLocale(), searchParams]);
  if (template !== undefined && (typeof template !== "string" || !z.uuid().safeParse(template).success)) notFound();
  return <NewsletterNavigation current="/sms" locale={locale} userId={actor.userId}>
    <SmsWorkspace key={actor.userId + ":" + (template ?? "")} accountId={actor.userId} locale={locale}
      mode={smsProvider.mode} providerLabel="Micropay" initialTemplateId={template} {...smsSettings} />
  </NewsletterNavigation>;
}
