import { Resend } from "resend";
import { isValidSender } from "@local/newsletter-studio/provider";
import { ORGANIZATION_ID } from "@/lib/mentoring/server/db";
import { events } from "@/lib/newsletter/services";
import { isValidWebhookSecret } from "@/lib/newsletter/delivery-config";

// Verification is local. This client is never given permission to send mail.
const verifier = new Resend("verification-only").webhooks;
const maxBytes = 256 * 1024;

function mailbox(sender?: string) {
  const value = sender?.trim() ?? "";
  if (!isValidSender(value)) return null;
  return (value.match(/<([^<>]+)>$/)?.[1] ?? value).toLowerCase();
}

export async function POST(request: Request) {
  const webhookSecret = process.env.NEWSLETTER_RESEND_WEBHOOK_SECRET;
  if (!isValidWebhookSecret(webhookSecret)) return new Response(null, { status: 503 });
  const id = request.headers.get("svix-id");
  const timestamp = request.headers.get("svix-timestamp");
  const signature = request.headers.get("svix-signature");
  if (!id || !timestamp || !signature) return new Response(null, { status: 401 });
  if (!request.body) return new Response(null, { status: 400 });
  if (Number(request.headers.get("content-length")) > maxBytes) return new Response(null, { status: 413 });

  // Verify the original UTF-8 bytes before parsing or normalizing any JSON.
  let event;
  try {
    let bytes = 0;
    const limited = request.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, output) {
        bytes += chunk.byteLength;
        if (bytes > maxBytes) throw new RangeError("Payload too large");
        output.enqueue(chunk);
      },
    }));
    const payload = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(await new Response(limited).arrayBuffer());
    event = verifier.verify({ payload, headers: { id, timestamp, signature }, webhookSecret });
  } catch (error) {
    return new Response(null, { status: error instanceof RangeError ? 413 : 401 });
  }
  try {
    // Resend signs events for the entire workspace, including other projects.
    const data = event.data;
    if (!("from" in data) || typeof data.from !== "string") return new Response(null, { status: 204 });
    const sender = mailbox(data.from);
    if (!sender) return new Response(null, { status: 204 });
    if ("tags" in data && data.tags?.newsletter_confirmation) {
      // Confirmations have no campaign snapshot. The package also matches subscriber ID and email.
      const configured = mailbox(process.env.NEWSLETTER_CONFIRMATION_FROM?.trim() || process.env.NEWSLETTER_FROM);
      if (!configured) return new Response(null, { status: 503 });
      if (sender !== configured) return new Response(null, { status: 204 });
    }
    const result = await events.ingest(ORGANIZATION_ID, id, event, {
      matchesSender: frozen => mailbox(frozen) === sender,
    });
    return new Response(null, { status: result === "retry" ? 503 : 204 });
  } catch {
    // Let the provider retry if our database is unavailable. Never log the envelope.
    return new Response(null, { status: 503 });
  }
}
