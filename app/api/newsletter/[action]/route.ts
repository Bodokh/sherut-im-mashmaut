import { ipAddress } from "@vercel/functions";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { newsletterLinks } from "@local/newsletter-studio/email";
import { StudioError } from "@local/newsletter-studio/locales/errors";
import { forms } from "@/lib/newsletter/forms";
import { DeliveryError } from "@local/newsletter-studio/provider";
import { languages, topicValues } from "@local/newsletter-studio/rules";
import { privateHeaders, failureStatus, readCommandBody } from "@/lib/mentoring/server/http";
import { ORGANIZATION_ID } from "@/lib/mentoring/server/db";
import { audience } from "@/lib/newsletter/services";
import { provider, sendConfirmation } from "@/lib/newsletter/provider";
import { SITE_ORIGIN } from "@/lib/site-origin";
import { wakeScheduledJobs } from "@/lib/scheduled-jobs";

export const maxDuration = 30;

const signup = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  language: languages, consent: z.literal(true), formId: z.uuid().optional(),
});
const tokenInput = z.strictObject({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });
const prefs = tokenInput.extend({ language: languages, topics: z.array(topicValues).max(3) });

function result(status: number) {
  return Response.json({ ok: status === 200 }, { status, headers: privateHeaders });
}

async function deliverConfirmation(pending: Parameters<typeof sendConfirmation>[0], url: string) {
  try {
    await sendConfirmation(pending, url);
  } catch (error) {
    if (!(error instanceof DeliveryError && error.retryable)) throw error;
    // Reuse the token and provider idempotency key after an uncertain response.
    await delay(1000);
    if (await audience.canSendConfirmation(ORGANIZATION_ID, pending.token)) {
      await sendConfirmation(pending, url);
    }
  }
}

async function oneClick(request: Request) {
  const tokens = new URL(request.url).searchParams.getAll("token");
  const parsed = tokenInput.safeParse({ token: tokens[0] });
  if (!parsed.success || tokens.length !== 1) return result(400);
  // RFC 8058 requests are made by mail services without a browser origin.
  if (!request.body) return result(400);
  let size = 0;
  const limited = request.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, stream) {
      size += chunk.byteLength;
      if (size > 4096) stream.error(new Error("Form too large"));
      else stream.enqueue(chunk);
    },
  }));
  const form = await new Response(limited, { headers: request.headers }).formData().catch(() => null);
  if (!form || form.getAll("List-Unsubscribe").length !== 1 || form.get("List-Unsubscribe") !== "One-Click") return result(400);
  return result(await audience.unsubscribe(ORGANIZATION_ID, parsed.data.token) ? 200 : 410);
}

export async function POST(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  try {
    const mime = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (action === "unsubscribe" && (mime === "application/x-www-form-urlencoded" || mime === "multipart/form-data")) {
      return await oneClick(request);
    }
    const body = await readCommandBody(request, 4096);
    if (!body.ok) return result(failureStatus(body));
    if (action === "subscribe" || action === "register") {
      // X-Real-IP is trustworthy only on Vercel or behind an explicitly configured proxy.
      const trustedProxy = process.env.VERCEL || process.env.NEWSLETTER_TRUST_PROXY === "true";
      const rateKey = trustedProxy ? ipAddress(request) ?? "unknown" : "local";
      if (action === "register") {
        await forms.register(ORGANIZATION_ID, body.value, rateKey);
        await wakeScheduledJobs();
        return result(200);
      }
      const { email, language, formId } = signup.parse(body.value);
      if (provider.mode === "disabled") return result(503);
      const pending = await audience.requestSignup(ORGANIZATION_ID,
        { email, language, source: formId ? "form:" + formId.toLowerCase() : "website-footer" }, rateKey);
      if (pending) {
        await wakeScheduledJobs(); // A new contact can start an automation.
        const url = new URL(request.url);
        const local = provider.mode === "local" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
        const site = provider.mode === "local" ? process.env.NEWSLETTER_PUBLIC_ORIGIN || (local ? url.origin : SITE_ORIGIN) : SITE_ORIGIN;
        const { confirmUrl } = newsletterLinks(site, language, pending.token);
        // The public response never discloses subscription status or token values.
        await deliverConfirmation(pending, confirmUrl).catch(() => console.error("Newsletter confirmation delivery failed."));
      }
      return result(200);
    }
    if (action === "preferences") {
      const { token, language, topics } = prefs.parse(body.value);
      return result(await audience.updatePreferences(ORGANIZATION_ID, token, { language, topics }) ? 200 : 410);
    }
    if (action === "confirm" || action === "unsubscribe") {
      const { token } = tokenInput.parse(body.value);
      const changed = await audience[action](ORGANIZATION_ID, token);
      if (changed) await wakeScheduledJobs();
      return result(changed ? 200 : 410);
    }
    return result(404);
  } catch (error) {
    return result(error instanceof z.ZodError ? 400 : error instanceof StudioError ? error.status : 503);
  }
}
