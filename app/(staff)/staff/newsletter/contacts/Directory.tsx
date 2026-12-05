"use client";

import { staffPublicPath } from "@/lib/staff-host";
import { Contacts } from "@local/newsletter-studio/ContactsPanel";
import type { StudioLocale } from "@local/newsletter-studio/locale";
import { useNewsletterRequest } from "@/components/newsletter/useNewsletterRequest";

export function Directory({ accountId, locale }: { accountId: string; locale: StudioLocale }) {
  const request = useNewsletterRequest(accountId, locale);
  const root = staffPublicPath("/staff/newsletter");
  return <Contacts manualApproval request={request} locale={locale}
    reportHref={(channel, id) => root + (channel === "sms" ? "/sms" : "/campaigns") + "?report=" + encodeURIComponent(id)} />;
}
