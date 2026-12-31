import "server-only";
import { createAudience } from "@local/newsletter-studio/audience";
import { createCampaigns } from "@local/newsletter-studio/campaign";
import { createEvents } from "@local/newsletter-studio/events";
import { ORGANIZATION_ID, withTransaction } from "../mentoring/server/db";
import { newsletterBrand } from "./brand";
import { provider, from, replyTo } from "./provider";
import { isSenderActive as canUseContactRules } from "./sms-services";
import { authorized } from "./store";

export const audience = createAudience(authorized, withTransaction, { manualApproval: true, canUseContactRules });
const noContactRules = async () => false;
export const emailOnlyAudience = createAudience(authorized, withTransaction, { canUseContactRules: noContactRules });
const tracking = {
  trackOpens: process.env.NEWSLETTER_TRACK_OPENS === "true",
  trackClicks: process.env.NEWSLETTER_TRACK_CLICKS === "true",
};
export const events = createEvents(authorized, withTransaction, tracking, {}, canUseContactRules);
export const emailOnlyEvents = createEvents(authorized, withTransaction, tracking, {}, noContactRules);
const delivery = {
  tracking,
  authorized, transaction: withTransaction, brand: newsletterBrand, provider, from, replyTo,
  publicOrigin: provider.mode === "local" ? process.env.NEWSLETTER_PUBLIC_ORIGIN || "http://localhost:3000" : newsletterBrand.site,
};
export const campaigns = createCampaigns({ ...delivery, canUseContactRules });
export const emailOnlyCampaigns = createCampaigns({ ...delivery, canUseContactRules: noContactRules });

/** Returns how many events and recipients were processed. */
export async function runNewsletterQueue(): Promise<number> {
  try {
    const reconciled = await events.reconcile(ORGANIZATION_ID);
    if (provider.mode === "disabled") return reconciled;
    const result = await campaigns.dispatch(ORGANIZATION_ID, 100);
    if (result.failed || result.unknown || result.queued) {
      console.warn("Newsletter dispatch requires review", result);
    }
    return Object.values(result).reduce((total, count) => total + count, reconciled);
  } catch {
    console.error("Newsletter worker failed");
    throw new Error("Newsletter worker failed");
  }
}
