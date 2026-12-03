"use client";

import { Contacts } from "@local/newsletter-studio/ContactsPanel";
import type { StudioLocale } from "@local/newsletter-studio/locale";
import { useNewsletterRequest } from "@/components/newsletter/useNewsletterRequest";

export function Directory({ accountId, locale }: { accountId: string; locale: StudioLocale }) {
  const request = useNewsletterRequest(accountId, locale);
  return <Contacts manualApproval request={request} locale={locale} />;
}
