import { notFound } from "next/navigation";
import { SubscriptionPage } from "@local/newsletter-studio/Subscribe";
import { isLocale } from "@/i18n/config";
import { localizedPath } from "@/lib/routes";
import { ORGANIZATION_ID } from "@/lib/mentoring/server/db";
import { audience } from "@/lib/newsletter/services";
import { newsletterBrand } from "@/lib/newsletter/brand";

type Props = {
  params: Promise<{ locale: string; action: string }>;
  searchParams: Promise<{ token?: string | string[] }>;
};

export async function generateMetadata({ params }: Props) {
  return { title: (await params).locale === "he" ? "דיוור | שירות עם משמעות" : "Newsletter | Service with Meaning" };
}

export default async function Subscription({ params, searchParams }: Props) {
  const { locale, action } = await params;
  if (!isLocale(locale) || (action !== "confirm" && action !== "unsubscribe" && action !== "preferences")) notFound();
  const raw = (await searchParams).token;
  const token = typeof raw === "string" && /^[A-Za-z0-9_-]{43}$/.test(raw) ? raw : "";
  // Following a link never changes consent. Confirmation and opt-out are explicit POSTs.
  let initial = null;
  let unavailable = false;
  if (action === "preferences" && token) {
    try {
      initial = await audience.preferences(ORGANIZATION_ID, token);
    } catch {
      unavailable = true;
    }
  }
  return <SubscriptionPage key={action + token} action={action} token={token} language={locale}
    initial={initial} unavailable={unavailable} apiRoot="/api/newsletter" logo="/images/logo-mark.png"
    name={newsletterBrand.name[locale]} supportEmail={newsletterBrand.contact}
    home={localizedPath(locale, "home")} privacyUrl={localizedPath(locale, "privacy")}
    preferencesUrl={(locale === "en" ? "/en" : "") + "/newsletter/preferences?token=" + token} />;
}
