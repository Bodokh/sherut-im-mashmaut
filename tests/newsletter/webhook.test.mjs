import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { registerHooks } from "node:module";
import test from "node:test";
import "../mentoring/server/typescript-loader.mjs";
import { ORGANIZATION_ID } from "../../lib/mentoring/server/db.ts";

// Keep the SDK verifier real. Only replace the database write.
const stub = "data:text/javascript," + encodeURIComponent("export const events = { async ingest() {} };");
const hook = registerHooks({
  resolve(name, context, next) {
    if (name === "@/lib/newsletter/services") return { shortCircuit: true, url: stub };
    return next(name, context);
  },
});
const { events } = await import(stub);
const { POST } = await import("../../app/api/newsletter/webhook/route.ts");
hook.deregister();

const key = randomBytes(32);
const id = "msg_" + randomUUID();
const payload = {
  type: "email.delivered",
  created_at: new Date().toISOString(),
  data: { email_id: randomUUID(), from: "News <news@example.test>", to: ["recipient@example.test"], subject: "עדכון" },
};
// Whitespace and Unicode exercise verification against the exact received bytes.
const body = JSON.stringify(payload, null, 2) + "\n";

function signedRequest(timestamp = Math.floor(Date.now() / 1000), raw = body, signed = body) {
  const signature = createHmac("sha256", key).update([id, timestamp, signed].join(".")).digest("base64");
  return new Request("https://www.example.test/api/newsletter/webhook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "svix-id": id,
      "svix-timestamp": String(timestamp),
      "svix-signature": "v1," + signature,
    },
    body: raw,
  });
}

test("webhook requires configuration and fresh signatures over the raw request", async (t) => {
  process.env.NEWSLETTER_FROM = "news@example.test";
  const previous = process.env.NEWSLETTER_RESEND_WEBHOOK_SECRET;
  t.after(() => {
    if (previous === undefined) delete process.env.NEWSLETTER_RESEND_WEBHOOK_SECRET;
    else process.env.NEWSLETTER_RESEND_WEBHOOK_SECRET = previous;
  });
  const ingest = t.mock.method(events, "ingest");
  delete process.env.NEWSLETTER_RESEND_WEBHOOK_SECRET;
  assert.equal((await POST(signedRequest())).status, 503);

  process.env.NEWSLETTER_RESEND_WEBHOOK_SECRET = "whsec_" + key.toString("base64");
  const unsigned = signedRequest();
  unsigned.headers.delete("svix-signature");
  assert.equal((await POST(unsigned)).status, 401);
  assert.equal((await POST(signedRequest(undefined, body.trim()))).status, 401);
  assert.equal((await POST(signedRequest(Math.floor(Date.now() / 1000) - 600))).status, 401);
  const oversized = signedRequest(undefined, "x".repeat(256 * 1024 + 1));
  assert.equal((await POST(oversized)).status, 413);
  assert.equal(ingest.mock.callCount(), 0);

  assert.equal((await POST(signedRequest())).status, 204);
  const args = ingest.mock.calls[0].arguments;
  assert.deepEqual(args.slice(0, 3), [ORGANIZATION_ID, id, payload]);
  assert.equal(args[3].matchesSender("news@example.test"), true);
  assert.equal(args[3].matchesSender("news@example.test.invalid"), false);
  ingest.mock.mockImplementationOnce(async () => { throw new Error("database unavailable"); });
  assert.equal((await POST(signedRequest())).status, 503);
  assert.equal(ingest.mock.callCount(), 2);
});

test("signed workspace events only reach the matching newsletter sender", async (t) => {
  process.env.NEWSLETTER_FROM = "News <news@example.test>";
  process.env.NEWSLETTER_CONFIRMATION_FROM = "confirm@example.test";
  process.env.NEWSLETTER_RESEND_WEBHOOK_SECRET = "whsec_" + key.toString("base64");
  const ingest = t.mock.method(events, "ingest");
  const receive = async (from, tags) => {
    const raw = JSON.stringify({ ...payload, type: "email.complained", data: { ...payload.data, from, tags } });
    return (await POST(signedRequest(undefined, raw, raw))).status;
  };
  const confirmation = { newsletter_confirmation: randomUUID() };
  assert.equal(await receive("unrelated@example.org", confirmation), 204);
  assert.equal(await receive("confirm@example.test.invalid", confirmation), 204);
  assert.equal(await receive("malformed"), 204);
  assert.equal(await receive("news@example.test", confirmation), 204);
  assert.equal(ingest.mock.callCount(), 0);
  assert.equal(await receive("Confirm <confirm@example.test>", confirmation), 204);
  assert.equal(await receive("NEWS@example.test"), 204);
  assert.equal(ingest.mock.callCount(), 2);
  assert.equal(ingest.mock.calls[1].arguments[3].matchesSender("News <news@example.test>"), true);
  ingest.mock.mockImplementationOnce(async () => "retry");
  assert.equal(await receive("news@example.test"), 503);
});
