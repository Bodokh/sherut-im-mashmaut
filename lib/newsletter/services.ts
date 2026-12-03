import "server-only";
import { createAudience } from "@local/newsletter-studio/audience";
import { createCampaigns } from "@local/newsletter-studio/campaign";
import { createEvents } from "@local/newsletter-studio/events";
import { ORGANIZATION_ID, withTransaction } from "../mentoring/server/db";
import { newsletterBrand } from "./brand";
import { provider, from, replyTo } from "./provider";
import { authorized } from "./store";

export const audience = createAudience(authorized, withTransaction, { manualApproval: true });
const tracking = {
  trackOpens: process.env.NEWSLETTER_TRACK_OPENS === "true",
  trackClicks: process.env.NEWSLETTER_TRACK_CLICKS === "true",
};
export const events = createEvents(authorized, withTransaction, tracking);
export const campaigns = createCampaigns({
  tracking,
  authorized, transaction: withTransaction, brand: newsletterBrand, provider, from, replyTo,
  publicOrigin: provider.mode === "local" ? process.env.NEWSLETTER_PUBLIC_ORIGIN || "http://localhost:3000" : newsletterBrand.site,
});

export async function runNewsletterQueue() {
  try {
    await events.reconcile(ORGANIZATION_ID);
    if (provider.mode === "disabled") return;
    const result = await campaigns.dispatch(ORGANIZATION_ID, 100);
    if (result.failed || result.unknown || result.queued) {
      console.warn("Newsletter dispatch requires review", result);
    }
  } catch {
    console.error("Newsletter worker failed");
    throw new Error("Newsletter worker failed");
  }
}
