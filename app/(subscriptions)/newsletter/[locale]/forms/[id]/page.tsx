import { notFound } from "next/navigation";
import { z } from "zod";
import { FormLanding } from "@local/newsletter-studio/FormLanding";
import { isLocale } from "@/i18n/config";
import { donationLink } from "@/lib/contact";
import { ORGANIZATION_ID } from "@/lib/mentoring/server/db";
import { newsletterBrand } from "@/lib/newsletter/brand";
import { forms } from "@/lib/newsletter/forms";
import { localizedPath } from "@/lib/routes";

export const dynamic = "force-dynamic";

export default async function LandingPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !z.uuid().safeParse(id).success) notFound();
  const form = await forms.publicForm(ORGANIZATION_ID, id);
  if (!form || form.language !== locale) notFound();
  return <FormLanding key={form.id} form={form} apiRoot="/api/newsletter" donationUrl={donationLink}
    logo={newsletterBrand.logo} organization={newsletterBrand.name[locale]} privacyUrl={localizedPath(locale, "privacy")} />;
}
