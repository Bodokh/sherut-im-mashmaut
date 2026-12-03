import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { registerHooks } from "node:module";
import test from "node:test";
import "../mentoring/server/typescript-loader.mjs";
import { ORGANIZATION_ID } from "../../lib/mentoring/server/db.ts";

const stub = "data:text/javascript," + encodeURIComponent("export const sms = { async receipt() { return true; } };");
const hook = registerHooks({
  resolve(name, context, next) {
    if (name === "@/lib/newsletter/sms-services") return { shortCircuit: true, url: stub };
    return next(name, context);
  },
});
const { sms } = await import(stub);
const { POST } = await import("../../app/api/internal/newsletter/sms-receipt/route.ts");
hook.deregister();

const key = randomUUID();
const body = { type: "pushreg", msgid: "73628", phone: "0501234567", status: "ok", cid: "1", net: "1" };
function request(value = body, secret = key) {
  return new Request("https://example.test/api/internal/newsletter/sms-receipt", {
    method: "POST", headers: { authorization: "Bearer " + secret, "content-type": "application/json" },
    body: JSON.stringify(value),
  });
}

test("SMS delivery receipts require dedicated relay authorization and a bounded valid JSON payload", async t => {
  const receipt = t.mock.method(sms, "receipt");
  delete process.env.NEWSLETTER_SMS_RECEIPT_SECRET;
  assert.equal((await POST(request())).status, 503);
  process.env.NEWSLETTER_SMS_RECEIPT_SECRET = "short";
  assert.equal((await POST(request())).status, 503);
  process.env.NEWSLETTER_SMS_RECEIPT_SECRET = key;
  process.env.CRON_SECRET = key;
  assert.equal((await POST(request())).status, 503);
  process.env.CRON_SECRET = randomUUID();
  assert.equal((await POST(request(body, "wrong"))).status, 401);
  for (const patch of [
    { type: "momt" }, { status: "sent" }, { phone: "123" }, { msgid: "0" },
    { msgid: 123 }, { msgid: "12.3" }, { extra: "a".repeat(4096) },
  ]) assert.equal((await POST(request({ ...body, ...patch }))).status, 400);
  assert.equal(receipt.mock.callCount(), 0);
});

test("authenticated reports are scoped to the host organization, exact task and phone", async t => {
  process.env.NEWSLETTER_SMS_RECEIPT_SECRET = key;
  const receipt = t.mock.method(sms, "receipt");
  for (const status of ["ok", "nd"]) {
    const result = await POST(request({ ...body, status, organizationId: randomUUID() }));
    assert.equal(result.status, 200);
    assert.match(result.headers.get("cache-control"), /no-store/);
    assert.equal(await result.text(), "");
    assert.deepEqual(receipt.mock.calls.at(-1).arguments, [ORGANIZATION_ID, {
      providerId: body.msgid, phone: "+972501234567", status: status === "ok" ? "delivered" : "failed",
    }]);
  }
  receipt.mock.mockImplementationOnce(async () => false);
  const delayed = await POST(request());
  assert.equal(delayed.status, 503);
  assert.equal(delayed.headers.get("retry-after"), "30");
  receipt.mock.mockImplementationOnce(async () => { throw new Error("private"); });
  const failed = await POST(request());
  assert.equal(failed.status, 503);
  assert.equal(await failed.text(), "");
});
