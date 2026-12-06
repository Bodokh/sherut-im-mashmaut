import "server-only";
import { createHash } from "node:crypto";
import {
  createLocalProvider, createResendProvider, disabledProvider,
  type NewsletterProvider,
} from "@local/newsletter-studio/provider";
import { emailButton, emailParagraph, renderBrandedEmail } from "../email/brand";
import { deliveryIssues, newsletterResendKey } from "./delivery-config";

const mode = process.env.NEWSLETTER_DELIVERY;
export const from = process.env.NEWSLETTER_FROM?.trim() || (mode === "local" ? "Newsletter <news@example.test>" : "");
export const replyTo = process.env.NEWSLETTER_REPLY_TO?.trim() || (mode === "local" ? "editor@example.test" : "");

function configuredProvider(): NewsletterProvider {
  if (mode === "local" && (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test") && !process.env.VERCEL) {
    return createLocalProvider(process.env.NEWSLETTER_OUTBOX_NAME || "sherut-newsletter-outbox");
  }
  if (deliveryIssues(process.env).length === 0) {
    return createResendProvider(newsletterResendKey(process.env));
  }
  return disabledProvider;
}

export const provider = configuredProvider();
const confirmationKey = process.env.NEWSLETTER_CONFIRMATION_RESEND_API_KEY?.trim();
const confirmationProvider = provider.mode === "resend" && confirmationKey
  ? createResendProvider(confirmationKey)
  : provider;

export async function sendConfirmation(
  { email, language, token, subscriberId }: { email: string; language: "he" | "en"; token: string; subscriberId: string },
  confirmUrl: string,
) {
  const he = language === "he";
  const subject = he ? "אישור הרשמה לעדכונים של שירות עם משמעות" : "Confirm your Service with Meaning subscription";
  const instruction = he
    ? "כדי לקבל עדכונים במייל, פתחי את הקישור ואשרי את ההרשמה בעמוד שייפתח."
    : "To receive email updates, open the link and confirm your subscription on the next page.";
  const ignore = he ? "אם לא ביקשת להירשם, אפשר להתעלם מהמייל הזה." : "If you didn’t sign up, you can ignore this email.";
  const label = he ? "לאישור ההרשמה" : "Review subscription";
  const html = renderBrandedEmail({
    language, category: he ? "עדכונים במייל" : "Email updates", title: subject,
    body: emailParagraph(instruction) + emailButton(confirmUrl, label) + emailParagraph(ignore),
  });
  await confirmationProvider.send({
    key: "newsletter-confirm/" + createHash("sha256").update(token).digest("hex"),
    tags: [{ name: "newsletter_confirmation", value: subscriberId }],
    from: process.env.NEWSLETTER_CONFIRMATION_FROM?.trim() || from,
    to: email, subject, replyTo, html, text: [instruction, confirmUrl, ignore].join("\n\n"),
  });
}
