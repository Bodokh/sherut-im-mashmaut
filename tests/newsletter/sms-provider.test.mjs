import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import "../mentoring/server/typescript-loader.mjs";

const live = {
  NODE_ENV: "production", NEWSLETTER_SMS_DELIVERY: "micropay", NEWSLETTER_SMS_PRICE_PER_SEGMENT: "0.043",
  MENTORING_SMS_PROVIDER: "micropay", MENTORING_SMS_SENDING_ENABLED: "true",
  MENTORING_MICROPAY_TOKEN: "fake-only", MENTORING_MICROPAY_SENDER: "TestClub", CRON_SECRET: randomUUID(),
};
const input = {
  id: randomUUID(), organizationId: randomUUID(), sender: live.MENTORING_MICROPAY_SENDER,
  to: "+972501234567", message: "עדכון לחברים",
};
async function host(settings) {
  for (const key of [...Object.keys(live), "VERCEL", "VERCEL_ENV"]) delete process.env[key];
  Object.assign(process.env, settings);
  return import("../../lib/newsletter/sms-provider.ts?test=" + randomUUID());
}

test("campaign delivery must be enabled independently and priced to use the existing live transport", async t => {
  const request = t.mock.method(globalThis, "fetch", async () => { throw new Error("unexpected request"); });
  for (const invalid of [
    { NEWSLETTER_SMS_DELIVERY: "" }, { NEWSLETTER_SMS_DELIVERY: "local" }, { NEWSLETTER_SMS_DELIVERY: "other" },
    { NODE_ENV: "development" }, { NODE_ENV: "test" }, { VERCEL: "1" }, { VERCEL_ENV: "preview" },
    { MENTORING_SMS_PROVIDER: "" }, { MENTORING_SMS_SENDING_ENABLED: "false" }, { MENTORING_MICROPAY_TOKEN: "" },
    { MENTORING_MICROPAY_SENDER: "!" }, { CRON_SECRET: "" }, { CRON_SECRET: "not valid" },
    ...["", "0", "-1", "Infinity", "1e8", "0.04abc"].map(NEWSLETTER_SMS_PRICE_PER_SEGMENT => ({ NEWSLETTER_SMS_PRICE_PER_SEGMENT })),
  ]) {
    const { smsProvider } = await host({ ...live, ...invalid });
    assert.equal(smsProvider.mode, "disabled");
    assert.deepEqual(await smsProvider.send(input), { status: "failed" });
  }
  const onlyStaff = { ...live };
  delete onlyStaff.NEWSLETTER_SMS_DELIVERY;
  assert.equal((await host(onlyStaff)).smsProvider.mode, "disabled");
  assert.equal((await host({ NODE_ENV: "development", VERCEL_ENV: "preview" })).smsProvider.mode, "disabled");
  assert.equal((await host({ ...live, VERCEL: "1", VERCEL_ENV: "production" })).smsProvider.mode, "micropay");
  assert.equal(request.mock.callCount(), 0);
});

test("local SMS only accepts valid canonical numbers and never contacts Micropay", async t => {
  const request = t.mock.method(globalThis, "fetch", async () => { throw new Error("unexpected request"); });
  for (const config of [{ NODE_ENV: "development" }, { ...live, NODE_ENV: "test", NEWSLETTER_SMS_DELIVERY: "local" }]) {
    const { smsProvider, smsSender } = await host(config);
    assert.equal(smsProvider.mode, "local");
    assert.notEqual(smsSender, input.sender);
    assert.equal(smsProvider.acceptsPhone(input.to), true);
    for (const phone of ["0501234567", "+12125551212", "+97221234567", ""]) assert.equal(smsProvider.acceptsPhone(phone), false);
    assert.deepEqual(await smsProvider.send({ ...input, sender: smsSender }), { status: "accepted" });
  }
  assert.equal(request.mock.callCount(), 0);
});

test("one call per attempt maps task acceptance, explicit rejection and uncertain responses", async t => {
  let reply;
  const request = t.mock.method(globalThis, "fetch", async () => reply());
  const { smsProvider, smsPricePerSegment, smsCurrency, smsSender } = await host(live);
  assert.equal(smsPricePerSegment, 0.043);
  assert.equal(smsCurrency, "ILS");
  assert.equal(smsSender, input.sender);
  for (const invalid of [{ sender: "changed" }, { to: "+14155550100" }, { message: " " }, { message: "a".repeat(1001) }]) {
    assert.deepEqual(await smsProvider.send({ ...input, ...invalid }), { status: "failed" });
  }
  assert.equal(request.mock.callCount(), 0);
  reply = () => Response.json({ status: 1, message: "OK", data: { taskId: 8123 } });
  assert.deepEqual(await smsProvider.send(input), { status: "accepted", providerId: "8123" });
  const [url, options] = request.mock.calls[0].arguments;
  assert.equal(url, "https://www.micropay.co.il/extApi/scheduleSms.php");
  assert.equal(options.method, "POST");
  assert.equal(options.redirect, "error");
  assert.deepEqual(JSON.parse(options.body), { from: input.sender, token: "fake-only", msg: input.message, list: "972501234567" });
  reply = () => Response.json({ status: 0, message: "ERROR", data: { description: "private" } });
  assert.deepEqual(await smsProvider.send(input), { status: "failed" });
  for (reply of [
    () => Response.json({ status: 1, message: "OK" }),
    () => Response.json({ status: 0, message: "ERROR", data: { taskId: 8123 } }),
    () => new Response("private", { status: 502 }),
    () => { throw new Error("network unavailable"); },
  ]) assert.deepEqual(await smsProvider.send(input), { status: "unknown" });
  assert.equal(request.mock.callCount(), 6);
});
