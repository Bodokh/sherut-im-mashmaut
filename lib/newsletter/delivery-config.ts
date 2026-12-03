import { isValidSender } from "@local/newsletter-studio/provider";

export function newsletterResendKey(env: NodeJS.ProcessEnv): string {
  return env.NEWSLETTER_RESEND_API_KEY?.trim() || env.RESEND_API_KEY?.trim() || "";
}

export function isValidWebhookSecret(value?: string): value is string {
  return Boolean(value && /^whsec_[A-Za-z0-9+/]+={0,2}$/.test(value) &&
    Buffer.from(value.slice(6), "base64").length >= 16);
}

export function deliveryIssues(env: NodeJS.ProcessEnv): string[] {
  const issues: string[] = [];
  if (env.NEWSLETTER_DELIVERY !== "resend") issues.push("NEWSLETTER_DELIVERY");
  if (!newsletterResendKey(env)) issues.push("RESEND_API_KEY or NEWSLETTER_RESEND_API_KEY");
  if (!isValidSender(env.NEWSLETTER_FROM?.trim() ?? "")) issues.push("NEWSLETTER_FROM");
  if (!isValidSender(env.NEWSLETTER_REPLY_TO?.trim() ?? "")) issues.push("NEWSLETTER_REPLY_TO");
  if (env.NEWSLETTER_CONFIRMATION_FROM?.trim() && !isValidSender(env.NEWSLETTER_CONFIRMATION_FROM.trim())) {
    issues.push("NEWSLETTER_CONFIRMATION_FROM");
  }
  if (!isValidWebhookSecret(env.NEWSLETTER_RESEND_WEBHOOK_SECRET)) issues.push("NEWSLETTER_RESEND_WEBHOOK_SECRET");
  if (!env.CRON_SECRET || /\s/.test(env.CRON_SECRET)) issues.push("CRON_SECRET");
  if ((env.VERCEL || env.VERCEL_ENV) && env.VERCEL_ENV !== "production") issues.push("VERCEL_ENV");
  return issues;
}
