import "server-only";
import type { PoolClient } from "pg";
import { createContacts } from "@local/newsletter-studio/contacts";
import { createSms } from "@local/newsletter-studio/sms";
import { readContactHistory } from "@local/newsletter-studio/contactHistory";
import { ORGANIZATION_ID, withTransaction } from "../mentoring/server/db";
import { SITE_ORIGIN } from "../site-origin";
import { studioAccess } from "./managers";
import { NewsletterAccessError, type NewsletterActor } from "./store";
import { smsProvider, smsPricePerSegment, smsSender, smsCurrency } from "./sms-provider";

export async function isSenderActive(client: PoolClient, actor: NewsletterActor) {
  return actor.organizationId === ORGANIZATION_ID && await studioAccess(client, actor) === "communications";
}

// An email grant alone never grants phone-book access or paid SMS delivery.
export function smsAuthorized<T>(actor: NewsletterActor, run: (client: PoolClient) => Promise<T>) {
  return withTransaction(async client => {
    if (!await isSenderActive(client, actor)) throw new NewsletterAccessError();
    return run(client);
  });
}

export const contacts = {
  ...createContacts(smsAuthorized, { manualApproval: true }),
  history: (actor: NewsletterActor, input: unknown) => readContactHistory(smsAuthorized, actor, input),
};

export const smsSettings = {
  trackLinks: true,
  smsFooter: { shortLink: true, language: "he" } as const,
  sender: smsSender,
  pricePerSegment: smsPricePerSegment,
  currency: smsCurrency,
  publicOrigin: smsProvider.mode === "local" ? process.env.NEWSLETTER_PUBLIC_ORIGIN || "http://localhost:3000" : SITE_ORIGIN,
};

export const sms = createSms({
  ...smsSettings, authorized: smsAuthorized, transaction: withTransaction, isSenderActive, provider: smsProvider,
});

export async function runSmsQueue() {
  // Allow for a ten-second timeout on every live call within the 120s route.
  return sms.processQueue(ORGANIZATION_ID, smsProvider.mode === "local" ? 100 : 8);
}
