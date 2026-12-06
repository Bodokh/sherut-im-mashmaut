import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import "../mentoring/server/typescript-loader.mjs";
import { newsletterResendKey } from "../../lib/newsletter/delivery-config.ts";

// Every case imports a fresh host module. Never load credentials from .env.
async function host(mode, env = {}) {
  for (const name of ["VERCEL", "VERCEL_ENV", "NEWSLETTER_DELIVERY", "NEWSLETTER_FROM", "NEWSLETTER_REPLY_TO",
    "NEWSLETTER_CONFIRMATION_RESEND_API_KEY","NEWSLETTER_RESEND_API_KEY","NEWSLETTER_RESEND_WEBHOOK_SECRET","CRON_SECRET","NEWSLETTER_CONFIRMATION_FROM"]) {
    delete process.env[name];
  }
  Object.assign(process.env, { NODE_ENV: "test", RESEND_API_KEY: "unused", NEWSLETTER_DELIVERY: mode, ...env });
  return import("../../lib/newsletter/provider.ts?test=" + randomUUID());
}

test("live delivery requires explicit configuration and can reuse the project key", async () => {
  assert.equal((await host("")).provider.mode, "disabled");
  assert.equal((await host("local", { NODE_ENV: "production" })).provider.mode, "disabled");
  assert.equal((await host("local", { VERCEL: "1" })).provider.mode, "disabled");
  const sender = { NEWSLETTER_FROM: "news@example.test", NEWSLETTER_REPLY_TO: "desk@example.test" };
  assert.equal((await host("resend", sender)).provider.mode, "disabled");
  assert.equal((await host("resend", { NEWSLETTER_RESEND_API_KEY: "example" })).provider.mode, "disabled");
  const live = { ...sender, NEWSLETTER_RESEND_API_KEY: "example", CRON_SECRET: randomUUID(),
    NEWSLETTER_RESEND_WEBHOOK_SECRET: "whsec_" + Buffer.from(randomUUID()).toString("base64") };
  const shared = { ...live, NEWSLETTER_RESEND_API_KEY: " ", RESEND_API_KEY: " project " };
  assert.equal(newsletterResendKey(shared), "project");
  assert.equal(newsletterResendKey({ ...shared, NEWSLETTER_RESEND_API_KEY: " custom " }), "custom");
  assert.equal((await host("resend", shared)).provider.mode, "resend");
  assert.equal((await host("resend", { ...shared, RESEND_API_KEY: "" })).provider.mode, "disabled");
  assert.equal((await host("", shared)).provider.mode, "disabled");
  for (const invalid of [{CRON_SECRET:""},{NEWSLETTER_RESEND_WEBHOOK_SECRET:"bad"},{NEWSLETTER_FROM:"broken"},
    {NEWSLETTER_CONFIRMATION_FROM:"invalid"},{NEWSLETTER_REPLY_TO:"invalid"},{VERCEL:"1",VERCEL_ENV:"preview"}]) {
    assert.equal((await host("resend",{...live,...invalid})).provider.mode,"disabled");
  }
  assert.equal((await host("resend", { ...live, VERCEL:"1", VERCEL_ENV:"production" })).provider.mode, "resend");
});

test("confirmations can use a domain-scoped key independently of campaigns", async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.resend.com/emails");
    const message = JSON.parse(options.body);
    requests.push([options.headers.Authorization, message.from]);
    return Response.json({ id: randomUUID() });
  });
  const campaignFrom = "news@example.test";
  const confirmationFrom = "news@confirm.example.test";
  const live = {
    NEWSLETTER_FROM: campaignFrom, NEWSLETTER_CONFIRMATION_FROM: confirmationFrom,
    NEWSLETTER_REPLY_TO: "desk@example.test", NEWSLETTER_RESEND_API_KEY: "campaign-test",
    NEWSLETTER_RESEND_WEBHOOK_SECRET: "whsec_" + Buffer.from(randomUUID()).toString("base64"), CRON_SECRET: randomUUID(),
  };
  const recipient = { email: "person@example.test", language: "en", token: "test", subscriberId: randomUUID() };
  const url = "https://example.test/confirm?token=test";
  const separate = await host("resend", { ...live, NEWSLETTER_CONFIRMATION_RESEND_API_KEY: " confirmation-test " });
  await separate.sendConfirmation(recipient, url);
  await separate.provider.send({ key: "test-campaign", from: campaignFrom, to: recipient.email,
    subject: "Campaign", text: "Campaign", html: "<p>Campaign</p>" });
  const shared = await host("resend", live);
  await shared.sendConfirmation(recipient, url);
  const disabled = await host("", { ...live, NEWSLETTER_CONFIRMATION_RESEND_API_KEY: "confirmation-test" });
  await assert.rejects(disabled.sendConfirmation(recipient, url), { code: "delivery_disabled" });
  assert.deepEqual(requests, [
    ["Bearer confirmation-test", confirmationFrom], ["Bearer campaign-test", campaignFrom],
    ["Bearer campaign-test", confirmationFrom],
  ]);
});

test("local confirmation is bilingual and deduplicated by token", async (t) => {
  const name = "newsletter-confirm-" + randomUUID();
  const dir = join(tmpdir(), name);
  t.after(() => rm(dir, { recursive: true, force: true }));
  const sender = "Updates <news@updates.example.test>";
  const { provider, sendConfirmation } = await host("local", { NEWSLETTER_OUTBOX_NAME:name, NEWSLETTER_FROM:sender, NEWSLETTER_CONFIRMATION_RESEND_API_KEY:"unused-local-fixture" });
  const subscriberId = randomUUID();
  assert.equal(provider.mode, "local");
  for (const language of ["he", "en", "he"]) {
    await sendConfirmation({email:"person@example.test",language,token:language,subscriberId}, "https://example.test/confirm?token=" + language);
  }
  const files = await readdir(dir);
  assert.equal(files.length, 2);
  const messages = await Promise.all(files.map(async (file) => JSON.parse(await readFile(join(dir,file),"utf8"))));
  for (const language of ["he","en"]) {
    const mail = messages.find(m => m.html.includes('<html lang="' + language + '" dir="' + (language==="he" ? "rtl" : "ltr") + '"'));
    assert.equal(mail.to,"person@example.test");
    assert.equal(mail.from,sender);
    assert.deepEqual(mail.tags,[{name:"newsletter_confirmation",value:subscriberId}]);
    assert.ok(mail.text.includes("https://example.test/confirm?token=" + language));
  }
});
