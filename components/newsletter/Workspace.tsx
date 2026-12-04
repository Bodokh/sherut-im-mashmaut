"use client";

import { useNewsletterRequest } from "./useNewsletterRequest";
import { Audience } from "@local/newsletter-studio/AudiencePanel";
import { Campaigns } from "@local/newsletter-studio/Campaigns";
import type { DraftSummary } from "@local/newsletter-studio/model";
import type { StudioLocale } from "@local/newsletter-studio/locale";
import { staffPublicPath } from "@/lib/staff-host";

type Props = { accountId: string; locale: StudioLocale } & ({ page: "audience"; contactRules: boolean } | {
  page: "campaigns";
  initialDraft?: DraftSummary & { approved?: boolean };
  deliveryMode: "local" | "disabled" | "resend";
});

export function NewsletterWorkspace(props: Props) {
  const { accountId, locale } = props;
  const request = useNewsletterRequest(accountId, locale);
  return props.page === "audience" ? <Audience contactRules={props.contactRules} manualApproval request={request} locale={locale} /> : (
    <Campaigns locale={locale} request={request} initialDraft={props.initialDraft}
      root={staffPublicPath("/staff/newsletter")} deliveryMode={props.deliveryMode} />
  );
}
