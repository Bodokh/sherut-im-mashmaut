"use client";

import type { ComponentProps } from "react";
import { Sms } from "@local/newsletter-studio/SmsPanel";
import { staffPublicPath } from "@/lib/staff-host";
import { useNewsletterRequest } from "@/components/newsletter/useNewsletterRequest";

type Props = Omit<ComponentProps<typeof Sms>, "request" | "contactsHref"> & { accountId: string };

export function SmsWorkspace({ accountId, ...props }: Props) {
  const request = useNewsletterRequest(accountId, props.locale);
  return <Sms {...props} request={request} contactsHref={staffPublicPath("/staff/newsletter/contacts")} />;
}
