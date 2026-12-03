import "server-only";
import type { SmsProvider } from "@local/newsletter-studio/smsTypes";
import { invokeReminderTransport } from "../mentoring/features/reminders/dispatcher";
import { normalizeStaffMobile } from "../mentoring/features/reminders/policy";
import { configuredReminderTransport, transportBlockedReason } from "../mentoring/features/reminders/transport";

const mode = process.env.NEWSLETTER_SMS_DELIVERY;
const hosted = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
const development = !hosted && (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test");
const local = development && (mode === undefined || mode === "local");
const tariff = process.env.NEWSLETTER_SMS_PRICE_PER_SEGMENT?.trim();
export const smsPricePerSegment = tariff && /^\d+(?:\.\d+)?$/.test(tariff) &&
  Number(tariff) > 0 && Number.isFinite(Number(tariff)) ? Number(tariff) : undefined;
export const smsCurrency = "ILS";
export const smsSender = local ? "Local demo" : mode === "micropay" ? process.env.MENTORING_MICROPAY_SENDER ?? "" : "";

function acceptsPhone(phone: string) {
  return normalizeStaffMobile(phone) === phone;
}

function configureSms(): SmsProvider {
  // The package records simulated messages in its transactional local outbox.
  // An explicit invalid configuration must never fall back to simulation.
  const transport = mode === "micropay" && process.env.NODE_ENV === "production" &&
    (!hosted || process.env.VERCEL_ENV === "production") && smsPricePerSegment !== undefined &&
    process.env.CRON_SECRET && !/\s/.test(process.env.CRON_SECRET)
    ? configuredReminderTransport() : null;
  if (!local && (!transport || transportBlockedReason(transport))) {
    return { mode: "disabled", acceptsPhone, async send() { return { status: "failed" }; } };
  }
  return {
    mode: local ? "local" : "micropay",
    acceptsPhone,
    async send({ to, sender, message, id }) {
      if (sender !== smsSender || !acceptsPhone(to) || !message.trim() || message.length > 1000) {
        return { status: "failed" };
      }
      if (local) return { status: "accepted" };
      if (!transport) return { status: "failed" };
      const result = await invokeReminderTransport(transport, {
        recipient: to, message, idempotencyKey: "newsletter-sms:" + id,
      }, 10_000);
      if (result.state === "provider_accepted" || result.state === "delivered") {
        return { status: "accepted", providerId: result.providerReference };
      }
      return { status: result.state === "failed" ? "failed" : "unknown" };
    },
  };
}

export const smsProvider = configureSms();
